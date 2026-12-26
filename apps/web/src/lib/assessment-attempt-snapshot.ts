/**
 * Immutable assessment-attempt snapshots.
 *
 * A snapshot pins the exact approved question payload used at attempt start.
 * It must be stored server-side by a trusted transaction before delivery.
 * The digest detects accidental/tampered payload changes; it is NOT a
 * cryptographic signature, authorization check, or substitute for server storage.
 */

export type AssessmentAttemptSnapshotItem = {
  order: number;
  objectiveId: string;
  questionId: string;
  questionVersion: number;
  questionFingerprint: string;
  contentDigest: string;
  question: import("./question-bank").QuestionBankItem;
};

export type AssessmentAttemptSnapshot = {
  schemaVersion: "rander-assessment-attempt/1.0";
  attemptId: string;
  blueprintId: string;
  seed: string;
  createdAt: string;
  context: import("./question-bank").QuestionBankContext;
  requestedCount: number;
  items: AssessmentAttemptSnapshotItem[];
  integrityDigest: string;
};

export type AssessmentAttemptSnapshotIssue = {
  code:
    | "invalid-snapshot"
    | "invalid-timestamp"
    | "invalid-context"
    | "invalid-item"
    | "objective-mismatch"
    | "duplicate-question"
    | "order-mismatch"
    | "question-identity-mismatch"
    | "question-content-mismatch"
    | "snapshot-digest-mismatch";
  message: string;
};

export type AssessmentAttemptSnapshotBuildResult =
  | { ok: true; snapshot: AssessmentAttemptSnapshot }
  | { ok: false; issues: AssessmentAttemptSnapshotIssue[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const isCanonicalUtc = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) return false;
  try { return new Date(value).toISOString() === value; } catch { return false; }
};

function normalizeQuestionText(value: string): string {
  const digits: Record<string, string> = {
    "٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9",
    "۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9",
  };
  return value.normalize("NFKC").replace(/[٠-٩۰-۹]/g, (digit) => digits[digit] ?? digit)
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function questionFingerprint(item: import("./question-bank").QuestionBankItem): string {
  const choices = (item.choices ?? []).map((choice) => normalizeQuestionText(choice.text)).sort();
  const scoring = item.scoring.mode === "exact-choice"
    ? { mode: item.scoring.mode, answer: normalizeQuestionText(item.choices?.find((choice) => choice.id === item.scoring.correctChoiceId)?.text ?? "") }
    : item.scoring.mode === "numeric"
      ? { mode: item.scoring.mode, values: [...item.scoring.acceptedValues].sort((a, b) => a - b), tolerance: item.scoring.tolerance ?? 0, unit: normalizeQuestionText(item.scoring.unit ?? "") }
      : item.scoring.mode === "accepted-text"
        ? { mode: item.scoring.mode, answers: item.scoring.acceptedAnswers.map(normalizeQuestionText).sort() }
        : { mode: item.scoring.mode };
  return JSON.stringify({
    subjectId: item.subjectId, curriculumId: item.curriculumId, textbookEditionId: item.textbookEditionId,
    gradeId: item.gradeId, interaction: item.interaction, stem: normalizeQuestionText(item.stem), choices, scoring,
  });
}

function validatePinnedQuestion(value: unknown): value is import("./question-bank").QuestionBankItem {
  if (!isRecord(value) || value.schemaVersion !== "rander-question/1.0" ||
      !isText(value.id) || !Number.isInteger(value.version) || (value.version as number) < 1 ||
      !["approved"].includes(String(value.lifecycle)) ||
      !["subjectId", "curriculumId", "textbookEditionId", "gradeId", "lessonId", "stem"].every((key) => isText(value[key])) ||
      !["choice", "numeric", "short-text", "essay", "drawing", "matching", "ordering"].includes(String(value.interaction)) ||
      !Array.isArray(value.skillIds) || !value.skillIds.every(isText) ||
      !Array.isArray(value.learningObjectiveIds) || !value.learningObjectiveIds.every(isText) ||
      !Array.isArray(value.sourceRefs) || !value.sourceRefs.every(isText) ||
      !Array.isArray(value.tags) || !value.tags.every(isText) ||
      (value.estimatedTimeSeconds !== undefined &&
        (!Number.isInteger(value.estimatedTimeSeconds) || (value.estimatedTimeSeconds as number) < 1)) ||
      !["introductory", "developing", "proficient", "advanced"].includes(String(value.difficulty)) ||
      !["remember", "understand", "apply", "analyze", "evaluate", "create"].includes(String(value.cognitiveDemand)) ||
      !isRecord(value.scoring)) return false;
  if (value.interaction === "choice") {
    if (!Array.isArray(value.choices) || value.choices.length < 2 ||
        !value.choices.every((choice) => isRecord(choice) && isText(choice.id) && isText(choice.text))) return false;
    const ids = value.choices.map((choice) => (choice as Record<string, unknown>).id as string);
    const texts = value.choices.map((choice) => normalizeQuestionText((choice as Record<string, unknown>).text as string));
    return new Set(ids).size === ids.length && new Set(texts).size === texts.length &&
      value.scoring.mode === "exact-choice" && isText(value.scoring.correctChoiceId) && ids.includes(value.scoring.correctChoiceId);
  }
  if (value.interaction === "numeric") return value.scoring.mode === "numeric" &&
    Array.isArray(value.scoring.acceptedValues) && value.scoring.acceptedValues.length > 0 &&
    value.scoring.acceptedValues.every((number) => typeof number === "number" && Number.isFinite(number)) &&
    (value.scoring.tolerance === undefined || (typeof value.scoring.tolerance === "number" &&
      Number.isFinite(value.scoring.tolerance) && value.scoring.tolerance >= 0));
  if (value.interaction === "short-text") return value.scoring.mode === "accepted-text" &&
    Array.isArray(value.scoring.acceptedAnswers) && value.scoring.acceptedAnswers.length > 0 &&
    value.scoring.acceptedAnswers.every(isText);
  return value.scoring.mode === "manual";
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonicalJson).join(",") + "]";
  if (isRecord(value)) {
    return "{" + Object.keys(value).sort().filter((key) => value[key] !== undefined)
      .map((key) => JSON.stringify(key) + ":" + canonicalJson(value[key])).join(",") + "}";
  }
  throw new TypeError("Snapshot payload must contain only JSON-safe values.");
}

/** Two deterministic 32-bit lanes are a corruption checksum, not cryptography. */
function digest(value: unknown): string {
  const input = canonicalJson(value);
  let left = 2166136261;
  let right = 0x9e3779b9;
  for (let index = 0; index < input.length; index += 1) {
    const code = input.charCodeAt(index);
    left = Math.imul(left ^ code, 16777619) >>> 0;
    right = Math.imul(right ^ (code + index), 0x85ebca6b) >>> 0;
  }
  return left.toString(16).padStart(8, "0") + right.toString(16).padStart(8, "0");
}

function snapshotPayload(snapshot: Omit<AssessmentAttemptSnapshot, "integrityDigest">) {
  return {
    schemaVersion: snapshot.schemaVersion,
    attemptId: snapshot.attemptId,
    blueprintId: snapshot.blueprintId,
    seed: snapshot.seed,
    createdAt: snapshot.createdAt,
    context: snapshot.context,
    requestedCount: snapshot.requestedCount,
    items: snapshot.items,
  };
}

function cloneQuestion(question: import("./question-bank").QuestionBankItem) {
  return JSON.parse(JSON.stringify(question)) as import("./question-bank").QuestionBankItem;
}

/**
 * Converts a complete assembly plan into an immutable, self-contained attempt
 * payload. It deliberately copies question content so later bank edits cannot
 * change an in-progress attempt. Persist this result atomically before serving it.
 */
export function createAssessmentAttemptSnapshot(input: {
  attemptId: string;
  blueprintId: string;
  seed: string;
  createdAt: string;
  context: import("./question-bank").QuestionBankContext;
  requestedCount: number;
  selected: Array<{ question: import("./question-bank").QuestionBankItem; objectiveId: string }>;
}): AssessmentAttemptSnapshotBuildResult {
  const issues: AssessmentAttemptSnapshotIssue[] = [];
  if (!isRecord(input) || !isText(input.attemptId) || !isText(input.blueprintId) ||
      !isText(input.seed) || !isCanonicalUtc(input.createdAt) ||
      !Number.isInteger(input.requestedCount) || input.requestedCount < 1 ||
      !Array.isArray(input.selected) || input.selected.length !== input.requestedCount) {
    return { ok: false, issues: [{ code: "invalid-snapshot", message: "بيانات بدء المحاولة ناقصة أو أن خطة الاختبار غير مكتملة." }] };
  }
  if (!isRecord(input.context) || !["subjectId", "curriculumId", "textbookEditionId", "gradeId"]
      .every((key) => isText(input.context[key]))) {
    issues.push({ code: "invalid-context", message: "سياق المادة والمنهج والطبعة والصف غير مكتمل." });
  }
  const seen = new Set<string>();
  const items: AssessmentAttemptSnapshotItem[] = [];
  input.selected.forEach((entry, index) => {
    if (!isRecord(entry) || !isText(entry.objectiveId) || !validatePinnedQuestion(entry.question) ||
        entry.question.lifecycle !== "approved") {
      issues.push({ code: "invalid-item", message: "تتضمن الخطة سؤالاً غير صالح أو غير معتمد." });
      return;
    }
    const question = cloneQuestion(entry.question);
    if (seen.has(question.id)) {
      issues.push({ code: "duplicate-question", message: "لا يجوز إدراج السؤال نفسه أكثر من مرة في المحاولة." });
      return;
    }
    seen.add(question.id);
    if (isRecord(input.context) && (
        question.subjectId !== input.context.subjectId ||
        question.curriculumId !== input.context.curriculumId ||
        question.textbookEditionId !== input.context.textbookEditionId ||
        question.gradeId !== input.context.gradeId)) {
      issues.push({ code: "question-identity-mismatch", message: "أحد الأسئلة لا ينتمي إلى سياق الاختبار المحدد." });
      return;
    }
    items.push({
      order: index + 1,
      objectiveId: entry.objectiveId,
      questionId: question.id,
      questionVersion: question.version,
      questionFingerprint: questionFingerprint(question),
      contentDigest: digest(question),
      question,
    });
  });
  if (issues.length) return { ok: false, issues };
  const payload = {
    schemaVersion: "rander-assessment-attempt/1.0" as const,
    attemptId: input.attemptId,
    blueprintId: input.blueprintId,
    seed: input.seed,
    createdAt: input.createdAt,
    context: { ...input.context },
    requestedCount: input.requestedCount,
    items,
  };
  return { ok: true, snapshot: { ...payload, integrityDigest: digest(snapshotPayload(payload)) } };
}

/**
 * Validates the stored snapshot without consulting the mutable question bank.
 * This is intentional: a later approved revision must not rewrite an attempt.
 */
export function inspectAssessmentAttemptSnapshot(value: unknown): AssessmentAttemptSnapshotIssue[] {
  if (!isRecord(value)) return [{ code: "invalid-snapshot", message: "بنية نسخة المحاولة غير صالحة." }];
  if (!isCanonicalUtc(value.createdAt)) {
    return [{ code: "invalid-timestamp", message: "تاريخ بدء المحاولة ليس بتوقيت UTC قياسي صالح." }];
  }
  if (value.schemaVersion !== "rander-assessment-attempt/1.0" ||
      !isText(value.attemptId) || !isText(value.blueprintId) || !isText(value.seed) ||
      !Number.isInteger(value.requestedCount) || (value.requestedCount as number) < 1 ||
      !Array.isArray(value.items) || value.items.length !== value.requestedCount ||
      !isText(value.integrityDigest)) {
    return [{ code: "invalid-snapshot", message: "بنية نسخة المحاولة غير صالحة." }];
  }
  const issues: AssessmentAttemptSnapshotIssue[] = [];
  if (!isRecord(value.context) || !["subjectId", "curriculumId", "textbookEditionId", "gradeId"]
      .every((key) => isText(value.context[key]))) {
    issues.push({ code: "invalid-context", message: "سياق نسخة المحاولة غير صالح." });
  }
  const seen = new Set<string>();
  value.items.forEach((entry, index) => {
    if (!isRecord(entry)) {
      issues.push({ code: "invalid-item", message: "أحد عناصر نسخة المحاولة غير صالح." });
      return;
    }
    if (!Number.isInteger(entry.order) || entry.order !== index + 1) {
      issues.push({ code: "order-mismatch", message: "ترتيب الأسئلة داخل نسخة المحاولة غير متسق." });
      return;
    }
    if (!isText(entry.objectiveId) || !isText(entry.questionId) ||
        !Number.isInteger(entry.questionVersion) || !isText(entry.questionFingerprint) ||
        !isText(entry.contentDigest) || !validatePinnedQuestion(entry.question) ||
        entry.question.lifecycle !== "approved") {
      issues.push({ code: "invalid-item", message: "أحد عناصر نسخة المحاولة غير صالح." });
      return;
    }
    if (seen.has(entry.questionId)) issues.push({ code: "duplicate-question", message: "معرّف سؤال مكرر داخل نسخة المحاولة." });
    seen.add(entry.questionId);
    if (entry.question.id !== entry.questionId || entry.question.version !== entry.questionVersion) {
      issues.push({ code: "question-identity-mismatch", message: "معرّف السؤال أو إصداره لا يطابق البيانات المثبتة." });
    }
    if (!entry.question.learningObjectiveIds.includes(entry.objectiveId)) {
      issues.push({ code: "objective-mismatch", message: "الهدف المسند إلى السؤال غير موجود ضمن أهداف السؤال." });
    }
    if (questionFingerprint(entry.question) !== entry.questionFingerprint ||
        digest(entry.question) !== entry.contentDigest) {
      issues.push({ code: "question-content-mismatch", message: "محتوى السؤال تغيّر بعد تثبيت المحاولة." });
    }
    if (isRecord(value.context) &&
        (entry.question.subjectId !== value.context.subjectId ||
         entry.question.curriculumId !== value.context.curriculumId ||
         entry.question.textbookEditionId !== value.context.textbookEditionId ||
         entry.question.gradeId !== value.context.gradeId)) {
      issues.push({ code: "question-identity-mismatch", message: "السؤال لا يطابق سياق نسخة المحاولة." });
    }
  });
  if (issues.length === 0) {
    const { integrityDigest, ...payload } = value as unknown as AssessmentAttemptSnapshot;
    if (digest(snapshotPayload(payload)) !== integrityDigest) {
      issues.push({ code: "snapshot-digest-mismatch", message: "بصمة نسخة المحاولة لا تطابق محتواها." });
    }
  }
  return issues;
}

/** Safe read helper: returns pinned content only when the complete snapshot validates. */
export function getPinnedAssessmentQuestion(
  snapshot: unknown,
  questionId: string,
): import("./question-bank").QuestionBankItem | null {
  if (inspectAssessmentAttemptSnapshot(snapshot).length) return null;
  const item = (snapshot as AssessmentAttemptSnapshot).items.find((entry) => entry.questionId === questionId);
  return item ? cloneQuestion(item.question) : null;
}
