import type { LearnerEvidenceAssessmentResult } from "./learner-evidence-assessment";
import type { LearnerRecommendation } from "./learner-skill-model";
import {
  createAdaptiveLearningRuntime,
  type AdaptiveRuntimeInput,
  type AdaptiveLearningRuntimePlan,
} from "./adaptive-learning-runtime";
import type { TeachingScenePlan } from "./lesson-storyboard-engine";

export type LearnerGuidanceRuntimePlan = {
  schemaVersion: "learner-guidance-runtime/1.0";
  accepted: boolean;
  learnerId: string;
  lessonId: string;
  skillId: string | null;
  recommendation: LearnerRecommendation | null;
  runtime: AdaptiveLearningRuntimePlan | null;
  sourceScenes: TeachingScenePlan[];
  issues: string[];
};

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

function rejected(learnerId: string, lessonId: string, issue: string): LearnerGuidanceRuntimePlan {
  return {
    schemaVersion: "learner-guidance-runtime/1.0",
    accepted: false,
    learnerId,
    lessonId,
    skillId: null,
    recommendation: null,
    runtime: null,
    sourceScenes: [],
    issues: [issue],
  };
}

/**
 * Connects curriculum-wide learner evidence to one currently approved lesson.
 * Recommendations can select existing, cited scenes only; this adapter never
 * creates teaching content or changes assessment items.
 */
export function createLearnerGuidanceRuntime(
  assessment: LearnerEvidenceAssessmentResult,
  input: AdaptiveRuntimeInput,
  skillId: string,
): LearnerGuidanceRuntimePlan {
  const learnerId = isText(input?.learnerId) ? input.learnerId : "";
  const lessonId = isText(input?.lesson?.id) ? input.lesson.id : "";
  if (!assessment || assessment.accepted !== true || !isText(assessment.learnerId) ||
      assessment.learnerId !== learnerId || !Array.isArray(assessment.assessments) ||
      !Array.isArray(assessment.recommendations) || !isText(skillId)) {
    return rejected(learnerId, lessonId, "تقييم الأدلة غير مقبول أو لا يطابق هوية المتعلم؛ أُوقفت التوصية.");
  }
  const skillAssessments = assessment.assessments.filter((item) =>
    item && item.learnerId === learnerId && item.skillId === skillId);
  const recommendations = assessment.recommendations.filter((item) =>
    item && item.skillId === skillId);
  if (skillAssessments.length !== 1 || recommendations.length !== 1) {
    return rejected(learnerId, lessonId, "لا يوجد تقييم وتوصية وحيدان للمهارة المحددة.");
  }
  const recommendation = recommendations[0];
  if (!Array.isArray(recommendation.sourceBlockIds) ||
      recommendation.sourceBlockIds.some((id) => !isText(id)) ||
      new Set(recommendation.sourceBlockIds).size !== recommendation.sourceBlockIds.length) {
    return rejected(learnerId, lessonId, "مراجع مصدر التوصية غير صالحة أو مكررة.");
  }
  const lessonBlocks = Array.isArray(input.lesson?.blocks) ? input.lesson.blocks : [];
  const blockById = new Map(lessonBlocks.filter((block) => block && isText(block.id)).map((block) => [block.id, block]));
  if (recommendation.sourceBlockIds.some((id) => !blockById.has(id))) {
    return rejected(learnerId, lessonId, "تحتوي التوصية على كتلة مصدر غير موجودة في الدرس الحالي؛ يلزم تحديث الأدلة أو مراجعتها.");
  }
  if (recommendation.sourceBlockIds.some((id) => {
    const block = blockById.get(id);
    return !block || !Array.isArray(block.citations) || block.citations.length === 0 ||
      block.citations.some((citation) => !citation || !isText(citation.sourceId) || !isText(citation.sourceTitle));
  })) {
    return rejected(learnerId, lessonId, "لا يمكن التحقق من إحالات إحدى كتل المصدر المرتبطة بالتوصية.");
  }

  const runtime = createAdaptiveLearningRuntime(input);
  if (runtime.stepKind === "teacher-review" || runtime.issues.length > 0) {
    return rejected(learnerId, lessonId, runtime.issues[0] ?? "أحال محرك الدرس الحالة إلى مراجعة المعلم.");
  }
  const allowed = new Set(recommendation.sourceBlockIds);
  const sourceScenes = runtime.storyboard.scenes.filter((scene) =>
    scene.sourceBlockIds.some((id) => allowed.has(id)));
  if (recommendation.sourceBlockIds.length > 0 && sourceScenes.length === 0) {
    return rejected(learnerId, lessonId, "لم يُعثر على مشاهد معتمدة مرتبطة بمصادر التوصية.");
  }
  return {
    schemaVersion: "learner-guidance-runtime/1.0",
    accepted: true,
    learnerId,
    lessonId,
    skillId,
    recommendation,
    runtime,
    sourceScenes,
    issues: [],
  };
}

/** Rebuilds the full result to detect changed evidence, source links or scenes. */
export function isLearnerGuidanceRuntimePlanSafe(
  plan: LearnerGuidanceRuntimePlan,
  assessment: LearnerEvidenceAssessmentResult,
  input: AdaptiveRuntimeInput,
  skillId: string,
): boolean {
  if (!plan || plan.schemaVersion !== "learner-guidance-runtime/1.0") return false;
  return JSON.stringify(plan) === JSON.stringify(createLearnerGuidanceRuntime(assessment, input, skillId));
}
