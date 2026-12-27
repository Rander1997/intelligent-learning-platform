import {
  isValidStoredPdfLearningActivity,
  type StoredPdfLearningActivity,
} from "./pdf-learning-activity-bank";

export type PdfLearningReviewDurations = Partial<Record<
  StoredPdfLearningActivity["kind"],
  number
>>;

export type PdfLearningReviewPlanOptions = {
  now?: Date;
  /** A hard time budget; the planner never silently exceeds it. */
  timeBudgetMinutes?: number;
  maxActivities?: number;
  estimatedSecondsByKind?: PdfLearningReviewDurations;
};

export type PdfLearningReviewPlan = {
  scheduled: StoredPdfLearningActivity[];
  dueCount: number;
  scheduledCount: number;
  deferredDueIds: string[];
  invalidCount: number;
  duplicateCount: number;
  futureCount: number;
  overdueCount: number;
  estimatedSeconds: number;
  budgetSeconds: number;
  remainingBudgetSeconds: number;
  nextFutureDueAt: string | null;
  status: "empty" | "complete" | "budget-limited" | "count-limited";
};

/** Conservative defaults are transparent estimates, not measured learner timings. */
export const DEFAULT_PDF_REVIEW_SECONDS: Readonly<Record<StoredPdfLearningActivity["kind"], number>> =
  Object.freeze({
    "multiple-choice": 50,
    "short-answer": 75,
    flashcard: 30,
  });

function estimateSeconds(
  activity: StoredPdfLearningActivity,
  overrides: PdfLearningReviewDurations,
): number {
  return overrides[activity.kind] ?? DEFAULT_PDF_REVIEW_SECONDS[activity.kind];
}

/**
 * Builds a bounded review session by actual time, not just card count.
 * Only approved, due activities enter the session. Overdue activities come
 * first, then items with more lapses, lower ease, and stable IDs.
 *
 * The function is pure: it neither mutates the queue nor records a review.
 */
export function buildPdfLearningReviewPlan(
  input: unknown[],
  options: PdfLearningReviewPlanOptions = {},
): PdfLearningReviewPlan {
  const now = options.now ?? new Date();
  const budgetMinutes = options.timeBudgetMinutes ?? 10;
  const maxActivities = options.maxActivities ?? 20;
  const durations = options.estimatedSecondsByKind ?? {};

  if (!Number.isFinite(now.getTime()) ||
      !Number.isFinite(budgetMinutes) || budgetMinutes < 1 || budgetMinutes > 240 ||
      !Number.isInteger(maxActivities) || maxActivities < 1 || maxActivities > 100) {
    throw new Error("وقت جلسة المراجعة أو ميزانيتها أو عدد أنشطتها غير صالح.");
  }
  for (const [kind, seconds] of Object.entries(durations)) {
    if (!["multiple-choice", "short-answer", "flashcard"].includes(kind) ||
        typeof seconds !== "number" || !Number.isFinite(seconds) ||
        seconds < 1 || seconds > 3600) {
      throw new Error("تقدير زمن النشاط يجب أن يكون بين ثانية واحدة وساعة.");
    }
  }

  const valid = input.filter(isValidStoredPdfLearningActivity);
  const idCounts = new Map<string, number>();
  for (const item of valid) idCounts.set(item.id, (idCounts.get(item.id) ?? 0) + 1);
  const duplicateIds = new Set([...idCounts.entries()].filter(([, count]) => count > 1).map(([id]) => id));
  // Fail closed: if the same activity ID appears more than once, schedule none of its copies.
  const uniqueValid = valid.filter((item) => !duplicateIds.has(item.id));
  const approved = uniqueValid.filter((item) => item.status === "approved");
  const nowMs = now.getTime();
  const due = approved.filter((item) => Date.parse(item.dueAt) <= nowMs);
  const future = approved.filter((item) => Date.parse(item.dueAt) > nowMs);
  const budgetSeconds = Math.round(budgetMinutes * 60);

  due.sort((a, b) =>
    Date.parse(a.dueAt) - Date.parse(b.dueAt) ||
    b.lapses - a.lapses ||
    a.easeFactor - b.easeFactor ||
    a.id.localeCompare(b.id));

  const scheduled: StoredPdfLearningActivity[] = [];
  const deferredDueIds: string[] = [];
  let estimatedSeconds = 0;
  let countLimitReached = false;
  let budgetLimitReached = false;

  for (const activity of due) {
    const estimate = estimateSeconds(activity, durations);
    if (scheduled.length >= maxActivities) {
      countLimitReached = true;
      deferredDueIds.push(activity.id);
      continue;
    }
    if (estimatedSeconds + estimate > budgetSeconds) {
      budgetLimitReached = true;
      deferredDueIds.push(activity.id);
      continue;
    }
    scheduled.push(activity);
    estimatedSeconds += estimate;
  }

  const status: PdfLearningReviewPlan["status"] = due.length === 0
    ? "empty"
    : deferredDueIds.length === 0
      ? "complete"
      : budgetLimitReached
        ? "budget-limited"
        : countLimitReached
          ? "count-limited"
          : "complete";

  return {
    scheduled,
    dueCount: due.length,
    scheduledCount: scheduled.length,
    deferredDueIds,
    invalidCount: input.length - valid.length,
    duplicateCount: valid.length - uniqueValid.length,
    futureCount: future.length,
    overdueCount: due.filter((item) => Date.parse(item.dueAt) < nowMs).length,
    estimatedSeconds,
    budgetSeconds,
    remainingBudgetSeconds: budgetSeconds - estimatedSeconds,
    nextFutureDueAt: future.length
      ? future.reduce((earliest, item) =>
          Date.parse(item.dueAt) < Date.parse(earliest) ? item.dueAt : earliest,
        future[0].dueAt)
      : null,
    status,
  };
}
