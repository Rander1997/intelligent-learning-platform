/**
 * Book Development Studio — deterministic planning boundary.
 *
 * This module plans a resumable book-to-lessons workflow from reviewed page
 * records and confirmed curriculum boundaries. It does not upload files,
 * invoke AI providers, generate lesson content, persist jobs, or publish.
 * Those responsibilities belong to authenticated server services.
 */

export type StudioPageRecord = {
  pageNumber: number;
  extractionStatus: "native" | "ocr" | "manual" | "empty" | "failed";
  reviewStatus: "pending" | "reviewed" | "corrected";
  text: string;
  ocrConfidence?: number;
};

export type StudioStructureEntry = {
  id: string;
  kind: "part" | "unit" | "chapter" | "topic" | "lesson" | "section";
  title: string;
  startPage: number;
  endPage: number;
  order: number;
  parentId?: string;
  confirmed: boolean;
};

export type BookStudioInput = {
  bookId: string;
  title: string;
  subjectId: string;
  curriculumId: string;
  textbookEditionId: string;
  language: string;
  rightsStatus: "pending" | "approved" | "restricted";
  pageCount: number;
  pages: StudioPageRecord[];
  structure: StudioStructureEntry[];
  /** Optional inclusive page range. Omission means the complete book. */
  selectedRange?: { startPage: number; endPage: number };
  minimumOcrConfidence?: number;
};

export type StudioIssue = {
  code:
    | "invalid-book-metadata"
    | "invalid-page-count"
    | "invalid-page-range"
    | "partial-lesson-boundary"
    | "duplicate-page"
    | "missing-page-record"
    | "invalid-page-record"
    | "empty-page"
    | "stale-empty-status"
    | "failed-page"
    | "page-review-required"
    | "low-ocr-confidence"
    | "invalid-structure-entry"
    | "duplicate-structure-id"
    | "invalid-page-boundary"
    | "overlapping-lessons"
    | "unconfirmed-boundary"
    | "missing-unit-parent"
    | "rights-not-approved";
  message: string;
  pageNumber?: number;
  entryId?: string;
};

export type StudioLessonPlan = {
  lessonId: string;
  title: string;
  order: number;
  parentId?: string;
  pageRange: { startPage: number; endPage: number };
  pageNumbers: number[];
  readiness: "blocked" | "needs-review" | "ready-for-drafting";
  blockers: string[];
  warnings: string[];
  /** Stable key for idempotent downstream lesson-generation jobs. */
  generationKey: string;
};

export type BookStudioPlan = {
  schemaVersion: "rander-book-studio-plan/1.0";
  book: {
    bookId: string;
    title: string;
    subjectId: string;
    curriculumId: string;
    textbookEditionId: string;
    language: string;
    pageCount: number;
    selectedRange: { startPage: number; endPage: number };
    scope: "whole-book" | "selected-range";
  };
  extraction: {
    expectedPages: number;
    suppliedPages: number;
    reviewedPages: number;
    pagesNeedingOcrOrCorrection: number[];
    missingPages: number[];
    failedPages: number[];
  };
  lessons: StudioLessonPlan[];
  issues: StudioIssue[];
  summary: {
    totalLessons: number;
    readyForDrafting: number;
    needsReview: number;
    blocked: number;
    confirmedStructureEntries: number;
    unconfirmedStructureEntries: number;
  };
  audio: {
    status: "deferred";
    requiredForLessonReadiness: false;
    note: string;
  };
  publication: {
    status: "not-publishable";
    requiresHumanApproval: true;
  };
};

const clean = (value: unknown): string => typeof value === "string" ? value.trim() : "";
const isInt = (value: unknown): value is number => Number.isSafeInteger(value) && Number(value) > 0;

function stableKey(parts: string[]): string {
  // Deterministic non-cryptographic key. The server must still use a real
  // content checksum and authenticated idempotency key for persisted jobs.
  const value = parts.join("|");
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `book-studio:${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export function createBookStudioPlan(input: BookStudioInput): BookStudioPlan {
  const issues: StudioIssue[] = [];
  const metadataValid = Boolean(clean(input?.bookId) && clean(input?.title) &&
    clean(input?.subjectId) && clean(input?.curriculumId) &&
    clean(input?.textbookEditionId) && clean(input?.language));
  if (!metadataValid) issues.push({
    code: "invalid-book-metadata",
    message: "بيانات الكتاب أو المادة أو المنهج أو الطبعة أو اللغة غير مكتملة.",
  });

  const pageCount = isInt(input?.pageCount) ? input.pageCount : 0;
  if (!pageCount) issues.push({ code: "invalid-page-count", message: "عدد صفحات الكتاب غير صالح." });
  const range = input?.selectedRange ?? { startPage: 1, endPage: pageCount };
  const rangeValid = isInt(range.startPage) && isInt(range.endPage) &&
    range.startPage <= range.endPage && range.endPage <= pageCount;
  if (!rangeValid) issues.push({
    code: "invalid-page-range",
    message: "نطاق الصفحات المحدد خارج حدود الكتاب أو غير صالح.",
  });
  const safeRange = rangeValid ? range : { startPage: 1, endPage: Math.max(1, pageCount) };
  const expected = Array.from(
    { length: Math.max(0, safeRange.endPage - safeRange.startPage + 1) },
    (_, index) => safeRange.startPage + index,
  );
  const expectedSet = new Set(expected);
  const pagesByNumber = new Map<number, StudioPageRecord[]>();
  for (const page of Array.isArray(input?.pages) ? input.pages : []) {
    if (!isInt(page?.pageNumber) || !expectedSet.has(page.pageNumber)) continue;
    const group = pagesByNumber.get(page.pageNumber) ?? [];
    group.push(page);
    pagesByNumber.set(page.pageNumber, group);
  }

  const missingPages: number[] = [];
  const failedPages: number[] = [];
  const pagesNeedingOcrOrCorrection: number[] = [];
  let reviewedPages = 0;
  const minimumConfidence = Number.isFinite(input?.minimumOcrConfidence)
    ? Math.min(1, Math.max(0, Number(input.minimumOcrConfidence)))
    : 0.85;

  for (const pageNumber of expected) {
    const matches = pagesByNumber.get(pageNumber) ?? [];
    if (matches.length > 1) {
      issues.push({ code: "duplicate-page", pageNumber, message: `سجل الصفحة ${pageNumber} مكرر.` });
      continue;
    }
    const page = matches[0];
    if (!page) {
      missingPages.push(pageNumber);
      issues.push({ code: "missing-page-record", pageNumber, message: `لا يوجد سجل استخراج للصفحة ${pageNumber}.` });
      continue;
    }
    if (!["native", "ocr", "manual", "empty", "failed"].includes(page.extractionStatus) ||
        !["pending", "reviewed", "corrected"].includes(page.reviewStatus) ||
        (page.extractionStatus === "ocr" &&
          (typeof page.ocrConfidence !== "number" || !Number.isFinite(page.ocrConfidence) ||
           page.ocrConfidence < 0 || page.ocrConfidence > 1))) {
      issues.push({ code: "invalid-page-record", pageNumber, message: "بيانات استخراج أو مراجعة الصفحة " + pageNumber + " غير صالحة." });
      continue;
    }
    if (page.extractionStatus === "failed") {
      failedPages.push(pageNumber);
      issues.push({ code: "failed-page", pageNumber, message: `فشل استخراج الصفحة ${pageNumber}.` });
      continue;
    }
    const hasUsableText = Boolean(clean(page.text));
    if (!hasUsableText) {
      pagesNeedingOcrOrCorrection.push(pageNumber);
      issues.push({ code: "empty-page", pageNumber, message: `الصفحة ${pageNumber} بلا نص؛ تحتاج OCR أو إدخالاً يدوياً.` });
    } else if (page.extractionStatus === "empty") {
      issues.push({ code: "stale-empty-status", pageNumber, message: `حالة الصفحة ${pageNumber} تشير إلى الفراغ رغم وجود نص محفوظ؛ اعتُمد النص الموجود ويجب تحديث حالة الاستخراج عند المراجعة.` });
    }
    if (page.reviewStatus === "reviewed" || page.reviewStatus === "corrected") reviewedPages += 1;
    else issues.push({ code: "page-review-required", pageNumber, message: `الصفحة ${pageNumber} لم تُراجع مقابل صورة المصدر.` });
    if (page.extractionStatus === "ocr" &&
        (typeof page.ocrConfidence !== "number" || !Number.isFinite(page.ocrConfidence) ||
         page.ocrConfidence < minimumConfidence)) {
      pagesNeedingOcrOrCorrection.push(pageNumber);
      issues.push({ code: "low-ocr-confidence", pageNumber, message: `ثقة OCR للصفحة ${pageNumber} أقل من الحد؛ يلزم التصحيح.` });
    }
  }

  const structure = Array.isArray(input?.structure) ? input.structure : [];
  const ids = new Set<string>();
  const validEntries: StudioStructureEntry[] = [];
  for (const entry of structure) {
    const valid = clean(entry?.id) && clean(entry?.title) &&
      ["part", "unit", "chapter", "topic", "lesson", "section"].includes(entry?.kind) &&
      isInt(entry?.startPage) && isInt(entry?.endPage) &&
      entry.startPage <= entry.endPage && entry.endPage <= pageCount &&
      Number.isSafeInteger(entry?.order) && entry.order >= 0;
    if (!valid) {
      issues.push({ code: "invalid-structure-entry", entryId: clean(entry?.id) || undefined, message: "يوجد عنصر في فهرس الكتاب ببيانات أو حدود صفحات غير صالحة." });
      continue;
    }
    if (ids.has(entry.id)) {
      issues.push({ code: "duplicate-structure-id", entryId: entry.id, message: "معرّف عنصر الفهرس مكرر." });
      continue;
    }
    ids.add(entry.id);
    if (!entry.confirmed) issues.push({
      code: "unconfirmed-boundary", entryId: entry.id,
      message: `حدود «${entry.title}» مقترحة ولم يؤكدها المحرر.`,
    });
    if (entry.kind === "lesson" && entry.endPage >= safeRange.startPage && entry.startPage <= safeRange.endPage &&
        (entry.startPage < safeRange.startPage || entry.endPage > safeRange.endPage)) {
      issues.push({ code: "partial-lesson-boundary", entryId: entry.id, message: `النطاق المحدد يقطع حدود الدرس «${entry.title}»؛ اختر نطاقاً يشمل الدرس كاملاً أو عدّل حدوده بعد مراجعة المصدر.` });
    }
    if (entry.kind === "lesson" && entry.parentId &&
        !structure.some((candidate) => candidate.id === entry.parentId &&
          (["part", "unit", "chapter", "topic"].includes(candidate.kind)))) {
      issues.push({ code: "missing-unit-parent", entryId: entry.id, message: `الدرس «${entry.title}» مرتبط بعنصر بنيوي أب غير موجود أو غير صالح.` });
    }
    validEntries.push(entry);
  }

  const lessonsInRange = validEntries
    .filter((entry) => entry.kind === "lesson" &&
      entry.startPage >= safeRange.startPage && entry.endPage <= safeRange.endPage)
    .sort((a, b) => a.order - b.order || a.startPage - b.startPage || a.id.localeCompare(b.id));

  for (let index = 1; index < lessonsInRange.length; index += 1) {
    const previous = lessonsInRange[index - 1];
    const current = lessonsInRange[index];
    if (current.startPage <= previous.endPage) issues.push({
      code: "overlapping-lessons",
      entryId: current.id,
      message: `يوجد تداخل بين نطاقي الدرسين «${previous.title}» و«${current.title}».`,
    });
  }

  const rightsApproved = input?.rightsStatus === "approved";
  if (!rightsApproved) issues.push({
    code: "rights-not-approved",
    message: input?.rightsStatus === "restricted"
      ? "حقوق استخدام الكتاب مقيّدة؛ أوقف إعداد مواد قابلة للنشر."
      : "حالة حقوق الكتاب لم تعتمد بعد؛ يمكن الفحص الداخلي فقط ولا يسمح بالنشر.",
  });

  const lessons: StudioLessonPlan[] = lessonsInRange.map((lesson) => {
    const blockers: string[] = [];
    const warnings: string[] = [];
    const pagesForLesson = expected.filter((pageNumber) =>
      pageNumber >= lesson.startPage && pageNumber <= lesson.endPage);
    for (const pageNumber of pagesForLesson) {
      const matches = pagesByNumber.get(pageNumber) ?? [];
      const page = matches.length === 1 ? matches[0] : undefined;
      if (!page || page.extractionStatus === "failed" || !clean(page.text)) {
        blockers.push(`page:${pageNumber}:text-unavailable`);
      } else if (!["reviewed", "corrected"].includes(page.reviewStatus)) {
        blockers.push(`page:${pageNumber}:review-pending`);
      } else if (page.extractionStatus === "ocr" &&
          (typeof page.ocrConfidence !== "number" || !Number.isFinite(page.ocrConfidence) ||
           page.ocrConfidence < 0 || page.ocrConfidence > 1 || page.ocrConfidence < minimumConfidence)) {
        blockers.push(`page:${pageNumber}:ocr-confidence-low`);
      }
    }
    if (!lesson.confirmed) blockers.push("lesson-boundary-unconfirmed");
    if (input?.rightsStatus === "restricted") blockers.push("rights-restricted");
    if (lesson.parentId && !validEntries.some((entry) => entry.id === lesson.parentId &&
        (entry.kind === "unit" || entry.kind === "chapter" || entry.kind === "part" || entry.kind === "topic"))) blockers.push("parent-unit-missing");
    if (!rightsApproved) warnings.push("rights-not-approved");
    if (pagesForLesson.length !== lesson.endPage - lesson.startPage + 1) blockers.push("page-range-incomplete");
    const uniqueBlockers = [...new Set(blockers)];
    return {
      lessonId: lesson.id,
      title: lesson.title,
      order: lesson.order,
      ...(lesson.parentId ? { parentId: lesson.parentId } : {}),
      pageRange: { startPage: lesson.startPage, endPage: lesson.endPage },
      pageNumbers: pagesForLesson,
      readiness: uniqueBlockers.length ? "blocked" :
        warnings.length ? "needs-review" : "ready-for-drafting",
      blockers: uniqueBlockers,
      warnings,
      generationKey: stableKey([
        clean(input.bookId), clean(input.textbookEditionId), lesson.id,
        String(lesson.startPage), String(lesson.endPage),
      ]),
    };
  });

  const confirmedStructureEntries = validEntries.filter((entry) => entry.confirmed).length;
  const unconfirmedStructureEntries = validEntries.length - confirmedStructureEntries;
  return {
    schemaVersion: "rander-book-studio-plan/1.0",
    book: {
      bookId: clean(input?.bookId),
      title: clean(input?.title),
      subjectId: clean(input?.subjectId),
      curriculumId: clean(input?.curriculumId),
      textbookEditionId: clean(input?.textbookEditionId),
      language: clean(input?.language),
      pageCount,
      selectedRange: safeRange,
      scope: input?.selectedRange ? "selected-range" : "whole-book",
    },
    extraction: {
      expectedPages: expected.length,
      suppliedPages: expected.filter((pageNumber) => (pagesByNumber.get(pageNumber) ?? []).length === 1).length,
      reviewedPages,
      pagesNeedingOcrOrCorrection: [...new Set(pagesNeedingOcrOrCorrection)].sort((a, b) => a - b),
      missingPages,
      failedPages,
    },
    lessons,
    issues,
    summary: {
      totalLessons: lessons.length,
      readyForDrafting: lessons.filter((lesson) => lesson.readiness === "ready-for-drafting").length,
      needsReview: lessons.filter((lesson) => lesson.readiness === "needs-review").length,
      blocked: lessons.filter((lesson) => lesson.readiness === "blocked").length,
      confirmedStructureEntries,
      unconfirmedStructureEntries,
    },
    audio: {
      status: "deferred",
      requiredForLessonReadiness: false,
      note: "يُؤجل إنشاء الصوت إلى مصنع الأصوات المستقل عند تجهيز الدروس للنشر؛ لا يمنع غيابه إعداد المحتوى أو العرض.",
    },
    publication: {
      status: "not-publishable",
      requiresHumanApproval: true,
    },
  };
}

/** A whole-book plan is ready for drafting only when every lesson is ready. */
export function isBookStudioReadyForDrafting(plan: BookStudioPlan): boolean {
  return Boolean(plan && plan.schemaVersion === "rander-book-studio-plan/1.0" &&
    plan.lessons.length > 0 && plan.summary.blocked === 0 &&
    plan.summary.needsReview === 0 && plan.issues.length === 0 &&
    plan.lessons.every((lesson) => lesson.readiness === "ready-for-drafting"));
}
