import {
  DEFAULT_MASTERY_POLICY,
  deriveSkillProgress,
  getNextReviewAt,
  isIndependentAttempt,
  validateLearningAttempt,
  type LearningAttempt,
  type LearningAttemptScope,
  type SkillProgress,
} from "./learning-attempts";
import { assessLearnerSkill, type LearnerSkillAssessment } from "./learner-skill-model";

export type SkillProgressCard = {
  key: string;
  skillId: string;
  subjectId: string;
  curriculumId?: string;
  textbookEditionId?: string;
  displayName: string;
  progress: SkillProgress;
  latestAttempt: LearningAttempt;
  nextReviewAt: string;
  reviewDue: boolean;
  longTermMastery: LearnerSkillAssessment | null;
  longTermMasteryStatus: "available" | "missing-learning-mode" | "missing-source-evidence" | "pending-review" | "insufficient-question-diversity";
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

  const groups = new Map<string, { skillId: string; scope: LearningAttemptScope; subjectId: string; curriculumId?: string; textbookEditionId?: string; related: LearningAttempt[] }>();
  for (const attempt of attempts) {
    for (const skillId of attempt.skillIds) {
      if (skillId.startsWith("unmapped:")) continue;
      const scope: LearningAttemptScope = {
        learnerId: attempt.learnerId,
        subjectId: attempt.subjectId,
        curriculumId: attempt.curriculumId,
        textbookEditionId: attempt.textbookEditionId,
      };
      const key = JSON.stringify([
        scope.learnerId, scope.subjectId, scope.curriculumId ?? null,
        scope.textbookEditionId ?? null, skillId,
      ]);
      const group = groups.get(key) ?? {
        skillId, scope, subjectId: attempt.subjectId,
        ...(attempt.curriculumId ? { curriculumId: attempt.curriculumId } : {}),
        ...(attempt.textbookEditionId ? { textbookEditionId: attempt.textbookEditionId } : {}),
        related: [],
      };
      group.related.push(attempt);
      groups.set(key, group);
    }
  }
  const skills: SkillProgressCard[] = [...groups.entries()].map(([key, group]) => {
    const related = group.related;
    const latestAttempt = related[related.length - 1];
    let consecutiveIndependentCorrect = 0;
    for (let index = related.length - 1; index >= 0; index--) {
      const attempt = related[index];
      if (!isIndependentAttempt(attempt) || attempt.assessment.verdict !== "correct") break;
      consecutiveIndependentCorrect++;
    }
    const nextReviewAt = getNextReviewAt(latestAttempt, consecutiveIndependentCorrect);
    const pendingLongTermReview = related.some((attempt) => attempt.assessment.reviewRequired ||
      attempt.assessment.verdict === "needs-review");
    const distinctIndependentQuestions = new Set(related.filter((attempt) =>
      isIndependentAttempt(attempt) && attempt.assessment.verdict === "correct").map((attempt) => JSON.stringify([attempt.lessonId, attempt.exerciseId]))).size;
    const longTermMasteryStatus: SkillProgressCard["longTermMasteryStatus"] = pendingLongTermReview ? "pending-review"
      : distinctIndependentQuestions < 2 ? "insufficient-question-diversity"
      : related.some((attempt) => !attempt.learningMode) ? "missing-learning-mode"
      : related.some((attempt) => !attempt.sourceBlockIds?.length) ? "missing-source-evidence"
      : "available";
    const longTermMastery = longTermMasteryStatus === "available"
      ? assessLearnerSkill({
          schemaVersion: "rander-skill-evidence/1.0",
          learnerId: group.scope.learnerId ?? latestAttempt.learnerId,
          skillId: group.skillId,
          attempts: related.map((attempt) => ({
            id: attempt.attemptId, skillId: group.skillId, lessonId: attempt.lessonId,
            sourceBlockIds: attempt.sourceBlockIds!,
            occurredAt: attempt.submittedAt,
            outcome: attempt.assessment.verdict as "correct" | "partially-correct" | "incorrect",
            assistance: attempt.assistance.revealedAnswer ? "solution"
              : isIndependentAttempt(attempt) ? "none" : "hint",
            mode: attempt.learningMode!,
          })),
        }, { now })
      : null;
    return {
      key,
      skillId: group.skillId,
      subjectId: group.subjectId,
      ...(group.curriculumId ? { curriculumId: group.curriculumId } : {}),
      ...(group.textbookEditionId ? { textbookEditionId: group.textbookEditionId } : {}),
      displayName: readableSkillName(group.skillId),
      progress: deriveSkillProgress(attempts, group.skillId, DEFAULT_MASTERY_POLICY, group.scope),
      latestAttempt,
      nextReviewAt,
      reviewDue: Date.parse(nextReviewAt) <= Date.parse(now),
      longTermMastery, longTermMasteryStatus,
    };
  }).sort((a, b) => {
    const priority = (card: SkillProgressCard) =>
      card.progress.status === "needs-review" ? 0 :
      card.reviewDue ? 1 :
      card.progress.status === "practicing" ? 2 :
      card.progress.status === "provisional" ? 3 : 4;
    return priority(a) - priority(b) ||
      Date.parse(a.nextReviewAt) - Date.parse(b.nextReviewAt) ||
      a.subjectId.localeCompare(b.subjectId) ||
      a.skillId.localeCompare(b.skillId);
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
