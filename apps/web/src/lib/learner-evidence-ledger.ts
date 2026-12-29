import type { LearnerSkillAttempt } from "./learner-skill-model";

export type LearnerEvidenceLedger = {
  schemaVersion: "rander-evidence-ledger/1.0";
  learnerId: string;
  events: LearnerSkillAttempt[];
};
export type LearnerLedgerResult = {
  accepted: boolean;
  duplicate: boolean;
  ledger: LearnerEvidenceLedger;
  issue?: { code: "invalid-ledger" | "invalid-event" | "event-identity-conflict" | "future-event" | "ledger-limit"; message: string };
};
const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const sameAttempt = (a: LearnerSkillAttempt, b: LearnerSkillAttempt): boolean =>
  a.id === b.id && a.skillId === b.skillId && a.lessonId === b.lessonId &&
  a.assessmentItemId === b.assessmentItemId && a.occurredAt === b.occurredAt && a.outcome === b.outcome && a.assistance === b.assistance &&
  a.mode === b.mode && a.responseTimeMs === b.responseTimeMs && a.selfConfidence === b.selfConfidence &&
  JSON.stringify([...a.sourceBlockIds].sort()) === JSON.stringify([...b.sourceBlockIds].sort()) &&
  JSON.stringify([...(a.misconceptionCodes ?? [])].sort()) === JSON.stringify([...(b.misconceptionCodes ?? [])].sort());

/**
 * Immutable, idempotent event-ledger primitive.
 * A database adapter must still enforce a unique (learnerId, eventId) constraint.
 */
export function appendLearnerEvidenceEvent(
  rawLedger: unknown,
  rawEvent: unknown,
  options: { now?: string | number; maxEvents?: number } = {},
): LearnerLedgerResult {
  const fail = (code: NonNullable<LearnerLedgerResult["issue"]>["code"], message: string, ledger: LearnerEvidenceLedger): LearnerLedgerResult =>
    ({ accepted: false, duplicate: false, ledger, issue: { code, message } });
  const empty: LearnerEvidenceLedger = { schemaVersion: "rander-evidence-ledger/1.0", learnerId: "", events: [] };
  if (!rawLedger || typeof rawLedger !== "object" ||
      (rawLedger as LearnerEvidenceLedger).schemaVersion !== "rander-evidence-ledger/1.0" ||
      !isText((rawLedger as LearnerEvidenceLedger).learnerId) ||
      !Array.isArray((rawLedger as LearnerEvidenceLedger).events)) {
    return fail("invalid-ledger", "سجل أدلة الطالب غير صالح.", empty);
  }
  const ledger = rawLedger as LearnerEvidenceLedger;
  const maxEvents = options.maxEvents ?? 10000;
  if (!Number.isInteger(maxEvents) || maxEvents < 1)
    return fail("ledger-limit", "حد سجل الأدلة غير صالح.", ledger);
  if (!rawEvent || typeof rawEvent !== "object") return fail("invalid-event", "حدث التعلم غير صالح.", ledger);
  const isValidEvent = (value: unknown): value is LearnerSkillAttempt => {
    if (!value || typeof value !== "object") return false;
    const candidate = value as LearnerSkillAttempt;
    return isText(candidate.id) && isText(candidate.skillId) && isText(candidate.lessonId) &&
      (candidate.assessmentItemId === undefined || isText(candidate.assessmentItemId)) &&
      Array.isArray(candidate.sourceBlockIds) && candidate.sourceBlockIds.length > 0 &&
      candidate.sourceBlockIds.every(isText) && new Set(candidate.sourceBlockIds).size === candidate.sourceBlockIds.length &&
      isText(candidate.occurredAt) && Number.isFinite(Date.parse(candidate.occurredAt)) &&
      ["correct", "partially-correct", "incorrect"].includes(candidate.outcome) &&
      ["none", "hint", "solution"].includes(candidate.assistance) &&
      ["retrieval", "practice", "transfer"].includes(candidate.mode) &&
      (candidate.responseTimeMs === undefined || (typeof candidate.responseTimeMs === "number" && Number.isFinite(candidate.responseTimeMs) && candidate.responseTimeMs >= 0)) &&
      (candidate.selfConfidence === undefined || (typeof candidate.selfConfidence === "number" && Number.isFinite(candidate.selfConfidence) && candidate.selfConfidence >= 0 && candidate.selfConfidence <= 1)) &&
      (candidate.misconceptionCodes === undefined || (Array.isArray(candidate.misconceptionCodes) && candidate.misconceptionCodes.every(isText)));
  };
  if (!isValidEvent(rawEvent)) return fail("invalid-event", "حدث التعلم لا يطابق عقد الأدلة المطلوب.", ledger);
  const event = rawEvent as LearnerSkillAttempt;
  const now = options.now === undefined ? Date.now() : typeof options.now === "number" ? options.now : Date.parse(options.now);
  if (!Number.isFinite(now) || Date.parse(event.occurredAt) > now)
    return fail("future-event", "لا يمكن تسجيل حدث مؤرخ في المستقبل أو عند استخدام ساعة غير صالحة.", ledger);
  const seen = new Set<string>();
  for (const stored of ledger.events) {
    if (!isValidEvent(stored) || seen.has(stored.id))
      return fail("invalid-ledger", "يحتوي سجل الأدلة على أحداث مشوهة أو معرّفات مفقودة أو مكررة.", ledger);
    seen.add(stored.id);
  }
  const existing = ledger.events.find(item => item.id === event.id);
  if (existing) {
    if (sameAttempt(existing, event)) return { accepted: true, duplicate: true, ledger };
    return fail("event-identity-conflict", "استُخدم معرّف الحدث نفسه مع بيانات مختلفة؛ رُفض التعديل لمنع استبدال سجل الطالب.", ledger);
  }
  if (ledger.events.length >= maxEvents)
    return fail("ledger-limit", "وصل سجل الأدلة إلى الحد المسموح؛ يجب ترحيل الأحداث أو تقسيمها.", ledger);
  const events = [...ledger.events, { ...event, sourceBlockIds: [...event.sourceBlockIds],
    ...(event.misconceptionCodes ? { misconceptionCodes: [...event.misconceptionCodes] } : {}) }]
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || a.id.localeCompare(b.id));
  return { accepted: true, duplicate: false, ledger: { ...ledger, events } };
}
