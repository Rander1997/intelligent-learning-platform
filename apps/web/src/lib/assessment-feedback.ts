/**
 * Evidence-first assessment feedback contract.
 *
 * This module does not grade answers. It validates a grader's structured
 * feedback before it can be treated as a final assessment decision.
 */
export type CriterionOutcome = "met" | "partially-met" | "not-met" | "not-assessed";
export type AssessmentVerdict = "correct" | "partially-correct" | "incorrect" | "needs-review";
export type AssessmentMode = "answer-only" | "worked-solution" | "explanation";
export type EvidenceType = "final-answer" | "reasoning-step" | "concept" | "method" | "units" | "communication" | "other";

export type AssessmentCriterionEvidence = {
  criterionId: string;
  expectedEvidence: string;
  observedEvidence?: string;
  outcome: CriterionOutcome;
  sourceRefs?: string[];
  evidenceType?: EvidenceType;
};

export type AssessmentFeedback = {
  schemaVersion: "assessment-feedback/1.0";
  attemptId: string;
  verdict: AssessmentVerdict;
  /** worked-solution requires explicit final-answer AND reasoning-step criteria. */
  assessmentMode?: AssessmentMode;
  /** Model-reported score in the normalized 0..1 range; not a calibrated probability. */
  confidence: number;
  summary: string;
  nextStep: string;
  criteria: AssessmentCriterionEvidence[];
  reviewRequired: boolean;
};

export type AssessmentFeedbackIssue = {
  code:
    | "invalid-shape"
    | "missing-criteria"
    | "duplicate-criterion"
    | "missing-observed-evidence"
    | "missing-source-reference"
    | "verdict-evidence-conflict"
    | "unassessed-criterion"
    | "low-confidence-review"
    | "review-flag-required"
    | "missing-reasoning-criteria"
    | "missing-final-answer-criteria"
    | "correct-answer-flawed-reasoning";
  message: string;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const outcomes: CriterionOutcome[] = ["met", "partially-met", "not-met", "not-assessed"];
const verdicts: AssessmentVerdict[] = ["correct", "partially-correct", "incorrect", "needs-review"];
const assessmentModes: AssessmentMode[] = ["answer-only", "worked-solution", "explanation"];
const evidenceTypes: EvidenceType[] = ["final-answer", "reasoning-step", "concept", "method", "units", "communication", "other"];

export function validateAssessmentFeedback(value: unknown): value is AssessmentFeedback {
  if (!isRecord(value) || value.schemaVersion !== "assessment-feedback/1.0" ||
      !isText(value.attemptId) || !verdicts.includes(value.verdict as AssessmentVerdict) ||
      (value.assessmentMode !== undefined && !assessmentModes.includes(value.assessmentMode as AssessmentMode)) ||
      typeof value.confidence !== "number" || !Number.isFinite(value.confidence) ||
      value.confidence < 0 || value.confidence > 1 ||
      !isText(value.summary) || !isText(value.nextStep) ||
      typeof value.reviewRequired !== "boolean" ||
      !Array.isArray(value.criteria) || value.criteria.length === 0 || value.criteria.length > 100 ||
      value.attemptId.length > 200 || value.summary.length > 10_000 || value.nextStep.length > 10_000) return false;

  return value.criteria.every((criterion) =>
    isRecord(criterion) && isText(criterion.criterionId) && criterion.criterionId.length <= 200 &&
    isText(criterion.expectedEvidence) && criterion.expectedEvidence.length <= 10_000 &&
    (criterion.observedEvidence === undefined || (typeof criterion.observedEvidence === "string" && criterion.observedEvidence.length <= 10_000)) &&
    outcomes.includes(criterion.outcome as CriterionOutcome) &&
    (criterion.sourceRefs === undefined ||
      (Array.isArray(criterion.sourceRefs) && criterion.sourceRefs.length <= 20 && criterion.sourceRefs.every((ref) => isText(ref) && ref.length <= 500))) &&
    (criterion.evidenceType === undefined || evidenceTypes.includes(criterion.evidenceType as EvidenceType)),
  );
}

/** Detects internally inconsistent or overconfident grading before finalization. */
export function inspectAssessmentFeedback(value: unknown): AssessmentFeedbackIssue[] {
  if (!validateAssessmentFeedback(value)) {
    return [{ code: "invalid-shape", message: "بيانات تقييم الإجابة غير مكتملة أو غير صالحة." }];
  }

  const issues: AssessmentFeedbackIssue[] = [];
  const ids = value.criteria.map((criterion) => criterion.criterionId.trim());
  if (new Set(ids).size !== ids.length) {
    issues.push({ code: "duplicate-criterion", message: "يوجد معيار تقييم مكرر؛ يجب تقييم كل معيار مرة واحدة." });
  }

  const unassessed = value.criteria.some((criterion) => criterion.outcome === "not-assessed");
  const missingSourceReference = value.criteria.some((criterion) => !criterion.sourceRefs?.length);
  if (missingSourceReference) {
    issues.push({ code: "missing-source-reference", message: "لا يجوز اعتماد تقييم منهجي دون ربط كل معيار بفقرة أو صفحة من المصدر المعتمد." });
  }
  const missingObserved = value.criteria.some((criterion) =>
    criterion.outcome !== "not-assessed" && !isText(criterion.observedEvidence),
  );
  if (missingObserved) {
    issues.push({ code: "missing-observed-evidence", message: "لا يجوز إصدار حكم دون تسجيل دليل من إجابة الطالب." });
  }
  if (unassessed) {
    issues.push({ code: "unassessed-criterion", message: "بعض معايير الإجابة لم تُفحص؛ يلزم استكمال التقييم أو مراجعته." });
  }

  const reasoningCriteria = value.criteria.filter((criterion) => criterion.evidenceType === "reasoning-step");
  const finalAnswerCriteria = value.criteria.filter((criterion) => criterion.evidenceType === "final-answer");
  if (value.assessmentMode === "worked-solution" && reasoningCriteria.length === 0) {
    issues.push({ code: "missing-reasoning-criteria", message: "المسألة تتطلب خطوات حل؛ يجب تقييم الاستدلال والخطوات، لا النتيجة النهائية فقط." });
  }
  if (value.assessmentMode === "worked-solution" && finalAnswerCriteria.length === 0) {
    issues.push({ code: "missing-final-answer-criteria", message: "يجب تسجيل معيار مستقل للتحقق من النتيجة النهائية." });
  }
  const finalAnswerIsCorrect = finalAnswerCriteria.length > 0 &&
    finalAnswerCriteria.every((criterion) => criterion.outcome === "met");
  const reasoningHasError = reasoningCriteria.some((criterion) =>
    criterion.outcome === "not-met" || criterion.outcome === "partially-met",
  );
  if (value.assessmentMode === "worked-solution" && finalAnswerIsCorrect && reasoningHasError &&
      value.verdict === "correct") {
    issues.push({ code: "correct-answer-flawed-reasoning", message: "النتيجة النهائية صحيحة لكن خطوات الاستدلال تحتوي على خلل؛ لا تمدح الحل بوصفه صحيحاً بالكامل." });
  }

  const outcomesForAttempt = value.criteria.map((criterion) => criterion.outcome);
  const allMet = outcomesForAttempt.every((outcome) => outcome === "met");
  const hasNotMet = outcomesForAttempt.includes("not-met");
  const hasMet = outcomesForAttempt.includes("met");
  const hasPartial = outcomesForAttempt.includes("partially-met");
  const verdictConflict =
    (value.verdict === "correct" && !allMet) ||
    (value.verdict === "incorrect" && !hasNotMet) ||
    (value.verdict === "partially-correct" && !(hasPartial || (hasMet && hasNotMet))) ||
    (value.verdict !== "needs-review" && unassessed);
  if (verdictConflict) {
    issues.push({ code: "verdict-evidence-conflict", message: "الحكم النهائي لا يتطابق مع الأدلة المسجلة لكل معيار." });
  }

  if (value.confidence < 0.85 && !value.reviewRequired) {
    issues.push({ code: "low-confidence-review", message: "درجة الثقة منخفضة؛ يجب إظهار عدم اليقين وإحالة التقييم للمراجعة." });
  }
  if (value.verdict === "needs-review" && !value.reviewRequired) {
    issues.push({ code: "review-flag-required", message: "التقييم الذي يحتاج مراجعة لا يمكن عرضه كحكم نهائي." });
  }
  return issues;
}

/** Only evidence-consistent, high-confidence, non-escalated results may be finalized automatically. */
export function canAutoFinalizeAssessmentFeedback(value: unknown): boolean {
  return validateAssessmentFeedback(value) &&
    value.verdict !== "needs-review" &&
    !value.reviewRequired &&
    inspectAssessmentFeedback(value).length === 0;
}

/** Fail closed: malformed, uncertain, incomplete, or contradictory grading needs human review. */
export function requiresHumanReview(value: unknown): boolean {
  return !canAutoFinalizeAssessmentFeedback(value);
}
