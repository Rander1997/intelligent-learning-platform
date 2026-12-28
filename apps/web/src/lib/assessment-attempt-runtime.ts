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
  if (!record(value) || (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) ||
      value.schemaVersion !== "rander-assessment-attempt/1.0" || !text(value.attemptId) ||
      !utc(value.createdAt) || !Number.isSafeInteger(value.requestedCount) ||
      (value.requestedCount as number) < 1 || (value.requestedCount as number) > 1000 ||
      !text(value.integrityDigest) || !Array.isArray(value.items) ||
      value.items.length !== value.requestedCount || Reflect.ownKeys(value.items).length !== value.items.length + 1) return false;
  const seen = new Set<string>();
  for (let index = 0; index < value.items.length; index += 1) {
    const descriptor = Object.getOwnPropertyDescriptor(value.items, String(index));
    if (!descriptor?.enumerable || !("value" in descriptor)) return false;
    const item = descriptor.value;
    if (!record(item) || (Object.getPrototypeOf(item) !== Object.prototype && Object.getPrototypeOf(item) !== null) ||
        item.order !== index + 1 || !text(item.questionId) || seen.has(item.questionId) ||
        !Number.isSafeInteger(item.questionVersion) || (item.questionVersion as number) < 1 ||
        !text(item.objectiveId) || !record(item.question) ||
        (Object.getPrototypeOf(item.question) !== Object.prototype && Object.getPrototypeOf(item.question) !== null) ||
        item.question.id !== item.questionId || item.question.version !== item.questionVersion ||
        !("scoring" in item.question)) return false;
    seen.add(item.questionId);
  }
  return true;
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
  if (Array.isArray(v)) {
    if (v.length > 1000 || Reflect.ownKeys(v).length !== v.length + 1) return false;
    for (let i = 0; i < v.length; i += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(v, String(i));
      if (!descriptor || !descriptor.enumerable || !("value" in descriptor) || !jsonValue(descriptor.value, depth + 1)) return false;
    }
    return true;
  }
  if (!record(v) || (Object.getPrototypeOf(v) !== Object.prototype && Object.getPrototypeOf(v) !== null)) return false;
  const keys = Reflect.ownKeys(v);
  if (keys.length > 1000 || keys.length !== Object.keys(v).length) return false;
  for (const key of keys) {
    if (typeof key !== "string" || key.length > 200) return false;
    const descriptor = Object.getOwnPropertyDescriptor(v, key);
    if (!descriptor?.enumerable || !("value" in descriptor) || !jsonValue(descriptor.value, depth + 1)) return false;
  }
  return true;
}
function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "null";
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  const r = v as Record<string, unknown>;
  return "{" + Object.keys(r).sort().map((k) => JSON.stringify(k) + ":" + canonical(r[k])).join(",") + "}";
}
function sha256(value: string): string {
  const encoded = encodeURIComponent(value);
  const byteValues: number[] = [];
  for (let i = 0; i < encoded.length; i += 1) {
    if (encoded[i] === "%") {
      byteValues.push(Number.parseInt(encoded.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      byteValues.push(encoded.charCodeAt(i));
    }
  }
  const bytes = new Uint8Array(byteValues);
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const message = new Uint8Array(paddedLength);
  message.set(bytes);
  message[bytes.length] = 0x80;
  const bitLength = bytes.length * 8;
  const view = new DataView(message.buffer);
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x1_0000_0000), false);
  view.setUint32(paddedLength - 4, bitLength >>> 0, false);

  const constants = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
  ];
  const hash = new Uint32Array([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const words = new Uint32Array(64);
  const rotate = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < message.length; offset += 64) {
    for (let i = 0; i < 16; i += 1) words[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i += 1) {
      const x = words[i - 15], y = words[i - 2];
      const s0 = rotate(x, 7) ^ rotate(x, 18) ^ (x >>> 3);
      const s1 = rotate(y, 17) ^ rotate(y, 19) ^ (y >>> 10);
      words[i] = (words[i - 16] + s0 + words[i - 7] + s1) >>> 0;
    }
    let [a,b,c,d,e,f,g,h] = Array.from(hash);
    for (let i = 0; i < 64; i += 1) {
      const s1 = rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25);
      const choice = (e & f) ^ (~e & g);
      const t1 = (h + s1 + choice + constants[i] + words[i]) >>> 0;
      const s0 = rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (s0 + majority) >>> 0;
      h=g; g=f; f=e; e=(d+t1)>>>0; d=c; c=b; b=a; a=(t1+t2)>>>0;
    }
    hash[0]=(hash[0]+a)>>>0; hash[1]=(hash[1]+b)>>>0;
    hash[2]=(hash[2]+c)>>>0; hash[3]=(hash[3]+d)>>>0;
    hash[4]=(hash[4]+e)>>>0; hash[5]=(hash[5]+f)>>>0;
    hash[6]=(hash[6]+g)>>>0; hash[7]=(hash[7]+h)>>>0;
  }
  return Array.from(hash, (part) => part.toString(16).padStart(8, "0")).join("");
}
function digest(v: unknown): string {
  return sha256("rander-assessment-runtime/v2\0" + canonical(v));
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
