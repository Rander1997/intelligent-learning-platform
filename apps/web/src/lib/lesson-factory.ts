import type { UniversalLesson, LearningBlock, LearningCitation } from "./learning-content";
import { toAsciiDigits } from "./numeral-policy";
export type SourceBookRole = "student" | "activity" | "workbook" | "reference";
export type ExtractionPage = {
  pageNumber: number;
  text: string;
  characterCount?: number;
  extractionMethod?: "native" | "ocr" | "manual" | "empty";
  ocrConfidence?: number;
  /** Exact teacher-reviewed OCR provenance from the original extracted page. */
  ocrReview?: NonNullable<LearningCitation["ocrReview"]>;
  /** Stable textbook registry identity propagated into lesson citations. */
  sourceId?: string;
};
export type ExtractionDocument = {
  schemaVersion?: string;
  source: {
    fileName?: string;
    title?: string;
    subject?: string;
    grade?: string;
    bookRole?: SourceBookRole;
    pageCount?: number;
    edition?: string;
    country?: string;
    curriculum?: string;
    /** Stable curriculum registry identity; preferred over a display-title-derived source key. */
    textbookId?: string;
    /** Stable source key used by official-page and citation validation. */
    sourceId?: string;
  };
  extraction: { pages: ExtractionPage[] };
  reviewStatus?: string;
};
export type PageCitation = {
  bookTitle: string;
  bookRole: SourceBookRole;
  edition?: string;
  pageNumber: number;
  extractionMethod: ExtractionPage["extractionMethod"];
  sourceId?: string;
  ocrConfidence?: number;
  ocrReview?: NonNullable<LearningCitation["ocrReview"]>;
};
export type LessonSourceBlock = {
  id: string;
  heading: string;
  sourceText: string;
  citations: PageCitation[];
};
export type GeneratedLessonDraft = {
  schemaVersion: "lesson-draft/1.0";
  status: "draft-needs-teacher-review";
  metadata: {
    country?: string;
    curriculum?: string;
    grade?: string;
    subject?: string;
    title: string;
    studentBook: string;
    activityBook?: string;
    studentTextbookId?: string;
    activityTextbookId?: string;
    studentPageRange?: string;
    activityPageRange?: string;
  };
  method: {
    mode: "source-grounded-extraction";
    note: string;
    excludedSources: string[];
  };
  sections: LessonSourceBlock[];
  exercises: LessonSourceBlock[];
  exerciseItems: ExerciseItem[];
  exerciseAlignment: ExerciseAlignment[];
  reviewChecklist: string[];
};

const BOOK_ROLES = ["student", "activity", "workbook", "reference"] as const;
const EXTRACTION_METHODS = ["native", "ocr", "manual", "empty"] as const;
const OPTIONAL_SOURCE_FIELDS = [
  "fileName", "title", "subject", "grade", "edition", "country", "curriculum", "textbookId", "sourceId",
] as const;

/** Validate untrusted extraction JSON without rewriting or trimming its source text. */
function assertDocument(value: unknown): ExtractionDocument {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("ملف JSON غير صالح: يجب أن يكون كائن بيانات.");
  }
  const doc = value as Partial<ExtractionDocument>;
  if (!doc.source || typeof doc.source !== "object" || Array.isArray(doc.source) ||
      !doc.extraction || typeof doc.extraction !== "object" || Array.isArray(doc.extraction) ||
      !Array.isArray(doc.extraction.pages)) {
    throw new Error("الملف لا يحتوي على source و extraction.pages بالشكل المتوقع.");
  }
  const source = doc.source as ExtractionDocument["source"];
  if (!BOOK_ROLES.includes(source.bookRole as typeof BOOK_ROLES[number])) {
    throw new Error("نوع الكتاب غير صالح. استخدم student أو activity أو workbook أو reference.");
  }
  for (const key of OPTIONAL_SOURCE_FIELDS) {
    const field = source[key];
    if (field !== undefined && typeof field !== "string") {
      throw new Error(`حقل بيانات المصدر غير صالح: ${key}.`);
    }
  }
  if (source.pageCount !== undefined &&
      (!Number.isInteger(source.pageCount) || source.pageCount < 1 || source.pageCount > 100000)) {
    throw new Error("عدد صفحات المصدر يجب أن يكون عدداً صحيحاً موجباً.");
  }
  if (doc.schemaVersion !== undefined && typeof doc.schemaVersion !== "string") {
    throw new Error("إصدار مخطط الاستخراج غير صالح.");
  }
  if (doc.reviewStatus !== undefined && typeof doc.reviewStatus !== "string") {
    throw new Error("حالة مراجعة المصدر يجب أن تكون نصاً.");
  }
  if (doc.extraction.pages.length > 20000) {
    throw new Error("يتجاوز الملف الحد الآمن البالغ 20,000 صفحة في عملية واحدة.");
  }
  const seenPages = new Set<number>();
  for (const rawPage of doc.extraction.pages as unknown[]) {
    if (!rawPage || typeof rawPage !== "object" || Array.isArray(rawPage)) {
      throw new Error("توجد صفحة بصيغة بيانات غير صالحة.");
    }
    const page = rawPage as Partial<ExtractionPage>;
    if (!Number.isSafeInteger(page.pageNumber) || Number(page.pageNumber) < 1 ||
        typeof page.text !== "string") {
      throw new Error("توجد صفحة لا تحتوي على رقم صحيح أو نص.");
    }
    if (seenPages.has(page.pageNumber!)) {
      throw new Error(`رقم الصفحة ${page.pageNumber} مكرر في ملف الاستخراج.`);
    }
    seenPages.add(page.pageNumber!);
    if (page.text.length > 500000) {
      throw new Error(`نص الصفحة ${page.pageNumber} يتجاوز الحد الآمن المسموح.`);
    }
    if (page.characterCount !== undefined &&
        (!Number.isInteger(page.characterCount) || page.characterCount < 0)) {
      throw new Error(`عدد أحرف الصفحة ${page.pageNumber} غير صالح.`);
    }
    if (page.extractionMethod !== undefined &&
        !EXTRACTION_METHODS.includes(page.extractionMethod as typeof EXTRACTION_METHODS[number])) {
      throw new Error(`طريقة استخراج الصفحة ${page.pageNumber} غير معروفة.`);
    }
    if (page.ocrConfidence !== undefined &&
        (typeof page.ocrConfidence !== "number" || !Number.isFinite(page.ocrConfidence) ||
         page.ocrConfidence < 0 || page.ocrConfidence > 1)) {
      throw new Error(`ثقة OCR في الصفحة ${page.pageNumber} يجب أن تكون بين 0 و1.`);
    }
    if (page.ocrReview !== undefined &&
        (!page.ocrReview || typeof page.ocrReview !== "object" || Array.isArray(page.ocrReview) ||
         typeof page.ocrReview.sessionId !== "string" || !page.ocrReview.sessionId.trim() ||
         typeof page.ocrReview.sourcePageRef !== "string" || !page.ocrReview.sourcePageRef.trim() ||
         !Number.isSafeInteger(page.ocrReview.revision) || page.ocrReview.revision < 1 ||
         !Array.isArray(page.ocrReview.regionIds) || !page.ocrReview.regionIds.length ||
         page.ocrReview.regionIds.some(id => typeof id !== "string" || !id.trim()) ||
         new Set(page.ocrReview.regionIds).size !== page.ocrReview.regionIds.length)) {
      throw new Error(`مرجع مراجعة OCR في الصفحة ${page.pageNumber} غير مكتمل أو غير صالح.`);
    }
  }
  return doc as ExtractionDocument;
}

function splitIntoBlocks(doc: ExtractionDocument, selectedRange?: LessonPageRange): LessonSourceBlock[] {
  const sourceTitle = doc.source.title || doc.source.fileName || "كتاب غير مسمى";
  const stableSourceId = doc.source.textbookId?.trim() || doc.source.sourceId?.trim() ||
    (doc.source.bookRole + ":" + sourceTitle);
  return doc.extraction.pages
    .filter((page) => (!selectedRange || (page.pageNumber >= selectedRange.startPage && page.pageNumber <= selectedRange.endPage)) &&
      page.text.trim().length > 0)
    .map((page) => {
      const paragraphs = page.text.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
      const text = paragraphs.length ? paragraphs.join("\n\n") : page.text.trim();
      return {
        id: `${doc.source.bookRole}-page-${page.pageNumber}`,
        heading: `محتوى الصفحة ${page.pageNumber}`,
        sourceText: text,
        citations: [{
          bookTitle: sourceTitle,
          bookRole: doc.source.bookRole!,
          sourceId: stableSourceId,
          ...(doc.source.edition ? { edition: doc.source.edition } : {}),
          pageNumber: page.pageNumber,
          extractionMethod: page.extractionMethod ?? "empty",
          ...(typeof page.ocrConfidence === "number" ? { ocrConfidence: page.ocrConfidence } : {}),
          ...(page.ocrReview ? { ocrReview: page.ocrReview } : {}),
        }],
      };
    });
}

export type ExerciseAlignment = {
  exerciseId: string;
  status: "suggested" | "unmatched";
  confidence: number;
  rationale: string;
  matchedSectionIds: string[];
  exerciseCitations: PageCitation[];
  matchedCitations: PageCitation[];
};

const STOP_WORDS = new Set(["the", "and", "for", "with", "from", "that", "this", "are", "was", "were", "you", "your", "من", "في", "على", "الى", "إلى", "عن", "هذا", "هذه", "ذلك", "تلك", "هو", "هي", "ثم", "ما", "ماذا", "هل", "كم", "كان", "كانت", "مع", "او", "أو", "و", "ب", "ل", "الذي", "التي"]);

function terms(value: string): Set<string> {
  return new Set(value.toLocaleLowerCase().normalize("NFKC").replace(/[ًٌٍَُِّْـ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").split(/\s+/).map((word) => word.replace(/^(ال)/, "").trim()).filter((word) => word.length > 2 && !STOP_WORDS.has(word)));
}

function similarity(left: string, right: string): { score: number; shared: string[] } {
  const a = terms(left); const b = terms(right);
  if (!a.size || !b.size) return { score: 0, shared: [] };
  const shared = [...a].filter((word) => b.has(word));
  return { score: shared.length / (a.size + b.size - shared.length), shared };
}

function alignExercises(sections: LessonSourceBlock[], exercises: ExerciseItem[]): ExerciseAlignment[] {
  return exercises.map((exercise) => {
    const candidates = sections.map((section) => ({ section, ...similarity(exercise.text, section.sourceText) })).sort((a, b) => b.score - a.score);
    const best = candidates[0];
    if (!best || best.score < 0.12 || best.shared.length < 2) return { exerciseId: exercise.id, status: "unmatched", confidence: best ? Math.round(best.score * 100) : 0, rationale: "لم تتوفر مفردات مشتركة كافية لاقتراح ربط موثوق؛ تُرك التمرين دون ربط تلقائي.", matchedSectionIds: [], exerciseCitations: exercise.citations, matchedCitations: [] };
    return { exerciseId: exercise.id, status: "suggested", confidence: Math.round(best.score * 100), rationale: "اقتراح أولي اعتماداً على تداخل المفردات: " + best.shared.slice(0, 8).join("، ") + ". يجب أن يراجعه المعلم؛ هذه مقارنة نصية وليست فهماً دلالياً كاملاً.", matchedSectionIds: [best.section.id], exerciseCitations: exercise.citations, matchedCitations: best.section.citations };
  });
}
export type ExerciseItem = {
  id: string;
  parentBlockId: string;
  text: string;
  segmentation: "numbered-line" | "whole-page";
  citations: PageCitation[];
};

function segmentExerciseBlocks(blocks: LessonSourceBlock[]): ExerciseItem[] {
  return blocks.flatMap<ExerciseItem>((block) => {
    const lines = block.sourceText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    // Split only on explicit question/number markers at line starts; never guess boundaries inside prose.
    const starts = lines.reduce<number[]>((indexes, line, index) => {
      if (/^(?:(?:question|q)\s*\d+|\d{1,2}[.)、:-]|[a-zA-Z][.)])\s*/i.test(toAsciiDigits(line))) indexes.push(index);
      return indexes;
    }, []);
    if (starts.length < 2) return [{ id: block.id + "-item-1", parentBlockId: block.id, text: block.sourceText, segmentation: "whole-page" as const, citations: block.citations }];
    return starts.map((start, index) => ({
      id: block.id + "-item-" + (index + 1),
      parentBlockId: block.id,
      text: lines.slice(start, starts[index + 1] ?? lines.length).join("\n"),
      segmentation: "numbered-line" as const,
      citations: block.citations,
    }));
  });
}
/**
 * Creates a source-preserving lesson draft. It deliberately does not invent
 * explanations, examples, answers, or curriculum headings from extracted text.
 */
export type LessonPageRange = { startPage: number; endPage: number };
export type LessonDraftBuildOptions = {
  title?: string;
  studentPageRange?: LessonPageRange;
  activityPageRange?: LessonPageRange;
};
function validatePageRange(
  range: LessonPageRange | undefined,
  label: string,
  pages: ExtractionPage[],
  sourcePageCount?: number,
): void {
  if (!range) return;
  if (!Number.isSafeInteger(range.startPage) || !Number.isSafeInteger(range.endPage) ||
      range.startPage < 1 || range.endPage < range.startPage || range.endPage > 100000 ||
      range.endPage - range.startPage >= 2000 ||
      (sourcePageCount !== undefined && range.endPage > sourcePageCount)) {
    throw new Error("نطاق صفحات " + label + " غير صالح أو أكبر من الحد المسموح للدرس الواحد.");
  }
  const available = new Set(pages.map(page => page.pageNumber));
  const missing: number[] = [];
  for (let page = range.startPage; page <= range.endPage; page++) {
    if (!available.has(page)) missing.push(page);
  }
  if (missing.length) {
    throw new Error("ملف " + label + " لا يحتوي صفحات مستخرجة ضمن النطاق المحدد: " + missing.slice(0, 12).join(", ") + ".");
  }
}
export function buildLessonDraft(
  studentInput: unknown,
  activityInput?: unknown,
  options: LessonDraftBuildOptions = {},
): GeneratedLessonDraft {
  const student = assertDocument(studentInput);
  if (student.source.bookRole !== "student") {
    throw new Error("يجب أن يكون المصدر الأول كتاب الطالب.");
  }
  if (student.reviewStatus && student.reviewStatus !== "reviewed") {
    throw new Error("يجب مراجعة ملف كتاب الطالب واعتماده قبل بناء مسودة الدرس.");
  }
  validatePageRange(options.studentPageRange, "كتاب الطالب", student.extraction.pages, student.source.pageCount);
  const studentSections = splitIntoBlocks(student, options.studentPageRange);
  if (!studentSections.length) throw new Error("لا توجد نصوص مستخرجة في صفحات كتاب الطالب المحددة.");
  if (new Set(studentSections.map(section => section.id)).size !== studentSections.length) {
    throw new Error("معرّفات صفحات كتاب الطالب غير فريدة داخل نطاق الدرس.");
  }
  let activityBook: ExtractionDocument | undefined;
  let exercises: LessonSourceBlock[] = [];
  if (activityInput === undefined && options.activityPageRange !== undefined) {
    throw new Error("لا يمكن تحديد نطاق صفحات كتاب النشاط دون إرفاق كتاب النشاط.");
  }
  if (activityInput !== undefined) {
    activityBook = assertDocument(activityInput);
    if (!["activity", "workbook"].includes(activityBook.source.bookRole!)) {
      throw new Error("المصدر الثاني يجب أن يكون كتاب نشاط أو كتاب تمارين.");
    }
    if (activityBook.reviewStatus && activityBook.reviewStatus !== "reviewed") {
      throw new Error("يجب مراجعة ملف كتاب النشاط واعتماده أولاً.");
    }
    validatePageRange(options.activityPageRange, "كتاب النشاط", activityBook.extraction.pages, activityBook.source.pageCount);
    exercises = splitIntoBlocks(activityBook, options.activityPageRange);
  }
  return {
    schemaVersion: "lesson-draft/1.0",
    status: "draft-needs-teacher-review",
    metadata: {
      ...(student.source.country ? { country: student.source.country } : {}),
      ...(student.source.curriculum ? { curriculum: student.source.curriculum } : {}),
      ...(student.source.grade ? { grade: student.source.grade } : {}),
      ...(student.source.subject ? { subject: student.source.subject } : {}),
      title: options.title?.trim() || student.source.title || student.source.fileName || "مسودة درس",
      studentBook: student.source.title || student.source.fileName || "كتاب الطالب",
      studentPageRange: options.studentPageRange ? options.studentPageRange.startPage + "-" + options.studentPageRange.endPage : undefined,
      ...(options.activityPageRange ? { activityPageRange: options.activityPageRange.startPage + "-" + options.activityPageRange.endPage } : {}),
      studentTextbookId: student.source.textbookId?.trim() || student.source.sourceId?.trim() ||
        (student.source.bookRole + ":" + (student.source.title || student.source.fileName || "كتاب غير مسمى")),
      ...(activityBook ? {
        activityBook: activityBook.source.title || activityBook.source.fileName || "كتاب النشاط",
        activityTextbookId: activityBook.source.textbookId?.trim() || activityBook.source.sourceId?.trim() ||
          (activityBook.source.bookRole + ":" + (activityBook.source.title || activityBook.source.fileName || "كتاب غير مسمى")),
      } : {}),
    },
    method: {
      mode: "source-grounded-extraction",
      note: "هذه مسودة منظمة من النص المستخرج فقط؛ لم تتم إضافة شرح أو أمثلة أو إجابات غير موجودة في المصدر.",
      excludedSources: activityBook ? [] : ["لم يُرفق كتاب نشاط؛ لم تُنشأ تمارين بديلة."],
    },
    sections: studentSections,
    exercises,
    exerciseItems: segmentExerciseBlocks(exercises),
    exerciseAlignment: alignExercises(studentSections, segmentExerciseBlocks(exercises)),
    reviewChecklist: [
      "مطابقة النص مع صورة كل صفحة في النسخة الأصلية.",
      "تصحيح أخطاء OCR إن وجدت، خصوصاً الأسماء والقواعد والرموز.",
      "تأكيد حدود الدرس وعناوينه من فهرس الكتاب أو مراجعة المعلم.",
      "التحقق من الطبعة وحقوق استخدام الكتاب.",
      "مراجعة التمارين في كتاب النشاط وعدم نسبتها إلى كتاب الطالب.",
      "اعتماد المسودة من المعلم قبل نشرها للطلاب.",
    ],
  };
}


export type DraftQualityIssue = {
  code: "no-exercises" | "low-ocr-confidence" | "manual-review" | "empty-page-gap";
  severity: "info" | "warning";
  message: string;
  pageNumber?: number;
};

/** Structural integrity check for data restored from storage or imported as JSON. */
export function validateGeneratedLessonDraft(value: unknown): value is GeneratedLessonDraft {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const draft = value as Partial<GeneratedLessonDraft>;
  if (draft.schemaVersion !== "lesson-draft/1.0" || draft.status !== "draft-needs-teacher-review" ||
      !draft.metadata || typeof draft.metadata !== "object" ||
      typeof draft.metadata.title !== "string" || typeof draft.metadata.studentBook !== "string" ||
      !Array.isArray(draft.sections) || !Array.isArray(draft.exercises) ||
      !Array.isArray(draft.exerciseItems) || !Array.isArray(draft.exerciseAlignment) ||
      !draft.method || draft.method.mode !== "source-grounded-extraction" ||
      !Array.isArray(draft.reviewChecklist)) return false;

  const allBlocks = [...draft.sections, ...draft.exercises];
  const blockIds = new Set<string>();
  for (const block of allBlocks) {
    if (!block || typeof block.id !== "string" || !block.id.trim() ||
        blockIds.has(block.id) || typeof block.heading !== "string" ||
        typeof block.sourceText !== "string" || !block.sourceText.trim() ||
        !Array.isArray(block.citations) || !block.citations.length) return false;
    blockIds.add(block.id);
    for (const citation of block.citations) {
      if (!citation || typeof citation.bookTitle !== "string" ||
          (citation.sourceId !== undefined && (typeof citation.sourceId !== "string" || !citation.sourceId.trim())) ||
          (citation.ocrReview !== undefined && (!citation.ocrReview ||
            typeof citation.ocrReview.sessionId !== "string" || !citation.ocrReview.sessionId.trim() ||
            typeof citation.ocrReview.sourcePageRef !== "string" || !citation.ocrReview.sourcePageRef.trim() ||
            !Number.isSafeInteger(citation.ocrReview.revision) || citation.ocrReview.revision < 1 ||
            !Array.isArray(citation.ocrReview.regionIds) || !citation.ocrReview.regionIds.length ||
            citation.ocrReview.regionIds.some(id => typeof id !== "string" || !id.trim()) ||
            new Set(citation.ocrReview.regionIds).size !== citation.ocrReview.regionIds.length)) ||
          !BOOK_ROLES.includes(citation.bookRole) ||
          !Number.isSafeInteger(citation.pageNumber) || citation.pageNumber < 1 ||
          (citation.ocrConfidence !== undefined &&
            (!Number.isFinite(citation.ocrConfidence) || citation.ocrConfidence < 0 || citation.ocrConfidence > 1))) return false;
    }
  }
  const itemIds = new Set<string>();
  for (const item of draft.exerciseItems) {
    if (!item || typeof item.id !== "string" || itemIds.has(item.id) ||
        !blockIds.has(item.parentBlockId) || typeof item.text !== "string" ||
        !item.text.trim() || !["numbered-line", "whole-page"].includes(item.segmentation) ||
        !Array.isArray(item.citations) || !item.citations.length) return false;
    itemIds.add(item.id);
  }
  for (const alignment of draft.exerciseAlignment) {
    if (!alignment || !itemIds.has(alignment.exerciseId) ||
        !["suggested", "unmatched"].includes(alignment.status) ||
        !Number.isFinite(alignment.confidence) || alignment.confidence < 0 || alignment.confidence > 100 ||
        !Array.isArray(alignment.matchedSectionIds) ||
        !alignment.matchedSectionIds.every((id) => draft.sections!.some((section) => section.id === id)) ||
        !Array.isArray(alignment.exerciseCitations) || !Array.isArray(alignment.matchedCitations)) return false;
  }
  return draft.exerciseAlignment.length === draft.exerciseItems.length;
}

/** Editorial signals only; these never imply that OCR or textbook meaning is correct. */
export function inspectDraftQuality(draft: GeneratedLessonDraft): DraftQualityIssue[] {
  const issues: DraftQualityIssue[] = [];
  if (!draft.exercises.length) {
    issues.push({ code: "no-exercises", severity: "info", message: "لم يُرفق كتاب نشاط؛ لا توجد تمارين مرتبطة بالمصدر." });
  }
  for (const section of [...draft.sections, ...draft.exercises]) {
    for (const citation of section.citations) {
      if (citation.extractionMethod === "ocr" && citation.ocrConfidence === undefined) {
        issues.push({ code: "low-ocr-confidence", severity: "warning", pageNumber: citation.pageNumber, message: "لا توجد درجة ثقة OCR للصفحة " + citation.pageNumber + "؛ افحص النص يدوياً قبل الاعتماد." });
      } else if (citation.extractionMethod === "ocr" && citation.ocrConfidence !== undefined && citation.ocrConfidence < 0.85) {
        issues.push({
          code: "low-ocr-confidence",
          severity: "warning",
          pageNumber: citation.pageNumber,
          message: `ثقة OCR منخفضة في الصفحة ${citation.pageNumber}؛ راجع النص مقابل صورة الصفحة.`,
        });
      }
      if (citation.extractionMethod === "empty") {
        issues.push({
          code: "manual-review",
          severity: "warning",
          pageNumber: citation.pageNumber,
          message: `طريقة استخراج الصفحة ${citation.pageNumber} غير محددة؛ تحقق من المصدر الأصلي.`,
        });
      }
    }
  }
  return issues;
}


export type LessonConversionOptions = {
  subjectId: string;
  language: string;
  learningObjectives: string[];
  lessonId?: string;
  exerciseSectionLinks?: Record<string, string[]>;
  exerciseLearningModes?: Record<string, "retrieval" | "practice" | "transfer">;
  /** Teacher-authored curriculum skill IDs for progress aggregation. */
  exerciseSkillIds?: Record<string, string[]>;
  /** Teacher-rejected activity items are omitted from the learner-facing lesson. */
  excludedExerciseIds?: string[];
};

/**
 * Convert source-grounded factory output into the universal lesson contract.
 * Text is copied verbatim from extracted source blocks; no explanations or
 * answer keys are invented during conversion.
 */
export function convertGeneratedDraftToUniversalLesson(
  draft: GeneratedLessonDraft,
  options: LessonConversionOptions,
): UniversalLesson {
  if (!validateGeneratedLessonDraft(draft)) {
    throw new Error("لا يمكن تحويل مسودة لا تجتاز فحص السلامة.");
  }
  if (!options.subjectId.trim() || !options.language.trim()) {
    throw new Error("حدد معرّف المادة ولغة الدرس قبل التحويل.");
  }
  const toCitations = (citations: PageCitation[]): LearningCitation[] =>
    citations.map((citation) => ({
      sourceId: citation.sourceId?.trim() || citation.bookRole + ":" + citation.bookTitle,
      sourceTitle: citation.bookTitle,
      pageNumber: citation.pageNumber,
      ...(citation.extractionMethod && citation.extractionMethod !== "empty"
        ? { extractionMethod: citation.extractionMethod }
        : {}),
      bookRole: citation.bookRole,
      ...(citation.edition ? { edition: citation.edition } : {}),
      ...(typeof citation.ocrConfidence === "number" ? { ocrConfidence: citation.ocrConfidence } : {}),
      ...(citation.ocrReview ? { ocrReview: citation.ocrReview } : {}),
    }));
  const sectionIds = new Set(draft.sections.map(section => section.id));
  const exerciseItemIds = new Set(draft.exerciseItems.map(item => item.id));
  const excludedExerciseIds = new Set(options.excludedExerciseIds ?? []);
  if (excludedExerciseIds.size !== (options.excludedExerciseIds ?? []).length ||
      [...excludedExerciseIds].some(id => !exerciseItemIds.has(id))) {
    throw new Error("قائمة التمارين المستبعدة تحتوي معرفاً مكرراً أو غير تابع للمسودة.");
  }
  const blocks: LearningBlock[] = [
    ...draft.sections.map((section): LearningBlock => ({
      id: section.id,
      type: "explanation",
      title: section.heading || undefined,
      body: section.sourceText,
      citations: toCitations(section.citations),
    })),
    ...draft.exerciseItems.filter(exercise => !excludedExerciseIds.has(exercise.id)).map((exercise): LearningBlock => {
      const requested = options.exerciseSectionLinks?.[exercise.id] ?? [];
      const evidenceBlockIds = [...new Set(requested)];
      if (evidenceBlockIds.some(id => !sectionIds.has(id))) {
        throw new Error("ربط التمرين " + exercise.id + " يجب أن يشير إلى كتل محددة من كتاب الطالب.");
      }
      const learningMode = options.exerciseLearningModes?.[exercise.id];
      if (learningMode !== undefined && !["retrieval", "practice", "transfer"].includes(learningMode)) {
        throw new Error("نمط التعلم المحدد للتمرين " + exercise.id + " غير صالح.");
      }
      const skillIds = options.exerciseSkillIds?.[exercise.id];
      if (skillIds !== undefined && (!Array.isArray(skillIds) || !skillIds.length ||
          skillIds.length > 20 || skillIds.some(skillId =>
            typeof skillId !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(skillId)) ||
          new Set(skillIds).size !== skillIds.length)) {
        throw new Error("يجب أن تكون مهارات التمرين معرفات فريدة وصريحة.");
      }
      return {
        id: exercise.id,
        type: "exercise",
        prompt: exercise.text,
        responseType: "text",
        ...(evidenceBlockIds.length ? { evidenceBlockIds } : {}),
        ...(learningMode ? { learningMode } : {}),
        ...(skillIds ? { skillIds: [...skillIds] } : {}),
        citations: toCitations(exercise.citations),
      };
    }),
  ];
  const textbookIds = Array.from(new Set(
    [...draft.sections, ...draft.exercises]
      .flatMap((block) => block.citations.map((citation) =>
        citation.sourceId?.trim() || citation.bookRole + ":" + citation.bookTitle))
      .filter(Boolean),
  ));
  const lesson: UniversalLesson = {
    schemaVersion: "universal-lesson/1.0",
    id: options.lessonId?.trim() || "lesson-" + draft.sections[0].id.replace(/[^a-zA-Z0-9_-]/g, "-"),
    status: "draft",
    curriculum: {
      ...(draft.metadata.country ? { countryCode: draft.metadata.country } : {}),
      ...(draft.metadata.curriculum ? { curriculumId: draft.metadata.curriculum } : {}),
      ...(draft.metadata.grade ? { gradeId: draft.metadata.grade } : {}),
      subjectId: options.subjectId.trim(),
      subjectTitle: draft.metadata.subject || options.subjectId.trim(),
      language: options.language.trim(),
      textbookIds,
    },
    title: draft.metadata.title,
    learningObjectives: options.learningObjectives.map((item) => item.trim()).filter(Boolean),
    capabilities: ["explanation", "practice"],
    blocks,
    review: { required: true },
  };
  return lesson;
}
