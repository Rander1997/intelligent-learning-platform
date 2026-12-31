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
    "\u0660":"0","\u0661":"1","\u0662":"2","\u0663":"3","\u0664":"4","\u0665":"5","\u0666":"6","\u0667":"7","\u0668":"8","\u0669":"9",
    "\u06F0":"0","\u06F1":"1","\u06F2":"2","\u06F3":"3","\u06F4":"4","\u06F5":"5","\u06F6":"6","\u06F7":"7","\u06F8":"8","\u06F9":"9",
  };
  return value.normalize("NFKC")
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => digits[digit] ?? digit)
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    // Normalize typography, but preserve punctuation that can change meaning.
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[‐‑‒–—−]/g, "-")
    .trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

/** SI unit symbols are case-sensitive; do not use the lower-casing answer-text normalizer. */
function normalizeQuestionUnit(value: string): string {
  return value.normalize("NFKC")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .trim()
    .replace(/\s+/g, " ");
}

export function validateQuestionBankItem(value: unknown): value is QuestionBankItem {
  if (!isRecord(value) || value.schemaVersion !== "rander-question/1.0" ||
      !isText(value.id) || !Number.isInteger(value.version) || (value.version as number) < 1 ||
      !lifecycles.includes(value.lifecycle as QuestionLifecycle) ||
      !isText(value.subjectId) || !isText(value.curriculumId) || !isText(value.textbookEditionId) ||
      !isText(value.gradeId) || !isText(value.lessonId) ||
      !interactions.includes(value.interaction as QuestionInteraction) || !isText(value.stem) ||
      !isRecord(value.scoring) || !Array.isArray(value.skillIds) || value.skillIds.length === 0 || !value.skillIds.every(isText) ||
      !Array.isArray(value.learningObjectiveIds) || value.learningObjectiveIds.length === 0 || !value.learningObjectiveIds.every(isText) ||
      !difficulties.includes(value.difficulty as QuestionDifficulty) ||
      !cognitiveDemands.includes(value.cognitiveDemand as CognitiveDemand) ||
      !Array.isArray(value.sourceRefs) || value.sourceRefs.length === 0 || !value.sourceRefs.every(isText) ||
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
          (typeof scoring.tolerance !== "number" || !Number.isFinite(scoring.tolerance) ||
           scoring.tolerance < 0 || scoring.tolerance > 1_000_000)) ||
        (scoring.unit !== undefined && !isText(scoring.unit))) return false;
  } else if (value.interaction === "short-text") {
    if (scoring.mode !== "accepted-text" || !Array.isArray(scoring.acceptedAnswers) ||
        scoring.acceptedAnswers.length === 0 || !scoring.acceptedAnswers.every(isText) ||
        (scoring.caseSensitive !== undefined && typeof scoring.caseSensitive !== "boolean")) return false;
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
  const scoringValue = item.scoring;
  const scoring = scoringValue.mode === "exact-choice"
    ? { mode: scoringValue.mode, answer: normalizeQuestionText(item.choices?.find((c) => c.id === scoringValue.correctChoiceId)?.text ?? "") }
    : scoringValue.mode === "numeric"
      ? { mode: scoringValue.mode, values: [...scoringValue.acceptedValues].sort((a, b) => a - b), tolerance: scoringValue.tolerance ?? 0, unit: normalizeQuestionUnit(scoringValue.unit ?? "") }
      : scoringValue.mode === "accepted-text"
        ? { mode: scoringValue.mode, answers: scoringValue.acceptedAnswers.map(normalizeQuestionText).sort() }
        : { mode: scoringValue.mode };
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



export type AnswerDisputeCategory =
  | "valid-alternative" | "grading-error" | "wrong-answer-key"
  | "ambiguous-question" | "unclear-feedback";
export type AnswerDisputeStatus = "submitted" | "triaged" | "accepted" | "rejected" | "needs-editorial-review";
export type AnswerDisputeReport = {
  id: string;
  learnerId: string;
  questionId: string;
  questionVersion: number;
  category: AnswerDisputeCategory;
  submittedAnswer: string;
  explanation?: string;
  evidenceRefs: string[];
  createdAt: string;
  status: AnswerDisputeStatus;
};
export type AnswerDisputeCluster = {
  questionId: string;
  questionVersion: number;
  category: AnswerDisputeCategory;
  normalizedAnswer: string;
  reportIds: string[];
  distinctLearnerCount: number;
};

/** Reports are bound to the exact approved question version the learner saw. */
export function validateAnswerDisputeReport(value: unknown, item: QuestionBankItem): value is AnswerDisputeReport {
  if (!isRecord(value) || !isText(value.id) || !isText(value.learnerId) ||
      value.questionId !== item.id || value.questionVersion !== item.version ||
      item.lifecycle !== "approved" ||
      !["valid-alternative", "grading-error", "wrong-answer-key", "ambiguous-question", "unclear-feedback"].includes(String(value.category)) ||
      !isText(value.submittedAnswer) || value.submittedAnswer.length > 4000 ||
      (value.explanation !== undefined && (!isText(value.explanation) || value.explanation.length > 2000)) ||
      !Array.isArray(value.evidenceRefs) || value.evidenceRefs.length > 20 ||
      !value.evidenceRefs.every(isText) || !isText(value.createdAt) ||
      !Number.isFinite(Date.parse(value.createdAt)) ||
      !["submitted", "triaged", "accepted", "rejected", "needs-editorial-review"].includes(String(value.status))) return false;
  return true;
}

/**
 * Clusters equivalent reports for editorial triage. Counts distinct learners,
 * not raw submissions; clusters are signals only and never alter answer keys.
 */
export function clusterAnswerDisputeReports(
  reports: unknown[],
  item: QuestionBankItem,
): AnswerDisputeCluster[] {
  const clusters = new Map<string, AnswerDisputeCluster & { learners: Set<string> }>();
  for (const candidate of reports) {
    if (!validateAnswerDisputeReport(candidate, item)) continue;
    const normalizedAnswer = normalizeQuestionText(candidate.submittedAnswer);
    const key = JSON.stringify([candidate.questionId, candidate.questionVersion, candidate.category, normalizedAnswer]);
    let cluster = clusters.get(key);
    if (!cluster) {
      cluster = {
        questionId: candidate.questionId, questionVersion: candidate.questionVersion,
        category: candidate.category, normalizedAnswer, reportIds: [],
        distinctLearnerCount: 0, learners: new Set<string>(),
      };
      clusters.set(key, cluster);
    }
    if (!cluster.reportIds.includes(candidate.id)) cluster.reportIds.push(candidate.id);
    cluster.learners.add(candidate.learnerId);
    cluster.distinctLearnerCount = cluster.learners.size;
  }
  return [...clusters.values()]
    .map(({ learners: _learners, ...cluster }) => cluster)
    .sort((a, b) => b.distinctLearnerCount - a.distinctLearnerCount || a.questionId.localeCompare(b.questionId));
}

/** Editorial decisions cannot directly mutate an approved scoring key. */
export function canResolveAnswerDispute(
  report: AnswerDisputeReport,
  decision: "accepted" | "rejected" | "needs-editorial-review",
): boolean {
  if (report.status !== "submitted" && report.status !== "triaged" && report.status !== "needs-editorial-review") return false;
  return ["accepted", "rejected", "needs-editorial-review"].includes(decision);
}

export type AssessmentBlueprint = {
  id: string;
  title: string;
  context: QuestionBankContext;
  questionCount: number;
  /** Exact number of items to assess each learning objective. Must sum to questionCount. */
  objectiveTargets: Record<string, number>;
  /** Optional exact difficulty distribution. When supplied, totals must equal questionCount. */
  difficultyTargets?: Partial<Record<QuestionDifficulty, number>>;
  allowedInteractions?: QuestionInteraction[];
  excludedQuestionIds?: string[];
  seed: string;
};

export type AssessmentAssemblyResult = {
  validBlueprint: boolean;
  complete: boolean;
  selected: Array<{ question: QuestionBankItem; objectiveId: string }>;
  requestedCount: number;
  selectedCount: number;
  missingCount: number;
  rejected: {
    unapprovedOrInvalid: number;
    contextMismatch: number;
    excluded: number;
    interactionMismatch: number;
    duplicateContent: number;
  };
  shortages: Array<{ objectiveId: string; requested: number; selected: number }>;
  message: string;
};

function stableHash(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Builds an assessment with exact objective and (optionally) difficulty quotas.
 * Uses a capacitated bipartite flow network so a greedy early choice cannot
 * consume the only item capable of satisfying a later objective/difficulty slot.
 * This is a planner only; it never persists, publishes or starts an assessment.
 */
export function assembleAssessmentFromBlueprint(
  bankItems: QuestionBankItem[],
  blueprint: AssessmentBlueprint,
): AssessmentAssemblyResult {
  const empty = (message: string, validBlueprint = false): AssessmentAssemblyResult => ({
    validBlueprint, complete: false, selected: [], requestedCount: blueprint.questionCount,
    selectedCount: 0, missingCount: blueprint.questionCount,
    rejected: { unapprovedOrInvalid: 0, contextMismatch: 0, excluded: 0, interactionMismatch: 0, duplicateContent: 0 },
    shortages: Object.entries(blueprint.objectiveTargets ?? {}).map(([objectiveId, requested]) => ({ objectiveId, requested, selected: 0 })),
    message,
  });
  if (!blueprint || !Number.isInteger(blueprint.questionCount) || blueprint.questionCount < 1 ||
      blueprint.questionCount > 200 || !isText(blueprint.id) || !isText(blueprint.seed) ||
      !isRecord(blueprint.context) || !isText(blueprint.context.subjectId) ||
      !isText(blueprint.context.curriculumId) || !isText(blueprint.context.textbookEditionId) ||
      !isText(blueprint.context.gradeId) || !Array.isArray(blueprint.allowedInteractions ?? []) ||
      (blueprint.difficultyTargets !== undefined && !isRecord(blueprint.difficultyTargets)) ||
      (blueprint.excludedQuestionIds !== undefined && (!Array.isArray(blueprint.excludedQuestionIds) || !blueprint.excludedQuestionIds.every(isText))) ||
      !isRecord(blueprint.objectiveTargets) || !Object.keys(blueprint.objectiveTargets).length) {
    return empty("مواصفات الاختبار غير مكتملة أو تتجاوز الحد المسموح.");
  }
  const objectives = Object.entries(blueprint.objectiveTargets);
  if (objectives.some(([id, count]) => !isText(id) || !Number.isInteger(count) || count < 0) ||
      objectives.reduce((sum, [, count]) => sum + count, 0) !== blueprint.questionCount) {
    return empty("مجموع حصص الأهداف التعليمية يجب أن يساوي عدد أسئلة الاختبار.");
  }
  const difficultyEntries = Object.entries(blueprint.difficultyTargets ?? {}).filter(([, count]) => count !== undefined) as Array<[QuestionDifficulty, number]>;
  if (difficultyEntries.some(([difficulty, count]) => !difficulties.includes(difficulty) || !Number.isInteger(count) || count < 0) ||
      (difficultyEntries.length > 0 && difficultyEntries.reduce((sum, [, count]) => sum + count, 0) !== blueprint.questionCount)) {
    return empty("مجموع حصص الصعوبة يجب أن يساوي عدد أسئلة الاختبار.");
  }
  if ((blueprint.allowedInteractions ?? []).some((type) => !interactions.includes(type))) {
    return empty("تحتوي مواصفات الاختبار على نوع سؤال غير مدعوم.");
  }

  const excluded = new Set(blueprint.excludedQuestionIds ?? []);
  const rejected = { unapprovedOrInvalid: 0, contextMismatch: 0, excluded: 0, interactionMismatch: 0, duplicateContent: 0 };
  const candidates: QuestionBankItem[] = [];
  const fingerprints = new Set<string>();
  for (const item of bankItems) {
    if (item.lifecycle !== "approved" || !validateQuestionBankItem(item)) { rejected.unapprovedOrInvalid += 1; continue; }
    if (item.subjectId !== blueprint.context.subjectId || item.curriculumId !== blueprint.context.curriculumId ||
        item.textbookEditionId !== blueprint.context.textbookEditionId || item.gradeId !== blueprint.context.gradeId) {
      rejected.contextMismatch += 1; continue;
    }
    if (excluded.has(item.id)) { rejected.excluded += 1; continue; }
    if (blueprint.allowedInteractions?.length && !blueprint.allowedInteractions.includes(item.interaction)) {
      rejected.interactionMismatch += 1; continue;
    }
    const fingerprint = questionFingerprint(item);
    if (fingerprints.has(fingerprint)) { rejected.duplicateContent += 1; continue; }
    fingerprints.add(fingerprint);
    candidates.push(item);
  }
  candidates.sort((a, b) =>
    stableHash(blueprint.seed + ":" + a.id) - stableHash(blueprint.seed + ":" + b.id) || a.id.localeCompare(b.id));

  const objectiveIds = objectives.map(([id]) => id);
  const difficultyIds = difficultyEntries.length ? difficultyEntries.map(([id]) => id) : ["any"];
  const source = 0;
  const objectiveStart = 1;
  const itemInStart = objectiveStart + objectiveIds.length;
  const itemOutStart = itemInStart + candidates.length;
  const difficultyStart = itemOutStart + candidates.length;
  const sink = difficultyStart + difficultyIds.length;
  type Edge = { to: number; rev: number; cap: number; original: number };
  const graph: Edge[][] = Array.from({ length: sink + 1 }, () => []);
  const addEdge = (from: number, to: number, cap: number): Edge => {
    const forward: Edge = { to, rev: graph[to].length, cap, original: cap };
    const reverse: Edge = { to: from, rev: graph[from].length, cap: 0, original: 0 };
    graph[from].push(forward); graph[to].push(reverse);
    return forward;
  };
  const objectiveEdges: Array<{ objectiveId: string; itemIndex: number; edge: Edge }> = [];
  const difficultyEdges: Array<{ itemIndex: number; difficultyId: string; edge: Edge }> = [];
  objectives.forEach(([objectiveId, count], index) => addEdge(source, objectiveStart + index, count));
  candidates.forEach((item, index) => {
    addEdge(itemInStart + index, itemOutStart + index, 1);
    for (const objectiveId of objectiveIds) {
      if (item.learningObjectiveIds.includes(objectiveId)) {
        const objectiveIndex = objectiveIds.indexOf(objectiveId);
        objectiveEdges.push({ objectiveId, itemIndex: index, edge: addEdge(objectiveStart + objectiveIndex, itemInStart + index, 1) });
      }
    }
    for (const difficultyId of difficultyIds) {
      if (difficultyId === "any" || item.difficulty === difficultyId) {
        difficultyEdges.push({ itemIndex: index, difficultyId, edge: addEdge(itemOutStart + index, difficultyStart + difficultyIds.indexOf(difficultyId), 1) });
      }
    }
  });
  difficultyIds.forEach((difficultyId, index) => {
    const quota = difficultyId === "any" ? blueprint.questionCount :
      (blueprint.difficultyTargets?.[difficultyId as QuestionDifficulty] ?? 0);
    addEdge(difficultyStart + index, sink, quota);
  });

  let flow = 0;
  while (true) {
    const parentNode = Array(graph.length).fill(-1) as number[];
    const parentEdge = Array(graph.length).fill(-1) as number[];
    const queue = [source]; parentNode[source] = source;
    for (let cursor = 0; cursor < queue.length && parentNode[sink] === -1; cursor += 1) {
      const node = queue[cursor];
      graph[node].forEach((edge, edgeIndex) => {
        if (edge.cap > 0 && parentNode[edge.to] === -1) {
          parentNode[edge.to] = node; parentEdge[edge.to] = edgeIndex; queue.push(edge.to);
        }
      });
    }
    if (parentNode[sink] === -1) break;
    let node = sink;
    while (node !== source) {
      const previous = parentNode[node], edge = graph[previous][parentEdge[node]];
      edge.cap -= 1; graph[node][edge.rev].cap += 1; node = previous;
    }
    flow += 1;
  }

  const objectiveByItem = new Map<number, string>();
  objectiveEdges.forEach(({ objectiveId, itemIndex, edge }) => { if (edge.original - edge.cap === 1) objectiveByItem.set(itemIndex, objectiveId); });
  const selectedDifficulty = new Set<number>();
  difficultyEdges.forEach(({ itemIndex, edge }) => { if (edge.original - edge.cap === 1) selectedDifficulty.add(itemIndex); });
  const selected = [...objectiveByItem.entries()]
    .filter(([itemIndex]) => selectedDifficulty.has(itemIndex))
    .map(([itemIndex, objectiveId]) => ({ question: candidates[itemIndex], objectiveId }));
  const selectedByObjective = new Map<string, number>();
  selected.forEach(({ objectiveId }) => selectedByObjective.set(objectiveId, (selectedByObjective.get(objectiveId) ?? 0) + 1));
  const shortages = objectives.map(([objectiveId, requested]) => ({
    objectiveId, requested, selected: selectedByObjective.get(objectiveId) ?? 0,
  })).filter((entry) => entry.selected < entry.requested);
  const complete = flow === blueprint.questionCount;
  return {
    validBlueprint: true, complete, selected, requestedCount: blueprint.questionCount,
    selectedCount: selected.length, missingCount: blueprint.questionCount - selected.length,
    rejected, shortages,
    message: complete ? "اكتمل الاختبار مع احترام حصص الأهداف والصعوبة وسياق المنهج."
      : "لا توجد أسئلة معتمدة كافية لتحقيق جميع شروط الاختبار؛ لم تُخفّف أي حصة تلقائياً.",
  };
}

export type ItemResponseObservation = {
  learnerId: string;
  isCorrect: boolean;
  totalScore: number;
};

export type QuestionItemAnalysis = {
  responseCount: number;
  correctCount: number;
  difficultyIndex: number | null;
  discriminationIndex: number | null;
  pointBiserial: number | null;
  /** 95% Wilson interval for the observed proportion correct. */
  difficultyConfidenceInterval: { lower: number; upper: number } | null;
  warnings: Array<"small-sample" | "too-easy" | "too-hard" | "negative-discrimination" | "weak-discrimination" | "no-score-variance" | "duplicate-learner">;
};

/**
 * Classical item analysis. Results are diagnostic signals, not automatic
 * approval/rejection; low sample sizes and multidimensional tests need human review.
 */
export function analyzeQuestionResponses(observations: ItemResponseObservation[]): QuestionItemAnalysis {
  const warnings: QuestionItemAnalysis["warnings"] = [];
  const seen = new Set<string>();
  const rows: ItemResponseObservation[] = [];
  let duplicateLearner = false;
  for (const row of observations) {
    if (!isText(row.learnerId) || typeof row.isCorrect !== "boolean" ||
        typeof row.totalScore !== "number" || !Number.isFinite(row.totalScore)) continue;
    if (seen.has(row.learnerId)) { duplicateLearner = true; continue; }
    seen.add(row.learnerId); rows.push(row);
  }
  if (duplicateLearner) warnings.push("duplicate-learner");
  const n = rows.length;
  if (n < 30) warnings.push("small-sample");
  const correctCount = rows.filter((row) => row.isCorrect).length;
  const difficultyIndex = n ? correctCount / n : null;
  // Wilson score interval avoids misleading normal-approximation bounds near 0 or 1.
  const difficultyConfidenceInterval = n ? (() => {
    const z = 1.96;
    const p = correctCount / n;
    const denominator = 1 + (z * z) / n;
    const center = (p + (z * z) / (2 * n)) / denominator;
    const margin = (z * Math.sqrt((p * (1 - p) / n) + (z * z) / (4 * n * n))) / denominator;
    return { lower: Math.max(0, center - margin), upper: Math.min(1, center + margin) };
  })() : null;
  if (difficultyIndex !== null && difficultyIndex >= 0.9) warnings.push("too-easy");
  if (difficultyIndex !== null && difficultyIndex <= 0.2) warnings.push("too-hard");
  const ordered = [...rows].sort((a, b) => a.totalScore - b.totalScore || a.learnerId.localeCompare(b.learnerId));
  const groupSize = Math.floor(n * 0.27);
  const meanCorrect = (group: ItemResponseObservation[]) => group.length
    ? group.filter((row) => row.isCorrect).length / group.length : null;
  const lower = groupSize ? meanCorrect(ordered.slice(0, groupSize)) : null;
  const upper = groupSize ? meanCorrect(ordered.slice(n - groupSize)) : null;
  const discriminationIndex = lower === null || upper === null ? null : upper - lower;
  if (discriminationIndex !== null && discriminationIndex < 0) warnings.push("negative-discrimination");
  else if (n >= 30 && discriminationIndex !== null && discriminationIndex < 0.1) warnings.push("weak-discrimination");

  const meanScore = n ? rows.reduce((sum, row) => sum + row.totalScore, 0) / n : 0;
  const meanBinary = n ? correctCount / n : 0;
  const covariance = n ? rows.reduce((sum, row) =>
    sum + ((row.isCorrect ? 1 : 0) - meanBinary) * (row.totalScore - meanScore), 0) / n : 0;
  const varianceBinary = meanBinary * (1 - meanBinary);
  const varianceScore = n ? rows.reduce((sum, row) => sum + (row.totalScore - meanScore) ** 2, 0) / n : 0;
  const pointBiserial = varianceBinary > 0 && varianceScore > 0
    ? covariance / Math.sqrt(varianceBinary * varianceScore) : null;
  if (n > 0 && pointBiserial === null) warnings.push("no-score-variance");
  return { responseCount: n, correctCount, difficultyIndex, difficultyConfidenceInterval, discriminationIndex, pointBiserial, warnings };
}


export type QuestionBankCoverageScope = QuestionBankContext & { lessonId: string };
export type QuestionBankCoverageReport = {
  approvedQuestionCount: number;
  excludedQuestionCount: number;
  coveredObjectiveIds: string[];
  uncoveredObjectiveIds: string[];
  duplicateGroups: Array<{ fingerprint: string; questionIds: string[] }>;
};

/**
 * Audits approved item coverage against objectives explicitly supplied by the
 * curriculum structure. It never invents objectives, changes lifecycle, or
 * treats a missing item as permission to generate content outside the source.
 */
export function analyzeQuestionBankCoverage(
  items: unknown[],
  expectedObjectiveIds: string[],
  scope: QuestionBankCoverageScope,
): QuestionBankCoverageReport {
  const expected = [...new Set(expectedObjectiveIds.filter(isText))].sort();
  const eligible: QuestionBankItem[] = [];
  let excludedQuestionCount = 0;
  for (const candidate of items) {
    if (!validateQuestionBankItem(candidate) || candidate.lifecycle !== "approved" ||
        candidate.subjectId !== scope.subjectId ||
        candidate.curriculumId !== scope.curriculumId ||
        candidate.textbookEditionId !== scope.textbookEditionId ||
        candidate.gradeId !== scope.gradeId ||
        candidate.lessonId !== scope.lessonId) {
      excludedQuestionCount += 1;
      continue;
    }
    eligible.push(candidate);
  }

  const covered = new Set<string>();
  const byFingerprint = new Map<string, string[]>();
  for (const item of eligible) {
    for (const objectiveId of item.learningObjectiveIds) {
      if (expected.includes(objectiveId)) covered.add(objectiveId);
    }
    const fingerprint = questionFingerprint(item);
    const ids = byFingerprint.get(fingerprint) ?? [];
    if (!ids.includes(item.id)) ids.push(item.id);
    byFingerprint.set(fingerprint, ids);
  }
  const duplicateGroups = [...byFingerprint.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([fingerprint, questionIds]) => ({ fingerprint, questionIds: [...questionIds].sort() }))
    .sort((a, b) => a.questionIds[0].localeCompare(b.questionIds[0]));

  const coveredObjectiveIds = expected.filter((id) => covered.has(id));
  return {
    approvedQuestionCount: eligible.length,
    excludedQuestionCount,
    coveredObjectiveIds,
    uncoveredObjectiveIds: expected.filter((id) => !covered.has(id)),
    duplicateGroups,
  };
}


export type ChoiceQuestionDesignWarningCode =
  | "option-count-outside-guidance"
  | "option-length-outlier"
  | "all-or-none-option"
  | "negative-stem"
  | "absolute-option-wording";
export type ChoiceQuestionDesignWarning = {
  code: ChoiceQuestionDesignWarningCode;
  message: string;
};

/**
 * Advisory review for multiple-choice construction. These checks identify
 * common writing risks; they do not establish factual correctness, distractor
 * plausibility, bias, or source grounding and must never auto-reject an item.
 */
export function inspectChoiceQuestionDesign(value: unknown): ChoiceQuestionDesignWarning[] {
  if (!validateQuestionBankItem(value) || value.interaction !== "choice" || !value.choices) return [];
  const warnings: ChoiceQuestionDesignWarning[] = [];
  const options = value.choices.map((choice) => choice.text.trim());
  if (options.length < 3 || options.length > 5) {
    warnings.push({ code: "option-count-outside-guidance", message: "عدد البدائل خارج النطاق الإرشادي المعتاد؛ راجع الحاجة إلى كل بديل وجودته." });
  }
  if (options.length >= 3) {
    const lengths = options.map((option) => [...option].length).sort((a, b) => a - b);
    const median = lengths[Math.floor(lengths.length / 2)];
    if (median > 0 && lengths[lengths.length - 1] > median * 2.5) {
      warnings.push({ code: "option-length-outlier", message: "يوجد تفاوت كبير في أطوال البدائل؛ تحقق من عدم كشف الإجابة بطولها." });
    }
  }
  if (options.some((option) => /\\b(all of the above|none of the above)\\b|جميع ما سبق|كل ما سبق|لا شيء مما سبق/i.test(option))) {
    warnings.push({ code: "all-or-none-option", message: "تجنب بدائل «جميع ما سبق» أو «لا شيء مما سبق» لأنها قد تضعف جودة الاستدلال." });
  }
  if (/\\b(not|except|least|false)\\b|\\bwhich is incorrect\\b|ما عدا|ليس صحيحاً|غير صحيح|الأقل احتمالاً/i.test(value.stem)) {
    warnings.push({ code: "negative-stem", message: "صياغة السؤال تتضمن نفياً أو استثناءً؛ اجعل المطلوب واضحاً وابرز أداة النفي للطالب." });
  }
  if (options.some((option) => /\\b(always|never|all|none)\\b|دائماً|أبداً|كلها|جميعها/i.test(option))) {
    warnings.push({ code: "absolute-option-wording", message: "راجع الألفاظ المطلقة في البدائل؛ قد تجعل البديل سهلاً للاستبعاد أو غير دقيق." });
  }
  return warnings;
}


export type ChoiceResponseObservation = {
  learnerId: string;
  questionId: string;
  questionVersion: number;
  selectedChoiceId: string;
  totalScore: number;
};
export type ChoiceDistractorWarningCode =
  | "small-sample"
  | "duplicate-learner"
  | "unused-distractor"
  | "distractor-attracts-high-performers";
export type ChoiceDistractorAnalysis = {
  questionId: string;
  questionVersion: number;
  responseCount: number;
  excludedResponseCount: number;
  duplicateLearnerCount: number;
  choices: Array<{
    choiceId: string;
    isCorrect: boolean;
    selectionCount: number;
    selectionRate: number | null;
    lowerGroupSelections: number;
    upperGroupSelections: number;
    lowerGroupRate: number | null;
    upperGroupRate: number | null;
  }>;
  warnings: Array<{
    code: ChoiceDistractorWarningCode;
    choiceId?: string;
    message: string;
  }>;
};

/**
 * Analyzes option selection for one exact approved question version.
 * It deduplicates learners, ignores malformed/cross-version/unknown-option
 * observations, and emits review signals only; it never changes scoring.
 */
export function analyzeChoiceDistractors(
  item: unknown,
  observations: unknown[],
): ChoiceDistractorAnalysis {
  const question: QuestionBankItem | null = validateQuestionBankItem(item) &&
    item.lifecycle === "approved" && item.interaction === "choice" && item.choices !== undefined
    ? item : null;
  const choices = question?.choices ?? [];
  const choiceIds = new Set(choices.map((choice) => choice.id));
  const seen = new Set<string>();
  const rows: ChoiceResponseObservation[] = [];
  let duplicateLearnerCount = 0;
  let excludedResponseCount = 0;

  for (const candidate of observations) {
    if (!isRecord(candidate) || !question ||
        candidate.questionId !== question.id || candidate.questionVersion !== question.version ||
        !isText(candidate.learnerId) || !isText(candidate.selectedChoiceId) ||
        !choiceIds.has(candidate.selectedChoiceId) ||
        typeof candidate.totalScore !== "number" || !Number.isFinite(candidate.totalScore)) {
      excludedResponseCount += 1;
      continue;
    }
    if (seen.has(candidate.learnerId)) {
      duplicateLearnerCount += 1;
      continue;
    }
    seen.add(candidate.learnerId);
    rows.push(candidate as unknown as ChoiceResponseObservation);
  }

  const ordered = [...rows].sort((a, b) =>
    a.totalScore - b.totalScore || a.learnerId.localeCompare(b.learnerId));
  const groupSize = Math.floor(rows.length * 0.27);
  const lower = ordered.slice(0, groupSize);
  const upper = groupSize ? ordered.slice(rows.length - groupSize) : [];
  const correctChoiceId = question?.scoring.mode === "exact-choice"
    ? question.scoring.correctChoiceId : "";
  const warnings: ChoiceDistractorAnalysis["warnings"] = [];
  if (rows.length < 30) warnings.push({ code: "small-sample", message: "العينة صغيرة؛ اعرض الأرقام كمؤشرات أولية لا كحكم إحصائي." });
  if (duplicateLearnerCount) warnings.push({ code: "duplicate-learner", message: "استُبعدت محاولات مكررة للمتعلم نفسه حتى لا يتضخم وزنها." });

  const analyzedChoices = choices.map((choice) => {
    const selectionCount = rows.filter((row) => row.selectedChoiceId === choice.id).length;
    const lowerGroupSelections = lower.filter((row) => row.selectedChoiceId === choice.id).length;
    const upperGroupSelections = upper.filter((row) => row.selectedChoiceId === choice.id).length;
    const lowerGroupRate = lower.length ? lowerGroupSelections / lower.length : null;
    const upperGroupRate = upper.length ? upperGroupSelections / upper.length : null;
    if (choice.id !== correctChoiceId && rows.length >= 30 && selectionCount === 0) {
      warnings.push({ code: "unused-distractor", choiceId: choice.id, message: "لم يختر أي متعلم هذا المشتت في العينة؛ قد يكون واضح الاستبعاد أو غير جذاب." });
    }
    if (choice.id !== correctChoiceId && rows.length >= 30 &&
        upperGroupSelections >= 3 && lowerGroupRate !== null && upperGroupRate !== null &&
        upperGroupRate - lowerGroupRate >= 0.15) {
      warnings.push({ code: "distractor-attracts-high-performers", choiceId: choice.id, message: "جذب هذا المشتت أصحاب الدرجات الأعلى أكثر من المجموعة الأدنى؛ راجع احتمال الالتباس أو وجود إجابة بديلة قابلة للدفاع." });
    }
    return {
      choiceId: choice.id, isCorrect: choice.id === correctChoiceId,
      selectionCount, selectionRate: rows.length ? selectionCount / rows.length : null,
      lowerGroupSelections, upperGroupSelections, lowerGroupRate, upperGroupRate,
    };
  });

  return {
    questionId: question?.id ?? "", questionVersion: question?.version ?? 0,
    responseCount: rows.length, excludedResponseCount, duplicateLearnerCount,
    choices: analyzedChoices, warnings,
  };
}
