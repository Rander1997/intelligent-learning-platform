import type { AdaptiveAttempt, AdaptiveErrorCode } from "./adaptive-teaching-engine";

export type LearningContentScope = "official-curriculum" | "learner-upload";
export type LearningProgressActorRole = "learner" | "teacher" | "system";
export type LearningProgressEventType =
  | "assessment-attempt-recorded"
  | "hint-used"
  | "scene-viewed"
  | "lesson-step-completed"
  | "teacher-review-recorded";

type EventBase = {
  schemaVersion: "learning-progress-event/1.0";
  eventId: string;
  sequence: number;
  learnerId: string;
  lessonId: string;
  contentScope: LearningContentScope;
  actorId: string;
  actorRole: LearningProgressActorRole;
  occurredAt: string;
  recordedAt: string;
};
export type LearningProgressEvent =
  | (EventBase & {
      eventType: "assessment-attempt-recorded";
      payload: {
        itemId: string;
        result: AdaptiveAttempt["result"];
        assistance: AdaptiveAttempt["assistance"];
        sourceBlockIds: string[];
        learningMode?: "retrieval" | "practice" | "transfer";
        responseTimeMs?: number;
        selfConfidence?: number;
        diagnosedError?: AdaptiveErrorCode;
      };
    })
  | (EventBase & { eventType: "hint-used"; payload: { itemId: string; hintId: string; sourceBlockId: string } })
  | (EventBase & { eventType: "scene-viewed"; payload: { sceneId: string; sourceBlockIds: string[] } })
  | (EventBase & { eventType: "lesson-step-completed"; payload: { stepId: string; stepKind: string; sourceBlockIds: string[] } })
  | (EventBase & { eventType: "teacher-review-recorded"; payload: { targetEventId: string; decision: "resolved" | "needs-review"; resolvedResult?: Exclude<AdaptiveAttempt["result"], "needs-review">; note?: string } });

export type LearningProgressLedger = {
  schemaVersion: "learning-progress-ledger/1.0";
  learnerId: string;
  lessonId: string;
  contentScope: LearningContentScope;
  events: LearningProgressEvent[];
};
export type LearningProgressAppendResult = {
  status: "appended" | "duplicate" | "rejected";
  ledger: LearningProgressLedger;
  issues: string[];
};
export type LearningProgressProjection = {
  attempts: (AdaptiveAttempt & { learnerId: string })[];
  ignoredEventCount: number;
  issues: string[];
};
export type LearningProgressLedgerInput = {
  learnerId: string;
  lessonId: string;
  contentScope: LearningContentScope;
  now: string;
};

const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const isDate = (value: unknown): value is string => typeof value === "string" && Number.isFinite(Date.parse(value));
const isScope = (value: unknown): value is LearningContentScope =>
  value === "official-curriculum" || value === "learner-upload";
const eventKey = (event: LearningProgressEvent) => JSON.stringify(event);

export function createLearningProgressLedger(input: LearningProgressLedgerInput): LearningProgressLedger {
  return {
    schemaVersion: "learning-progress-ledger/1.0",
    learnerId: input?.learnerId ?? "",
    lessonId: input?.lessonId ?? "",
    contentScope: isScope(input?.contentScope) ? input.contentScope : "official-curriculum",
    events: [],
  };
}

function validEvent(event: LearningProgressEvent, ledger: LearningProgressLedger, now: string): string[] {
  const issues: string[] = [];
  if (!event || event.schemaVersion !== "learning-progress-event/1.0" ||
      !isText(event.eventId) || !Number.isInteger(event.sequence) || event.sequence < 1 ||
      event.learnerId !== ledger.learnerId || event.lessonId !== ledger.lessonId ||
      event.contentScope !== ledger.contentScope || !isText(event.actorId) ||
      !["learner", "teacher", "system"].includes(event.actorRole) ||
      !isDate(event.occurredAt) || !isDate(event.recordedAt) ||
      Date.parse(event.occurredAt) > Date.parse(now) || Date.parse(event.recordedAt) > Date.parse(now) ||
      Date.parse(event.recordedAt) < Date.parse(event.occurredAt) ||
      !event.payload || typeof event.payload !== "object" || Array.isArray(event.payload)) {
    issues.push("حدث التقدم غير صالح أو خارج نطاق الطالب/الدرس أو يحمل توقيتاً غير موثوق.");
    return issues;
  }
  switch (event.eventType) {
    case "assessment-attempt-recorded": {
      const p = event.payload;
      if (!isText(p.itemId) || !["correct", "partially-correct", "incorrect", "needs-review"].includes(p.result) ||
          !["none", "hint", "guided"].includes(p.assistance) || !Array.isArray(p.sourceBlockIds) ||
          p.sourceBlockIds.length === 0 || p.sourceBlockIds.some((id) => !isText(id)) ||
          new Set(p.sourceBlockIds).size !== p.sourceBlockIds.length ||
          (p.learningMode !== undefined && !["retrieval", "practice", "transfer"].includes(p.learningMode)) ||
          (p.responseTimeMs !== undefined && (!Number.isFinite(p.responseTimeMs) || p.responseTimeMs < 0)) ||
          (p.selfConfidence !== undefined && (!Number.isFinite(p.selfConfidence) || p.selfConfidence < 0 || p.selfConfidence > 1)) ||
          (p.diagnosedError !== undefined && !["concept", "procedure", "vocabulary", "representation", "calculation", "reading", "unknown"].includes(p.diagnosedError))) {
        issues.push("بيانات محاولة التقييم غير مكتملة.");
      }
      if (p.result === "needs-review" && event.actorRole !== "teacher" && event.actorRole !== "system") {
        issues.push("لا يمكن للطالب تعيين نتيجة تحتاج مراجعة المعلم.");
      }
      if (p.diagnosedError !== undefined && event.actorRole !== "teacher" && event.actorRole !== "system") {
        issues.push("تشخيص نوع الخطأ يتطلب معلماً أو خدمة تقييم موثوقة.");
      }
      break;
    }
    case "hint-used":
      if (!isText(event.payload.itemId) || !isText(event.payload.hintId) || !isText(event.payload.sourceBlockId))
        issues.push("حدث استخدام التلميح يفتقر إلى معرّفات السؤال والتلميح والمصدر.");
      break;
    case "scene-viewed":
      if (!isText(event.payload.sceneId) || !Array.isArray(event.payload.sourceBlockIds) ||
          event.payload.sourceBlockIds.length === 0 || event.payload.sourceBlockIds.some((id) => !isText(id)))
        issues.push("حدث مشاهدة المشهد يفتقر إلى مشهد وكتل مصدر صالحة.");
      break;
    case "lesson-step-completed":
      if (!isText(event.payload.stepId) || !isText(event.payload.stepKind) ||
          !Array.isArray(event.payload.sourceBlockIds) || event.payload.sourceBlockIds.some((id) => !isText(id)))
        issues.push("حدث إكمال الخطوة التعليمية غير صالح.");
      break;
    case "teacher-review-recorded":
      if (event.actorRole !== "teacher" || !isText(event.payload.targetEventId) ||
          !["resolved", "needs-review"].includes(event.payload.decision) ||
          (event.payload.decision === "resolved" && !["correct", "partially-correct", "incorrect"].includes(event.payload.resolvedResult ?? "")) ||
          (event.payload.decision === "needs-review" && event.payload.resolvedResult !== undefined) ||
          (event.payload.note !== undefined && !isText(event.payload.note)))
        issues.push("قرار مراجعة المعلم يتطلب هوية معلم وحدثاً مستهدفاً وقراراً صالحاً.");
      break;
    default:
      issues.push("نوع حدث التقدم غير مدعوم.");
  }
  return issues;
}

/**
 * Pure append-only reducer. Persistence, server identity, authorization,
 * concurrency control and durable idempotency remain responsibilities of the storage adapter.
 */
export function appendLearningProgressEvent(
  ledger: LearningProgressLedger,
  event: LearningProgressEvent,
  now: string,
): LearningProgressAppendResult {
  const safeLedger = ledger && ledger.schemaVersion === "learning-progress-ledger/1.0" &&
    isText(ledger.learnerId) && isText(ledger.lessonId) && isScope(ledger.contentScope) &&
    Array.isArray(ledger.events) ? ledger : null;
  if (!safeLedger || !isDate(now) || !isLearningProgressLedgerSafe(safeLedger, now)) {
    const fallback = safeLedger ?? createLearningProgressLedger({
      learnerId: "", lessonId: "", contentScope: "official-curriculum", now,
    });
    return { status: "rejected", ledger: fallback, issues: ["سجل التقدم أو ساعة الخادم غير صالحين."] };
  }
  const existing = safeLedger.events.find((candidate) => candidate.eventId === event?.eventId);
  if (existing) {
    if (eventKey(existing) === eventKey(event)) return { status: "duplicate", ledger: safeLedger, issues: [] };
    return { status: "rejected", ledger: safeLedger, issues: ["تعارض معرّف الحدث: لا يمكن استبدال حدث سابق ببيانات مختلفة."] };
  }
  const issues = validEvent(event, safeLedger, now);
  if (issues.length) return { status: "rejected", ledger: safeLedger, issues };
  const expectedSequence = safeLedger.events.length + 1;
  if (event.sequence !== expectedSequence) {
    return { status: "rejected", ledger: safeLedger, issues: ["تسلسل الأحداث غير متصل؛ يجب إعادة التحميل قبل الإضافة."] };
  }
  const previousEvent = safeLedger.events[safeLedger.events.length - 1];
  if (previousEvent && Date.parse(event.recordedAt) < Date.parse(previousEvent.recordedAt)) {
    return { status: "rejected", ledger: safeLedger, issues: ["وقت تسجيل الحدث يسبق آخر حدث محفوظ؛ يجب استخدام ساعة الخادم." ] };
  }
  if (safeLedger.events.some((candidate) => candidate.sequence === event.sequence)) {
    return { status: "rejected", ledger: safeLedger, issues: ["رقم تسلسل الحدث مستخدم مسبقاً."] };
  }
  if (event.eventType === "teacher-review-recorded") {
    const target = safeLedger.events.find((candidate) => candidate.eventId === event.payload.targetEventId &&
      candidate.eventType === "assessment-attempt-recorded");
    if (!target || Date.parse(event.occurredAt) < Date.parse(target.occurredAt) ||
        Date.parse(event.recordedAt) < Date.parse(target.recordedAt)) {
      return { status: "rejected", ledger: safeLedger, issues: ["قرار المعلم يشير إلى محاولة غير موجودة أو يسبق توقيتها."] };
    }
  }
  return {
    status: "appended",
    ledger: { ...safeLedger, events: [...safeLedger.events, event] },
    issues: [],
  };
}

/** Projects only assessment events into the adaptive engine's evidence contract. */
export function projectLearningProgressToAdaptiveAttempts(
  ledger: LearningProgressLedger,
  scope: LearningProgressLedgerInput,
): LearningProgressProjection {
  if (!scope || !isDate(scope.now) || !ledger || ledger.schemaVersion !== "learning-progress-ledger/1.0" ||
      ledger.learnerId !== scope.learnerId || ledger.lessonId !== scope.lessonId ||
      ledger.contentScope !== scope?.contentScope || !Array.isArray(ledger.events) ||
      !isLearningProgressLedgerSafe(ledger, scope.now)) {
    return { attempts: [], ignoredEventCount: 0, issues: ["سجل التقدم لا يطابق نطاق الطالب والدرس المطلوب."] };
  }
  const attempts: (AdaptiveAttempt & { learnerId: string })[] = [];
  const issues: string[] = [];
  let ignoredEventCount = 0;
  const latestTeacherDecision = new Map<string, LearningProgressEvent & { eventType: "teacher-review-recorded" }>();
  for (const event of ledger.events) {
    if (event.eventType === "teacher-review-recorded") latestTeacherDecision.set(event.payload.targetEventId, event);
  }
  for (const event of ledger.events) {
    if (event.eventType !== "assessment-attempt-recorded") {
      ignoredEventCount++;
      continue;
    }
    const decision = latestTeacherDecision.get(event.eventId);
    if (decision?.payload.decision === "needs-review") {
      attempts.push({
        id: event.eventId, itemId: event.payload.itemId, occurredAt: event.occurredAt,
        result: "needs-review", assistance: event.payload.assistance,
        sourceBlockIds: event.payload.sourceBlockIds, learnerId: event.learnerId,
        ...(event.payload.learningMode ? { learningMode: event.payload.learningMode } : {}),
        ...(event.payload.responseTimeMs !== undefined ? { responseTimeMs: event.payload.responseTimeMs } : {}),
        ...(event.payload.selfConfidence !== undefined ? { selfConfidence: event.payload.selfConfidence } : {}),
      });
      continue;
    }
    attempts.push({
      id: event.eventId, itemId: event.payload.itemId, occurredAt: event.occurredAt,
      result: event.payload.result === "needs-review" && decision?.payload.decision === "resolved"
        ? decision.payload.resolvedResult! : event.payload.result,
      assistance: event.payload.assistance, sourceBlockIds: event.payload.sourceBlockIds,
      ...(event.payload.diagnosedError ? { diagnosedError: event.payload.diagnosedError } : {}),
      ...(event.payload.learningMode ? { learningMode: event.payload.learningMode } : {}),
      ...(event.payload.responseTimeMs !== undefined ? { responseTimeMs: event.payload.responseTimeMs } : {}),
      ...(event.payload.selfConfidence !== undefined ? { selfConfidence: event.payload.selfConfidence } : {}),
      learnerId: event.learnerId,
    });
  }
  attempts.sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || a.id.localeCompare(b.id));
  return { attempts, ignoredEventCount, issues };
}

/** Validate a complete snapshot before it is trusted as the reducer's starting point. */
export function isLearningProgressLedgerSafe(
  ledger: LearningProgressLedger,
  now: string,
): boolean {
  if (!ledger || ledger.schemaVersion !== "learning-progress-ledger/1.0" ||
      !isText(ledger.learnerId) || !isText(ledger.lessonId) || !isScope(ledger.contentScope) ||
      !Array.isArray(ledger.events) || !isDate(now)) return false;
  const ids = new Set<string>();
  for (let index = 0; index < ledger.events.length; index++) {
    const event = ledger.events[index];
    if (!event || typeof event !== "object" || ids.has(event.eventId) ||
        event.sequence !== index + 1 || validEvent(event, ledger, now).length) return false;
    if (index > 0 && Date.parse(event.recordedAt) < Date.parse(ledger.events[index - 1].recordedAt)) return false;
    ids.add(event.eventId);
    if (event.eventType === "teacher-review-recorded" &&
        !ledger.events.slice(0, index).some((candidate) => candidate.eventId === event.payload.targetEventId &&
          candidate.eventType === "assessment-attempt-recorded" &&
          Date.parse(event.occurredAt) >= Date.parse(candidate.occurredAt) &&
          Date.parse(event.recordedAt) >= Date.parse(candidate.recordedAt))) return false;
  }
  return true;
}
