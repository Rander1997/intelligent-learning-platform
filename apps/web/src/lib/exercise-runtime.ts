import type { LearningBlock } from "./learning-content";
import {
  canAutoFinalizeAssessmentFeedback,
  type AssessmentFeedback,
  type AssessmentCriterionEvidence,
} from "./assessment-feedback";
import {
  validateLearningAttempt,
  type LearningAttempt,
  type AttemptResponseKind,
} from "./learning-attempts";
import { appendLocalLearningAttempt } from "./local-learning-attempt-store";

export type ExerciseGradingStatus = "graded" | "needs-review" | "unsupported";
export type ExerciseGradingResult = {
  status: ExerciseGradingStatus;
  feedback: AssessmentFeedback;
  normalizedResponse: string;
  reason?: string;
};
export type ExerciseAttemptContext = {
  learnerId: string;
  curriculumId?: string;
  textbookEditionId?: string;
  lessonId: string;
  subjectId: string;
  sessionId: string;
  submittedAt: string;
  assistance: LearningAttempt["assistance"];
};

const DIGIT_TRANSLATION: Record<string, string> = {
  "\u0660": "0", "\u0661": "1", "\u0662": "2", "\u0663": "3", "\u0664": "4",
  "\u0665": "5", "\u0666": "6", "\u0667": "7", "\u0668": "8", "\u0669": "9",
  "\u06F0": "0", "\u06F1": "1", "\u06F2": "2", "\u06F3": "3", "\u06F4": "4",
  "\u06F5": "5", "\u06F6": "6", "\u06F7": "7", "\u06F8": "8", "\u06F9": "9",
};

export function normalizeExerciseText(value: string): string {
  return value.normalize("NFKC")
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => DIGIT_TRANSLATION[digit] ?? digit)
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    // Normalize typographic variants without deleting meaningful punctuation.
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[‐‑‒–—−]/g, "-")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase();
}

/** Parses only an unambiguous numeric response; never guesses thousands/decimal separators. */
export function parseExerciseNumber(value: string): number | null {
  const normalized = normalizeExerciseText(value).replace(/٫/g, ".");
  // A comma may be decimal or thousands punctuation; refusing it avoids guessing.
  if (normalized.includes(",")) return null;
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function sourceRefs(exercise: Extract<LearningBlock, { type: "exercise" }>): string[] {
  const citations = exercise.citations.map((citation) =>
    citation.pageNumber === undefined ? citation.sourceId : `${citation.sourceId}:page:${citation.pageNumber}`,
  );
  // Exact lesson block IDs are kept alongside bibliographic citations. They are
  // authored provenance, not guessed from page numbers or textual similarity.
  return [...new Set([...citations, ...(exercise.evidenceBlockIds ?? []), exercise.id])];
}

function buildFeedback(
  response: string,
  verdict: AssessmentFeedback["verdict"],
  confidence: number,
  criterion: AssessmentCriterionEvidence,
  nextStep: string,
  reviewRequired = false,
): AssessmentFeedback {
  return {
    schemaVersion: "assessment-feedback/1.0",
    attemptId: "pending-attempt-id",
    verdict,
    assessmentMode: "answer-only",
    confidence,
    summary: verdict === "correct"
      ? "الإجابة تطابق معيار التصحيح المحدد لهذا التمرين."
      : verdict === "incorrect"
        ? "الإجابة لا تطابق معيار التصحيح المحدد؛ راجع المفهوم ثم حاول مرة أخرى."
        : "لا يمكن اعتماد تقييم آلي موثوق لهذا النوع من الإجابات حتى الآن.",
    nextStep,
    criteria: [{ ...criterion, observedEvidence: (criterion.observedEvidence ?? response.trim()) || "لم يقدم الطالب إجابة." }],
    reviewRequired,
  };
}

/**
 * Deterministic, conservative grader for formats with an explicit answer rule.
 * It does not use an LLM, fuzzy matching or unsupported assumptions.
 */
export function gradeLearningExercise(
  exercise: Extract<LearningBlock, { type: "exercise" }>,
  response: string,
): ExerciseGradingResult {
  const kind: AttemptResponseKind = exercise.responseType ?? "text";
  const refs = sourceRefs(exercise);
  const normalizedResponse = normalizeExerciseText(response);
  const expected = exercise.answerKey ?? "";
  const base = {
    criterionId: "answer-key",
    expectedEvidence: expected || "إجابة مرجعية غير محددة",
    observedEvidence: response.trim() || "لم يقدم الطالب إجابة.",
    outcome: "not-assessed" as const,
    sourceRefs: refs,
  };

  if (!response.trim()) {
    const feedback = buildFeedback(response, "incorrect", 1, {
      ...base, expectedEvidence: expected || "إجابة مطلوبة", outcome: "not-met",
    }, "اقرأ السؤال مرة أخرى، ثم اكتب إجابتك.");
    return { status: "graded", feedback, normalizedResponse, reason: "empty-response" };
  }

  if (kind === "choice") {
    const choices = exercise.choices ?? [];
    const normalizedChoices = choices.map(normalizeExerciseText);
    const choicesAreAmbiguous = choices.length < 2 ||
      normalizedChoices.some((choice) => !choice) ||
      new Set(normalizedChoices).size !== normalizedChoices.length;
    const selected = choices.find((choice) => normalizeExerciseText(choice) === normalizedResponse);
    if (choicesAreAmbiguous || !selected || !expected ||
        !choices.some((choice) => normalizeExerciseText(choice) === normalizeExerciseText(expected))) {
      const feedback = buildFeedback(response, "needs-review", 0, base,
        "تحقق من بدائل السؤال ومفتاح الإجابة قبل إصدار حكم.", true);
      return { status: "needs-review", feedback, normalizedResponse, reason: "invalid-choice-or-answer-key" };
    }
    const correct = normalizeExerciseText(selected) === normalizeExerciseText(expected);
    const feedback = buildFeedback(response, correct ? "correct" : "incorrect", 1, {
      ...base, expectedEvidence: expected, observedEvidence: selected, outcome: correct ? "met" : "not-met",
    }, correct ? "انتقل إلى سؤال تطبيقي جديد دون مساعدة." : "راجع سبب صحة البديل الصحيح، ثم أعد المحاولة.");
    return { status: "graded", feedback, normalizedResponse };
  }

  if (kind === "numeric") {
    const actual = parseExerciseNumber(response);
    const target = parseExerciseNumber(expected);
    if (actual === null || target === null) {
      const feedback = buildFeedback(response, "needs-review", 0, base,
        "تحقق من صيغة السؤال والإجابة العددية ووحداتها قبل التصحيح.", true);
      return { status: "needs-review", feedback, normalizedResponse, reason: "ambiguous-numeric-value" };
    }
    const tolerance = exercise.numericTolerance ?? 0;
    // The lesson validator normally enforces this range, but the runtime is
    // also an exported boundary and must not trust unvalidated caller input.
    if (!Number.isFinite(tolerance) || tolerance < 0 || tolerance > 1_000_000) {
      const feedback = buildFeedback(response, "needs-review", 0, base,
        "هامش الخطأ العددي غير صالح؛ يجب مراجعة إعدادات السؤال قبل التصحيح.", true);
      return { status: "needs-review", feedback, normalizedResponse, reason: "invalid-numeric-tolerance" };
    }
    const correct = Math.abs(actual - target) <= tolerance;
    const feedback = buildFeedback(response, correct ? "correct" : "incorrect", 1, {
      ...base, expectedEvidence: expected, outcome: correct ? "met" : "not-met",
    }, correct ? "جرّب مسألة جديدة مع تغيير الأرقام." : "راجع خطوات الحساب وتحقق من الناتج.");
    return { status: "graded", feedback, normalizedResponse };
  }

  if (kind === "text" && (exercise.acceptedAnswers?.length ?? 0) > 0) {
    const accepted = exercise.acceptedAnswers ?? [];
    const correct = accepted.some((answer) => normalizeExerciseText(answer) === normalizedResponse);
    const feedback = buildFeedback(response, correct ? "correct" : "incorrect", 1, {
      ...base,
      expectedEvidence: accepted.join(" / "),
      outcome: correct ? "met" : "not-met",
    }, correct ? "حاول صياغة الفكرة بأسلوبك في سؤال جديد." : "قارن إجابتك بالنقاط الأساسية ثم حاول مجدداً.");
    return { status: "graded", feedback, normalizedResponse };
  }

  const feedback = buildFeedback(response, "needs-review", 0, base,
    "تحتاج هذه الإجابة إلى مدقق متخصص أو مراجعة المعلم؛ لن نخمن صحتها.", true);
  return {
    status: kind === "text" ? "needs-review" : "unsupported",
    feedback,
    normalizedResponse,
    reason: kind === "text" ? "no-explicit-accepted-answers" : `no-safe-${kind}-grader`,
  };
}

/** Converts validated deterministic feedback into the common attempt history. */
export function createLearningAttemptFromExercise(
  exercise: Extract<LearningBlock, { type: "exercise" }>,
  response: string,
  result: ExerciseGradingResult,
  context: ExerciseAttemptContext,
  attemptId: string,
): LearningAttempt {
  if (!canAutoFinalizeAssessmentFeedback(result.feedback) && result.feedback.verdict !== "needs-review") {
    throw new Error("لا يمكن إنشاء محاولة نهائية من تقييم غير مكتمل.");
  }
  const kind = exercise.responseType ?? "text";
  const attempt: LearningAttempt = {
    schemaVersion: "learning-attempt/1.0",
    attemptId,
    learnerId: context.learnerId,
    ...(context.curriculumId ? { curriculumId: context.curriculumId } : {}),
    ...(context.textbookEditionId ? { textbookEditionId: context.textbookEditionId } : {}),
    lessonId: context.lessonId,
    exerciseId: exercise.id,
    subjectId: context.subjectId,
    skillIds: exercise.skillIds?.length ? exercise.skillIds : [`unmapped:${context.subjectId}`],
    ...(exercise.learningMode ? { learningMode: exercise.learningMode } : {}),
    ...(exercise.evidenceBlockIds?.length ? { sourceBlockIds: [...new Set([...exercise.evidenceBlockIds, exercise.id])] } : {}),
    response: { kind, value: response },
    assistance: context.assistance,
    assessment: {
      verdict: result.feedback.verdict,
      score: result.feedback.verdict === "correct" ? 1 : result.feedback.verdict === "partially-correct" ? 0.5 : 0,
      confidence: result.feedback.confidence,
      reviewRequired: result.feedback.reviewRequired,
      criteria: result.feedback.criteria.map((criterion) => ({
        criterionId: criterion.criterionId,
        outcome: criterion.outcome,
        expected: criterion.expectedEvidence,
        observed: criterion.observedEvidence ?? "لم يُفحص",
        ...(criterion.sourceRefs?.length ? { sourceRefs: criterion.sourceRefs } : {}),
      })),
    },
    submittedAt: context.submittedAt,
    sessionId: context.sessionId,
  };
  if (!validateLearningAttempt(attempt)) throw new Error("بيانات المحاولة الناتجة لا تجتاز التحقق؛ لم تُحفظ.");
  return attempt;
}


export type ExerciseSubmissionResult = {
  grading: ExerciseGradingResult;
  attempt: LearningAttempt;
  persistence: "saved" | "already-exists";
};

/**
 * End-to-end local submission path: grade conservatively, create an evidence
 * record, then append it idempotently. This function is browser-only because
 * its persistence adapter uses localStorage.
 */
export function submitLearningExercise(
  exercise: Extract<LearningBlock, { type: "exercise" }>,
  response: string,
  context: ExerciseAttemptContext,
  attemptId: string,
): ExerciseSubmissionResult {
  if (typeof attemptId !== "string" || !attemptId.trim()) {
    throw new Error("معرّف المحاولة مطلوب قبل التصحيح والحفظ.");
  }
  const rawGrading = gradeLearningExercise(exercise, response);
  // Replace the placeholder used by the pure grader with the stable attempt
  // identity before exposing feedback or handing it to the ledger bridge.
  const grading: ExerciseGradingResult = {
    ...rawGrading,
    feedback: { ...rawGrading.feedback, attemptId },
  };
  const attempt = createLearningAttemptFromExercise(exercise, response, grading, context, attemptId);
  const saved = appendLocalLearningAttempt(attempt);
  return { grading, attempt, persistence: saved.status };
}
