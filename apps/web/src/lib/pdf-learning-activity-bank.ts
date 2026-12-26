import type { PdfLearningActivity } from "./pdf-learning-activities";

export type PdfLearningActivityStatus = "proposed" | "approved" | "rejected";
export type PdfLearningReviewRating = "again" | "hard" | "good" | "easy";

export type PdfLearningActivityReview = {
  rating: PdfLearningReviewRating;
  reviewedAt: string;
  previousIntervalDays: number;
  nextIntervalDays: number;
  nextDueAt: string;
};

export type StoredPdfLearningActivity = PdfLearningActivity & {
  status: PdfLearningActivityStatus;
  createdAt: string;
  updatedAt: string;
  dueAt: string;
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  lapses: number;
  lastReviewedAt: string | null;
  reviewHistory: PdfLearningActivityReview[];
};

export function createStoredPdfLearningActivity(
  activity: PdfLearningActivity,
  now = new Date().toISOString(),
): StoredPdfLearningActivity {
  return {
    ...activity,
    options: [...activity.options],
    evidence: activity.evidence.map((item) => ({ ...item, sourceWordIndexes: [...item.sourceWordIndexes], nodeIds: [...item.nodeIds], edgeIds: [...item.edgeIds] })),
    status: "proposed",
    createdAt: now,
    updatedAt: now,
    dueAt: now,
    intervalDays: 0,
    easeFactor: 2.5,
    repetitions: 0,
    lapses: 0,
    lastReviewedAt: null,
    reviewHistory: [],
  };
}

function normalizeActivityText(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[\s\p{P}\p{S}]+/gu, " ").trim();
}

export function isValidStoredPdfLearningActivity(value: unknown): value is StoredPdfLearningActivity {
  if (!value || typeof value !== "object") return false;
  const item = value as StoredPdfLearningActivity;
  if (typeof item.id !== "string" || !item.id || item.id.length > 200 ||
      typeof item.documentId !== "string" || !item.documentId || item.documentId.length > 200 ||
      !["multiple-choice", "short-answer", "flashcard"].includes(item.kind) ||
      typeof item.prompt !== "string" || !item.prompt.trim() || item.prompt.length > 20000 ||
      typeof item.expectedAnswer !== "string" || !item.expectedAnswer.trim() || item.expectedAnswer.length > 20000 ||
      !(item.explanation === null || (typeof item.explanation === "string" && item.explanation.length <= 20000)) ||
      !Array.isArray(item.options) || item.options.length > 20 ||
      !item.options.every((option) => typeof option === "string" && option.trim().length > 0 && option.length <= 5000) ||
      (item.kind === "multiple-choice" && item.options.length < 2) ||
      (item.kind !== "multiple-choice" && item.options.length !== 0) ||
      !Array.isArray(item.evidence) || item.evidence.length < 1 || item.evidence.length > 100 ||
      !item.evidence.every((source) => !!source && typeof source === "object" && source.documentId === item.documentId &&
        Number.isInteger(source.pageNumber) && source.pageNumber > 0 &&
        typeof source.evidenceText === "string" && source.evidenceText.trim().length > 0 &&
        source.evidenceText.length <= 20000 && Array.isArray(source.sourceWordIndexes) &&
        source.sourceWordIndexes.every((index) => Number.isInteger(index) && index >= 0) &&
        (source.confidence === null || (Number.isFinite(source.confidence) && source.confidence >= 0 && source.confidence <= 1)) &&
        new Set(source.sourceWordIndexes).size === source.sourceWordIndexes.length &&
        Array.isArray(source.nodeIds) && source.nodeIds.every((id) => typeof id === "string" && id.length > 0 && id.length <= 200) &&
        Array.isArray(source.edgeIds) && source.edgeIds.every((id) => typeof id === "string" && id.length > 0 && id.length <= 200)) ||
      item.reviewState !== "proposed" ||
      !["proposed", "approved", "rejected"].includes(item.status) ||
      ![item.createdAt, item.updatedAt, item.dueAt].every((date) => typeof date === "string" && Number.isFinite(Date.parse(date))) ||
      !(item.lastReviewedAt === null || (typeof item.lastReviewedAt === "string" && Number.isFinite(Date.parse(item.lastReviewedAt)))) ||
      !Number.isFinite(item.intervalDays) || item.intervalDays < 0 || item.intervalDays > 36500 ||
      !Number.isFinite(item.easeFactor) || item.easeFactor < 1.3 || item.easeFactor > 3 ||
      !Number.isInteger(item.repetitions) || item.repetitions < 0 ||
      !Number.isInteger(item.lapses) || item.lapses < 0 ||
      !Array.isArray(item.reviewHistory) || item.reviewHistory.length > 100 ||
      new Set(item.options.map(normalizeActivityText)).size !== item.options.length ||
      (item.kind === "multiple-choice" && item.options.filter((option) => normalizeActivityText(option) === normalizeActivityText(item.expectedAnswer)).length !== 1)) return false;
  return item.reviewHistory.every((entry) => !!entry && typeof entry === "object" &&
    ["again", "hard", "good", "easy"].includes(entry.rating) &&
    Number.isFinite(Date.parse(entry.reviewedAt)) &&
    Number.isFinite(entry.previousIntervalDays) && entry.previousIntervalDays >= 0 &&
    Number.isFinite(entry.nextIntervalDays) && entry.nextIntervalDays >= 0 &&
    Number.isFinite(Date.parse(entry.nextDueAt)));
}

/** A transparent, conservative interval scheduler, not a claim to implement FSRS. */
export function schedulePdfLearningReview(
  activity: StoredPdfLearningActivity,
  rating: PdfLearningReviewRating,
  now = new Date(),
): StoredPdfLearningActivity {
  if (!isValidStoredPdfLearningActivity(activity)) throw new Error("بيانات النشاط غير صالحة؛ لم تتم جدولة المراجعة.");
  if (activity.status !== "approved") throw new Error("يجب اعتماد النشاط قبل إدخاله في جدول المراجعة.");
  if (!["again", "hard", "good", "easy"].includes(rating) || !Number.isFinite(now.getTime())) {
    throw new Error("تقييم المراجعة أو وقتها غير صالح.");
  }

  const previous = activity.intervalDays;
  let intervalDays: number;
  let easeFactor = activity.easeFactor;
  let repetitions = activity.repetitions;
  let lapses = activity.lapses;

  if (rating === "again") {
    intervalDays = 10 / (24 * 60);
    repetitions = 0;
    lapses += 1;
    easeFactor = Math.max(1.3, easeFactor - 0.2);
  } else if (rating === "hard") {
    intervalDays = previous <= 0 ? 1 : Math.max(1, previous * 1.2);
    repetitions += 1;
    easeFactor = Math.max(1.3, easeFactor - 0.15);
  } else if (rating === "good") {
    intervalDays = previous <= 0 ? 1 : repetitions === 1 ? 3 : previous * easeFactor;
    repetitions += 1;
  } else {
    intervalDays = previous <= 0 ? 2 : previous * easeFactor * 1.3;
    repetitions += 1;
    easeFactor = Math.min(3, easeFactor + 0.1);
  }

  intervalDays = Math.min(36500, Math.max(10 / (24 * 60), intervalDays));
  const due = new Date(now.getTime() + intervalDays * 86400000);
  const reviewedAt = now.toISOString();
  const nextDueAt = due.toISOString();
  const history = [...activity.reviewHistory, {
    rating, reviewedAt, previousIntervalDays: previous,
    nextIntervalDays: intervalDays, nextDueAt,
  }].slice(-100);

  return {
    ...activity,
    intervalDays,
    easeFactor,
    repetitions,
    lapses,
    lastReviewedAt: reviewedAt,
    dueAt: nextDueAt,
    updatedAt: reviewedAt,
    reviewHistory: history,
  };
}


/** Select a bounded daily session: overdue items first, then the earliest due date. */
export function selectDuePdfLearningActivities(
  activities: StoredPdfLearningActivity[],
  now = new Date(),
  limit = 20,
): StoredPdfLearningActivity[] {
  if (!Number.isFinite(now.getTime()) || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new Error("حد جلسة المراجعة أو الوقت غير صالح.");
  }
  return activities
    .filter((activity) => isValidStoredPdfLearningActivity(activity) &&
      activity.status === "approved" && Date.parse(activity.dueAt) <= now.getTime())
    .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt) ||
      b.lapses - a.lapses || a.id.localeCompare(b.id))
    .slice(0, limit);
}
