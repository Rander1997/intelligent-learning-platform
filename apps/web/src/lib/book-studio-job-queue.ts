import type { BookStudioPlan } from "./book-development-studio";

/**
 * Book Studio resumable job queue — pure transition engine.
 *
 * This module defines safe deterministic state transitions only. It is NOT
 * a durable queue, distributed lock, scheduler, auth boundary or worker.
 * Production adapters must persist atomically and enforce ownership server-side.
 */

export type StudioJobStatus = "queued" | "leased" | "completed" | "failed" | "cancelled";
export type StudioJob = {
  id: string;
  idempotencyKey: string;
  bookId: string;
  textbookEditionId: string;
  lessonId: string;
  generationKey: string;
  sourceFingerprint: string;
  status: StudioJobStatus;
  attempt: number;
  maxAttempts: number;
  availableAt: number;
  createdAt: number;
  updatedAt: number;
  lease?: { owner: string; token: string; expiresAt: number };
  resultRef?: string;
  lastError?: string;
};
export type StudioJobQueue = {
  schemaVersion: "rander-book-studio-queue/1.0";
  revision: number;
  jobs: StudioJob[];
};
export type QueueIssue = { code: string; jobId?: string; message: string };

const nonblank = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const safeInteger = (v: unknown): v is number => Number.isSafeInteger(v);
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export type StudioJobSeed = {
  id: string;
  idempotencyKey: string;
  bookId: string;
  textbookEditionId: string;
  lessonId: string;
  generationKey: string;
  sourceFingerprint: string;
  createdAt: number;
  maxAttempts?: number;
};

export function createStudioJobQueue(seeds: StudioJobSeed[]): {
  queue: StudioJobQueue;
  issues: QueueIssue[];
} {
  const issues: QueueIssue[] = [];
  const jobs: StudioJob[] = [];
  const ids = new Set<string>();
  const keys = new Set<string>();
  for (const seed of Array.isArray(seeds) ? seeds : []) {
    if (![seed?.id, seed?.idempotencyKey, seed?.bookId, seed?.textbookEditionId,
      seed?.lessonId, seed?.generationKey, seed?.sourceFingerprint].every(nonblank) ||
      !finite(seed?.createdAt) || seed.createdAt < 0 ||
      (seed.maxAttempts !== undefined && (!safeInteger(seed.maxAttempts) || seed.maxAttempts < 1 || seed.maxAttempts > 10))) {
      issues.push({ code: "invalid-job-seed", jobId: nonblank(seed?.id) ? seed.id : undefined, message: "بيانات مهمة إعداد الدرس غير مكتملة أو غير صالحة." });
      continue;
    }
    if (ids.has(seed.id) || keys.has(seed.idempotencyKey)) {
      issues.push({ code: "duplicate-job-identity", jobId: seed.id, message: "معرّف المهمة أو مفتاح منع التكرار مستخدم مسبقاً." });
      continue;
    }
    ids.add(seed.id);
    keys.add(seed.idempotencyKey);
    jobs.push({
      id: seed.id, idempotencyKey: seed.idempotencyKey,
      bookId: seed.bookId, textbookEditionId: seed.textbookEditionId,
      lessonId: seed.lessonId, generationKey: seed.generationKey,
      sourceFingerprint: seed.sourceFingerprint,
      status: "queued", attempt: 0,
      maxAttempts: seed.maxAttempts ?? 3,
      availableAt: seed.createdAt, createdAt: seed.createdAt, updatedAt: seed.createdAt,
    });
  }
  return {
    queue: { schemaVersion: "rander-book-studio-queue/1.0", revision: 0, jobs },
    issues,
  };
}

export function validateStudioJobQueue(queue: StudioJobQueue): QueueIssue[] {
  const issues: QueueIssue[] = [];
  if (!queue || queue.schemaVersion !== "rander-book-studio-queue/1.0" ||
      !safeInteger(queue.revision) || queue.revision < 0 || !Array.isArray(queue.jobs)) {
    return [{ code: "invalid-queue", message: "بنية قائمة المهام أو إصدارها غير صالح." }];
  }
  const ids = new Set<string>();
  const keys = new Set<string>();
  for (const job of queue.jobs) {
    if (![job?.id, job?.idempotencyKey, job?.bookId, job?.textbookEditionId,
      job?.lessonId, job?.generationKey, job?.sourceFingerprint].every(nonblank) ||
      !["queued", "leased", "completed", "failed", "cancelled"].includes(job?.status) ||
      !safeInteger(job?.attempt) || job.attempt < 0 ||
      !safeInteger(job?.maxAttempts) || job.maxAttempts < 1 || job.maxAttempts > 10 ||
      job.attempt > job.maxAttempts ||
      ![job?.availableAt, job?.createdAt, job?.updatedAt].every(finite) ||
      job.createdAt < 0 || job.availableAt < job.createdAt || job.updatedAt < job.createdAt) {
      issues.push({ code: "invalid-job", jobId: nonblank(job?.id) ? job.id : undefined, message: "سجل المهمة غير صالح." });
      continue;
    }
    if (ids.has(job.id) || keys.has(job.idempotencyKey)) issues.push({
      code: "duplicate-job-identity", jobId: job.id, message: "تكرار معرّف مهمة أو مفتاح منع التكرار.",
    });
    ids.add(job.id); keys.add(job.idempotencyKey);
    if (job.status === "leased") {
      if (!nonblank(job.lease?.owner) || !nonblank(job.lease?.token) ||
          !finite(job.lease?.expiresAt) || job.lease.expiresAt <= job.updatedAt) {
        issues.push({ code: "invalid-lease", jobId: job.id, message: "بيانات حجز المهمة غير صالحة." });
      }
    } else if (job.lease) issues.push({
      code: "stale-lease", jobId: job.id, message: "لا يجوز الاحتفاظ بحجز بعد مغادرة حالة leased.",
    });
    if (job.status === "completed" && !nonblank(job.resultRef)) issues.push({
      code: "missing-result-reference", jobId: job.id, message: "المهمة المكتملة يجب أن تشير إلى ناتج محفوظ.",
    });
  }
  return issues;
}

function valid(queue: StudioJobQueue): boolean {
  return validateStudioJobQueue(queue).length === 0;
}

export function claimNextStudioJob(
  queue: StudioJobQueue,
  input: { workerId: string; leaseToken: string; now: number; leaseDurationMs: number },
): { queue: StudioJobQueue; claimed: StudioJob | null; issues: QueueIssue[] } {
  if (!valid(queue)) return { queue: clone(queue), claimed: null, issues: validateStudioJobQueue(queue) };
  if (!nonblank(input?.workerId) || !nonblank(input?.leaseToken) ||
      !finite(input?.now) || input.now < 0 ||
      !safeInteger(input?.leaseDurationMs) || input.leaseDurationMs < 1000 ||
      input.leaseDurationMs > 30 * 60 * 1000) {
    return { queue: clone(queue), claimed: null, issues: [{ code: "invalid-claim", message: "بيانات العامل أو مدة الحجز غير صالحة." }] };
  }
  const next = clone(queue);
  // An expired final attempt must become terminal instead of remaining leased forever.
  for (const job of next.jobs) {
    if (job.status === "leased" && job.lease!.expiresAt <= input.now &&
        job.attempt >= job.maxAttempts) {
      job.status = "failed";
      job.lastError = job.lastError ?? "Lease expired after the final permitted attempt.";
      job.updatedAt = input.now;
      delete job.lease;
      next.revision += 1;
    }
  }
  const eligible = next.jobs
    .filter((job) => (job.status === "queued" && job.availableAt <= input.now) ||
      (job.status === "leased" && job.lease!.expiresAt <= input.now && job.attempt < job.maxAttempts))
    .sort((a, b) => a.availableAt - b.availableAt || a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  const job = eligible[0];
  if (!job) return { queue: next, claimed: null, issues: [] };
  job.status = "leased";
  job.attempt += 1;
  job.updatedAt = input.now;
  job.lease = { owner: input.workerId, token: input.leaseToken, expiresAt: input.now + input.leaseDurationMs };
  next.revision += 1;
  return { queue: next, claimed: clone(job), issues: [] };
}

function findOwnedLease(queue: StudioJobQueue, jobId: string, token: string, now: number):
  { next: StudioJobQueue; job?: StudioJob; issues: QueueIssue[] } {
  if (!valid(queue)) return { next: clone(queue), issues: validateStudioJobQueue(queue) };
  if (!nonblank(jobId) || !nonblank(token) || !finite(now) || now < 0)
    return { next: clone(queue), issues: [{ code: "invalid-transition-input", message: "بيانات الانتقال غير صالحة." }] };
  const next = clone(queue);
  const job = next.jobs.find((item) => item.id === jobId);
  if (!job) return { next, issues: [{ code: "job-not-found", jobId, message: "المهمة غير موجودة." }] };
  if (job.status !== "leased" || job.lease?.token !== token)
    return { next, issues: [{ code: "lease-mismatch", jobId, message: "الحجز غير صالح أو انتهت ملكية هذه المهمة." }] };
  if (job.lease.expiresAt <= now)
    return { next, issues: [{ code: "lease-expired", jobId, message: "انتهت مدة حجز المهمة؛ يجب حجزها مجدداً." }] };
  return { next, job, issues: [] };
}

export function completeStudioJob(queue: StudioJobQueue, input: {
  jobId: string; leaseToken: string; now: number; resultRef: string;
}): { queue: StudioJobQueue; issues: QueueIssue[] } {
  const found = findOwnedLease(queue, input?.jobId, input?.leaseToken, input?.now);
  if (!found.job) return { queue: found.next, issues: found.issues };
  if (!nonblank(input.resultRef)) return { queue: found.next, issues: [{ code: "missing-result-reference", jobId: input.jobId, message: "لا يمكن إكمال المهمة دون مرجع لناتج محفوظ." }] };
  found.job.status = "completed";
  found.job.resultRef = input.resultRef;
  found.job.updatedAt = input.now;
  delete found.job.lease;
  found.next.revision += 1;
  return { queue: found.next, issues: [] };
}

export function failStudioJob(queue: StudioJobQueue, input: {
  jobId: string; leaseToken: string; now: number; error: string; retryDelayMs?: number;
}): { queue: StudioJobQueue; issues: QueueIssue[] } {
  const found = findOwnedLease(queue, input?.jobId, input?.leaseToken, input?.now);
  if (!found.job) return { queue: found.next, issues: found.issues };
  if (!nonblank(input.error) || (input.retryDelayMs !== undefined &&
      (!safeInteger(input.retryDelayMs) || input.retryDelayMs < 0 || input.retryDelayMs > 24 * 60 * 60 * 1000))) {
    return { queue: found.next, issues: [{ code: "invalid-failure-details", jobId: input.jobId, message: "تفاصيل الفشل أو مدة إعادة المحاولة غير صالحة." }] };
  }
  found.job.lastError = input.error.trim().slice(0, 1000);
  found.job.updatedAt = input.now;
  delete found.job.lease;
  if (found.job.attempt >= found.job.maxAttempts) found.job.status = "failed";
  else {
    found.job.status = "queued";
    found.job.availableAt = input.now + (input.retryDelayMs ?? 5000);
  }
  found.next.revision += 1;
  return { queue: found.next, issues: [] };
}

export function cancelStudioJob(queue: StudioJobQueue, input: {
  jobId: string; now: number;
}): { queue: StudioJobQueue; issues: QueueIssue[] } {
  if (!valid(queue)) return { queue: clone(queue), issues: validateStudioJobQueue(queue) };
  if (!nonblank(input?.jobId) || !finite(input?.now) || input.now < 0)
    return { queue: clone(queue), issues: [{ code: "invalid-transition-input", message: "بيانات الإلغاء غير صالحة." }] };
  const next = clone(queue);
  const job = next.jobs.find((item) => item.id === input.jobId);
  if (!job) return { queue: next, issues: [{ code: "job-not-found", jobId: input.jobId, message: "المهمة غير موجودة." }] };
  if (job.status === "completed" || job.status === "cancelled")
    return { queue: next, issues: [{ code: "terminal-job", jobId: job.id, message: "لا يمكن إلغاء مهمة مكتملة أو ملغاة." }] };
  job.status = "cancelled";
  job.updatedAt = input.now;
  delete job.lease;
  next.revision += 1;
  return { queue: next, issues: [] };
}

export function getStudioQueueSummary(queue: StudioJobQueue) {
  const counts = { queued: 0, leased: 0, completed: 0, failed: 0, cancelled: 0 };
  for (const job of queue.jobs) counts[job.status] += 1;
  return { total: queue.jobs.length, ...counts, active: counts.queued + counts.leased };
}


/**
 * Creates one job per lesson that has passed the book planner's readiness
 * gates. Blocked lessons are omitted, not silently converted into work.
 * sourceFingerprint must be a server-computed cryptographic PDF checksum.
 */
export function createStudioJobQueueFromBookPlan(
  plan: BookStudioPlan,
  input: { sourceFingerprint: string; createdAt: number; maxAttempts?: number },
): {
  queue: StudioJobQueue;
  issues: QueueIssue[];
  scheduledLessonIds: string[];
  skippedLessons: Array<{ lessonId: string; readiness: string }>;
} {
  if (!plan || plan.schemaVersion !== "rander-book-studio-plan/1.0" ||
      !nonblank(plan.book?.bookId) || !nonblank(plan.book?.textbookEditionId) ||
      !nonblank(input?.sourceFingerprint) || !finite(input?.createdAt) ||
      input.createdAt < 0) {
    return {
      queue: { schemaVersion: "rander-book-studio-queue/1.0", revision: 0, jobs: [] },
      issues: [{ code: "invalid-book-plan", message: "خطة الكتاب أو بصمة PDF غير صالحة لإنشاء مهام الدروس." }],
      scheduledLessonIds: [],
      skippedLessons: [],
    };
  }
  const ready = plan.lessons.filter((lesson) => lesson.readiness === "ready-for-drafting");
  const skippedLessons = plan.lessons
    .filter((lesson) => lesson.readiness !== "ready-for-drafting")
    .map((lesson) => ({ lessonId: lesson.lessonId, readiness: lesson.readiness }));
  const seeds: StudioJobSeed[] = ready.map((lesson) => ({
    id: `${plan.book.bookId}:${lesson.lessonId}:${lesson.generationKey}`,
    idempotencyKey: lesson.generationKey,
    bookId: plan.book.bookId,
    textbookEditionId: plan.book.textbookEditionId,
    lessonId: lesson.lessonId,
    generationKey: lesson.generationKey,
    sourceFingerprint: input.sourceFingerprint,
    createdAt: input.createdAt,
    ...(input.maxAttempts !== undefined ? { maxAttempts: input.maxAttempts } : {}),
  }));
  const created = createStudioJobQueue(seeds);
  return {
    ...created,
    scheduledLessonIds: created.queue.jobs.map((job) => job.lessonId),
    skippedLessons,
  };
}
