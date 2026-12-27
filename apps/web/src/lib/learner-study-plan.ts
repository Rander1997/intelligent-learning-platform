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
};

export type LearnerStudyPlan = {
  learnerId: string;
  generatedAt: string;
  scope: { curriculumId?: string };
  evidence: {
    acceptedAttempts: number;
    rejectedAttempts: number;
    independentAttempts: number;
  };
  progress: LearningProgressOverview;
  nextSteps: LearningNextStep[];
  reviewSession: LearningReviewSessionPlan;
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

  const accepted: LearningAttempt[] = input.filter((value): value is LearningAttempt =>
    validateLearningAttempt(value) &&
    value.learnerId === options.learnerId &&
    (options.curriculumId === undefined || value.curriculumId === options.curriculumId),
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

  return {
    learnerId: options.learnerId,
    generatedAt: now.toISOString(),
    scope: options.curriculumId ? { curriculumId: options.curriculumId } : {},
    evidence: {
      acceptedAttempts: accepted.length,
      rejectedAttempts: input.length - accepted.length,
      independentAttempts: progress.independentAttempts,
    },
    progress,
    nextSteps,
    reviewSession,
  };
}
