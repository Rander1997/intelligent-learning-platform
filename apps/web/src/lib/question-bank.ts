/**
 * Subject-neutral, versioned question-bank contract.
 *
 * This is a pure domain layer: it does not grant permissions or persist records.
 * Official-bank authorization must be enforced by the trusted server boundary.
 */
export type QuestionInteraction =
  | "choice" | "numeric" | "short-text" | "essay" | "drawing" | "matching" | "ordering";
export type QuestionLifecycle = "draft" | "needs-review" | "approved" | "retired";
export type QuestionDifficulty = "introductory" | "developing" | "proficient" | "advanced";
export type CognitiveDemand = "remember" | "understand" | "apply" | "analyze" | "evaluate" | "create";

export type QuestionChoice = { id: string; text: string; feedback?: string };
export type QuestionScoring =
  | { mode: "exact-choice"; correctChoiceId: string }
  | { mode: "numeric"; acceptedValues: number[]; tolerance?: number; unit?: string }
  | { mode: "accepted-text"; acceptedAnswers: string[]; caseSensitive?: boolean }
  | { mode: "manual" };

export type QuestionBankItem = {
  schemaVersion: "rander-question/1.0";
  id: string;
  version: number;
  lifecycle: QuestionLifecycle;
  subjectId: string;
  curriculumId: string;
  textbookEditionId: string;
  gradeId: string;
  lessonId: string;
  interaction: QuestionInteraction;
  stem: string;
  choices?: QuestionChoice[];
  scoring: QuestionScoring;
  skillIds: string[];
  learningObjectiveIds: string[];
  difficulty: QuestionDifficulty;
  cognitiveDemand: CognitiveDemand;
  sourceRefs: string[];
  tags: string[];
  estimatedTimeSeconds?: number;
};

export type QuestionBankIssue = {
  code:
    | "invalid-shape" | "missing-source" | "invalid-choice-set" | "unknown-answer-choice"
    | "invalid-scoring-mode" | "missing-skill" | "missing-objective"
    | "invalid-difficulty" | "invalid-time" | "duplicate-item-id";
  message: string;
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v && typeof v === "object" && !Array.isArray(v));
const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const interactions: QuestionInteraction[] = ["choice", "numeric", "short-text", "essay", "drawing", "matching", "ordering"];
const lifecycles: QuestionLifecycle[] = ["draft", "needs-review", "approved", "retired"];
const difficulties: QuestionDifficulty[] = ["introductory", "developing", "proficient", "advanced"];
const cognitiveDemands: CognitiveDemand[] = ["remember", "understand", "apply", "analyze", "evaluate", "create"];

export function normalizeQuestionText(value: string): string {
  const digits: Record<string, string> = {
    "٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9",
    "۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9",
  };
  return value.normalize("NFKC")
    .replace(/[٠-٩۰-۹]/g, (digit) => digits[digit] ?? digit)
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

export function validateQuestionBankItem(value: unknown): value is QuestionBankItem {
  if (!isRecord(value) || value.schemaVersion !== "rander-question/1.0" ||
      !isText(value.id) || !Number.isInteger(value.version) || (value.version as number) < 1 ||
      !lifecycles.includes(value.lifecycle as QuestionLifecycle) ||
      !isText(value.subjectId) || !isText(value.curriculumId) || !isText(value.textbookEditionId) ||
      !isText(value.gradeId) || !isText(value.lessonId) ||
      !interactions.includes(value.interaction as QuestionInteraction) || !isText(value.stem) ||
      !isRecord(value.scoring) || !Array.isArray(value.skillIds) || !value.skillIds.every(isText) ||
      !Array.isArray(value.learningObjectiveIds) || !value.learningObjectiveIds.every(isText) ||
      !difficulties.includes(value.difficulty as QuestionDifficulty) ||
      !cognitiveDemands.includes(value.cognitiveDemand as CognitiveDemand) ||
      !Array.isArray(value.sourceRefs) || !value.sourceRefs.every(isText) ||
      !Array.isArray(value.tags) || !value.tags.every(isText) ||
      (value.estimatedTimeSeconds !== undefined &&
        (!Number.isInteger(value.estimatedTimeSeconds) || (value.estimatedTimeSeconds as number) < 1))) return false;

  const scoring = value.scoring;
  if (value.interaction === "choice") {
    if (!Array.isArray(value.choices) || value.choices.length < 2 ||
        !value.choices.every((choice) => isRecord(choice) && isText(choice.id) && isText(choice.text))) return false;
    const ids = value.choices.map((choice) => (choice as Record<string, unknown>).id as string);
    const texts = value.choices.map((choice) => normalizeQuestionText((choice as Record<string, unknown>).text as string));
    if (new Set(ids).size !== ids.length || new Set(texts).size !== texts.length ||
        scoring.mode !== "exact-choice" || !isText(scoring.correctChoiceId) ||
        !ids.includes(scoring.correctChoiceId)) return false;
  } else if (value.interaction === "numeric") {
    if (scoring.mode !== "numeric" || !Array.isArray(scoring.acceptedValues) ||
        scoring.acceptedValues.length === 0 ||
        !scoring.acceptedValues.every((n) => typeof n === "number" && Number.isFinite(n)) ||
        (scoring.tolerance !== undefined &&
          (typeof scoring.tolerance !== "number" || !Number.isFinite(scoring.tolerance) || scoring.tolerance < 0))) return false;
  } else if (value.interaction === "short-text") {
    if (scoring.mode !== "accepted-text" || !Array.isArray(scoring.acceptedAnswers) ||
        scoring.acceptedAnswers.length === 0 || !scoring.acceptedAnswers.every(isText)) return false;
  } else if (scoring.mode !== "manual") return false;

  return true;
}

export function inspectQuestionBankItem(value: unknown): QuestionBankIssue[] {
  if (!validateQuestionBankItem(value)) {
    const issues: QuestionBankIssue[] = [];
    if (!isRecord(value)) return [{ code: "invalid-shape", message: "بنية السؤال غير صالحة." }];
    if (!Array.isArray(value.sourceRefs) || value.sourceRefs.length === 0) issues.push({ code: "missing-source", message: "يجب ربط السؤال بمصدر دراسي محدد." });
    if (!Array.isArray(value.skillIds) || value.skillIds.length === 0) issues.push({ code: "missing-skill", message: "يجب تحديد المهارة التي يقيسها السؤال." });
    if (!Array.isArray(value.learningObjectiveIds) || value.learningObjectiveIds.length === 0) issues.push({ code: "missing-objective", message: "يجب ربط السؤال بهدف تعليمي." });
    if (value.interaction === "choice" && Array.isArray(value.choices)) {
      const ids = value.choices.filter(isRecord).map((choice) => choice.id);
      if (new Set(ids).size !== ids.length || value.choices.length < 2) issues.push({ code: "invalid-choice-set", message: "بدائل السؤال غير صالحة أو مكررة." });
      if (isRecord(value.scoring) && value.scoring.mode === "exact-choice" && !ids.includes(value.scoring.correctChoiceId)) issues.push({ code: "unknown-answer-choice", message: "مفتاح الإجابة لا يشير إلى بديل موجود." });
    }
    if (value.estimatedTimeSeconds !== undefined &&
        (!Number.isInteger(value.estimatedTimeSeconds) || (value.estimatedTimeSeconds as number) < 1)) issues.push({ code: "invalid-time", message: "الوقت المتوقع يجب أن يكون عدداً صحيحاً موجباً." });
    if (issues.length === 0) issues.push({ code: "invalid-shape", message: "بيانات السؤال أو طريقة تصحيحه غير متوافقة." });
    return issues;
  }
  return [];
}

/** Fingerprint is scoped to subject, curriculum, grade and textbook edition. */
export function questionFingerprint(item: QuestionBankItem): string {
  const choices = (item.choices ?? []).map((choice) => normalizeQuestionText(choice.text)).sort();
  const scoring = item.scoring.mode === "exact-choice"
    ? { mode: item.scoring.mode, answer: normalizeQuestionText(item.choices?.find((c) => c.id === item.scoring.correctChoiceId)?.text ?? "") }
    : item.scoring.mode === "numeric"
      ? { mode: item.scoring.mode, values: [...item.scoring.acceptedValues].sort((a, b) => a - b), tolerance: item.scoring.tolerance ?? 0, unit: normalizeQuestionText(item.scoring.unit ?? "") }
      : item.scoring.mode === "accepted-text"
        ? { mode: item.scoring.mode, answers: item.scoring.acceptedAnswers.map(normalizeQuestionText).sort() }
        : { mode: item.scoring.mode };
  return JSON.stringify({
    subjectId: item.subjectId, curriculumId: item.curriculumId, textbookEditionId: item.textbookEditionId,
    gradeId: item.gradeId, interaction: item.interaction, stem: normalizeQuestionText(item.stem),
    choices, scoring,
  });
}

export type QuestionBankContext = Pick<QuestionBankItem,
  "subjectId" | "curriculumId" | "textbookEditionId" | "gradeId">;

export type QuestionTransferPlan = {
  selectedCount: number;
  transferable: QuestionBankItem[];
  duplicateIds: string[];
  missingIds: string[];
  blockedUnapprovedIds: string[];
  contextMismatchIds: string[];
};

/**
 * Plans bulk copy without mutating either bank. The destination context is
 * explicit even when its bank is empty. Only approved items aligned to that
 * exact subject/curriculum/edition/grade may be copied.
 */
export function planQuestionBankTransfer(
  sourceItems: QuestionBankItem[],
  targetItems: QuestionBankItem[],
  selectedIds: string[],
  targetContext: QuestionBankContext,
): QuestionTransferPlan {
  const sourceById = new Map(sourceItems.map((item) => [item.id, item]));
  const targetFingerprints = new Set(targetItems.filter(validateQuestionBankItem).map(questionFingerprint));
  const seen = new Set<string>();
  const transferable: QuestionBankItem[] = [];
  const duplicateIds: string[] = [];
  const missingIds: string[] = [];
  const blockedUnapprovedIds: string[] = [];
  const contextMismatchIds: string[] = [];

  for (const id of selectedIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const item = sourceById.get(id);
    if (!item) { missingIds.push(id); continue; }
    if (item.lifecycle !== "approved" || !validateQuestionBankItem(item)) {
      blockedUnapprovedIds.push(id);
      continue;
    }
    if (item.subjectId !== targetContext.subjectId ||
        item.curriculumId !== targetContext.curriculumId ||
        item.textbookEditionId !== targetContext.textbookEditionId ||
        item.gradeId !== targetContext.gradeId) {
      contextMismatchIds.push(id);
      continue;
    }
    const fingerprint = questionFingerprint(item);
    if (targetFingerprints.has(fingerprint)) duplicateIds.push(id);
    else { transferable.push(item); targetFingerprints.add(fingerprint); }
  }
  return { selectedCount: seen.size, transferable, duplicateIds, missingIds, blockedUnapprovedIds, contextMismatchIds };
}

export function inspectQuestionBankIds(items: Array<{ id: string }>): QuestionBankIssue[] {
  const seen = new Set<string>();
  const issues: QuestionBankIssue[] = [];
  for (const item of items) {
    if (!isText(item.id) || seen.has(item.id)) {
      issues.push({ code: "duplicate-item-id", message: "توجد معرّفات أسئلة فارغة أو مكررة داخل البنك." });
    }
    seen.add(item.id);
  }
  return issues;
}


export type QuestionRevisionIssue = {
  code: "id-changed" | "version-not-incremented" | "revision-already-approved" | "revision-invalid";
  message: string;
};

/**
 * Approved content is immutable. A correction must create the next version
 * under the same stable ID and return it to review, never silently rewrite
 * the approved record already used in assessments.
 */
export function inspectQuestionRevision(
  previous: QuestionBankItem,
  next: unknown,
): QuestionRevisionIssue[] {
  if (!validateQuestionBankItem(next)) {
    return [{ code: "revision-invalid", message: "الإصدار الجديد لا يجتاز التحقق من بنية السؤال ومصدره وتصحيحه." }];
  }
  const issues: QuestionRevisionIssue[] = [];
  if (next.id !== previous.id) {
    issues.push({ code: "id-changed", message: "يجب الحفاظ على المعرّف الثابت للسؤال عند إنشاء إصدار جديد." });
  }
  if (next.version !== previous.version + 1) {
    issues.push({ code: "version-not-incremented", message: "يجب أن يزيد رقم الإصدار بمقدار واحد فقط." });
  }
  if (previous.lifecycle === "approved" && next.lifecycle !== "needs-review") {
    issues.push({ code: "revision-already-approved", message: "تعديل سؤال معتمد ينشئ إصداراً جديداً يحتاج مراجعة؛ لا يعتمد تلقائياً." });
  }
  return issues;
}

/** Editorial workflow; caller must separately enforce owner authorization. */
export function canTransitionQuestionLifecycle(
  from: QuestionLifecycle,
  to: QuestionLifecycle,
): boolean {
  const allowed: Record<QuestionLifecycle, QuestionLifecycle[]> = {
    draft: ["needs-review"],
    "needs-review": ["draft", "approved"],
    approved: ["retired"],
    retired: [],
  };
  return allowed[from].includes(to);
}
