import type { SkillProgressCard } from "./learning-progress";
import { validateLearningAttempt } from "./learning-attempts";

export type LearningNextStepAction =
  | "teacher-review"
  | "revisit-source-lesson"
  | "guided-practice"
  | "independent-check"
  | "spaced-review";

export type LearningNextStepReason =
  | "assessment-needs-human-review"
  | "recent-errors-need-reteaching"
  | "success-is-still-assisted"
  | "mastery-needs-independent-evidence"
  | "mastered-skill-is-due"
  | "continue-skill-practice";

export type LearningNextStep = {
  skillKey: string;
  skillId: string;
  subjectId: string;
  curriculumId?: string;
  textbookEditionId?: string;
  action: LearningNextStepAction;
  reason: LearningNextStepReason;
  sourceLessonId: string;
  sourceExerciseId: string;
  evidenceAttemptId: string;
  dueAt: string;
  priority: number;
};

export type LearningNextStepsOptions = {
  now?: Date;
  maxSteps?: number;
  includeFutureReviews?: boolean;
};

/**
 * Turns validated, evidence-derived progress into a next-action queue.
 * It selects existing lesson/exercise references only: it never invents
 * textbook content, lesson IDs, exercises, or answer keys.
 *
 * This is a recommendation policy, not an AI tutor or a psychometric model.
 */
export function buildLearningNextSteps(
  cards: SkillProgressCard[],
  options: LearningNextStepsOptions = {},
): LearningNextStep[] {
  const now = options.now ?? new Date();
  const maxSteps = options.maxSteps ?? 20;
  const includeFutureReviews = options.includeFutureReviews ?? false;

  if (!Number.isFinite(now.getTime()) ||
      !Number.isInteger(maxSteps) || maxSteps < 1 || maxSteps > 200 ||
      typeof includeFutureReviews !== "boolean") {
    throw new Error("إعدادات الخطوات التعليمية التالية غير صالحة.");
  }

  const rawKeyCounts = new Map<string, number>();
  for (const card of cards) {
    if (card && typeof card.key === "string" && card.key.trim()) {
      rawKeyCounts.set(card.key, (rawKeyCounts.get(card.key) ?? 0) + 1);
    }
  }
  const duplicateRawKeys = new Set([...rawKeyCounts.entries()]
    .filter(([, count]) => count > 1).map(([key]) => key));
  const valid = cards.filter((card) =>
    card && typeof card.key === "string" && card.key.trim() && !duplicateRawKeys.has(card.key) &&
    typeof card.skillId === "string" && card.skillId.trim() &&
    typeof card.subjectId === "string" && card.subjectId.trim() &&
    (card.curriculumId === undefined || (typeof card.curriculumId === "string" && card.curriculumId.trim())) &&
    (card.textbookEditionId === undefined || (typeof card.textbookEditionId === "string" && card.textbookEditionId.trim())) &&
    Number.isFinite(Date.parse(card.nextReviewAt)) &&
    card.progress && Number.isInteger(card.progress.totalAttempts) && card.progress.totalAttempts > 0 &&
    Number.isInteger(card.progress.independentAttempts) && card.progress.independentAttempts >= 0 &&
    Number.isInteger(card.progress.independentCorrect) && card.progress.independentCorrect >= 0 &&
    Number.isInteger(card.progress.assistedCorrect) && card.progress.assistedCorrect >= 0 &&
    Number.isInteger(card.progress.incorrect) && card.progress.incorrect >= 0 &&
    Number.isInteger(card.progress.pendingReview) && card.progress.pendingReview >= 0 &&
    ["not-started", "practicing", "provisional", "mastered", "needs-review"].includes(card.progress.status) &&
    validateLearningAttempt(card.latestAttempt) &&
    card.latestAttempt.skillIds.includes(card.skillId) &&
    card.latestAttempt.subjectId === card.subjectId &&
    card.latestAttempt.lessonId.trim().length > 0 &&
    card.latestAttempt.exerciseId.trim().length > 0 &&
    (card.curriculumId === undefined
      ? card.latestAttempt.curriculumId === undefined
      : card.latestAttempt.curriculumId === card.curriculumId) &&
    (card.textbookEditionId === undefined
      ? card.latestAttempt.textbookEditionId === undefined
      : card.latestAttempt.textbookEditionId === card.textbookEditionId),
  );

  const counts = new Map<string, number>();
  for (const card of valid) counts.set(card.key, (counts.get(card.key) ?? 0) + 1);
  const duplicateKeys = new Set([...counts.entries()].filter(([, count]) => count > 1).map(([key]) => key));

  const steps: LearningNextStep[] = [];
  for (const card of valid) {
    if (duplicateKeys.has(card.key)) continue;
    const dueAt = card.nextReviewAt;
    const due = Date.parse(dueAt) <= now.getTime();
    const status = card.progress.status;
    let action: LearningNextStepAction | null = null;
    let reason: LearningNextStepReason | null = null;
    let priority = 0;

    if (status === "needs-review" || card.latestAttempt.assessment.reviewRequired ||
        card.latestAttempt.assessment.verdict === "needs-review") {
      action = "teacher-review";
      reason = "assessment-needs-human-review";
      priority = 100;
    } else if (status === "mastered") {
      if (due) {
        action = "spaced-review";
        reason = "mastered-skill-is-due";
        priority = 40;
      }
    } else if (card.latestAttempt.assessment.verdict === "incorrect") {
      action = "revisit-source-lesson";
      reason = "recent-errors-need-reteaching";
      priority = 80;
    } else if (card.progress.independentAttempts === 0 && card.progress.assistedCorrect > 0) {
      action = "guided-practice";
      reason = "success-is-still-assisted";
      priority = 70;
    } else if (status === "provisional") {
      action = "independent-check";
      reason = "mastery-needs-independent-evidence";
      priority = 60;
    } else if (status === "practicing") {
      action = "guided-practice";
      reason = "continue-skill-practice";
      priority = 50;
    }

    if (!action || !reason || (!due && !includeFutureReviews && action !== "teacher-review")) continue;
    steps.push({
      skillKey: card.key,
      skillId: card.skillId,
      subjectId: card.subjectId,
      ...(card.curriculumId ? { curriculumId: card.curriculumId } : {}),
      ...(card.textbookEditionId ? { textbookEditionId: card.textbookEditionId } : {}),
      action,
      reason,
      sourceLessonId: card.latestAttempt.lessonId,
      sourceExerciseId: card.latestAttempt.exerciseId,
      evidenceAttemptId: card.latestAttempt.attemptId,
      dueAt,
      priority: priority + (due ? 10 : 0),
    });
  }

  return steps.sort((a, b) =>
    b.priority - a.priority ||
    Date.parse(a.dueAt) - Date.parse(b.dueAt) ||
    a.subjectId.localeCompare(b.subjectId) ||
    a.skillId.localeCompare(b.skillId) ||
    a.skillKey.localeCompare(b.skillKey),
  ).slice(0, maxSteps);
}
