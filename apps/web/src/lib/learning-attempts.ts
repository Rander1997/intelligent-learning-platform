/**
 * Subject-neutral, append-only learning attempt contracts and progress rules.
 *
 * This module does not grade raw answers or infer misconceptions. A subject
 * verifier must produce the assessment evidence; this module validates it,
 * records the attempt and derives conservative progress from independent work.
 */
export type AttemptVerdict = "correct" | "partially-correct" | "incorrect" | "needs-review";
export type AttemptResponseKind = "text" | "choice" | "numeric" | "drawing" | "oral" | "custom";
export type AttemptCriterionOutcome = "met" | "partially-met" | "not-met" | "not-assessed";

export type AttemptCriterionEvidence = {
  criterionId: string;
  outcome: AttemptCriterionOutcome;
  expected: string;
  observed: string;
  sourceRefs?: string[];
};

export type LearningAttempt = {
  schemaVersion: "learning-attempt/1.0";
  attemptId: string;
  learnerId: string;
  curriculumId?: string;
  textbookEditionId?: string;
  lessonId: string;
  exerciseId: string;
  subjectId: string;
  skillIds: string[];
  /** Exact lesson block IDs attached by the trusted assessment pipeline. */
  sourceBlockIds?: string[];
  /** Authored activity type; never inferred from learner response. */
  learningMode?: "retrieval" | "practice" | "transfer";
  response: { kind: AttemptResponseKind; value: string; artifactRef?: string };
  assistance: { hintLevel: 0 | 1 | 2 | 3; usedWorkedExample: boolean; revealedAnswer: boolean };
  assessment: {
    verdict: AttemptVerdict;
    score: number;
    confidence: number;
    reviewRequired: boolean;
    criteria: AttemptCriterionEvidence[];
  };
  submittedAt: string;
  sessionId: string;
};

export type SkillProgressStatus = "not-started" | "practicing" | "provisional" | "mastered" | "needs-review";
export type SkillProgress = {
  skillId: string;
  status: SkillProgressStatus;
  totalAttempts: number;
  independentAttempts: number;
  independentCorrect: number;
  assistedCorrect: number;
  incorrect: number;
  pendingReview: number;
  distinctIndependentStudyDays: number;
  latestAttemptAt?: string;
  masteryEvidence: {
    requiredIndependentCorrect: number;
    observedIndependentCorrect: number;
    requiredStudyDays: number;
    observedStudyDays: number;
    lastThreeIndependentAttemptsCorrect: boolean;
  };
};
export type MasteryPolicy = {
  minIndependentCorrect: number;
  minDistinctStudyDays: number;
  recentIndependentWindow: number;
};

export const DEFAULT_MASTERY_POLICY: Readonly<MasteryPolicy> = Object.freeze({
  minIndependentCorrect: 3,
  minDistinctStudyDays: 2,
  recentIndependentWindow: 3,
});

const verdicts: AttemptVerdict[] = ["correct", "partially-correct", "incorrect", "needs-review"];
const responseKinds: AttemptResponseKind[] = ["text", "choice", "numeric", "drawing", "oral", "custom"];
const outcomes: AttemptCriterionOutcome[] = ["met", "partially-met", "not-met", "not-assessed"];
const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const isIsoDate = (value: unknown): value is string =>
  isText(value) && Number.isFinite(Date.parse(value));

export function validateLearningAttempt(value: unknown): value is LearningAttempt {
  if (!isRecord(value) || value.schemaVersion !== "learning-attempt/1.0" ||
      !isText(value.attemptId) || !isText(value.learnerId) ||
      (value.curriculumId !== undefined && !isText(value.curriculumId)) ||
      (value.textbookEditionId !== undefined && !isText(value.textbookEditionId)) ||
      !isText(value.lessonId) || !isText(value.exerciseId) || !isText(value.subjectId) ||
      !Array.isArray(value.skillIds) || value.skillIds.length === 0 ||
      !value.skillIds.every(isText) || new Set(value.skillIds).size !== value.skillIds.length ||
      (value.sourceBlockIds !== undefined && (!Array.isArray(value.sourceBlockIds) || value.sourceBlockIds.length === 0 ||
        !value.sourceBlockIds.every(isText) || new Set(value.sourceBlockIds).size !== value.sourceBlockIds.length)) ||
      (value.learningMode !== undefined && !["retrieval", "practice", "transfer"].includes(value.learningMode as string)) ||
      !isRecord(value.response) || !responseKinds.includes(value.response.kind as AttemptResponseKind) ||
      typeof value.response.value !== "string" || value.response.value.length > 20000 ||
      (value.response.artifactRef !== undefined && !isText(value.response.artifactRef)) ||
      !isRecord(value.assistance) || ![0, 1, 2, 3].includes(value.assistance.hintLevel as number) ||
      typeof value.assistance.usedWorkedExample !== "boolean" ||
      typeof value.assistance.revealedAnswer !== "boolean" ||
      !isRecord(value.assessment) || !verdicts.includes(value.assessment.verdict as AttemptVerdict) ||
      typeof value.assessment.score !== "number" || !Number.isFinite(value.assessment.score) ||
      value.assessment.score < 0 || value.assessment.score > 1 ||
      typeof value.assessment.confidence !== "number" || !Number.isFinite(value.assessment.confidence) ||
      value.assessment.confidence < 0 || value.assessment.confidence > 1 ||
      typeof value.assessment.reviewRequired !== "boolean" ||
      !Array.isArray(value.assessment.criteria) || value.assessment.criteria.length === 0 ||
      !isIsoDate(value.submittedAt) || !isText(value.sessionId)) return false;

  const criteria = value.assessment.criteria;
  if (!criteria.every((criterion) => isRecord(criterion) && isText(criterion.criterionId) &&
      outcomes.includes(criterion.outcome as AttemptCriterionOutcome) &&
      isText(criterion.expected) && isText(criterion.observed) &&
      (criterion.sourceRefs === undefined ||
        (Array.isArray(criterion.sourceRefs) && criterion.sourceRefs.every(isText))))) return false;
  if (new Set(criteria.map((criterion) => (criterion as AttemptCriterionEvidence).criterionId)).size !== criteria.length) return false;

  const allMet = criteria.every((criterion) => criterion.outcome === "met");
  const hasNotMet = criteria.some((criterion) => criterion.outcome === "not-met");
  const hasPartial = criteria.some((criterion) => criterion.outcome === "partially-met");
  const hasUnassessed = criteria.some((criterion) => criterion.outcome === "not-assessed");
  if (value.assessment.verdict === "correct" && (!allMet || hasUnassessed)) return false;
  if (value.assessment.verdict === "incorrect" && !hasNotMet) return false;
  if (value.assessment.verdict === "partially-correct" && !(hasPartial || (hasNotMet && criteria.some((criterion) => criterion.outcome === "met")))) return false;
  if (value.assessment.verdict === "needs-review" && !value.assessment.reviewRequired) return false;
  if ((value.assessment.confidence < 0.85 || hasUnassessed) && !value.assessment.reviewRequired) return false;
  return true;
}

/** Hints, examples and answer reveals never count as independent mastery evidence. */
export function isIndependentAttempt(attempt: LearningAttempt): boolean {
  return attempt.assessment.verdict !== "needs-review" &&
    !attempt.assessment.reviewRequired &&
    attempt.assistance.hintLevel === 0 &&
    !attempt.assistance.usedWorkedExample &&
    !attempt.assistance.revealedAnswer;
}

/**
 * Derives a conservative, explainable skill state.
 * Defaults are provisional product policy, not validated psychometric cut scores.
 */
export type LearningAttemptScope = {
  learnerId?: string;
  subjectId?: string;
  curriculumId?: string;
  textbookEditionId?: string;
};

/**
 * Optional scope prevents identical skill IDs from different learners,
 * subjects, curricula, or textbook editions from contaminating each other.
 * If a scope property is supplied with value undefined, it explicitly selects
 * attempts where that field is absent (rather than all editions/curricula).
 */
export function deriveSkillProgress(
  attempts: LearningAttempt[],
  skillId: string,
  policy: MasteryPolicy = DEFAULT_MASTERY_POLICY,
  scope: LearningAttemptScope = {},
): SkillProgress {
  if (!isText(skillId) || !Number.isInteger(policy.minIndependentCorrect) ||
      policy.minIndependentCorrect < 1 || !Number.isInteger(policy.minDistinctStudyDays) ||
      policy.minDistinctStudyDays < 1 || !Number.isInteger(policy.recentIndependentWindow) ||
      policy.recentIndependentWindow < 1) {
    throw new Error("معايير قياس الإتقان أو معرّف المهارة غير صالح.");
  }

  const relevant = attempts.filter((attempt) => validateLearningAttempt(attempt) &&
    attempt.skillIds.includes(skillId) &&
    (!Object.prototype.hasOwnProperty.call(scope, "learnerId") || attempt.learnerId === scope.learnerId) &&
    (!Object.prototype.hasOwnProperty.call(scope, "subjectId") || attempt.subjectId === scope.subjectId) &&
    (!Object.prototype.hasOwnProperty.call(scope, "curriculumId") || attempt.curriculumId === scope.curriculumId) &&
    (!Object.prototype.hasOwnProperty.call(scope, "textbookEditionId") || attempt.textbookEditionId === scope.textbookEditionId)
  ).sort((a, b) =>
      Date.parse(a.submittedAt) - Date.parse(b.submittedAt));
  const independent = relevant.filter(isIndependentAttempt);
  const independentCorrect = independent.filter((attempt) => attempt.assessment.verdict === "correct");
  const assistedCorrect = relevant.filter((attempt) => !isIndependentAttempt(attempt) &&
    attempt.assessment.verdict === "correct");
  const incorrect = relevant.filter((attempt) => attempt.assessment.verdict === "incorrect");
  const pendingReview = relevant.filter((attempt) => attempt.assessment.reviewRequired ||
    attempt.assessment.verdict === "needs-review");
  const studyDays = new Set(independentCorrect.map((attempt) => attempt.submittedAt.slice(0, 10)));
  const recentIndependent = independent.slice(-policy.recentIndependentWindow);
  const recentAllCorrect = recentIndependent.length === policy.recentIndependentWindow &&
    recentIndependent.every((attempt) => attempt.assessment.verdict === "correct");
  const latestAttempt = relevant[relevant.length - 1];
  const meetsThreshold = independentCorrect.length >= policy.minIndependentCorrect &&
    studyDays.size >= policy.minDistinctStudyDays && recentAllCorrect;

  let status: SkillProgressStatus = "not-started";
  if (relevant.length > 0) status = "practicing";
  if (pendingReview.length > 0 && pendingReview[pendingReview.length - 1] === latestAttempt) status = "needs-review";
  else if (independentCorrect.length > 0) status = "provisional";
  if (meetsThreshold && status !== "needs-review") status = "mastered";

  return {
    skillId, status, totalAttempts: relevant.length,
    independentAttempts: independent.length,
    independentCorrect: independentCorrect.length,
    assistedCorrect: assistedCorrect.length,
    incorrect: incorrect.length, pendingReview: pendingReview.length,
    distinctIndependentStudyDays: studyDays.size,
    ...(latestAttempt ? { latestAttemptAt: latestAttempt.submittedAt } : {}),
    masteryEvidence: {
      requiredIndependentCorrect: policy.minIndependentCorrect,
      observedIndependentCorrect: independentCorrect.length,
      requiredStudyDays: policy.minDistinctStudyDays,
      observedStudyDays: studyDays.size,
      lastThreeIndependentAttemptsCorrect: recentAllCorrect,
    },
  };
}

/** A transparent review schedule; incorrect work is revisited sooner. */
export function getNextReviewAt(attempt: LearningAttempt, consecutiveIndependentCorrect: number): string {
  if (!validateLearningAttempt(attempt) || !Number.isInteger(consecutiveIndependentCorrect) ||
      consecutiveIndependentCorrect < 0) throw new Error("لا يمكن جدولة مراجعة لمحاولة غير صالحة.");
  const intervalsInDays = [1, 3, 7, 14, 30];
  const days = attempt.assessment.verdict === "incorrect" || attempt.assessment.reviewRequired
    ? 1
    : !isIndependentAttempt(attempt)
      ? 1
      : intervalsInDays[Math.min(Math.max(consecutiveIndependentCorrect - 1, 0), intervalsInDays.length - 1)];
  return new Date(Date.parse(attempt.submittedAt) + days * 86400000).toISOString();
}
