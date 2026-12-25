export type SourceBookRole = "student" | "activity" | "workbook" | "reference";
export type ExtractionPage = {
  pageNumber: number;
  text: string;
  characterCount?: number;
  extractionMethod?: "native" | "ocr" | "manual" | "empty";
  ocrConfidence?: number;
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
  };
  extraction: { pages: ExtractionPage[] };
  reviewStatus?: string;
};
export type PageCitation = {
  bookTitle: string;
  bookRole: SourceBookRole;
  pageNumber: number;
  extractionMethod: ExtractionPage["extractionMethod"];
  ocrConfidence?: number;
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
  };
  method: {
    mode: "source-grounded-extraction";
    note: string;
    excludedSources: string[];
  };
  sections: LessonSourceBlock[];
  exercises: LessonSourceBlock[];
  reviewChecklist: string[];
};

function assertDocument(value: unknown): ExtractionDocument {
  if (!value || typeof value !== "object") throw new Error("ملف JSON غير صالح.");
  const doc = value as Partial<ExtractionDocument>;
  if (!doc.source || !doc.extraction || !Array.isArray(doc.extraction.pages)) {
    throw new Error("الملف لا يحتوي على source و extraction.pages بالشكل المتوقع.");
  }
  if (!doc.source.bookRole) throw new Error("نوع الكتاب غير محدد في الملف.");
  for (const page of doc.extraction.pages) {
    if (!Number.isInteger(page.pageNumber) || page.pageNumber < 1 || typeof page.text !== "string") {
      throw new Error("توجد صفحة لا تحتوي على رقم صحيح أو نص.");
    }
  }
  return doc as ExtractionDocument;
}

function splitIntoBlocks(doc: ExtractionDocument): LessonSourceBlock[] {
  return doc.extraction.pages
    .filter((page) => page.text.trim().length > 0)
    .map((page) => {
      const paragraphs = page.text.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
      const text = paragraphs.length ? paragraphs.join("\n\n") : page.text.trim();
      return {
        id: `${doc.source.bookRole}-page-${page.pageNumber}`,
        heading: `محتوى الصفحة ${page.pageNumber}`,
        sourceText: text,
        citations: [{
          bookTitle: doc.source.title || doc.source.fileName || "كتاب غير مسمى",
          bookRole: doc.source.bookRole!,
          pageNumber: page.pageNumber,
          extractionMethod: page.extractionMethod ?? "empty",
          ...(typeof page.ocrConfidence === "number" ? { ocrConfidence: page.ocrConfidence } : {}),
        }],
      };
    });
}

/**
 * Creates a source-preserving lesson draft. It deliberately does not invent
 * explanations, examples, answers, or curriculum headings from extracted text.
 */
export function buildLessonDraft(studentInput: unknown, activityInput?: unknown): GeneratedLessonDraft {
  const student = assertDocument(studentInput);
  if (student.source.bookRole !== "student") {
    throw new Error("يجب أن يكون المصدر الأول كتاب الطالب.");
  }
  if (student.reviewStatus && student.reviewStatus !== "reviewed") {
    throw new Error("يجب مراجعة ملف كتاب الطالب واعتماده قبل بناء مسودة الدرس.");
  }
  const studentSections = splitIntoBlocks(student);
  if (!studentSections.length) throw new Error("لا توجد نصوص مستخرجة في كتاب الطالب.");
  let activityBook: ExtractionDocument | undefined;
  let exercises: LessonSourceBlock[] = [];
  if (activityInput !== undefined) {
    activityBook = assertDocument(activityInput);
    if (!["activity", "workbook"].includes(activityBook.source.bookRole!)) {
      throw new Error("المصدر الثاني يجب أن يكون كتاب نشاط أو كتاب تمارين.");
    }
    if (activityBook.reviewStatus && activityBook.reviewStatus !== "reviewed") {
      throw new Error("يجب مراجعة ملف كتاب النشاط واعتماده أولاً.");
    }
    exercises = splitIntoBlocks(activityBook);
  }
  return {
    schemaVersion: "lesson-draft/1.0",
    status: "draft-needs-teacher-review",
    metadata: {
      ...(student.source.country ? { country: student.source.country } : {}),
      ...(student.source.curriculum ? { curriculum: student.source.curriculum } : {}),
      ...(student.source.grade ? { grade: student.source.grade } : {}),
      ...(student.source.subject ? { subject: student.source.subject } : {}),
      title: student.source.title || student.source.fileName || "مسودة درس",
      studentBook: student.source.title || student.source.fileName || "كتاب الطالب",
      ...(activityBook ? { activityBook: activityBook.source.title || activityBook.source.fileName || "كتاب النشاط" } : {}),
    },
    method: {
      mode: "source-grounded-extraction",
      note: "هذه مسودة منظمة من النص المستخرج فقط؛ لم تتم إضافة شرح أو أمثلة أو إجابات غير موجودة في المصدر.",
      excludedSources: activityBook ? [] : ["لم يُرفق كتاب نشاط؛ لم تُنشأ تمارين بديلة."],
    },
    sections: studentSections,
    exercises,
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
