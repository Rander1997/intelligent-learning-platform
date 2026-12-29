import type { LearnerSkillAssessment, LearnerSkillLevel } from "./learner-skill-model";

export type LearnerProgressRow = {
  skillId: string;
  state: LearnerSkillLevel | "unverified";
  lastAttemptAt: string | null;
  nextReviewAt: string | null;
  reviewDue: boolean;
};
export type LearnerProgressSummary = {
  schemaVersion: "rander-learner-progress/1.0";
  totalSkills: number;
  assessedSkills: number;
  unassessedSkills: number;
  unverifiedSkills: number;
  proficientSkills: number;
  masteredSkills: number;
  courseMasteryPercent: number | null;
  dueForReview: number;
  levelCounts: Record<LearnerSkillLevel, number>;
  rows: LearnerProgressRow[];
  issues: Array<{ code: "invalid-curriculum" | "duplicate-curriculum-skill" | "invalid-assessment" | "duplicate-assessment" | "unknown-assessment-skill" | "invalid-clock"; skillId?: string; message: string }>;
};

const levels: LearnerSkillLevel[] = ["not-started", "emerging", "developing", "proficient", "mastered", "needs-review"];
const validLevel = (value: unknown): value is LearnerSkillLevel => levels.includes(value as LearnerSkillLevel);
const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;

/**
 * Produces an honest course-level view from a curriculum-owned skill list.
 * Missing evidence stays "not started"; ambiguous evidence is "unverified".
 * The denominator is the full curriculum skill list, not only attempted skills.
 */
export function summarizeLearnerProgress(
  rawCurriculumSkillIds: unknown,
  rawAssessments: unknown,
  options: { now?: string | number } = {},
): LearnerProgressSummary {
  const issues: LearnerProgressSummary["issues"] = [];
  const emptyCounts = (): Record<LearnerSkillLevel, number> => ({
    "not-started": 0, emerging: 0, developing: 0, proficient: 0, mastered: 0, "needs-review": 0,
  });
  const rawNow = options.now === undefined ? Date.now() : typeof options.now === "number" ? options.now : Date.parse(options.now);
  const clockValid = Number.isFinite(rawNow);
  const now = clockValid ? rawNow : Number.NaN;
  if (!clockValid) issues.push({ code: "invalid-clock", message: "الوقت المرجعي لمواعيد المراجعة غير صالح؛ لم يتم استخدام ساعة بديلة أو احتساب أي مراجعة مستحقة." });
  if (!Array.isArray(rawCurriculumSkillIds) || !Array.isArray(rawAssessments) || !rawCurriculumSkillIds.every(isText)) {
    issues.push({ code: "invalid-curriculum", message: "يجب توفير قائمة مهارات منهجية صالحة وقائمة تقييمات." });
    return { schemaVersion: "rander-learner-progress/1.0", totalSkills: 0, assessedSkills: 0, unassessedSkills: 0,
      unverifiedSkills: 0, proficientSkills: 0, masteredSkills: 0, courseMasteryPercent: null,
      dueForReview: 0, levelCounts: emptyCounts(), rows: [], issues };
  }
  const curriculumIds = new Set<string>();
  const duplicateCurriculumIds = new Set<string>();
  for (const skillId of rawCurriculumSkillIds as string[]) {
    if (curriculumIds.has(skillId)) {
      duplicateCurriculumIds.add(skillId);
      issues.push({ code: "duplicate-curriculum-skill", skillId, message: "معرّف المهارة مكرر في قائمة المنهج؛ لم يُحتسب أكثر من مرة." });
    }
    curriculumIds.add(skillId);
  }

  const assessmentBySkill = new Map<string, LearnerSkillAssessment>();
  const ambiguous = new Set<string>();
  for (const raw of rawAssessments as unknown[]) {
    if (!raw || typeof raw !== "object" || !isText((raw as LearnerSkillAssessment).skillId) ||
        !validLevel((raw as LearnerSkillAssessment).level)) {
      issues.push({ code: "invalid-assessment", message: "تم تجاهل تقييم لا يحتوي على معرّف مهارة ومستوى صالحين." }); continue;
    }
    const assessment = raw as LearnerSkillAssessment;
    if (!curriculumIds.has(assessment.skillId)) {
      issues.push({ code: "unknown-assessment-skill", skillId: assessment.skillId, message: "التقييم لا ينتمي إلى قائمة مهارات هذا المنهج." }); continue;
    }
    if (assessmentBySkill.has(assessment.skillId)) {
      ambiguous.add(assessment.skillId);
      issues.push({ code: "duplicate-assessment", skillId: assessment.skillId, message: "توجد تقييمات متعددة للمهارة دون تحديد النسخة الأحدث؛ عُرضت كغير متحققة." });
    } else assessmentBySkill.set(assessment.skillId, assessment);
  }

  const levelCounts = emptyCounts();
  const rows: LearnerProgressRow[] = [];
  let assessedSkills = 0, unassessedSkills = 0, unverifiedSkills = 0, dueForReview = 0;
  for (const skillId of curriculumIds) {
    const assessment = assessmentBySkill.get(skillId);
    if (ambiguous.has(skillId) || duplicateCurriculumIds.has(skillId)) {
      unverifiedSkills++;
      rows.push({ skillId, state: "unverified", lastAttemptAt: null, nextReviewAt: null, reviewDue: false });
      continue;
    }
    if (!assessment) {
      unassessedSkills++; levelCounts["not-started"]++;
      rows.push({ skillId, state: "not-started", lastAttemptAt: null, nextReviewAt: null, reviewDue: false });
      continue;
    }
    assessedSkills++; levelCounts[assessment.level]++;
    const due = clockValid && typeof assessment.nextReviewAt === "string" && Number.isFinite(Date.parse(assessment.nextReviewAt)) &&
      Date.parse(assessment.nextReviewAt) <= now;
    if (due) dueForReview++;
    rows.push({ skillId, state: assessment.level, lastAttemptAt: assessment.lastAttemptAt ?? null,
      nextReviewAt: assessment.nextReviewAt ?? null, reviewDue: due });
  }
  const proficientSkills = levelCounts.proficient + levelCounts.mastered;
  const totalSkills = curriculumIds.size;
  return {
    schemaVersion: "rander-learner-progress/1.0", totalSkills, assessedSkills, unassessedSkills, unverifiedSkills,
    proficientSkills, masteredSkills: levelCounts.mastered,
    courseMasteryPercent: totalSkills ? Math.round((proficientSkills / totalSkills) * 100) : null,
    dueForReview, levelCounts, rows, issues,
  };
}
