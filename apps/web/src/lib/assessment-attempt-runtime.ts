/**
 * Pure assessment-attempt aggregate: autosave, safe resume, idempotent retries,
 * deadline enforcement and immutable final submission.
 * Persist returned state and command receipts atomically on a trusted server.
 */
type RuntimeQuestion = object & { id: string; version: number; scoring: unknown };
type RuntimeSnapshot = {
  schemaVersion: "rander-assessment-attempt/1.0";
  attemptId: string;
  createdAt: string;
  requestedCount: number;
  integrityDigest: string;
  items: Array<{ order: number; questionId: string; questionVersion: number; objectiveId: string; question: RuntimeQuestion }>;
};
function validSnapshotShape(value: unknown): value is RuntimeSnapshot {
  if (!record(value) || value.schemaVersion !== "rander-assessment-attempt/1.0" ||
      !text(value.attemptId) || !utc(value.createdAt) || !Number.isInteger(value.requestedCount) ||
      (value.requestedCount as number) < 1 || !text(value.integrityDigest) ||
      !Array.isArray(value.items) || value.items.length !== value.requestedCount) return false;
  return value.items.every((item, index) => record(item) && item.order === index + 1 &&
    text(item.questionId) && Number.isInteger(item.questionVersion) && text(item.objectiveId) &&
    record(item.question) && item.question.id === item.questionId &&
    item.question.version === item.questionVersion && "scoring" in item.question);
}

export type AttemptJsonValue = null | boolean | number | string | AttemptJsonValue[] | { [key: string]: AttemptJsonValue };
export type AssessmentAttemptAnswer = { value: AttemptJsonValue; revision: number; updatedAt: string; mutationId: string };
export type AssessmentAttemptRuntime = {
  schemaVersion: "rander-assessment-runtime/1.0"; attemptId: string; snapshot: RuntimeSnapshot;
  status: "in-progress" | "submitted" | "expired"; startedAt: string; expiresAt: string | null;
  revision: number; answers: Record<string, AssessmentAttemptAnswer>; commandReceipts: Record<string, string>;
  submittedAt: string | null; submissionId: string | null; finalAnswerDigest: string | null; expiredAt: string | null;
};
export type RuntimeIssue = { code: string; message: string };
export type CommandResult =
  | { status: "applied" | "already-applied"; runtime: AssessmentAttemptRuntime }
  | { status: "conflict" | "rejected"; runtime: AssessmentAttemptRuntime; issues: RuntimeIssue[] };

const record = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === "object" && !Array.isArray(v));
const text = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const utc = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)) return false;
  try { return new Date(v).toISOString() === v; } catch { return false; }
};
function jsonValue(v: unknown, depth = 0): v is AttemptJsonValue {
  if (depth > 12) return false;
  if (v === null || typeof v === "string" || typeof v === "boolean") return true;
  if (typeof v === "number") return Number.isFinite(v);
  if (Array.isArray(v)) return v.length <= 1000 && v.every((x) => jsonValue(x, depth + 1));
  return record(v) && Object.keys(v).length <= 1000 &&
    Object.entries(v).every(([k, x]) => k.length <= 200 && x !== undefined && jsonValue(x, depth + 1));
}
function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "null";
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  const r = v as Record<string, unknown>;
  return "{" + Object.keys(r).sort().map((k) => JSON.stringify(k) + ":" + canonical(r[k])).join(",") + "}";
}
function digest(v: unknown): string {
  const s = canonical(v); let a = 2166136261; let b = 0x9e3779b9;
  for (let i = 0; i < s.length; i += 1) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619) >>> 0; b = Math.imul(b ^ (c + i), 0x85ebca6b) >>> 0; }
  return a.toString(16).padStart(8, "0") + b.toString(16).padStart(8, "0");
}
const copy = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const err = (code: string, message: string): RuntimeIssue => ({ code, message });

export function createAssessmentAttemptRuntime(input: {
  snapshot: RuntimeSnapshot; startedAt: string; expiresAt?: string | null;
}): { ok: true; runtime: AssessmentAttemptRuntime } | { ok: false; issues: RuntimeIssue[] } {
  if (!input || !utc(input.startedAt) ||
      (input.expiresAt !== undefined && input.expiresAt !== null &&
        (!utc(input.expiresAt) || Date.parse(input.expiresAt) <= Date.parse(input.startedAt)))) {
    return { ok: false, issues: [err("invalid-timestamp", "وقت بدء المحاولة أو انتهائها غير صالح.")] };
  }
  if (!validSnapshotShape(input.snapshot) || Date.parse(input.startedAt) < Date.parse(input.snapshot.createdAt)) {
    return { ok: false, issues: [err("invalid-snapshot", "نسخة الاختبار غير صالحة أو أُنشئت بعد وقت بدء المحاولة.")] };
  }
  return { ok: true, runtime: {
    schemaVersion: "rander-assessment-runtime/1.0", attemptId: input.snapshot.attemptId,
    snapshot: copy(input.snapshot), status: "in-progress", startedAt: input.startedAt,
    expiresAt: input.expiresAt ?? null, revision: 0, answers: {}, commandReceipts: {},
    submittedAt: null, submissionId: null, finalAnswerDigest: null, expiredAt: null,
  } };
}

export function inspectAssessmentAttemptRuntime(v: unknown): RuntimeIssue[] {
  if (!record(v) || v.schemaVersion !== "rander-assessment-runtime/1.0" ||
      !text(v.attemptId) || !utc(v.startedAt) || (v.expiresAt !== null && !utc(v.expiresAt)) ||
      !Number.isInteger(v.revision) || (v.revision as number) < 0 ||
      !record(v.answers) || !record(v.commandReceipts) ||
      !["in-progress", "submitted", "expired"].includes(String(v.status)) ||
      (v.submittedAt !== null && !utc(v.submittedAt)) ||
      (v.expiredAt !== null && !utc(v.expiredAt)) ||
      (v.submissionId !== null && !text(v.submissionId)) ||
      (v.finalAnswerDigest !== null && !text(v.finalAnswerDigest))) {
    return [err("invalid-runtime", "بنية حالة المحاولة غير صالحة.")];
  }
  const state = v as unknown as AssessmentAttemptRuntime;
  if (state.attemptId !== state.snapshot?.attemptId || !validSnapshotShape(state.snapshot)) {
    return [err("invalid-snapshot", "نسخة الاختبار المثبتة داخل المحاولة غير صالحة.")];
  }
  const ids = new Set(state.snapshot.items.map((i) => i.questionId));
  for (const [id, answer] of Object.entries(state.answers)) {
    if (!ids.has(id)) return [err("unknown-question", "توجد إجابة لسؤال غير موجود في نسخة الاختبار.")];
    if (!record(answer) || !jsonValue(answer.value) || !Number.isInteger(answer.revision) ||
        (answer.revision as number) < 1 || (answer.revision as number) > state.revision ||
        !utc(answer.updatedAt) || Date.parse(answer.updatedAt) < Date.parse(state.startedAt) || !text(answer.mutationId)) {
      return [err("invalid-answer", "إحدى الإجابات المحفوظة غير صالحة.")];
    }
  }
  if (Object.entries(state.commandReceipts).some(([id, receipt]) => !text(id) || !text(receipt))) {
    return [err("invalid-runtime", "سجل عمليات إعادة الإرسال غير صالح.")];
  }
  if (state.expiresAt && Date.parse(state.expiresAt) <= Date.parse(state.startedAt)) {
    return [err("invalid-runtime", "موعد انتهاء المحاولة يسبق وقت بدايتها.")];
  }
  if (state.status === "submitted" &&
      (!utc(state.submittedAt) || Date.parse(state.submittedAt) < Date.parse(state.startedAt) ||
       (state.expiresAt !== null && Date.parse(state.submittedAt) >= Date.parse(state.expiresAt)) ||
       !text(state.submissionId) || !text(state.finalAnswerDigest) ||
       state.finalAnswerDigest !== digest(state.answers) || state.expiredAt !== null ||
       state.commandReceipts[state.submissionId] !== digest({
         type: "submit", commandId: state.submissionId, expectedRevision: state.revision - 1,
         submittedAt: state.submittedAt,
       }))) {
    return [err("invalid-runtime", "بيانات التسليم النهائي غير مكتملة أو لا تطابق الإجابات المثبتة.")];
  }
  if (state.status === "expired" &&
      (!utc(state.expiredAt) || !state.expiresAt || Date.parse(state.expiredAt) < Date.parse(state.expiresAt))) {
    return [err("invalid-runtime", "بيانات انتهاء المحاولة غير متسقة مع الموعد المحدد.")];
  }
  if (state.status !== "submitted" &&
      (state.submittedAt !== null || state.submissionId !== null || state.finalAnswerDigest !== null)) {
    return [err("invalid-runtime", "توجد بيانات تسليم نهائي في محاولة غير مسلّمة.")];
  }
  if (state.status !== "expired" && state.expiredAt !== null) {
    return [err("invalid-runtime", "توجد بيانات انتهاء في محاولة لم تنتهِ.")];
  }
  return [];
}
function baseIssues(state: AssessmentAttemptRuntime, commandId: string, expectedRevision: number, at: string): RuntimeIssue[] {
  if (inspectAssessmentAttemptRuntime(state).length) return [err("invalid-runtime", "حالة المحاولة الحالية غير صالحة.")];
  if (!text(commandId) || commandId.length > 200 || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0 || !utc(at)) {
    return [err("invalid-command", "بيانات العملية أو وقتها غير صالح.")];
  }
  if (Date.parse(at) < Date.parse(state.startedAt)) return [err("invalid-timestamp", "وقت العملية يسبق بدء المحاولة.")];
  return [];
}
function receipt(state: AssessmentAttemptRuntime, id: string, hash: string): CommandResult | null {
  const old = state.commandReceipts[id];
  if (old === undefined) return null;
  return old === hash ? { status: "already-applied", runtime: copy(state) } :
    { status: "conflict", runtime: copy(state), issues: [err("idempotency-conflict", "أعيد استخدام معرّف العملية بمحتوى مختلف؛ لم تُستبدل الإجابة.")] };
}
function writable(state: AssessmentAttemptRuntime, at: string): RuntimeIssue[] {
  if (state.status !== "in-progress") return [err("attempt-closed", "المحاولة مغلقة ولا تقبل تعديلات جديدة.")];
  if (state.expiresAt && Date.parse(at) >= Date.parse(state.expiresAt)) return [err("attempt-expired", "انتهى الوقت المسموح للمحاولة.")];
  return [];
}

export function saveAssessmentAttemptAnswer(state: AssessmentAttemptRuntime, command: {
  commandId: string; expectedRevision: number; questionId: string; value: AttemptJsonValue; savedAt: string;
}): CommandResult {
  const invalid = baseIssues(state, command.commandId, command.expectedRevision, command.savedAt);
  if (invalid.length) return { status: "rejected", runtime: copy(state), issues: invalid };
  if (!text(command.questionId) || !jsonValue(command.value) || canonical(command.value).length > 100_000) {
    return { status: "rejected", runtime: copy(state), issues: [err("invalid-answer", "الإجابة غير صالحة أو تتجاوز الحجم المسموح.")] };
  }
  const hash = digest({ type: "save-answer", ...command });
  const prior = receipt(state, command.commandId, hash); if (prior) return prior;
  const closed = writable(state, command.savedAt);
  if (closed.length) return { status: "rejected", runtime: copy(state), issues: closed };
  if (command.expectedRevision !== state.revision) {
    return { status: "conflict", runtime: copy(state), issues: [err("revision-conflict", "توجد إجابة أحدث من جلسة أخرى؛ لن نستبدلها بتعديل قديم. حدّث المحاولة قبل المتابعة.")] };
  }
  if (!state.snapshot.items.some((i) => i.questionId === command.questionId)) {
    return { status: "rejected", runtime: copy(state), issues: [err("unknown-question", "السؤال غير موجود في نسخة الاختبار المثبتة.")] };
  }
  const next = copy(state); next.revision += 1;
  next.answers[command.questionId] = { value: copy(command.value), revision: next.revision, updatedAt: command.savedAt, mutationId: command.commandId };
  next.commandReceipts[command.commandId] = hash;
  return { status: "applied", runtime: next };
}

export function submitAssessmentAttempt(state: AssessmentAttemptRuntime, command: {
  commandId: string; expectedRevision: number; submittedAt: string;
}): CommandResult {
  const invalid = baseIssues(state, command.commandId, command.expectedRevision, command.submittedAt);
  if (invalid.length) return { status: "rejected", runtime: copy(state), issues: invalid };
  const hash = digest({ type: "submit", ...command });
  const prior = receipt(state, command.commandId, hash); if (prior) return prior;
  const closed = writable(state, command.submittedAt);
  if (closed.length) return { status: "rejected", runtime: copy(state), issues: closed };
  if (command.expectedRevision !== state.revision) {
    return { status: "conflict", runtime: copy(state), issues: [err("revision-conflict", "تغيّرت الإجابات أثناء التسليم؛ حدّث المحاولة قبل إعادة التسليم.")] };
  }
  const next = copy(state); next.revision += 1; next.status = "submitted";
  next.submittedAt = command.submittedAt; next.submissionId = command.commandId;
  next.finalAnswerDigest = digest(next.answers); next.commandReceipts[command.commandId] = hash;
  return { status: "applied", runtime: next };
}

/** Deadline evaluation must use trusted server time, never a browser clock. */
export function expireAssessmentAttempt(state: AssessmentAttemptRuntime, trustedNow: string): CommandResult {
  const invalid = baseIssues(state, "system-expire", state.revision, trustedNow);
  if (invalid.length) return { status: "rejected", runtime: copy(state), issues: invalid };
  if (state.status === "expired") {
    return state.expiredAt === trustedNow
      ? { status: "already-applied", runtime: copy(state) }
      : { status: "conflict", runtime: copy(state), issues: [err("expiry-already-recorded", "سُجل انتهاء المحاولة مسبقاً بوقت موثوق مختلف.")] };
  }
  if (state.status !== "in-progress" || !state.expiresAt || Date.parse(trustedNow) < Date.parse(state.expiresAt)) {
    return { status: "rejected", runtime: copy(state), issues: [err("invalid-command", "لا يمكن إنهاء المحاولة قبل موعد انتهائها أو بعد إغلاقها.")] };
  }
  const next = copy(state); next.status = "expired"; next.expiredAt = trustedNow; next.revision += 1;
  return { status: "applied", runtime: next };
}

export type LearnerAttemptView = {
  attemptId: string; status: AssessmentAttemptRuntime["status"]; revision: number;
  startedAt: string; expiresAt: string | null; answers: Record<string, AttemptJsonValue>;
  questions: Array<{ order: number; questionId: string; objectiveId: string; questionVersion: number;
    question: Record<string, unknown> }>;
};
const learnerHiddenQuestionKeys = new Set([
  "scoring", "feedback", "generalfeedback", "specificfeedback", "answer", "answerkey",
  "correctanswer", "correctanswers", "correctchoiceid", "correctoptionid",
  "acceptedanswers", "modelanswer", "solution", "solutions", "rubric",
  "grading", "gradingmetadata", "responseprocessing", "points", "marks", "score", "weight", "iscorrect", "correctness", "correctresponse",
  "hints", "hintassets", "explanation", "answerexplanation", "workedsolution",
]);

function learnerSafeQuestionValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(learnerSafeQuestionValue);
  if (!record(value)) return value;
  const output: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value)) {
    const normalizedKey = key.replace(/[-_\s]/g, "").toLocaleLowerCase();
    if (learnerHiddenQuestionKeys.has(normalizedKey) ||
        /^(?:correct|accepted|model)(?:choice|option|response|answer)/.test(normalizedKey) ||
        /^(?:grading|scoring|answerkey|responseprocessing)/.test(normalizedKey)) continue;
    output[key] = learnerSafeQuestionValue(nested);
  }
  return output;
}

/**
 * Removes answer-bearing and policy-controlled metadata recursively.
 * Defense in depth only: trusted server authorization and disclosure policy remain required.
 */
export function projectLearnerAttemptView(state: AssessmentAttemptRuntime): LearnerAttemptView | null {
  if (inspectAssessmentAttemptRuntime(state).length) return null;
  return {
    attemptId: state.attemptId, status: state.status, revision: state.revision,
    startedAt: state.startedAt, expiresAt: state.expiresAt,
    answers: Object.fromEntries(Object.entries(state.answers).map(([id, answer]) => [id, copy(answer.value)])),
    questions: state.snapshot.items.map((item) => ({
      order: item.order, questionId: item.questionId, objectiveId: item.objectiveId,
      questionVersion: item.questionVersion,
      question: learnerSafeQuestionValue(copy(item.question)) as Record<string, unknown>,
    })),
  };
}
