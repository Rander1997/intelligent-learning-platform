import type { UniversalLesson, LearningBlock, LearningCitation } from "./learning-content";
import { createLessonStoryboardPlan, isLessonStoryboardReady, type LessonStoryboardPlan, type TeachingScenePlan } from "./lesson-storyboard-engine";
import { createAdaptiveTeachingPlan, isAdaptiveTeachingPlanSafe, type AdaptiveAttempt, type AdaptiveTeachingPlan } from "./adaptive-teaching-engine";
import type { ApprovedPracticeItem, PracticeAttempt, PracticeSequence } from "./adaptive-practice-sequence-engine";
import { createSourceGroundedAdaptivePracticeSequence } from "./source-grounded-adaptive-practice-service";

/**
 * Pure orchestration boundary for one learner + one approved lesson.
 * It coordinates existing planners; it never generates lesson content,
 * questions, answers, explanations, assets, or durable progress records.
 */
export type AdaptiveRuntimeAttempt = AdaptiveAttempt & { learnerId: string };
export type AdaptiveRuntimeInput = {
  learnerId: string;
  now: string;
  lesson: UniversalLesson;
  contentScope: "official-curriculum" | "learner-upload";
  attempts: AdaptiveRuntimeAttempt[];
  assessmentItems: ApprovedPracticeItem[];
  maxPracticeItems?: number;
};
export type AdaptiveRuntimeStepKind = "teach-source-scenes" | "practice" | "review-due" | "review-scheduled" | "mastered" | "teacher-review";
export type AdaptiveLearningRuntimePlan = {
  schemaVersion: "adaptive-learning-runtime/1.0";
  learnerId: string;
  lessonId: string;
  contentScope: AdaptiveRuntimeInput["contentScope"];
  stepKind: AdaptiveRuntimeStepKind;
  adaptivePlan: AdaptiveTeachingPlan;
  storyboard: LessonStoryboardPlan;
  selectedScenes: TeachingScenePlan[];
  practiceSequence: PracticeSequence | null;
  selectedAssessmentItemIds: string[];
  issues: string[];
};

const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const isDate = (value: unknown): value is string => typeof value === "string" && Number.isFinite(Date.parse(value));
function blocked(input: AdaptiveRuntimeInput | null | undefined, issue: string): AdaptiveLearningRuntimePlan {
  const lessonId = isText(input?.lesson?.id) ? input!.lesson.id : "";
  const learnerId = isText(input?.learnerId) ? input!.learnerId : "";
  const adaptivePlan: AdaptiveTeachingPlan = {
    schemaVersion: "adaptive-teaching-plan/1.0", lessonId, action: "teacher-review",
    reasonCode: "runtime-input-rejected", explanation: "تعذر إعداد خطوة تعلم آمنة؛ تتطلب الحالة مراجعة المعلم.",
    sourceBlockIds: [], evidenceAttemptIds: [], independentSuccessCount: 0, independentSuccessStudyDays: 0, assistedSuccessCount: 0,
    masteryEstablished: false, requiresTeacherReview: true, issues: [issue],
  };
  return {
    schemaVersion: "adaptive-learning-runtime/1.0", learnerId, lessonId,
    contentScope: input?.contentScope === "learner-upload" ? "learner-upload" : "official-curriculum",
    stepKind: "teacher-review", adaptivePlan,
    storyboard: { schemaVersion: "lesson-storyboard/1.0", lessonId, scenes: [], sourceBlockCount: 0, coveredBlockCount: 0, issues: [{ code: "runtime-blocked", message: issue }] },
    selectedScenes: [], practiceSequence: null, selectedAssessmentItemIds: [], issues: [issue],
  };
}
function citationKey(citation: LearningCitation): string {
  const page = Number.isInteger(citation.pageNumber) ? `p${citation.pageNumber}` : (citation.section ?? "").trim();
  return `${citation.sourceId.trim()}:${page}`;
}
function blockKind(block: LearningBlock): "explanation" | "diagram" | "map" | "worked-example" | "vocabulary" | "exercise" | "other" {
  switch (block.type) {
    case "explanation": return "explanation";
    case "diagram": return "diagram";
    case "map": return "map";
    case "worked-example": return "worked-example";
    case "vocabulary": return "vocabulary";
    case "exercise": return "exercise";
    default: return "other";
  }
}

/**
 * Selects the next learner step from the exact lesson's cited blocks and
 * pre-approved assessment registry. Caller must supply authenticated learner
 * identity and already-authorized lesson/item records from a trusted server.
 */
export function createAdaptiveLearningRuntime(input: AdaptiveRuntimeInput): AdaptiveLearningRuntimePlan {
  if (!input || !isText(input.learnerId) || !isDate(input.now) ||
      !input.lesson || input.lesson.schemaVersion !== "universal-lesson/1.0" ||
      !isText(input.lesson.id) || !["official-curriculum", "learner-upload"].includes(input.contentScope) ||
      !Array.isArray(input.lesson.blocks) || !Array.isArray(input.attempts) || !Array.isArray(input.assessmentItems)) {
    return blocked(input, "بيانات المتعلم أو الدرس أو نطاق المحتوى غير صالحة.");
  }
  const lesson = input.lesson;
  if (!["approved", "published"].includes(lesson.status)) {
    return blocked(input, "لا يمكن تشغيل التعلم التكيفي قبل اعتماد الدرس.");
  }
  if (lesson.review?.required === true || !Array.isArray(lesson.blocks) || lesson.blocks.length === 0) {
    return blocked(input, "الدرس يحتاج مراجعة أو لا يحتوي كتل محتوى.");
  }
  const blockIds = lesson.blocks.map((block) => block?.id);
  if (lesson.blocks.some((block) => !block || !isText(block.id) || !Array.isArray(block.citations) ||
      block.citations.length === 0 || block.citations.some((citation) =>
        !citation || !isText(citation.sourceId) || !isText(citation.sourceTitle) ||
        (citation.pageNumber !== undefined && (!Number.isInteger(citation.pageNumber) || citation.pageNumber < 1)) ||
        (citation.section !== undefined && !isText(citation.section)))) ||
      new Set(blockIds).size !== blockIds.length) {
    return blocked(input, "توجد كتل محتوى مكررة أو بلا إحالات موثقة وصالحة.");
  }
  const blockById = new Map(lesson.blocks.map((block) => [block.id, block]));
  const exerciseIds = new Set(lesson.blocks.filter((block) => block.type === "exercise").map((block) => block.id));
  const itemIds = input.assessmentItems.map((item) => item?.id);
  if (input.assessmentItems.some((item) => !item || !isText(item.id) || item.lessonId !== lesson.id ||
      !isText(item.skillId) || !isText(item.sourceBlockId) || !exerciseIds.has(item.sourceBlockId) ||
      item.approved !== true || !Array.isArray(item.citationKeys) || item.citationKeys.length === 0 ||
      item.citationKeys.some((key) => !isText(key))) || new Set(itemIds).size !== itemIds.length) {
    return blocked(input, "سجل الأسئلة يجب أن يحتوي عناصر معتمدة وفريدة مرتبطة بكتل تدريب من الدرس نفسه.");
  }
  const itemById = new Map(input.assessmentItems.map((item) => [item.id, item]));
  const exerciseToItems = new Map<string, string[]>();
  for (const item of input.assessmentItems) {
    const sourceBlock = blockById.get(item.sourceBlockId)!;
    const sourceKeys = sourceBlock.citations.map(citationKey);
    if (item.citationKeys.some((key) => !sourceKeys.includes(key))) {
      return blocked(input, "إحالات السؤال لا تطابق إحالات كتلة التدريب الأصلية.");
    }
    const ids = exerciseToItems.get(item.sourceBlockId) ?? [];
    ids.push(item.id);
    exerciseToItems.set(item.sourceBlockId, ids);
  }
  const sourceBlocks = lesson.blocks.map((block) => ({
    id: block.id,
    kind: blockKind(block),
    citationKeys: block.citations.map(citationKey),
    ...(block.type === "exercise" ? { assessmentItemIds: exerciseToItems.get(block.id) ?? [] } : {}),
  }));
  const attempts = input.attempts.map((attempt) => {
    if (!attempt || !isText(attempt.id) || !isText(attempt.itemId) || attempt.learnerId !== input.learnerId ||
        !isDate(attempt.occurredAt) || Date.parse(attempt.occurredAt) > Date.parse(input.now) ||
        !Array.isArray(attempt.sourceBlockIds) || !itemById.has(attempt.itemId)) {
      return null;
    }
    const item = itemById.get(attempt.itemId)!;
    if (!attempt.sourceBlockIds.includes(item.sourceBlockId)) return null;
    return {
      id: attempt.id, itemId: attempt.itemId, occurredAt: attempt.occurredAt,
      result: attempt.result, assistance: attempt.assistance,
      ...(attempt.diagnosedError ? { diagnosedError: attempt.diagnosedError } : {}),
      sourceBlockIds: attempt.sourceBlockIds,
    } as AdaptiveAttempt;
  });
  if (attempts.some((attempt) => attempt === null)) {
    return blocked(input, "توجد محاولة غير صالحة أو تخص متعلماً آخر أو سؤالاً خارج سجل الدرس أو وقتاً مستقبلياً.");
  }
  const safeAttempts = attempts as AdaptiveAttempt[];
  const storyboard = createLessonStoryboardPlan(lesson);
  if (!isLessonStoryboardReady(storyboard)) {
    return blocked(input, "تعذر اعتماد مخطط المشاهد بسبب نقص تغطية المحتوى أو إحالات المصدر.");
  }
  const adaptivePlan = createAdaptiveTeachingPlan({
    lessonId: lesson.id, lessonStatus: lesson.status,
    officialCurriculum: input.contentScope === "official-curriculum",
    sourceBlocks, attempts: safeAttempts,
  });
  if (!isAdaptiveTeachingPlanSafe(adaptivePlan, blockIds as string[]) || adaptivePlan.requiresTeacherReview || adaptivePlan.issues.length) {
    return blocked(input, adaptivePlan.issues[0] ?? "محرك التكيّف أحال الحالة إلى مراجعة المعلم.");
  }
  const needsPractice = ["independent-check", "independent-recheck", "targeted-practice", "mastered"].includes(adaptivePlan.action);
  let practiceSequence: PracticeSequence | null = null;
  if (needsPractice) {
    const practiceAttempts: PracticeAttempt[] = input.attempts.map((attempt) => ({
      id: attempt.id, learnerId: attempt.learnerId, itemId: attempt.itemId,
      occurredAt: attempt.occurredAt,
      outcome: attempt.result === "needs-review" ? "needs-review" : attempt.result,
      assistance: attempt.assistance,
    }));
    const practiceInput = {
      learnerId: input.learnerId, lessonId: lesson.id, lessonStatus: lesson.status,
      now: input.now, items: input.assessmentItems, attempts: practiceAttempts,
      ...(input.maxPracticeItems !== undefined ? { maxItems: input.maxPracticeItems } : {}),
    };
    const practiceResult = createSourceGroundedAdaptivePracticeSequence(practiceInput, lesson);
    if (practiceResult.status !== "ready") {
      return blocked(input, practiceResult.sourceIssues[0]?.message ?? "تعذر التحقق من مصادر عناصر التدريب.");
    }
    practiceSequence = practiceResult.sequence;
    const waitingForDueItem = practiceSequence.selected.length === 0 && Boolean(practiceSequence.nextDueAt);
    if (practiceSequence.issues.length > 0 && adaptivePlan.action !== "mastered" && !waitingForDueItem) {
      return blocked(input, practiceSequence.issues[0] ?? "تعذر التحقق من قائمة التدريب المختارة.");
    }
  }
  const selectedAssessmentItemIds = practiceSequence?.selected.map((item) => item.itemId) ?? [];
  let stepKind: AdaptiveRuntimeStepKind;
  if (adaptivePlan.action === "teacher-review") stepKind = "teacher-review";
  else if (adaptivePlan.action === "mastered") {
    const selectedPriorities = practiceSequence?.selected.map((item) => item.priority) ?? [];
    stepKind = selectedPriorities.length === 0 ? "mastered"
      : selectedPriorities.every((priority) => priority === "overdue-review") ? "review-due" : "practice";
  }
  else if (needsPractice && practiceSequence?.selected.length === 0 && practiceSequence.nextDueAt) stepKind = "review-scheduled";
  else if (needsPractice) stepKind = "practice";
  else stepKind = "teach-source-scenes";
  const selectedScenes = stepKind === "teach-source-scenes"
    ? storyboard.scenes.filter((scene) => scene.sourceBlockIds.some((id) => adaptivePlan.sourceBlockIds.includes(id)))
    : [];
  if (stepKind === "teach-source-scenes" && selectedScenes.length === 0) {
    return blocked(input, "لم يُعثر على مشاهد موثقة للخطوة التعليمية المختارة.");
  }
  return {
    schemaVersion: "adaptive-learning-runtime/1.0",
    learnerId: input.learnerId, lessonId: lesson.id, contentScope: input.contentScope,
    stepKind, adaptivePlan, storyboard, selectedScenes, practiceSequence,
    selectedAssessmentItemIds, issues: [],
  };
}

/** Recomputes the pure plan and compares the complete output to detect tampering. */
export function isAdaptiveLearningRuntimePlanSafe(plan: AdaptiveLearningRuntimePlan, input: AdaptiveRuntimeInput): boolean {
  if (!plan || plan.schemaVersion !== "adaptive-learning-runtime/1.0" ||
      !isText(plan.learnerId) || !isText(plan.lessonId)) return false;
  const expected = createAdaptiveLearningRuntime(input);
  return JSON.stringify(plan) === JSON.stringify(expected);
}
