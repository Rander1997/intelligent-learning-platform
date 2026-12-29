/**
 * Evidence-led, subject-neutral learner error diagnosis.
 *
 * This module does not infer a learner's mental state from a wrong answer.
 * It validates an explicit diagnosis proposal and creates a bounded next-step
 * intervention. Subject engines remain responsible for verifying the work.
 */
export type LearnerErrorCategory =
  | "conceptual"
  | "procedural"
  | "calculation"
  | "reading"
  | "representation"
  | "units"
  | "recall"
  | "language"
  | "strategy"
  | "omission"
  | "other";

export type DiagnosisStatus = "confirmed" | "tentative" | "insufficient-evidence";
export type InterventionKind =
  | "clarifying-question"
  | "micro-lesson"
  | "worked-example"
  | "targeted-practice"
  | "retrieval-practice"
  | "representation-switch"
  | "teacher-review";

export type LearnerErrorEvidence = {
  evidenceId: string;
  observed: string;
  expected: string;
  sourceRef?: string;
  criterionId?: string;
};

export type ErrorHypothesis = {
  category: LearnerErrorCategory;
  explanation: string;
  evidenceIds: string[];
};

export type LearnerIntervention = {
  kind: InterventionKind;
  learningTarget: string;
  instruction: string;
  successSignal: string;
  maxHintLevel: 0 | 1 | 2 | 3;
  requireIndependentRetry: boolean;
};

export type LearnerErrorDiagnosis = {
  schemaVersion: "learner-error-diagnosis/1.0";
  attemptId: string;
  subjectId: string;
  skillId: string;
  status: DiagnosisStatus;
  primaryCategory: LearnerErrorCategory;
  explanation: string;
  confidence: number;
  evidence: LearnerErrorEvidence[];
  alternatives: ErrorHypothesis[];
  intervention: LearnerIntervention;
  reviewRequired: boolean;
};

export type DiagnosisIssue = {
  code:
    | "invalid-shape"
    | "missing-evidence"
    | "missing-source-reference"
    | "duplicate-evidence"
    | "unsupported-confirmation"
    | "unsupported-alternative"
    | "confidence-review-required"
    | "review-flag-required"
    | "intervention-not-actionable"
    | "intervention-over-scaffolded";
  message: string;
};

const categories: LearnerErrorCategory[] = [
  "conceptual", "procedural", "calculation", "reading", "representation",
  "units", "recall", "language", "strategy", "omission", "other",
];
const statuses: DiagnosisStatus[] = ["confirmed", "tentative", "insufficient-evidence"];
const interventionKinds: InterventionKind[] = [
  "clarifying-question", "micro-lesson", "worked-example", "targeted-practice",
  "retrieval-practice", "representation-switch", "teacher-review",
];
const isRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v && typeof v === "object" && !Array.isArray(v));
const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const isTextArray = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText);

export function validateLearnerErrorDiagnosis(value: unknown): value is LearnerErrorDiagnosis {
  if (!isRecord(value) || value.schemaVersion !== "learner-error-diagnosis/1.0" ||
      !isText(value.attemptId) || !isText(value.subjectId) || !isText(value.skillId) ||
      !statuses.includes(value.status as DiagnosisStatus) ||
      !categories.includes(value.primaryCategory as LearnerErrorCategory) ||
      !isText(value.explanation) || typeof value.confidence !== "number" ||
      !Number.isFinite(value.confidence) || value.confidence < 0 || value.confidence > 1 ||
      typeof value.reviewRequired !== "boolean" || !Array.isArray(value.evidence) ||
      !Array.isArray(value.alternatives) || !isRecord(value.intervention)) return false;

  const evidenceValid = value.evidence.every((item) =>
    isRecord(item) && isText(item.evidenceId) && isText(item.observed) &&
    isText(item.expected) &&
    (item.sourceRef === undefined || isText(item.sourceRef)) &&
    (item.criterionId === undefined || isText(item.criterionId)),
  );
  const alternativesValid = value.alternatives.every((item) =>
    isRecord(item) && categories.includes(item.category as LearnerErrorCategory) &&
    isText(item.explanation) && isTextArray(item.evidenceIds),
  );
  const intervention = value.intervention;
  const interventionValid = interventionKinds.includes(intervention.kind as InterventionKind) &&
    isText(intervention.learningTarget) && isText(intervention.instruction) &&
    isText(intervention.successSignal) &&
    [0, 1, 2, 3].includes(intervention.maxHintLevel as number) &&
    typeof intervention.requireIndependentRetry === "boolean";
  return evidenceValid && alternativesValid && interventionValid;
}

export function inspectLearnerErrorDiagnosis(value: unknown): DiagnosisIssue[] {
  if (!validateLearnerErrorDiagnosis(value)) {
    return [{ code: "invalid-shape", message: "بيانات تشخيص الخطأ غير مكتملة أو غير صالحة." }];
  }
  const issues: DiagnosisIssue[] = [];
  const evidenceIds = value.evidence.map((item) => item.evidenceId.trim());
  if (new Set(evidenceIds).size !== evidenceIds.length) {
    issues.push({ code: "duplicate-evidence", message: "توجد أدلة مكررة في التشخيص." });
  }
  if (value.evidence.length === 0 && value.status !== "insufficient-evidence") {
    issues.push({ code: "missing-evidence", message: "لا يجوز تحديد سبب الخطأ دون دليل ظاهر من إجابة الطالب." });
  }
  if (value.status === "confirmed" && value.evidence.some((item) => !item.sourceRef)) {
    issues.push({ code: "missing-source-reference", message: "لا يمكن تأكيد تشخيص منهجي دون ربط كل دليل بموضع من الدرس المعتمد." });
  }
  const available = new Set(evidenceIds);
  if (value.alternatives.some((hypothesis) =>
    hypothesis.evidenceIds.length === 0 || hypothesis.evidenceIds.some((id) => !available.has(id)),
  )) {
    issues.push({ code: "unsupported-alternative", message: "أحد التفسيرات البديلة لا يستند إلى دليل مسجل." });
  }
  if (value.status === "confirmed" && (value.evidence.length === 0 ||
      value.alternatives.length > 0 || value.confidence < 0.85)) {
    issues.push({ code: "unsupported-confirmation", message: "لا يمكن تأكيد سبب الخطأ مع غياب الدليل الكافي أو وجود تفسير بديل أو ثقة منخفضة." });
  }
  if (value.confidence < 0.85 && !value.reviewRequired) {
    issues.push({ code: "confidence-review-required", message: "التشخيص منخفض الثقة؛ يجب طلب دليل إضافي أو مراجعة بشرية." });
  }
  if (value.status === "insufficient-evidence" && !value.reviewRequired) {
    issues.push({ code: "review-flag-required", message: "عند عدم كفاية الأدلة يجب عدم إصدار تشخيص نهائي." });
  }
  const intervention = value.intervention;
  if (!isText(intervention.learningTarget) || !isText(intervention.instruction) ||
      !isText(intervention.successSignal)) {
    issues.push({ code: "intervention-not-actionable", message: "التدخل العلاجي يجب أن يحدد هدفاً وخطوة قابلة للتنفيذ وعلامة نجاح." });
  }
  if (intervention.maxHintLevel === 3 && intervention.requireIndependentRetry === false) {
    issues.push({ code: "intervention-over-scaffolded", message: "يجب أن تتبع المساعدة القصوى محاولة مستقلة للتحقق من التعلم." });
  }
  return issues;
}

/** Only safe, evidence-backed diagnoses can trigger automated targeted practice. */
export function canAutoAssignIntervention(value: unknown): boolean {
  return validateLearnerErrorDiagnosis(value) &&
    value.status !== "insufficient-evidence" &&
    !value.reviewRequired &&
    inspectLearnerErrorDiagnosis(value).length === 0 &&
    value.intervention.kind !== "teacher-review" &&
    (value.status === "confirmed" || value.intervention.kind === "clarifying-question");
}

/** Gradually withdraw hints after success; never treats hints as mastery evidence. */
export function getNextScaffoldLevel(input: {
  currentLevel: 0 | 1 | 2 | 3;
  attemptCorrect: boolean;
  independent: boolean;
}): 0 | 1 | 2 | 3 {
  // Exported runtime boundary: TypeScript types do not protect direct JS callers.
  if (!isRecord(input) || ![0, 1, 2, 3].includes(input.currentLevel as number) ||
      typeof input.attemptCorrect !== "boolean" || typeof input.independent !== "boolean") return 3;
  if (input.attemptCorrect && input.independent) return Math.max(0, input.currentLevel - 1) as 0 | 1 | 2 | 3;
  if (input.attemptCorrect) return input.currentLevel;
  return Math.min(3, input.currentLevel + 1) as 0 | 1 | 2 | 3;
}

/** Convert a category into a neutral intervention pattern, not a diagnosis. */
export function getInterventionKind(category: LearnerErrorCategory): InterventionKind {
  switch (category) {
    case "conceptual": return "clarifying-question";
    case "procedural": return "worked-example";
    case "calculation": return "targeted-practice";
    case "reading": return "clarifying-question";
    case "representation": return "representation-switch";
    case "units": return "targeted-practice";
    case "recall": return "retrieval-practice";
    case "language": return "micro-lesson";
    case "strategy": return "worked-example";
    case "omission": return "clarifying-question";
    default: return "teacher-review";
  }
}
