import type { LearnerErrorDiagnosis } from "./learner-error-diagnosis";
import { canAutoAssignIntervention } from "./learner-error-diagnosis";
import { canAutoAssignInterventionAgainstLesson } from "./learner-diagnosis-source-traceability";

export type RecoveryStage =
  | "clarify"
  | "reflect"
  | "guided-retry"
  | "independent-retry"
  | "ready-for-spaced-check"
  | "teacher-review";

export type RecoveryPlan = {
  schemaVersion: "rander-scaffolded-recovery/1.0";
  attemptId: string;
  subjectId: string;
  skillId: string;
  stage: RecoveryStage;
  hintLevel: 0 | 1 | 2 | 3;
  maxHintLevel: 0 | 1 | 2 | 3;
  evidenceIds: string[];
  sourceRefs: string[];
  independentRetryRequired: true;
  assistedSuccessCount: number;
  independentCorrectCount: number;
  independentIncorrectCount: number;
  transitions: number;
};

export type RecoveryEvent =
  | { type: "request-hint" }
  | { type: "clarification-provided"; resolved: boolean; learnerRestatement: string; sourceRefs: string[] }
  | { type: "retry-result"; correct: boolean; independent: boolean };

export type RecoveryResult =
  | { ok: true; plan: RecoveryPlan; notices: string[] }
  | { ok: false; code: "invalid-diagnosis" | "untraceable-evidence" | "invalid-plan" | "invalid-event"; issues: string[] };

const record = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const text = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const stages: RecoveryStage[] = [
  "clarify", "reflect", "guided-retry", "independent-retry", "ready-for-spaced-check", "teacher-review",
];

function validPlan(value: unknown): value is RecoveryPlan {
  if (!record(value) || value.schemaVersion !== "rander-scaffolded-recovery/1.0" ||
      !text(value.attemptId) || !text(value.subjectId) || !text(value.skillId) ||
      !stages.includes(value.stage as RecoveryStage) ||
      ![0, 1, 2, 3].includes(value.hintLevel as number) ||
      ![0, 1, 2, 3].includes(value.maxHintLevel as number) ||
      (value.hintLevel as number) > (value.maxHintLevel as number) ||
      value.independentRetryRequired !== true ||
      !Array.isArray(value.evidenceIds) || !value.evidenceIds.every(text) ||
      !Array.isArray(value.sourceRefs) || !value.sourceRefs.every(text) ||
      !Number.isSafeInteger(value.assistedSuccessCount) || (value.assistedSuccessCount as number) < 0 ||
      !Number.isSafeInteger(value.independentCorrectCount) || (value.independentCorrectCount as number) < 0 ||
      !Number.isSafeInteger(value.independentIncorrectCount) || (value.independentIncorrectCount as number) < 0 ||
      !Number.isSafeInteger(value.transitions) || (value.transitions as number) < 0 ||
      (value.stage !== "clarify" && value.stage !== "teacher-review" && value.sourceRefs.length === 0) ||
      new Set(value.evidenceIds).size !== value.evidenceIds.length ||
      new Set(value.sourceRefs).size !== value.sourceRefs.length) return false;
  if (value.stage === "ready-for-spaced-check" && (value.independentCorrectCount as number) < 1) return false;
  return true;
}

/**
 * Creates a bounded recovery loop from an approved, lesson-traceable diagnosis.
 * It creates no new questions or textbook facts; content generation must use these exact refs.
 */
export function createScaffoldedRecoveryPlan(diagnosis: unknown, lesson: unknown): RecoveryResult {
  if (!canAutoAssignIntervention(diagnosis)) {
    return { ok: false, code: "invalid-diagnosis", issues: ["التشخيص غير مؤهل لإنشاء مسار علاجي آلي."] };
  }
  if (!canAutoAssignInterventionAgainstLesson(diagnosis, lesson)) {
    return { ok: false, code: "untraceable-evidence", issues: ["تعذر ربط أدلة التشخيص بالدرس المحدد؛ أوقف المسار واطلب المراجعة."] };
  }
  const value = diagnosis as LearnerErrorDiagnosis;
  const sourceRefs = [...new Set(value.evidence.map((item) => item.sourceRef).filter((ref): ref is string => Boolean(ref)))];
  const plan: RecoveryPlan = {
    schemaVersion: "rander-scaffolded-recovery/1.0",
    attemptId: value.attemptId,
    subjectId: value.subjectId,
    skillId: value.skillId,
    stage: "clarify",
    hintLevel: 0,
    maxHintLevel: value.intervention.maxHintLevel,
    evidenceIds: [...new Set(value.evidence.map((item) => item.evidenceId))],
    sourceRefs,
    independentRetryRequired: true,
    assistedSuccessCount: 0,
    independentCorrectCount: 0,
    independentIncorrectCount: 0,
    transitions: 0,
  };
  return { ok: true, plan, notices: ["المسار العلاجي لا يؤكد الإتقان؛ يلزم تحقق مستقل لاحق ومراجعة متباعدة."] };
}

/** Advance one bounded tutoring step. Hints and assisted answers never count as mastery. */
export function advanceScaffoldedRecovery(
  current: unknown,
  event: unknown,
): RecoveryResult {
  if (!validPlan(current)) {
    return { ok: false, code: "invalid-plan", issues: ["خطة التعافي غير صالحة أو تم تعديل بياناتها."] };
  }
  if (!record(event) || !["request-hint", "clarification-provided", "retry-result"].includes(String(event.type))) {
    return { ok: false, code: "invalid-event", issues: ["حدث المتعلم غير صالح."] };
  }
  if (current.stage === "ready-for-spaced-check" || current.stage === "teacher-review") {
    return { ok: false, code: "invalid-event", issues: ["هذا المسار مغلق ولا يقبل محاولات إضافية."] };
  }

  const next: RecoveryPlan = { ...current, transitions: current.transitions + 1 };
  const notices: string[] = [];
  if (event.type === "request-hint") {
    if (current.stage === "clarify") {
      return { ok: false, code: "invalid-event", issues: ["يجب توضيح الإجابة الملتبسة قبل تقديم تلميح تشخيصي."] };
    }
    if (current.hintLevel >= current.maxHintLevel) {
      next.stage = "teacher-review";
      notices.push("وصل الطالب إلى الحد الأقصى للمساعدة؛ يلزم تدخل المعلم بدلاً من كشف الحل.");
    } else {
      next.hintLevel = (current.hintLevel + 1) as 0 | 1 | 2 | 3;
      next.stage = "guided-retry";
      notices.push("قدّم تلميحاً واحداً مرتبطاً بالمصدر، دون عرض الحل الكامل.");
    }
  } else if (event.type === "clarification-provided") {
    if (current.stage !== "clarify" || typeof event.resolved !== "boolean" ||
        !text(event.learnerRestatement) || !Array.isArray(event.sourceRefs) || !event.sourceRefs.every(text)) {
      return { ok: false, code: "invalid-event", issues: ["توضيح الإجابة غير متوقع في هذه المرحلة."] };
    }
    const traceableClarification = event.sourceRefs.some((ref: string) => current.sourceRefs.includes(ref));
    next.stage = event.resolved && traceableClarification ? "reflect" : "teacher-review";
    if (!event.resolved) {
      notices.push("لم تتضح إجابة الطالب؛ لا تستنتج المفهوم الخاطئ واطلب مراجعة المعلم.");
    } else if (!traceableClarification) {
      notices.push("توضحت الإجابة، لكن إعادة صياغة الطالب لم ترتبط بمرجع الدرس؛ اطلب مراجعة المعلم قبل العلاج.");
    }
  } else {
    if (current.stage === "clarify" || typeof event.correct !== "boolean" || typeof event.independent !== "boolean") {
      return { ok: false, code: "invalid-event", issues: ["نتيجة المحاولة غير صالحة أو سابقة لمرحلة التوضيح."] };
    }
    if (event.correct && event.independent) {
      next.independentCorrectCount += 1;
      next.stage = "ready-for-spaced-check";
      notices.push("نجحت محاولة مستقلة؛ سجّلها كنجاح في التعافي فقط، ولا تعلن الإتقان قبل تحقق متباعد.");
    } else if (event.correct) {
      next.assistedSuccessCount += 1;
      next.stage = "independent-retry";
      notices.push("الإجابة صحيحة بمساعدة؛ لا تخفض مستوى التلميح ولا تحتسبها دليلاً مستقلاً.");
    } else {
      if (event.independent) next.independentIncorrectCount += 1;
      next.stage = current.hintLevel >= current.maxHintLevel ? "teacher-review" : "guided-retry";
      notices.push(next.stage === "teacher-review"
        ? "استمر الخطأ عند أقصى مستوى مساعدة؛ أحِل الحالة إلى المعلم."
        : "لم تُحل المحاولة؛ قدّم دعماً متدرجاً ثم أعد المحاولة.");
    }
  }
  return { ok: true, plan: next, notices };
}
