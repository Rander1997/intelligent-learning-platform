import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const core = await loadTypeScriptModule(new URL("../src/lib/learner-cloud-sync-core.ts", import.meta.url));

function attempt(id, owner, submittedAt, response = "A sourced response") {
  return {
    schemaVersion: "learning-attempt/1.0",
    attemptId: id,
    learnerId: owner,
    curriculumId: "iraq-national",
    textbookEditionId: "edition-2026",
    lessonId: "lesson-1",
    exerciseId: "exercise-1",
    subjectId: "biology",
    skillIds: ["cell-structure"],
    response: { kind: "text", value: response },
    assistance: { hintLevel: 0, usedWorkedExample: false, revealedAnswer: false },
    assessment: {
      verdict: "correct", score: 1, confidence: 0.96, reviewRequired: false,
      criteria: [{ criterionId: "meaning", outcome: "met", expected: "Explain the role", observed: "Controls movement", sourceRefs: ["book:p12"] }],
    },
    submittedAt,
    sessionId: "session-" + id,
  };
}

test("merges independent assessment attempts from both devices by attempt ID", () => {
  const local = [attempt("local", "google-user", "2026-12-22T10:00:00.000Z")];
  const remote = [attempt("remote", "google-user", "2026-12-21T10:00:00.000Z")];
  const result = core.mergeLearnerAttemptSnapshots(local, remote, "google-user");
  assert.equal(result.conflicts, 0);
  assert.deepEqual(result.attempts.map((item) => item.attemptId), ["remote", "local"]);
});

test("identical attempt retries are idempotent", () => {
  const item = attempt("same", "google-user", "2026-12-22T10:00:00.000Z");
  const result = core.mergeLearnerAttemptSnapshots([item], [item], "google-user");
  assert.equal(result.conflicts, 0);
  assert.equal(result.attempts.length, 1);
});

test("the same attempt ID with changed answer or grading is kept as a conflict", () => {
  const local = attempt("same", "google-user", "2026-12-22T10:00:00.000Z", "local answer");
  const remote = attempt("same", "google-user", "2026-12-22T10:00:00.000Z", "remote answer");
  const result = core.mergeLearnerAttemptSnapshots([local], [remote], "google-user");
  assert.equal(result.conflicts, 1);
  assert.equal(result.attempts, null);
});

test("rejects attempts belonging to another account or malformed assessment data", () => {
  const foreign = attempt("foreign", "other-user", "2026-12-22T10:00:00.000Z");
  const result = core.mergeLearnerAttemptSnapshots([foreign], [], "google-user");
  assert.equal(result.conflicts, 1);
  assert.equal(result.attempts, null);
});
