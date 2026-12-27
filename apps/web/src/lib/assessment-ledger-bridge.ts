import type { UniversalLesson } from "./learning-content";
import { validateUniversalLesson } from "./lesson-validation";
import type { AssessmentFeedback } from "./assessment-feedback";
import {
  appendLearningProgressEvent,
  isLearningProgressLedgerSafe,
  type LearningProgressLedger,
  type LearningProgressAppendResult,
} from "./learning-progress-ledger";
import { canFinalizeAssessmentAgainstLesson } from "./assessment-source-traceability";

export type ApprovedAssessmentActivityBlueprint = {
  schemaVersion: "assessment-activity-blueprint/1.0";
  blueprintId: string;
  lessonId: string;
  status: "approved";
  approvedBy: string;
  approvedAt: string;
  items: Array<{
    itemId: string;
    sourceBlockId: string;
    learningMode: "retrieval" | "practice" | "transfer";
  }>;
};

export type ActivityBlueprintBuildResult =
  | { ok: true; blueprint: ApprovedAssessmentActivityBlueprint }
  | { ok: false; issues: string[] };

/**
 * Derives the activity allow-list from the reviewed lesson itself.
 * The caller must load this lesson and its approval metadata from a trusted
 * server store; passing a browser-authored lesson does not confer approval.
 */
export function buildApprovedAssessmentActivityBlueprint(
  lesson: unknown,
): ActivityBlueprintBuildResult {
  if (!validateUniversalLesson(lesson)) return { ok: false, issues: ["بنية الدرس أو مراجع أدلة التمارين غير صالحة."] };
  const value = lesson as UniversalLesson;
  const approvedBy = value.review?.reviewedBy;
  const approvedAt = value.review?.reviewedAt;
  if ((value.status !== "approved" && value.status !== "published") ||
      typeof approvedBy !== "string" || !approvedBy.trim() ||
      typeof approvedAt !== "string" || !Number.isFinite(Date.parse(approvedAt)) ||
      !Array.isArray(value.blocks)) {
    return { ok: false, issues: ["لا يمكن إنشاء مخطط نشاط دون درس معتمد وبيانات مراجعة موثوقة."] };
  }
  const blockIds = new Set(value.blocks.map(block => block?.id).filter((id): id is string => typeof id === "string"));
  const exercises = value.blocks.filter((block): block is Extract<UniversalLesson["blocks"][number], { type: "exercise" }> =>
    block?.type === "exercise");
  const eligible = exercises.filter(block => block.learningMode !== undefined);
  if (!eligible.length) return { ok: false, issues: ["لا توجد تمارين تحمل نمط تعلم مؤلفاً ومعتمداً."] };
  const issues: string[] = [];
  for (const exercise of eligible) {
    if (!["retrieval", "practice", "transfer"].includes(exercise.learningMode ?? "") ||
        !Array.isArray(exercise.evidenceBlockIds) || !exercise.evidenceBlockIds.length ||
        exercise.evidenceBlockIds.some(id => !blockIds.has(id) || id === exercise.id)) {
      issues.push("التمرين " + exercise.id + " يفتقد كتل دليل دقيقة أو يحمل نمط تعلم غير صالح.");
    }
  }
  if (issues.length) return { ok: false, issues };
  return { ok: true, blueprint: {
    schemaVersion: "assessment-activity-blueprint/1.0",
    blueprintId: "activity:" + value.id + ":" + approvedAt,
    lessonId: value.id,
    status: "approved",
    approvedBy,
    approvedAt,
    items: eligible.map(exercise => ({
      itemId: exercise.id,
      sourceBlockId: exercise.id,
      learningMode: exercise.learningMode!,
    })),
  } };
}

export type AssessmentLedgerBridgeContext = {
  learnerId: string;
  lessonId: string;
  contentScope: "official-curriculum" | "learner-upload";
  actorId: string;
  itemId: string;
  /** Exercise block selected by the approved activity blueprint for this item. */
  activitySourceBlockId: string;
  /** Server-loaded, teacher-approved activity blueprint; never accept a client-authored copy as authority. */
  activityBlueprint: ApprovedAssessmentActivityBlueprint;
  occurredAt: string;
  recordedAt: string;
  assistance: "none" | "hint" | "guided";
  learningMode: "retrieval" | "practice" | "transfer";
  responseTimeMs?: number;
  selfConfidence?: number;
};

export type AssessmentLedgerBridgeResult =
  | { accepted: true; append: LearningProgressAppendResult; sourceBlockIds: string[] }
  | { accepted: false; issues: string[] };

/**
 * The only supported bridge from finalized assessment feedback into the
 * append-only progress ledger. It deliberately requires exact lesson block
 * IDs (not merely book/page citation IDs) for every assessed criterion.
 *
 * Identity and recordedAt must be supplied by the trusted server boundary.
 * This pure function validates consistency; it is not an authorization layer.
 */
export function appendFinalizedAssessmentToLedger(
  feedback: unknown,
  lesson: unknown,
  ledger: unknown,
  context: AssessmentLedgerBridgeContext,
): AssessmentLedgerBridgeResult {
  const fail = (...issues: string[]): AssessmentLedgerBridgeResult => ({ accepted: false, issues });
  if (!canFinalizeAssessmentAgainstLesson(feedback, lesson)) {
    return fail("التقييم غير نهائي أو لا يجتاز فحص سلامة المصدر؛ لم يُسجل في سجل التقدم.");
  }
  if (!lesson || typeof lesson !== "object" || !Array.isArray((lesson as UniversalLesson).blocks)) {
    return fail("بنية الدرس غير صالحة.");
  }
  const typedLesson = lesson as UniversalLesson;
  if (typedLesson.status !== "approved" && typedLesson.status !== "published") {
    return fail("لا يمكن تسجيل دليل إتقان من درس غير معتمد أو غير منشور.");
  }
  const typedFeedback = feedback as AssessmentFeedback;
  if (!context || ![context.learnerId, context.lessonId, context.actorId, context.itemId].every(
    value => typeof value === "string" && value.trim().length > 0
  ) || context.lessonId !== typedLesson.id ||
      !["official-curriculum", "learner-upload"].includes(context.contentScope) ||
      typeof context.activitySourceBlockId !== "string" || !context.activitySourceBlockId.trim() ||
      !["none", "hint", "guided"].includes(context.assistance) ||
      !["retrieval", "practice", "transfer"].includes(context.learningMode) ||
      !Number.isFinite(Date.parse(context.occurredAt)) ||
      !Number.isFinite(Date.parse(context.recordedAt)) ||
      Date.parse(context.occurredAt) > Date.parse(context.recordedAt) ||
      Date.parse(context.recordedAt) > Date.now() ||
      (context.responseTimeMs !== undefined && (!Number.isFinite(context.responseTimeMs) || context.responseTimeMs < 0)) ||
      (context.selfConfidence !== undefined && (!Number.isFinite(context.selfConfidence) || context.selfConfidence < 0 || context.selfConfidence > 1))) {
    return fail("سياق المحاولة أو هوية الفاعل أو التوقيت أو بيانات النشاط غير صالحة.");
  }
  const existingLedger = ledger as LearningProgressLedger;
  if (!isLearningProgressLedgerSafe(existingLedger, context.recordedAt) ||
      existingLedger.learnerId !== context.learnerId ||
      existingLedger.lessonId !== context.lessonId ||
      existingLedger.contentScope !== context.contentScope) {
    return fail("سجل التقدم غير صالح أو لا يطابق الطالب والدرس ونطاق المحتوى.");
  }

  const blueprint = context.activityBlueprint;
  if (!blueprint || blueprint.schemaVersion !== "assessment-activity-blueprint/1.0" ||
      blueprint.status !== "approved" || blueprint.lessonId !== typedLesson.id ||
      typeof blueprint.blueprintId !== "string" || !blueprint.blueprintId.trim() ||
      typeof blueprint.approvedBy !== "string" || !blueprint.approvedBy.trim() ||
      !Number.isFinite(Date.parse(blueprint.approvedAt)) ||
      Date.parse(blueprint.approvedAt) > Date.parse(context.recordedAt) ||
      !Array.isArray(blueprint.items) || blueprint.items.length === 0 ||
      new Set(blueprint.items.map(item => item?.itemId)).size !== blueprint.items.length ||
      blueprint.items.some(item => !item || typeof item.itemId !== "string" || !item.itemId.trim() ||
        typeof item.sourceBlockId !== "string" || !item.sourceBlockId.trim() ||
        !["retrieval", "practice", "transfer"].includes(item.learningMode))) {
    return fail("مخطط النشاط غير معتمد أو غير صالح أو لا يعود إلى الدرس الجاري.");
  }
  const approvedItem = blueprint.items.find(item => item.itemId === context.itemId);
  if (!approvedItem || approvedItem.sourceBlockId !== context.activitySourceBlockId ||
      approvedItem.learningMode !== context.learningMode) {
    return fail("السؤال أو نوع التعلم أو كتلة المصدر لا تطابق مخطط النشاط المعتمد.");
  }

  const blockIds = new Set(typedLesson.blocks.map(block => block.id));
  const activityBlock = typedLesson.blocks.find(block => block.id === context.activitySourceBlockId);
  if (!activityBlock || activityBlock.type !== "exercise") {
    return fail("معرّف النشاط لا يشير إلى كتلة تمرين معتمدة داخل الدرس.");
  }
  const sourceBlockIds = [...new Set(typedFeedback.criteria.flatMap(criterion =>
    (criterion.sourceRefs ?? []).filter(reference => blockIds.has(reference))
  ))].sort();
  const criteriaWithoutBlockEvidence = typedFeedback.criteria.filter(criterion =>
    // The activity block alone proves which exercise was answered, not which
    // taught concept supports the criterion. Require a distinct lesson block.
    !(criterion.sourceRefs ?? []).some(reference => {
      const sourceBlock = typedLesson.blocks.find(block => block.id === reference);
      return Boolean(sourceBlock && sourceBlock.type !== "exercise" && reference !== context.activitySourceBlockId);
    })
  );
  const criteriaWithoutActivityEvidence = typedFeedback.criteria.filter(criterion =>
    !(criterion.sourceRefs ?? []).includes(context.activitySourceBlockId)
  );
  if (!sourceBlockIds.length || criteriaWithoutBlockEvidence.length || criteriaWithoutActivityEvidence.length) {
    return fail("كل معيار تقييم يجب أن يرتبط بكتلة محتوى حقيقية وبكتلة التمرين المحددة في مخطط النشاط؛ إحالة الكتاب أو الصفحة وحدها لا تكفي.");
  }

  const event = {
    schemaVersion: "learning-progress-event/1.0" as const,
    eventId: typedFeedback.attemptId,
    sequence: existingLedger.events.find(existing => existing.eventId === typedFeedback.attemptId)?.sequence ?? existingLedger.events.length + 1,
    learnerId: context.learnerId,
    lessonId: context.lessonId,
    contentScope: context.contentScope,
    actorId: context.actorId,
    actorRole: "learner" as const,
    occurredAt: context.occurredAt,
    recordedAt: context.recordedAt,
    eventType: "assessment-attempt-recorded" as const,
    payload: {
      itemId: context.itemId,
      result: typedFeedback.verdict as "correct" | "partially-correct" | "incorrect",
      assistance: context.assistance,
      sourceBlockIds,
      learningMode: context.learningMode,
      ...(context.responseTimeMs === undefined ? {} : { responseTimeMs: context.responseTimeMs }),
      ...(context.selfConfidence === undefined ? {} : { selfConfidence: context.selfConfidence }),
    },
  };
  const append = appendLearningProgressEvent(existingLedger, event, context.recordedAt);
  if (append.status === "rejected") return fail(...append.issues);
  return { accepted: true, append, sourceBlockIds };
}
