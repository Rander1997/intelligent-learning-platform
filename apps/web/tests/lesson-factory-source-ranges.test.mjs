import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const factory = await loadTypeScriptModule(new URL("../src/lib/lesson-factory.ts", import.meta.url));

const student = {
  schemaVersion: "rander-pdf-extraction/1",
  reviewStatus: "reviewed",
  source: {
    title: "كتاب العلوم",
    textbookId: "science-student-2026",
    bookRole: "student",
    subject: "العلوم",
    grade: "الصف السابع",
    country: "IQ",
    curriculum: "iraq-national",
    edition: "2026",
  },
  extraction: { pages: [
    { pageNumber: 1, text: "مقدمة عامة", extractionMethod: "native" },
    { pageNumber: 2, text: "للمادة ثلاث حالات مختلفة.", extractionMethod: "native" },
    { pageNumber: 3, text: "تختلف الحالات بحسب ترتيب الجسيمات.", extractionMethod: "native" },
    { pageNumber: 4, text: "ملحق غير مطلوب.", extractionMethod: "native" },
  ] },
};
const activity = {
  schemaVersion: "rander-pdf-extraction/1",
  reviewStatus: "reviewed",
  source: {
    title: "نشاط العلوم",
    textbookId: "science-activity-2026",
    bookRole: "activity",
    subject: "العلوم",
    grade: "الصف السابع",
    country: "IQ",
    curriculum: "iraq-national",
    edition: "2026",
  },
  extraction: { pages: [
    { pageNumber: 8, text: "صنّف حالات المادة الآتية.", extractionMethod: "native" },
    { pageNumber: 9, text: "سؤال إضافي لا يدخل في هذا الدرس.", extractionMethod: "native" },
  ] },
};

test("uses only the selected student and activity page ranges", () => {
  const draft = factory.buildLessonDraft(student, activity, {
    title: "حالات المادة",
    studentPageRange: { startPage: 2, endPage: 3 },
    activityPageRange: { startPage: 8, endPage: 8 },
  });
  assert.deepEqual(draft.sections.map(item => item.citations[0].pageNumber), [2, 3]);
  assert.deepEqual(draft.exercises.map(item => item.citations[0].pageNumber), [8]);
  assert.equal(draft.metadata.studentPageRange, "2-3");
  assert.equal(draft.metadata.activityPageRange, "8-8");
  assert.equal(draft.metadata.title, "حالات المادة");
});

test("propagates stable textbook IDs rather than display names into lesson source contracts", () => {
  const draft = factory.buildLessonDraft(student, activity, {
    studentPageRange: { startPage: 2, endPage: 3 },
    activityPageRange: { startPage: 8, endPage: 8 },
  });
  const lesson = factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science",
    language: "ar",
    learningObjectives: ["تمييز حالات المادة."],
  });
  assert.deepEqual([...lesson.curriculum.textbookIds].sort(), ["science-activity-2026", "science-student-2026"]);
  assert.ok(lesson.blocks.every(block => block.citations.every(citation =>
    lesson.curriculum.textbookIds.includes(citation.sourceId))));
  assert.equal(lesson.blocks[0].citations[0].sourceId, "science-student-2026");
});

test("converts only explicit activity-to-student teaching links and declared learning modes", () => {
  const draft = factory.buildLessonDraft(student, activity, {
    studentPageRange: { startPage: 2, endPage: 3 },
    activityPageRange: { startPage: 8, endPage: 8 },
  });
  const activityItem = draft.exerciseItems[0];
  const studentBlock = draft.sections[0];
  const lesson = factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science",
    language: "ar",
    learningObjectives: ["تمييز حالات المادة."],
    lessonId: "matter-states-lesson",
    exerciseSectionLinks: { [activityItem.id]: [studentBlock.id] },
    exerciseLearningModes: { [activityItem.id]: "retrieval" },
  });
  const exercise = lesson.blocks.find(block => block.type === "exercise");
  assert.equal(lesson.id, "matter-states-lesson");
  assert.deepEqual(exercise.evidenceBlockIds, [studentBlock.id]);
  assert.equal(exercise.learningMode, "retrieval");
});

test("rejects page ranges whose extracted source pages are incomplete", () => {
  assert.throws(() => factory.buildLessonDraft(student, undefined, {
    studentPageRange: { startPage: 1, endPage: 5 },
  }), /لا يحتوي صفحات مستخرجة/);
});

test("rejects exercise links to another activity block or an unknown block", () => {
  const draft = factory.buildLessonDraft(student, activity, {
    studentPageRange: { startPage: 2, endPage: 3 },
    activityPageRange: { startPage: 8, endPage: 8 },
  });
  const item = draft.exerciseItems[0];
  assert.throws(() => factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science", language: "ar", learningObjectives: ["هدف"],
    exerciseSectionLinks: { [item.id]: ["not-a-student-block"] },
  }), /كتل محددة من كتاب الطالب/);
});


test("omits teacher-rejected activity exercises from the learner lesson", () => {
  const draft = factory.buildLessonDraft(student, activity, {
    studentPageRange: { startPage: 2, endPage: 3 },
    activityPageRange: { startPage: 8, endPage: 8 },
  });
  const excludedId = draft.exerciseItems[0].id;
  const lesson = factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science",
    language: "ar",
    learningObjectives: ["تمييز حالات المادة."],
    excludedExerciseIds: [excludedId],
  });
  assert.equal(lesson.blocks.some(block => block.id === excludedId), false);
  assert.ok(lesson.blocks.every(block => block.type !== "exercise"));
});


test("preserves the exact teacher-reviewed OCR session and page-image provenance", () => {
  const review = {
    sessionId: "ocr-session-page-2",
    revision: 4,
    sourcePageRef: "student-book-image-page-2",
    regionIds: ["heading", "paragraph"],
  };
  const ocrStudent = {
    ...student,
    extraction: {
      pages: [{
        pageNumber: 2,
        text: "توجد المادة في حالات مختلفة.",
        extractionMethod: "ocr",
        ocrConfidence: 0.98,
        ocrReview: review,
      }],
    },
  };
  const draft = factory.buildLessonDraft(ocrStudent, undefined, {
    studentPageRange: { startPage: 2, endPage: 2 },
  });
  const lesson = factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science",
    language: "ar",
    learningObjectives: ["تمييز حالات المادة."],
  });
  assert.deepEqual(lesson.blocks[0].citations[0].ocrReview, review);
  assert.equal(lesson.blocks[0].citations[0].extractionMethod, "ocr");
  assert.equal(lesson.blocks[0].citations[0].sourceId, "science-student-2026");
});

test("rejects malformed OCR review provenance while loading extracted pages", () => {
  const malformed = {
    ...student,
    extraction: {
      pages: [{
        pageNumber: 2,
        text: "نص OCR غير موثق.",
        extractionMethod: "ocr",
        ocrConfidence: 0.98,
        ocrReview: { sessionId: "session", revision: 0, sourcePageRef: "page", regionIds: [] },
      }],
    },
  };
  assert.throws(() => factory.buildLessonDraft(malformed, undefined, {
    studentPageRange: { startPage: 2, endPage: 2 },
  }), /مرجع مراجعة OCR/);
});


test("rejects source page ranges beyond the PDF page count and above the lesson size cap", () => {
  const bounded = {
    ...student,
    source: { ...student.source, pageCount: 3 },
  };
  assert.throws(() => factory.buildLessonDraft(bounded, undefined, {
    studentPageRange: { startPage: 2, endPage: 4 },
  }), /نطاق صفحات كتاب الطالب غير صالح/);

  const pages = Array.from({ length: 2001 }, (_, index) => ({
    pageNumber: index + 1,
    text: "نص الصفحة " + (index + 1),
    extractionMethod: "native",
  }));
  const large = {
    ...student,
    source: { ...student.source, pageCount: 2001 },
    extraction: { pages },
  };
  assert.throws(() => factory.buildLessonDraft(large, undefined, {
    studentPageRange: { startPage: 1, endPage: 2001 },
  }), /نطاق صفحات كتاب الطالب غير صالح/);
});
