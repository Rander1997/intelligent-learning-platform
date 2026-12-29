import { appendLearnerEvidenceEvent, type LearnerEvidenceLedger } from "./learner-evidence-ledger";
import { assessLearnerSkill, type LearnerSkillAssessment } from "./learner-skill-model";
import { summarizeLearnerProgress, type LearnerProgressSummary } from "./learner-progress-summary";
import { recommendLearnerNextAction, rankLearnerRecommendations, type LearnerRecommendation } from "./learner-skill-model";

export type LearnerEvidenceAssessmentResult = {
  accepted: boolean;
  learnerId: string | null;
  assessments: LearnerSkillAssessment[];
  progress: LearnerProgressSummary | null;
  recommendations: LearnerRecommendation[];
  issues: Array<{ code: "invalid-ledger" | "invalid-curriculum" | "unknown-event-skill" | "invalid-clock"; skillId?: string; message: string }>;
};

/**
 * Projects one validated learner evidence ledger into per-skill assessments and
 * a curriculum-wide progress summary. It is a pure integration boundary; callers
 * remain responsible for authenticated identity and durable transactional storage.
 */
export function assessLearnerEvidenceLedger(
  rawLedger: unknown,
  rawCurriculumSkillIds: unknown,
  options: { now?: string | number; approvedMisconceptionCodes?: string[] } = {},
): LearnerEvidenceAssessmentResult {
  const fail = (code: LearnerEvidenceAssessmentResult["issues"][number]["code"], message: string): LearnerEvidenceAssessmentResult => ({
    accepted: false, learnerId: null, assessments: [], progress: null, recommendations: [], issues: [{ code, message }],
  });
  if (!rawLedger || typeof rawLedger !== "object" ||
      (rawLedger as LearnerEvidenceLedger).schemaVersion !== "rander-evidence-ledger/1.0" ||
      typeof (rawLedger as LearnerEvidenceLedger).learnerId !== "string" ||
      !(rawLedger as LearnerEvidenceLedger).learnerId.trim() ||
      !Array.isArray((rawLedger as LearnerEvidenceLedger).events)) {
    return fail("invalid-ledger", "سجل أدلة الطالب غير صالح؛ لم يتم اشتقاق تقييمات منه.");
  }
  if (!Array.isArray(rawCurriculumSkillIds) ||
      !rawCurriculumSkillIds.every((id) => typeof id === "string" && id.trim().length > 0)) {
    return fail("invalid-curriculum", "قائمة مهارات المنهج غير صالحة؛ لم يتم اشتقاق ملخص تقدم.");
  }
  const rawNow = options.now === undefined ? Date.now() :
    typeof options.now === "number" ? options.now : Date.parse(options.now);
  if (!Number.isFinite(rawNow)) return fail("invalid-clock", "الوقت المرجعي غير صالح؛ لم يتم احتساب مستوى المهارات أو المراجعات.");

  const source = rawLedger as LearnerEvidenceLedger;
  const normalized: LearnerEvidenceLedger = {
    schemaVersion: "rander-evidence-ledger/1.0", learnerId: source.learnerId, events: [],
  };
  for (const event of source.events) {
    const appended = appendLearnerEvidenceEvent(normalized, event, { now: rawNow, maxEvents: Math.max(1, source.events.length) });
    if (!appended.accepted || appended.duplicate) {
      return fail("invalid-ledger", "سجل الأدلة يحتوي حدثاً غير صالحاً أو معرّفاً مكرراً؛ لم يتم اشتقاق تقييمات منه.");
    }
    normalized.events = appended.ledger.events;
  }

  const curriculumIds = [...new Set(rawCurriculumSkillIds as string[])];
  const curriculumSet = new Set(curriculumIds);
  const issues: LearnerEvidenceAssessmentResult["issues"] = [];
  for (const event of normalized.events) {
    if (!curriculumSet.has(event.skillId)) issues.push({
      code: "unknown-event-skill", skillId: event.skillId,
      message: "يوجد حدث دليل مرتبط بمهارة غير موجودة في قائمة مهارات المنهج الحالية؛ لم يُحتسب ضمن إتقان المقرر.",
    });
  }
  const assessments = curriculumIds.map((skillId) => assessLearnerSkill({
    schemaVersion: "rander-skill-evidence/1.0",
    learnerId: source.learnerId,
    skillId,
    attempts: normalized.events.filter((event) => event.skillId === skillId),
  }, {
    now: rawNow,
    ...(options.approvedMisconceptionCodes ? { approvedMisconceptionCodes: options.approvedMisconceptionCodes } : {}),
  }));
  const recommendations = rankLearnerRecommendations(assessments.map((assessment) =>
    recommendLearnerNextAction(
      assessment,
      normalized.events.filter((event) => event.skillId === assessment.skillId).flatMap((event) => event.sourceBlockIds),
      { now: rawNow },
    ),
  ));
  const progress = summarizeLearnerProgress(curriculumIds, assessments, { now: rawNow });
  return { accepted: true, learnerId: source.learnerId, assessments, progress, recommendations, issues };
}
