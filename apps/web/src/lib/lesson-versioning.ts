import type { UniversalLesson } from "./learning-content";
import { validateUniversalLesson } from "./lesson-validation";
import {
  createLessonLifecycle,
  publishLesson,
  validateLessonLifecycle,
  type LessonLifecycleRecord,
  type LessonTransitionInput,
} from "./lesson-lifecycle";

export type PublishedLessonSnapshot = {
  version: number;
  lesson: UniversalLesson;
  publishedAt: string;
  publishedBy: string;
};

export type LessonVersionDraft = {
  version: number;
  lifecycle: LessonLifecycleRecord;
};

export type LessonVersionSeries = {
  schemaVersion: "lesson-version-series/1.0";
  lessonId: string;
  publishedVersions: PublishedLessonSnapshot[];
  draft?: LessonVersionDraft;
};

function cloneLesson(lesson: UniversalLesson): UniversalLesson {
  return JSON.parse(JSON.stringify(lesson)) as UniversalLesson;
}

function assertSeries(series: LessonVersionSeries): void {
  if (!series || series.schemaVersion !== "lesson-version-series/1.0" ||
      typeof series.lessonId !== "string" || !series.lessonId.trim() ||
      !Array.isArray(series.publishedVersions) || series.publishedVersions.length === 0) {
    throw new Error("سلسلة إصدارات الدرس غير صالحة.");
  }

  let previousVersion = 0;
  for (const snapshot of series.publishedVersions) {
    if (!snapshot || !Number.isInteger(snapshot.version) ||
        snapshot.version <= previousVersion || !validateUniversalLesson(snapshot.lesson) ||
        snapshot.lesson.id !== series.lessonId || snapshot.lesson.status !== "published" ||
        typeof snapshot.publishedBy !== "string" || !snapshot.publishedBy.trim() ||
        typeof snapshot.publishedAt !== "string" ||
        !Number.isFinite(Date.parse(snapshot.publishedAt))) {
      throw new Error("تحتوي سلسلة الإصدارات على نسخة منشورة غير صالحة أو ترتيب غير صحيح.");
    }
    previousVersion = snapshot.version;
  }

  if (series.draft) {
    if (!Number.isInteger(series.draft.version) ||
        series.draft.version !== previousVersion + 1 ||
        !validateLessonLifecycle(series.draft.lifecycle) ||
        series.draft.lifecycle.lesson.id !== series.lessonId ||
        series.draft.lifecycle.lesson.status === "published") {
      throw new Error("مسودة الإصدار التالي لا تتطابق مع سلسلة الدرس.");
    }
  }
}

/** Start version history from a lesson that has passed the publication gate. */
export function createLessonVersionSeries(
  publishedRecord: LessonLifecycleRecord,
): LessonVersionSeries {
  if (!validateLessonLifecycle(publishedRecord) || publishedRecord.lesson.status !== "published") {
    throw new Error("لا يمكن إنشاء سجل إصدارات إلا انطلاقاً من درس منشور وصالح.");
  }
  const publication = publishedRecord.events[publishedRecord.events.length - 1];
  const series: LessonVersionSeries = {
    schemaVersion: "lesson-version-series/1.0",
    lessonId: publishedRecord.lesson.id,
    publishedVersions: [{
      version: publishedRecord.version,
      lesson: cloneLesson(publishedRecord.lesson),
      publishedAt: publication.at,
      publishedBy: publication.actor,
    }],
  };
  assertSeries(series);
  return series;
}

/**
 * Create a separate draft for the next content version.
 * The published snapshot is copied, never edited in place.
 */
export function startLessonVersionDraft(
  series: LessonVersionSeries,
  input: LessonTransitionInput,
  revisedLesson?: UniversalLesson,
): LessonVersionSeries {
  assertSeries(series);
  if (series.draft) throw new Error("يوجد إصدار جديد قيد العمل بالفعل.");
  const latest = series.publishedVersions[series.publishedVersions.length - 1];
  const source = revisedLesson ?? latest.lesson;
  if (!source || source.id !== series.lessonId) {
    throw new Error("يجب أن يحتفظ الإصدار الجديد بمعرّف الدرس الأصلي.");
  }

  const draftLesson: UniversalLesson = {
    ...cloneLesson(source),
    id: series.lessonId,
    status: "draft",
    review: {
      ...source.review,
      reviewedBy: undefined,
      reviewedAt: undefined,
    },
  };
  const lifecycle = createLessonLifecycle(draftLesson, input);
  const next: LessonVersionSeries = {
    ...series,
    publishedVersions: series.publishedVersions.map((snapshot) => ({
      ...snapshot,
      lesson: cloneLesson(snapshot.lesson),
    })),
    draft: {
      version: latest.version + 1,
      lifecycle,
    },
  };
  assertSeries(next);
  return next;
}

/** Publish the draft as a new immutable snapshot while retaining every older release. */
export function publishLessonVersionDraft(
  series: LessonVersionSeries,
  input: LessonTransitionInput,
): LessonVersionSeries {
  assertSeries(series);
  if (!series.draft) throw new Error("لا يوجد إصدار جديد جاهز للنشر.");
  const publishedRecord = publishLesson(series.draft.lifecycle, input);
  const publication = publishedRecord.events[publishedRecord.events.length - 1];
  const next: LessonVersionSeries = {
    schemaVersion: series.schemaVersion,
    lessonId: series.lessonId,
    publishedVersions: [
      ...series.publishedVersions.map((snapshot) => ({
        ...snapshot,
        lesson: cloneLesson(snapshot.lesson),
      })),
      {
        version: series.draft.version,
        lesson: cloneLesson(publishedRecord.lesson),
        publishedAt: publication.at,
        publishedBy: publication.actor,
      },
    ],
  };
  assertSeries(next);
  return next;
}

/** Validate imported version history before it is displayed or persisted. */
export function validateLessonVersionSeries(value: unknown): value is LessonVersionSeries {
  try {
    assertSeries(value as LessonVersionSeries);
    return true;
  } catch {
    return false;
  }
}
