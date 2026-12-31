import type { UniversalLesson } from "./learning-content";
import { validateUniversalLesson } from "./lesson-validation";
import type { AssessmentFeedback } from "./assessment-feedback";
import { validateQuestionBankItem, type QuestionBankItem } from "./question-bank";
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
    /** Set when the activity item is a separately approved question-bank record. */
    skillId?: string;
    questionVersion?: number;
  }>;
};

export type ActivityBlueprintBuildResult =
  | { ok: true; blueprint: ApprovedAssessmentActivityBlueprint }
  | { ok: false; issues: string[] };

export type ApprovedAssessmentQuestionLink = {
  question: QuestionBankItem;
  sourceBlockId: string;
  /** Teacher-selected curriculum skill; it must belong to the approved question. */
  skillId: string;
};

/**
 * Derives the activity allow-list from the reviewed lesson itself.
 * The caller must load this lesson and its approval metadata from a trusted
 * server store; passing a browser-authored lesson does not confer approval.
 */
export function buildApprovedAssessmentActivityBlueprint(
  lesson: unknown,
  approvedQuestionLinks?: ApprovedAssessmentQuestionLink[],
): ActivityBlueprintBuildResult {
  if (!validateUniversalLesson(lesson)) return { ok: false, issues: ["بنية الدرس أو مراجع أدلة التمارين غير صالحة."] };
  const value = lesson as UniversalLesson;
  const approvedBy = value.review?.reviewedBy;
  const approvedAt = value.review?.reviewedAt;
  if ((value.status !== "approved" && value.status !== "published") ||
      value.review?.required !== false ||
      typeof approvedBy !== "string" || !approvedBy.trim() ||
      typeof approvedAt !== "string" || !Number.isFinite(Date.parse(approvedAt)) ||
      !Array.isArray(value.blocks)) {
    return { ok: false, issues: ["لا يمكن إنشاء مخطط نشاط دون درس معتمد وبيانات مراجعة موثوقة."] };
  }
  const blockIds = new Set(value.blocks.map(block => block?.id).filter((id): id is string => typeof id === "string"));
  const exercises = value.blocks.filter((block): block is Extract<UniversalLesson["blocks"][number], { type: "exercise" }> =>
    block?.type === "exercise");
  const eligible = exercises.filter(block => block.learningMode !== undefined);
  if (approvedQuestionLinks !== undefined) {
    if (!Array.isArray(approvedQuestionLinks) || approvedQuestionLinks.length === 0 || approvedQuestionLinks.length > 500) {
      return { ok: false, issues: ["اربط عناصر بنك أسئلة معتمدة بتمارين الدرس قبل إنشاء مخطط النشاط."] };
    }
    const ids = approvedQuestionLinks.map(link => link?.question?.id);
    if (approvedQuestionLinks.some(link => !link || !validateQuestionBankItem(link.question) ||
        link.question.lifecycle !== "approved" || link.question.lessonId !== value.id ||
        !["subjectId", "curriculumId", "gradeId"].every(key =>
          (link.question as unknown as Record<string, unknown>)[key] ===
          (value.curriculum as unknown as Record<string, unknown>)[key === "subjectId" ? "subjectId" : key === "curriculumId" ? "curriculumId" : "gradeId"]) ||
        !blockIds.has(link.sourceBlockId) || typeof link.skillId !== "string" || !link.skillId.trim() ||
        !link.question.skillIds.includes(link.skillId)) ||
        new Set(ids).size !== ids.length) {
      return { ok: false, issues: ["توجد روابط أسئلة مكررة أو سؤال غير معتمد أو غير مطابق لنطاق الدرس أو المهارة المحددة."] };
    }
    const items: ApprovedAssessmentActivityBlueprint["items"] = [];
    const issues: string[] = [];
    for (const link of approvedQuestionLinks) {
      const exercise = value.blocks.find(block => block.id === link.sourceBlockId);
      if (!exercise || exercise.type !== "exercise" ||
          !exercise.citations.some(citation => citation.bookRole === "activity" || citation.bookRole === "workbook") ||
          !exercise.learningMode ||
          !["retrieval", "practice", "transfer"].includes(exercise.learningMode) ||
          !Array.isArray(exercise.skillIds) || !exercise.skillIds.includes(link.skillId)) {
        issues.push("السؤال " + link.question.id + " لا يشير إلى تمرين له نمط تعلم معتمد.");
        continue;
      }
      const linkedEvidence = exercise.evidenceBlockIds ?? [];
      if (!linkedEvidence.length || new Set(linkedEvidence).size !== linkedEvidence.length ||
          linkedEvidence.some(id => {
            const evidence = value.blocks.find(block => block.id === id);
            return !evidence || evidence.id === exercise.id || evidence.type === "exercise" ||
              !evidence.citations.some(citation => citation.bookRole === "student");
          })) {
        issues.push("التمرين " + exercise.id + " يفتقر إلى كتل شرح موثقة وصحيحة من الدرس.");
        continue;
      }
      const citationKey = (citation: UniversalLesson["blocks"][number]["citations"][number]) =>
        citation.sourceId + ":" + (Number.isInteger(citation.pageNumber)
          ? "page:" + citation.pageNumber : "section:" + (citation.section ?? ""));
      const exerciseRefs = new Set(exercise.citations.map(citationKey));
      const teachingRefs = new Set(linkedEvidence.flatMap(id =>
        value.blocks.find(block => block.id === id)!.citations.map(citationKey)));
      const allowedQuestionRefs = new Set([...exerciseRefs, ...teachingRefs]);
      if (!link.question.sourceRefs.length ||
          !link.question.sourceRefs.every(reference => allowedQuestionRefs.has(reference)) ||
          !link.question.sourceRefs.some(reference => teachingRefs.has(reference))) {
        issues.push("إحالات السؤال " + link.question.id + " يجب أن تطابق مصادر التمرين وكتل الشرح المحددة، وأن تتضمن دليلاً من كتاب الطالب.");
        continue;
      }
      const exerciseEditions = new Set(exercise.citations.map(c => c.edition).filter((v): v is string => Boolean(v)));
      const teachingEditions = new Set(linkedEvidence.flatMap(id =>
        value.blocks.find(block => block.id === id)!.citations.map(citation => citation.edition).filter((edition): edition is string => Boolean(edition))));
      if (exercise.citations.some(citation => !citation.edition?.trim()) ||
          linkedEvidence.some(id => value.blocks.find(block => block.id === id)!.citations.some(citation => !citation.edition?.trim())) ||
          exerciseEditions.size !== 1 || teachingEditions.size !== 1 ||
          [...teachingEditions][0] !== [...exerciseEditions][0] ||
          link.question.textbookEditionId !== [...exerciseEditions][0]) {
        issues.push("طبعة السؤال " + link.question.id + " لا تطابق طبعة مصدر التمرين.");
        continue;
      }
      items.push({
        itemId: link.question.id,
        sourceBlockId: exercise.id,
        learningMode: exercise.learningMode,
        skillId: link.skillId,
        questionVersion: link.question.version,
      });
    }
    if (issues.length) return { ok: false, issues };
    return { ok: true, blueprint: {
      schemaVersion: "assessment-activity-blueprint/1.0",
      blueprintId: "activity:" + value.id + ":" + approvedAt,
      lessonId: value.id,
      status: "approved",
      approvedBy,
      approvedAt,
      items,
    } };
  }
  if (!eligible.length) return { ok: false, issues: ["لا توجد تمارين تحمل نمط تعلم مؤلفاً ومعتمداً."] };
  const issues: string[] = [];
  for (const exercise of eligible) {
    if (!["retrieval", "practice", "transfer"].includes(exercise.learningMode ?? "") ||
        !Array.isArray(exercise.evidenceBlockIds) || !exercise.evidenceBlockIds.length ||
        new Set(exercise.evidenceBlockIds).size !== exercise.evidenceBlockIds.length ||
        exercise.evidenceBlockIds.some(id => {
          const evidence = value.blocks.find(block => block.id === id);
          return !evidence || evidence.id === exercise.id || evidence.type === "exercise" ||
            !evidence.citations.some(citation => citation.bookRole === "student");
        })) {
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
  questionVersion?: number;
  skillId?: string;
  responseTimeMs?: number;
  selfConfidence?: number;
};

export type AssessmentLedgerBridgeResult =
  | { accepted: true; append: LearningProgressAppendResult; sourceBlockIds: string[] }
  | { accepted: false; issues: string[] };

function activitySkillContains(lesson: UniversalLesson, exerciseId: string, skillId: string | undefined): boolean {
  if (!skillId) return false;
  const exercise = lesson.blocks.find(block => block.id === exerciseId);
  return Boolean(exercise && exercise.type === "exercise" &&
    Array.isArray(exercise.skillIds) && exercise.skillIds.includes(skillId));
}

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
  if ((typedLesson.status !== "approved" && typedLesson.status !== "published") ||
      typedLesson.review?.required !== false ||
      typeof typedLesson.review.reviewedBy !== "string" || !typedLesson.review.reviewedBy.trim() ||
      !Number.isFinite(Date.parse(typedLesson.review.reviewedAt ?? ""))) {
    return fail("لا يمكن تسجيل دليل إتقان من درس غير معتمد أو ما زالت بوابة مراجعته مفتوحة.");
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
      blueprint.approvedBy !== typedLesson.review.reviewedBy ||
      blueprint.approvedAt !== typedLesson.review.reviewedAt ||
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
      approvedItem.learningMode !== context.learningMode ||
      (approvedItem.questionVersion !== undefined && approvedItem.questionVersion !== context.questionVersion) ||
      (approvedItem.skillId !== undefined && (
        approvedItem.skillId !== context.skillId ||
        !activitySkillContains(typedLesson, context.activitySourceBlockId, context.skillId)
      ))) {
    return fail("السؤال أو نوع التعلم أو كتلة المصدر لا تطابق مخطط النشاط المعتمد.");
  }

  const blockIds = new Set(typedLesson.blocks.map(block => block.id));
  const activityBlock = typedLesson.blocks.find(block => block.id === context.activitySourceBlockId);
  if (!activityBlock || activityBlock.type !== "exercise") {
    return fail("معرّف النشاط لا يشير إلى كتلة تمرين معتمدة داخل الدرس.");
  }
  const linkedEvidenceIds = activityBlock.evidenceBlockIds ?? [];
  if (!linkedEvidenceIds.length || new Set(linkedEvidenceIds).size !== linkedEvidenceIds.length ||
      linkedEvidenceIds.some(id => {
        const evidence = typedLesson.blocks.find(block => block.id === id);
        return !evidence || evidence.id === activityBlock.id || evidence.type === "exercise" ||
          !evidence.citations.some(citation => citation.bookRole === "student");
      }) || activityBlock.learningMode !== context.learningMode) {
    return fail("تمرين التقييم لا يحمل كتل دليل تعليمية صالحة أو أن نمط المحاولة لا يطابق نمط التمرين.");
  }
  const linkedEvidenceSet = new Set(linkedEvidenceIds);
  const sourceBlockIds = [context.activitySourceBlockId, ...linkedEvidenceIds];
  const criteriaWithoutBlockEvidence = typedFeedback.criteria.filter(criterion =>
    !(criterion.sourceRefs ?? []).some(reference => linkedEvidenceSet.has(reference))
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
