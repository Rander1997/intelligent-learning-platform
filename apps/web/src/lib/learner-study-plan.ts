import {
  validateLearningAttempt,
  type LearningAttempt,
} from "./learning-attempts";
import {
  buildLearningProgressOverview,
  type LearningProgressOverview,
} from "./learning-progress";
import {
  buildLearningNextSteps,
  type LearningNextStep,
} from "./learning-next-steps";
import {
  buildCurriculumLearningPath,
  type CurriculumLearningPathNode,
  type CurriculumLearningPathPlan,
} from "./curriculum-learning-path";
import {
  buildLearningReviewSession,
  type LearningReviewSessionPlan,
} from "./learning-review-session";

export type LearnerStudyPlanOptions = {
  learnerId: string;
  now?: Date;
  curriculumId?: string;
  timeBudgetMinutes?: number;
  maxReviewSkills?: number;
  maxNextSteps?: number;
  includeFutureSteps?: boolean;
  curriculumPath?: CurriculumLearningPathNode[];
};

export type LearnerStudyPlan = {
  learnerId: string;
  generatedAt: string;
  scope: { curriculumId?: string };
  evidence: {
    acceptedAttempts: number;
    invalidAttempts: number;
    duplicateAttempts: number;
    ignoredOtherLearnerAttempts: number;
    ignoredOtherCurriculumAttempts: number;
    independentAttempts: number;
  };
  progress: LearningProgressOverview;
  nextSteps: LearningNextStep[];
  reviewSession: LearningReviewSessionPlan;
  learningPath: CurriculumLearningPathPlan | null;
};

/**
 * A single orchestration boundary for a learner's cross-subject study plan.
 * Attempts are filtered by learner before any progress is derived, preventing
 * another learner's evidence from influencing recommendations or mastery.
 */
export function buildLearnerStudyPlan(
  input: unknown[],
  options: LearnerStudyPlanOptions,
): LearnerStudyPlan {
  if (!options || typeof options.learnerId !== "string" || !options.learnerId.trim()) {
    throw new Error("يجب تحديد معرّف الطالب لبناء خطة تعلم شخصية.");
  }
  const now = options.now ?? new Date();
  if (!Number.isFinite(now.getTime())) throw new Error("وقت إنشاء خطة التعلم غير صالح.");
  if (options.curriculumId !== undefined &&
      (typeof options.curriculumId !== "string" || !options.curriculumId.trim())) {
    throw new Error("معرّف المنهج المحدد غير صالح.");
  }

  if (!Array.isArray(input)) throw new Error("سجل المحاولات يجب أن يكون مصفوفة.");
  const validAttempts = input.filter(validateLearningAttempt);
  const attemptIdCounts = new Map<string, number>();
  for (const attempt of validAttempts) {
    attemptIdCounts.set(attempt.attemptId, (attemptIdCounts.get(attempt.attemptId) ?? 0) + 1);
  }
  const duplicateAttemptIds = new Set([...attemptIdCounts.entries()]
    .filter(([, count]) => count > 1).map(([attemptId]) => attemptId));
  // Fail closed: duplicate attempt IDs cannot contribute multiple times to mastery.
  const uniqueAttempts = validAttempts.filter((attempt) => !duplicateAttemptIds.has(attempt.attemptId));
  const learnerAttempts = uniqueAttempts.filter((value) => value.learnerId === options.learnerId);
  const accepted: LearningAttempt[] = learnerAttempts.filter((value) =>
    options.curriculumId === undefined || value.curriculumId === options.curriculumId,
  );

  const progress = buildLearningProgressOverview(accepted, now.toISOString());
  const nextSteps = buildLearningNextSteps(progress.skills, {
    now,
    maxSteps: options.maxNextSteps,
    includeFutureReviews: options.includeFutureSteps,
  });
  const reviewSession = buildLearningReviewSession(progress.skills, {
    now,
    timeBudgetMinutes: options.timeBudgetMinutes,
    maxSkills: options.maxReviewSkills,
  });
  const learningPath = options.curriculumPath === undefined
    ? null
    : buildCurriculumLearningPath(options.curriculumPath, progress.skills, {
        curriculumId: options.curriculumId,
      });

  return {
    learnerId: options.learnerId,
    generatedAt: now.toISOString(),
    scope: options.curriculumId ? { curriculumId: options.curriculumId } : {},
    evidence: {
      acceptedAttempts: accepted.length,
      invalidAttempts: input.length - validAttempts.length,
      duplicateAttempts: validAttempts.length - uniqueAttempts.length,
      ignoredOtherLearnerAttempts: uniqueAttempts.length - learnerAttempts.length,
      ignoredOtherCurriculumAttempts: learnerAttempts.length - accepted.length,
      independentAttempts: progress.independentAttempts,
    },
    progress,
    nextSteps,
    reviewSession,
    learningPath,
  };
}
