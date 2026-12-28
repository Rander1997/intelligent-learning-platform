import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const q = await loadTypeScriptModule(new URL("../src/lib/book-studio-job-queue.ts", import.meta.url));
const seeds = () => [
  { id: "job-a", idempotencyKey: "book:edition:lesson-a:v1", bookId: "book", textbookEditionId: "ed", lessonId: "a", generationKey: "gen-a", sourceFingerprint: "sha-a", createdAt: 1000 },
  { id: "job-b", idempotencyKey: "book:edition:lesson-b:v1", bookId: "book", textbookEditionId: "ed", lessonId: "b", generationKey: "gen-b", sourceFingerprint: "sha-b", createdAt: 1000 },
];

test("creates independent queued jobs with stable source identity", () => {
  const result = q.createStudioJobQueue(seeds());
  assert.equal(result.queue.jobs.length, 2);
  assert.equal(result.queue.jobs[0].status, "queued");
  assert.deepEqual(result.issues, []);
  assert.equal(q.validateStudioJobQueue(result.queue).length, 0);
});

test("rejects duplicate task IDs and idempotency keys", () => {
  const input = seeds();
  input[1].idempotencyKey = input[0].idempotencyKey;
  const result = q.createStudioJobQueue(input);
  assert.equal(result.queue.jobs.length, 1);
  assert.ok(result.issues.some((issue) => issue.code === "duplicate-job-identity"));
});

test("claims the oldest available job deterministically", () => {
  const queue = q.createStudioJobQueue(seeds()).queue;
  const result = q.claimNextStudioJob(queue, { workerId: "worker-1", leaseToken: "lease-1", now: 1000, leaseDurationMs: 10000 });
  assert.equal(result.claimed.id, "job-a");
  assert.equal(result.claimed.attempt, 1);
  assert.equal(result.claimed.status, "leased");
});

test("does not claim a job before its available time", () => {
  const queue = q.createStudioJobQueue(seeds()).queue;
  const result = q.claimNextStudioJob(queue, { workerId: "worker", leaseToken: "token", now: 999, leaseDurationMs: 1000 });
  assert.equal(result.claimed, null);
});

test("only the holder of a live lease can complete a job", () => {
  const queue = q.createStudioJobQueue(seeds()).queue;
  const claimed = q.claimNextStudioJob(queue, { workerId: "w", leaseToken: "secret-token", now: 1000, leaseDurationMs: 5000 });
  const denied = q.completeStudioJob(claimed.queue, { jobId: "job-a", leaseToken: "wrong", now: 1100, resultRef: "asset:1" });
  assert.ok(denied.issues.some((issue) => issue.code === "lease-mismatch"));
  const done = q.completeStudioJob(claimed.queue, { jobId: "job-a", leaseToken: "secret-token", now: 1100, resultRef: "asset:1" });
  assert.equal(done.queue.jobs[0].status, "completed");
  assert.equal(done.queue.jobs[0].resultRef, "asset:1");
});

test("requires a persisted result reference before completion", () => {
  const queue = q.createStudioJobQueue(seeds()).queue;
  const claimed = q.claimNextStudioJob(queue, { workerId: "w", leaseToken: "t", now: 1000, leaseDurationMs: 5000 });
  const result = q.completeStudioJob(claimed.queue, { jobId: "job-a", leaseToken: "t", now: 1100, resultRef: " " });
  assert.ok(result.issues.some((issue) => issue.code === "missing-result-reference"));
  assert.equal(result.queue.jobs[0].status, "leased");
});

test("retries transient failures with a delay and bounded attempts", () => {
  let queue = q.createStudioJobQueue(seeds().slice(0, 1)).queue;
  let claim = q.claimNextStudioJob(queue, { workerId: "w", leaseToken: "t1", now: 1000, leaseDurationMs: 5000 });
  let failed = q.failStudioJob(claim.queue, { jobId: "job-a", leaseToken: "t1", now: 1100, error: "temporary", retryDelayMs: 2000 });
  assert.equal(failed.queue.jobs[0].status, "queued");
  assert.equal(failed.queue.jobs[0].availableAt, 3100);
  claim = q.claimNextStudioJob(failed.queue, { workerId: "w", leaseToken: "t2", now: 3100, leaseDurationMs: 5000 });
  failed = q.failStudioJob(claim.queue, { jobId: "job-a", leaseToken: "t2", now: 3200, error: "temporary again" });
  claim = q.claimNextStudioJob(failed.queue, { workerId: "w", leaseToken: "t3", now: 8200, leaseDurationMs: 5000 });
  failed = q.failStudioJob(claim.queue, { jobId: "job-a", leaseToken: "t3", now: 8300, error: "terminal" });
  assert.equal(failed.queue.jobs[0].status, "failed");
  assert.equal(failed.queue.jobs[0].attempt, 3);
});

test("reclaims an expired lease without duplicating the job", () => {
  const queue = q.createStudioJobQueue(seeds()).queue;
  const first = q.claimNextStudioJob(queue, { workerId: "w1", leaseToken: "t1", now: 1000, leaseDurationMs: 1000 });
  const second = q.claimNextStudioJob(first.queue, { workerId: "w2", leaseToken: "t2", now: 2000, leaseDurationMs: 1000 });
  assert.equal(second.claimed.id, "job-a");
  assert.equal(second.claimed.attempt, 2);
  const oldWorker = q.completeStudioJob(second.queue, { jobId: "job-a", leaseToken: "t1", now: 2100, resultRef: "asset:old" });
  assert.ok(oldWorker.issues.some((issue) => issue.code === "lease-mismatch"));
});

test("rejects completion after lease expiration", () => {
  const queue = q.createStudioJobQueue(seeds()).queue;
  const claim = q.claimNextStudioJob(queue, { workerId: "w", leaseToken: "t", now: 1000, leaseDurationMs: 1000 });
  const result = q.completeStudioJob(claim.queue, { jobId: "job-a", leaseToken: "t", now: 2000, resultRef: "asset:1" });
  assert.ok(result.issues.some((issue) => issue.code === "lease-expired"));
});

test("cancels queued or leased jobs and clears active lease", () => {
  let queue = q.createStudioJobQueue(seeds()).queue;
  const claim = q.claimNextStudioJob(queue, { workerId: "w", leaseToken: "t", now: 1000, leaseDurationMs: 5000 });
  const result = q.cancelStudioJob(claim.queue, { jobId: "job-a", now: 1200 });
  assert.equal(result.queue.jobs[0].status, "cancelled");
  assert.equal(result.queue.jobs[0].lease, undefined);
});

test("does not cancel terminal jobs", () => {
  const queue = q.createStudioJobQueue(seeds()).queue;
  const claim = q.claimNextStudioJob(queue, { workerId: "w", leaseToken: "t", now: 1000, leaseDurationMs: 5000 });
  const done = q.completeStudioJob(claim.queue, { jobId: "job-a", leaseToken: "t", now: 1100, resultRef: "asset:1" });
  const result = q.cancelStudioJob(done.queue, { jobId: "job-a", now: 1200 });
  assert.ok(result.issues.some((issue) => issue.code === "terminal-job"));
});

test("validates malformed persisted queue snapshots", () => {
  const queue = q.createStudioJobQueue(seeds()).queue;
  queue.jobs[0].attempt = 99;
  assert.ok(q.validateStudioJobQueue(queue).some((issue) => issue.code === "invalid-job"));
});

test("reports operational queue counts", () => {
  const queue = q.createStudioJobQueue(seeds()).queue;
  assert.deepEqual(q.getStudioQueueSummary(queue), { total: 2, queued: 2, leased: 0, completed: 0, failed: 0, cancelled: 0, active: 2 });
});

test("marks an expired final lease failed instead of leaving it stuck", () => {
  const input = seeds().slice(0, 1).map((seed) => ({ ...seed, maxAttempts: 1 }));
  const queue = q.createStudioJobQueue(input).queue;
  const claim = q.claimNextStudioJob(queue, { workerId: "w", leaseToken: "last", now: 1000, leaseDurationMs: 1000 });
  const next = q.claimNextStudioJob(claim.queue, { workerId: "w2", leaseToken: "retry", now: 2000, leaseDurationMs: 1000 });
  assert.equal(next.claimed, null);
  assert.equal(next.queue.jobs[0].status, "failed");
  assert.equal(next.queue.jobs[0].lease, undefined);
});

test("does not mutate the input queue when claiming or completing", () => {
  const queue = q.createStudioJobQueue(seeds()).queue;
  const original = JSON.stringify(queue);
  const claim = q.claimNextStudioJob(queue, { workerId: "w", leaseToken: "t", now: 1000, leaseDurationMs: 5000 });
  assert.equal(JSON.stringify(queue), original);
  q.completeStudioJob(claim.queue, { jobId: "job-a", leaseToken: "t", now: 1100, resultRef: "asset:1" });
  assert.equal(JSON.stringify(queue), original);
});

test("creates one independent job per ready lesson and skips blocked lessons", () => {
  const plan = {
    schemaVersion: "rander-book-studio-plan/1.0",
    book: { bookId: "book", textbookEditionId: "edition" },
    lessons: [
      { lessonId: "l1", generationKey: "gen-l1", readiness: "ready-for-drafting" },
      { lessonId: "l2", generationKey: "gen-l2", readiness: "blocked" },
      { lessonId: "l3", generationKey: "gen-l3", readiness: "ready-for-drafting" },
    ],
  };
  const result = q.createStudioJobQueueFromBookPlan(plan, { sourceFingerprint: "sha256:abc", createdAt: 1000 });
  assert.deepEqual(result.scheduledLessonIds, ["l1", "l3"]);
  assert.deepEqual(result.skippedLessons, [{ lessonId: "l2", readiness: "blocked" }]);
  assert.equal(result.queue.jobs.length, 2);
  assert.ok(result.queue.jobs.every((job) => job.sourceFingerprint === "sha256:abc"));
});

test("does not schedule any job from an invalid book plan", () => {
  const result = q.createStudioJobQueueFromBookPlan({}, { sourceFingerprint: "sha256:abc", createdAt: 1000 });
  assert.equal(result.queue.jobs.length, 0);
  assert.ok(result.issues.some((issue) => issue.code === "invalid-book-plan"));
});
