import {
  DEFAULT_MASTERY_POLICY,
  deriveSkillProgress,
  getNextReviewAt,
  isIndependentAttempt,
  validateLearningAttempt,
  type LearningAttempt,
  type SkillProgress,
} from "./learning-attempts";

export type SkillProgressCard = {
  skillId: string;
  displayName: string;
  progress: SkillProgress;
  latestAttempt: LearningAttempt;
  nextReviewAt: string;
  reviewDue: boolean;
};
export type LearningProgressOverview = {
  totalAttempts: number;
  independentAttempts: number;
  skills: SkillProgressCard[];
  masteredSkills: number;
  practicingSkills: number;
  skillsNeedingReview: number;
  dueReviews: number;
  recoveryRequired: boolean;
};

function readableSkillName(skillId: string): string {
  if (skillId.startsWith("unmapped:")) return "مهارة غير مصنّفة";
  return skillId
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Derives a student-facing overview from validated local attempts.
 * Progress is evidence-led: assisted answers do not count as mastery.
 */
export function buildLearningProgressOverview(
  input: unknown[],
  now = new Date().toISOString(),
  recoveryRequired = false,
): LearningProgressOverview {
  const attempts = input.filter(validateLearningAttempt)
    .sort((a, b) => Date.parse(a.submittedAt) - Date.parse(b.submittedAt));
  if (!Number.isFinite(Date.parse(now))) throw new Error("وقت حساب التقدم غير صالح.");

  const skillIds = [...new Set(attempts.flatMap((attempt) => attempt.skillIds))]
    .filter((skillId) => !skillId.startsWith("unmapped:"));
  const skills: SkillProgressCard[] = skillIds.map((skillId) => {
    const related = attempts.filter((attempt) => attempt.skillIds.includes(skillId));
    const latestAttempt = related[related.length - 1];
    let consecutiveIndependentCorrect = 0;
    for (let index = related.length - 1; index >= 0; index--) {
      const attempt = related[index];
      if (!isIndependentAttempt(attempt) || attempt.assessment.verdict !== "correct") break;
      consecutiveIndependentCorrect++;
    }
    const nextReviewAt = getNextReviewAt(latestAttempt, consecutiveIndependentCorrect);
    return {
      skillId,
      displayName: readableSkillName(skillId),
      progress: deriveSkillProgress(attempts, skillId, DEFAULT_MASTERY_POLICY),
      latestAttempt,
      nextReviewAt,
      reviewDue: Date.parse(nextReviewAt) <= Date.parse(now),
    };
  }).sort((a, b) => {
    const priority = (card: SkillProgressCard) =>
      card.progress.status === "needs-review" ? 0 :
      card.reviewDue ? 1 :
      card.progress.status === "practicing" ? 2 :
      card.progress.status === "provisional" ? 3 : 4;
    return priority(a) - priority(b) ||
      Date.parse(a.nextReviewAt) - Date.parse(b.nextReviewAt);
  });

  return {
    totalAttempts: attempts.length,
    independentAttempts: attempts.filter(isIndependentAttempt).length,
    skills,
    masteredSkills: skills.filter((item) => item.progress.status === "mastered").length,
    practicingSkills: skills.filter((item) => item.progress.status === "practicing" ||
      item.progress.status === "provisional").length,
    skillsNeedingReview: skills.filter((item) => item.progress.status === "needs-review").length,
    dueReviews: skills.filter((item) => item.reviewDue).length,
    recoveryRequired,
  };
}
