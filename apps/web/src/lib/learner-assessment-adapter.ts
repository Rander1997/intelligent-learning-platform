import type { UniversalLesson } from "./learning-content";
import type { AssessmentFeedback } from "./assessment-feedback";
import { canFinalizeAssessmentAgainstLesson } from "./assessment-source-traceability";
import type { LearnerAssistance, LearnerEvidenceMode, LearnerOutcome, LearnerSkillAttempt } from "./learner-skill-model";

export type AssessmentEvidenceContext = {
  occurredAt: string;
  /** Optional injected clock for deterministic validation and tests. */
  now?: string | number;
  assistance: LearnerAssistance;
  mode: LearnerEvidenceMode;
  responseTimeMs?: number;
  selfConfidence?: number;
  /** Teacher-reviewed mapping from assessment criterion IDs to curriculum skill IDs. */
  criterionSkillMap: Record<string, string[]>;
};

export type AssessmentEvidenceAdapterResult = {
  accepted: boolean;
  attempts: LearnerSkillAttempt[];
  issues: Array<{ code: "assessment-not-finalizable" | "missing-skill-map" | "missing-block-evidence" | "invalid-context"; message: string; criterionId?: string }>;
};

/**
 * Converts only finalizable, source-traceable assessment criteria into learner
 * evidence events. It requires teacher-reviewed criterion-to-skill mapping and
 * exact lesson block references; it never infers skill IDs from question text.
 */
export function createLearnerEvidenceFromAssessment(
  feedback: unknown,
  lesson: unknown,
  context: AssessmentEvidenceContext,
): AssessmentEvidenceAdapterResult {
  const fail = (code: AssessmentEvidenceAdapterResult["issues"][number]["code"], message: string): AssessmentEvidenceAdapterResult =>
    ({ accepted: false, attempts: [], issues: [{ code, message }] });
  if (!canFinalizeAssessmentAgainstLesson(feedback, lesson)) {
    return fail("assessment-not-finalizable", "لا يمكن تحويل تقييم غير مكتمل أو غير موثق أو يحتاج إلى مراجعة إلى دليل إتقان.");
  }
  if (!lesson || typeof lesson !== "object" || !Array.isArray((lesson as UniversalLesson).blocks)) {
    return fail("invalid-context", "بيانات الدرس غير صالحة لإنشاء أدلة تعلم.");
  }
  const rawNow = context?.now === undefined ? Date.now() : typeof context.now === "number" ? context.now : Date.parse(context.now);
  if (!context || !Number.isFinite(rawNow) || !context.criterionSkillMap || typeof context.criterionSkillMap !== "object" || Array.isArray(context.criterionSkillMap) || !Number.isFinite(Date.parse(context.occurredAt)) ||
      Date.parse(context.occurredAt) > rawNow ||
      !["none", "hint", "solution"].includes(context.assistance) ||
      !["retrieval", "practice", "transfer"].includes(context.mode) ||
      (context.responseTimeMs !== undefined && (!Number.isFinite(context.responseTimeMs) || context.responseTimeMs < 0)) ||
      (context.selfConfidence !== undefined && (!Number.isFinite(context.selfConfidence) || context.selfConfidence < 0 || context.selfConfidence > 1))) {
    return fail("invalid-context", "سياق المحاولة أو وقتها أو بيانات المساعدة غير صالحة.");
  }

  const typedLesson = lesson as UniversalLesson;
  const blockIds = new Set(typedLesson.blocks.map(block => block.id));
  const typedFeedback = feedback as AssessmentFeedback;
  const attempts: LearnerSkillAttempt[] = [];
  const issues: AssessmentEvidenceAdapterResult["issues"] = [];
  for (const criterion of typedFeedback.criteria) {
    const skillIds = context.criterionSkillMap?.[criterion.criterionId] ?? [];
    if (!Array.isArray(skillIds) || !skillIds.length || skillIds.some(skillId => typeof skillId !== "string" || !skillId.trim())) {
      issues.push({ code: "missing-skill-map", criterionId: criterion.criterionId, message: "معيار التقييم لا يملك ربطاً معتمداً بمهارة منهجية." });
      continue;
    }
    const sourceBlockIds = (criterion.sourceRefs ?? []).filter(ref => blockIds.has(ref));
    if (!sourceBlockIds.length) {
      issues.push({ code: "missing-block-evidence", criterionId: criterion.criterionId, message: "المعيار لا يشير مباشرة إلى كتلة محتوى في الدرس؛ لا يمكن استخدامه لتحديث مستوى المهارة." });
      continue;
    }
    const outcome: LearnerOutcome | null =
      criterion.outcome === "met" ? "correct" :
      criterion.outcome === "partially-met" ? "partially-correct" :
      criterion.outcome === "not-met" ? "incorrect" : null;
    if (!outcome) {
      issues.push({ code: "invalid-context", criterionId: criterion.criterionId, message: "لا يمكن تحويل معيار لم يتم تقييمه إلى دليل تعلم." });
      continue;
    }
    for (const skillId of [...new Set(skillIds)]) {
      attempts.push({
        id: typedFeedback.attemptId + ":" + criterion.criterionId + ":" + skillId,
        skillId,
        lessonId: typedLesson.id,
        sourceBlockIds,
        occurredAt: context.occurredAt,
        outcome,
        assistance: context.assistance,
        mode: context.mode,
        ...(context.responseTimeMs === undefined ? {} : { responseTimeMs: context.responseTimeMs }),
        ...(context.selfConfidence === undefined ? {} : { selfConfidence: context.selfConfidence }),
      });
    }
  }
  return { accepted: issues.length === 0 && attempts.length > 0, attempts: issues.length ? [] : attempts, issues };
}
