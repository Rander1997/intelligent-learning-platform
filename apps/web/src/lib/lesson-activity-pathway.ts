import type { CurriculumReleasePackage } from "./curriculum-release-package";
import { validateCurriculumReleasePackage } from "./curriculum-release-package";

export type ActivityAttemptState = {
  activityLinkId: string;
  state: "started" | "completed";
  attempts: number;
  updatedAt: string;
};
export type LessonActivityItem = {
  id: string;
  title: string;
  bookId: string;
  sourceId: string;
  edition: string;
  pageStart: number;
  pageEnd: number;
  approvedBy: string;
  approvedAt: string;
  state: "ready" | "in-progress" | "completed";
  attempts: number;
  lastUpdatedAt?: string;
};
export type LessonActivityPathway = {
  schemaVersion: "rander-lesson-activity-pathway/1.0";
  lessonId: string;
  lessonTitle: string;
  structurePath: string[];
  status: "available" | "all-completed" | "no-approved-activities";
  items: LessonActivityItem[];
  completedCount: number;
  remainingCount: number;
  recommendedNextItemId?: string;
  sourcePolicy: {
    generatedExercisesAllowed: false;
    unapprovedLinksAllowed: false;
    activityBookRightsRequired: true;
    preserveSourcePageRanges: true;
  };
};
export type LessonActivityPathwayResult =
  | { ok: true; pathway: LessonActivityPathway; issues: [] }
  | { ok: false; pathway: null; issues: string[] };

const isDate = (value: unknown): value is string =>
  typeof value === "string" && Number.isFinite(Date.parse(value));

/**
 * Creates the learner's next-step activity pathway from a verified release only.
 * The engine does not generate, rewrite, reorder semantically, or substitute exercises.
 */
export function buildLessonActivityPathway(
  release: CurriculumReleasePackage,
  progress: ActivityAttemptState[] = [],
): LessonActivityPathwayResult {
  if (!validateCurriculumReleasePackage(release)) {
    return { ok: false, pathway: null, issues: ["حزمة الدرس غير صالحة أو لا تجتاز التحقق من مصادر المنهج."] };
  }
  if (!Array.isArray(progress)) {
    return { ok: false, pathway: null, issues: ["سجل تقدم الأنشطة غير صالح."] };
  }
  const links = release.approvedActivityLinks;
  const knownIds = new Set(links.map((link) => link.id));
  const progressById = new Map<string, ActivityAttemptState>();
  for (const item of progress) {
    if (!item || typeof item.activityLinkId !== "string" ||
        !["started", "completed"].includes(item.state) ||
        !Number.isSafeInteger(item.attempts) || item.attempts < 0 ||
        !isDate(item.updatedAt)) {
      return { ok: false, pathway: null, issues: ["يوجد سجل محاولة نشاط ناقص أو غير صالح."] };
    }
    if (!knownIds.has(item.activityLinkId)) continue;
    if (progressById.has(item.activityLinkId)) {
      return { ok: false, pathway: null, issues: ["يوجد أكثر من سجل تقدم للنشاط نفسه؛ يجب دمج السجلات قبل العرض."] };
    }
    progressById.set(item.activityLinkId, item);
  }
  const items: LessonActivityItem[] = links
    .map((link) => {
      const source = release.sources.find((candidate) => candidate.sourceId === link.sourceId)!;
      const state = progressById.get(link.id);
      return {
        id: link.id,
        title: link.title,
        bookId: link.activityBookId,
        sourceId: link.sourceId,
        edition: source.edition,
        pageStart: link.pageStart,
        pageEnd: link.pageEnd,
        approvedBy: link.approvedBy,
        approvedAt: link.approvedAt,
        state: state?.state === "completed" ? "completed" as const :
          state?.state === "started" ? "in-progress" as const : "ready" as const,
        attempts: state?.attempts ?? 0,
        ...(state ? { lastUpdatedAt: state.updatedAt } : {}),
      };
    })
    .sort((a, b) => a.pageStart - b.pageStart || a.pageEnd - b.pageEnd || a.id.localeCompare(b.id));
  const completedCount = items.filter((item) => item.state === "completed").length;
  const next = items.find((item) => item.state !== "completed");
  return {
    ok: true,
    issues: [],
    pathway: {
      schemaVersion: "rander-lesson-activity-pathway/1.0",
      lessonId: release.lesson.id,
      lessonTitle: release.lesson.title,
      structurePath: [...release.structurePath],
      status: items.length === 0 ? "no-approved-activities" :
        completedCount === items.length ? "all-completed" : "available",
      items,
      completedCount,
      remainingCount: items.length - completedCount,
      ...(next ? { recommendedNextItemId: next.id } : {}),
      sourcePolicy: {
        generatedExercisesAllowed: false,
        unapprovedLinksAllowed: false,
        activityBookRightsRequired: true,
        preserveSourcePageRanges: true,
      },
    },
  };
}

/** Progress reducer for a single approved activity; attempts never fabricate completion. */
export function recordLessonActivityAttempt(
  current: ActivityAttemptState | undefined,
  input: { activityLinkId: string; outcome: "started" | "completed"; occurredAt: string },
): ActivityAttemptState | null {
  if (!input || typeof input.activityLinkId !== "string" || !input.activityLinkId.trim() ||
      !["started", "completed"].includes(input.outcome) || !isDate(input.occurredAt)) return null;
  if (current && (current.activityLinkId !== input.activityLinkId ||
      !["started", "completed"].includes(current.state) ||
      !Number.isSafeInteger(current.attempts) || current.attempts < 0 ||
      !isDate(current.updatedAt))) return null;
  if (current && Date.parse(input.occurredAt) < Date.parse(current.updatedAt)) return null;
  return {
    activityLinkId: input.activityLinkId,
    state: input.outcome === "completed" || current?.state === "completed" ? "completed" : "started",
    attempts: current ? current.attempts + (input.outcome === "started" ? 1 : 0) : (input.outcome === "started" ? 1 : 0),
    updatedAt: new Date(input.occurredAt).toISOString(),
  };
}
