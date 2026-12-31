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
  objectiveTargets: Record<string, number>;
  difficultyTargets?: Partial<Record<"introductory" | "developing" | "proficient" | "advanced", number>>;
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
    "\u0660":"0","\u0661":"1","\u0662":"2","\u0663":"3","\u0664":"4","\u0665":"5","\u0666":"6","\u0667":"7","\u0668":"8","\u0669":"9",
    "\u06F0":"0","\u06F1":"1","\u06F2":"2","\u06F3":"3","\u06F4":"4","\u06F5":"5","\u06F6":"6","\u06F7":"7","\u06F8":"8","\u06F9":"9",
  };
  return value.normalize("NFKC").replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => digits[digit] ?? digit)
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function questionFingerprint(item: import("./question-bank").QuestionBankItem): string {
  const choices = (item.choices ?? []).map((choice) => normalizeQuestionText(choice.text)).sort();
  const scoringValue = item.scoring;
  const scoring = scoringValue.mode === "exact-choice"
    ? { mode: scoringValue.mode, answer: normalizeQuestionText(item.choices?.find((choice) => choice.id === scoringValue.correctChoiceId)?.text ?? "") }
    : scoringValue.mode === "numeric"
      ? { mode: scoringValue.mode, values: [...scoringValue.acceptedValues].sort((a, b) => a - b), tolerance: scoringValue.tolerance ?? 0, unit: normalizeQuestionText(scoringValue.unit ?? "") }
      : scoringValue.mode === "accepted-text"
        ? { mode: scoringValue.mode, answers: scoringValue.acceptedAnswers.map(normalizeQuestionText).sort() }
        : { mode: scoringValue.mode };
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
    objectiveTargets: snapshot.objectiveTargets,
    ...(snapshot.difficultyTargets ? { difficultyTargets: snapshot.difficultyTargets } : {}),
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
  objectiveTargets: Record<string, number>;
  difficultyTargets?: Partial<Record<"introductory" | "developing" | "proficient" | "advanced", number>>;
  selected: Array<{ question: import("./question-bank").QuestionBankItem; objectiveId: string }>;
}): AssessmentAttemptSnapshotBuildResult {
  const issues: AssessmentAttemptSnapshotIssue[] = [];
  if (!isRecord(input) || !isText(input.attemptId) || !isText(input.blueprintId) ||
      !isText(input.seed) || !isCanonicalUtc(input.createdAt) ||
      !Number.isInteger(input.requestedCount) || input.requestedCount < 1 || input.requestedCount > 200 ||
      !isRecord(input.objectiveTargets) || !Object.keys(input.objectiveTargets).length ||
      Object.keys(input.objectiveTargets).some((key) => !isText(key)) ||
      Object.values(input.objectiveTargets).some((count) => !Number.isInteger(count) || (count as number) < 0) ||
      Object.values(input.objectiveTargets).reduce<number>((sum, count) => sum + (count as number), 0) !== input.requestedCount ||
      (input.difficultyTargets !== undefined && (!isRecord(input.difficultyTargets) ||
        Object.entries(input.difficultyTargets).some(([key, count]) =>
          !["introductory", "developing", "proficient", "advanced"].includes(key) ||
          !Number.isInteger(count) || (count as number) < 0) ||
        Object.values(input.difficultyTargets).reduce<number>((sum, count) => sum + (count as number), 0) !== input.requestedCount)) ||
      !Array.isArray(input.selected) || input.selected.length !== input.requestedCount) {
    return { ok: false, issues: [{ code: "invalid-snapshot", message: "بيانات بدء المحاولة ناقصة أو أن خطة الاختبار غير مكتملة." }] };
  }
  const context = input.context;
  const contextKeys = ["subjectId", "curriculumId", "textbookEditionId", "gradeId"] as const;
  if (!isRecord(context) || !contextKeys.every((key) => isText(context[key]))) {
    issues.push({ code: "invalid-context", message: "سياق المادة والمنهج والطبعة والصف غير مكتمل." });
  }
  const seen = new Set<string>();
  const objectiveCounts = new Map<string, number>();
  const difficultyCounts = new Map<string, number>();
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
    if (!(Object.prototype.hasOwnProperty.call(input.objectiveTargets, entry.objectiveId)) || !question.learningObjectiveIds.includes(entry.objectiveId)) {
      issues.push({ code: "objective-mismatch", message: "الهدف المسند إلى السؤال غير موجود ضمن مخطط السؤال والاختبار." });
      return;
    }
    if (isRecord(input.context) && (
        question.subjectId !== input.context.subjectId ||
        question.curriculumId !== input.context.curriculumId ||
        question.textbookEditionId !== input.context.textbookEditionId ||
        question.gradeId !== input.context.gradeId)) {
      issues.push({ code: "question-identity-mismatch", message: "أحد الأسئلة لا ينتمي إلى سياق الاختبار المحدد." });
      return;
    }
    objectiveCounts.set(entry.objectiveId, (objectiveCounts.get(entry.objectiveId) ?? 0) + 1);
    difficultyCounts.set(question.difficulty, (difficultyCounts.get(question.difficulty) ?? 0) + 1);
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
  for (const [objectiveId, requested] of Object.entries(input.objectiveTargets)) {
    if ((objectiveCounts.get(objectiveId) ?? 0) !== requested) {
      issues.push({ code: "objective-mismatch", message: "توزيع الأسئلة لا يطابق حصص الأهداف المحددة للاختبار." });
    }
  }
  if (input.difficultyTargets) {
    for (const [difficulty, requested] of Object.entries(input.difficultyTargets)) {
      if ((difficultyCounts.get(difficulty) ?? 0) !== requested) {
        issues.push({ code: "invalid-item", message: "توزيع صعوبة الأسئلة لا يطابق المخطط المحدد." });
      }
    }
  }
  if (issues.length) return { ok: false, issues };
  const payload = {
    schemaVersion: "rander-assessment-attempt/1.0" as const,
    attemptId: input.attemptId,
    blueprintId: input.blueprintId,
    seed: input.seed,
    createdAt: input.createdAt,
    context: { ...input.context },
    requestedCount: input.requestedCount,
    objectiveTargets: { ...input.objectiveTargets },
    ...(input.difficultyTargets ? { difficultyTargets: { ...input.difficultyTargets } } : {}),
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
      !isRecord(value.objectiveTargets) || !Object.keys(value.objectiveTargets).length ||
      Object.keys(value.objectiveTargets).some((key) => !isText(key)) ||
      Object.values(value.objectiveTargets).some((count) => !Number.isInteger(count) || (count as number) < 0) ||
      Object.values(value.objectiveTargets).reduce<number>((sum, count) => sum + (count as number), 0) !== value.requestedCount ||
      (value.difficultyTargets !== undefined && (!isRecord(value.difficultyTargets) ||
        Object.entries(value.difficultyTargets).some(([key, count]) =>
          !["introductory", "developing", "proficient", "advanced"].includes(key) ||
          !Number.isInteger(count) || (count as number) < 0) ||
        Object.values(value.difficultyTargets).reduce<number>((sum, count) => sum + (count as number), 0) !== value.requestedCount)) ||
      !Array.isArray(value.items) || value.items.length !== value.requestedCount ||
      !isText(value.integrityDigest)) {
    return [{ code: "invalid-snapshot", message: "بنية نسخة المحاولة غير صالحة." }];
  }
  const issues: AssessmentAttemptSnapshotIssue[] = [];
  const context = value.context;
  const contextKeys = ["subjectId", "curriculumId", "textbookEditionId", "gradeId"] as const;
  if (!isRecord(context) || !contextKeys.every((key) => isText(context[key]))) {
    issues.push({ code: "invalid-context", message: "سياق نسخة المحاولة غير صالح." });
  }
  const seen = new Set<string>();
  const objectiveCounts = new Map<string, number>();
  const difficultyCounts = new Map<string, number>();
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
    if (!(Object.prototype.hasOwnProperty.call(value.objectiveTargets, entry.objectiveId)) || !entry.question.learningObjectiveIds.includes(entry.objectiveId)) {
      issues.push({ code: "objective-mismatch", message: "الهدف المسند إلى السؤال غير موجود ضمن أهداف السؤال." });
    }
    objectiveCounts.set(entry.objectiveId, (objectiveCounts.get(entry.objectiveId) ?? 0) + 1);
    difficultyCounts.set(entry.question.difficulty, (difficultyCounts.get(entry.question.difficulty) ?? 0) + 1);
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
  for (const [objectiveId, requested] of Object.entries(value.objectiveTargets)) {
    if ((objectiveCounts.get(objectiveId) ?? 0) !== requested) {
      issues.push({ code: "objective-mismatch", message: "حصص الأهداف لا تطابق عناصر نسخة المحاولة." });
    }
  }
  if (value.difficultyTargets) {
    for (const [difficulty, requested] of Object.entries(value.difficultyTargets)) {
      if ((difficultyCounts.get(difficulty) ?? 0) !== requested) {
        issues.push({ code: "invalid-item", message: "حصص الصعوبة لا تطابق عناصر نسخة المحاولة." });
      }
    }
  }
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
