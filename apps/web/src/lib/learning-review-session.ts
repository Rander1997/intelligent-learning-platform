import type { SkillProgressCard } from "./learning-progress";

export type LearningReviewSessionOptions = {
  now?: Date;
  timeBudgetMinutes?: number;
  maxSkills?: number;
  defaultMinutesPerSkill?: number;
  minutesPerSubject?: Record<string, number>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isNonEmptyText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const isValidDateText = (value: unknown): value is string =>
  isNonEmptyText(value) && Number.isFinite(Date.parse(value));

export type LearningReviewSessionPlan = {
  scheduled: SkillProgressCard[];
  dueSkills: number;
  scheduledSkills: number;
  deferredSkillKeys: string[];
  duplicateCount: number;
  overdueSkills: number;
  estimatedMinutes: number;
  timeBudgetMinutes: number;
  remainingMinutes: number;
  subjectBreakdown: Array<{ subjectId: string; skills: number; estimatedMinutes: number }>;
  nextFutureReviewAt: string | null;
  status: "empty" | "complete" | "time-limited" | "count-limited";
};

/**
 * Builds a cross-subject session from evidence-derived learner progress.
 * Needs-review skills are surfaced before ordinary due reviews; the oldest
 * due date wins within each group. No future review is pulled forward.
 */
export function buildLearningReviewSession(
  skills: SkillProgressCard[],
  options: LearningReviewSessionOptions = {},
): LearningReviewSessionPlan {
  if (!Array.isArray(skills)) {
    throw new Error("قائمة المهارات المطلوب مراجعتها غير صالحة.");
  }
  if (!isRecord(options)) {
    throw new Error("إعدادات جلسة المراجعة غير صالحة.");
  }
  const now = options.now ?? new Date();
  const timeBudgetMinutes = options.timeBudgetMinutes ?? 15;
  const maxSkills = options.maxSkills ?? 8;
  const defaultMinutes = options.defaultMinutesPerSkill ?? 4;
  const minutesPerSubject = options.minutesPerSubject ?? {};
  if (!isRecord(minutesPerSubject)) {
    throw new Error("توزيع أزمنة مراجعة المواد غير صالح.");
  }

  if (!Number.isFinite(now.getTime()) ||
      !Number.isFinite(timeBudgetMinutes) || timeBudgetMinutes < 1 || timeBudgetMinutes > 240 ||
      !Number.isInteger(maxSkills) || maxSkills < 1 || maxSkills > 100 ||
      !Number.isFinite(defaultMinutes) || defaultMinutes < 1 || defaultMinutes > 60) {
    throw new Error("وقت جلسة المراجعة أو ميزانيتها أو عدد المهارات غير صالح.");
  }
  for (const [subjectId, minutes] of Object.entries(minutesPerSubject)) {
    if (!subjectId.trim() || !Number.isFinite(minutes) || minutes < 1 || minutes > 60) {
      throw new Error("زمن مراجعة المادة يجب أن يكون بين دقيقة واحدة و60 دقيقة.");
    }
  }

  const valid = skills.filter((card) =>
    isRecord(card) && isNonEmptyText(card.key) &&
    isNonEmptyText(card.skillId) && isNonEmptyText(card.subjectId) &&
    isValidDateText(card.nextReviewAt) &&
    isRecord(card.progress) && Number.isInteger(card.progress.pendingReview) && card.progress.pendingReview >= 0 &&
    ["not-started", "practicing", "provisional", "mastered", "needs-review"]
      .includes(String(card.progress.status)),
  );
  const keyCounts = new Map<string, number>();
  for (const card of valid) keyCounts.set(card.key, (keyCounts.get(card.key) ?? 0) + 1);
  const duplicateKeys = new Set([...keyCounts.entries()].filter(([, count]) => count > 1).map(([key]) => key));
  // Duplicate skill keys are ambiguous and must not inflate a learner's workload.
  const uniqueValid = valid.filter((card) => !duplicateKeys.has(card.key));
  const due = uniqueValid.filter((card) => Date.parse(card.nextReviewAt) <= now.getTime());
  const future = uniqueValid.filter((card) => Date.parse(card.nextReviewAt) > now.getTime());

  due.sort((a, b) =>
    Number(b.progress.status === "needs-review") - Number(a.progress.status === "needs-review") ||
    Date.parse(a.nextReviewAt) - Date.parse(b.nextReviewAt) ||
    b.progress.pendingReview - a.progress.pendingReview ||
    a.subjectId.localeCompare(b.subjectId) ||
    a.skillId.localeCompare(b.skillId) ||
    a.key.localeCompare(b.key));

  const scheduled: SkillProgressCard[] = [];
  const deferredSkillKeys: string[] = [];
  const subjectTotals = new Map<string, { skills: number; estimatedMinutes: number }>();
  let estimatedMinutes = 0;
  let timeLimitReached = false;
  let countLimitReached = false;

  for (const card of due) {
    const estimate = minutesPerSubject[card.subjectId] ?? defaultMinutes;
    if (scheduled.length >= maxSkills) {
      countLimitReached = true;
      deferredSkillKeys.push(card.key);
      continue;
    }
    if (estimatedMinutes + estimate > timeBudgetMinutes) {
      timeLimitReached = true;
      deferredSkillKeys.push(card.key);
      continue;
    }
    scheduled.push(card);
    estimatedMinutes += estimate;
    const total = subjectTotals.get(card.subjectId) ?? { skills: 0, estimatedMinutes: 0 };
    total.skills += 1;
    total.estimatedMinutes += estimate;
    subjectTotals.set(card.subjectId, total);
  }

  const status: LearningReviewSessionPlan["status"] = due.length === 0
    ? "empty"
    : deferredSkillKeys.length === 0
      ? "complete"
      : timeLimitReached
        ? "time-limited"
        : countLimitReached
          ? "count-limited"
          : "complete";

  const nextFutureReviewAt = future.length
    ? future.reduce((earliest, card) =>
        Date.parse(card.nextReviewAt) < Date.parse(earliest) ? card.nextReviewAt : earliest,
      future[0].nextReviewAt)
    : null;

  return {
    scheduled,
    dueSkills: due.length,
    scheduledSkills: scheduled.length,
    deferredSkillKeys,
    duplicateCount: valid.length - uniqueValid.length,
    overdueSkills: due.filter((card) => Date.parse(card.nextReviewAt) < now.getTime()).length,
    estimatedMinutes,
    timeBudgetMinutes,
    remainingMinutes: timeBudgetMinutes - estimatedMinutes,
    subjectBreakdown: [...subjectTotals.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([subjectId, total]) => ({ subjectId, ...total })),
    nextFutureReviewAt,
    status,
  };
}
