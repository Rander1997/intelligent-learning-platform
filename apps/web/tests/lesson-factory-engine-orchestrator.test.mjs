import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const factory = await loadTypeScriptModule(new URL("../src/lib/lesson-factory.ts", import.meta.url));
const orchestrator = await loadTypeScriptModule(new URL("../src/lib/lesson-factory-engine-orchestrator.ts", import.meta.url));
const ocrReview = await loadTypeScriptModule(new URL("../src/lib/pdf-ocr-review.ts", import.meta.url));

function document(role, title, sourceId, pages) {
  return {
    schemaVersion: "rander-pdf-extraction/1",
    source: { title, fileName: title + ".pdf", subject: "العلوم", grade: "grade-1",
      country: "IQ", curriculum: "iraq-national", bookRole: role, sourceId, edition: "2026",
      pageCount: Math.max(...pages.map(page => page.pageNumber)) },
    extraction: { pages },
    reviewStatus: "reviewed",
  };
}
function makeDraft(options = {}) {
  const student = document("student", "كتاب العلوم", "science-student-book", [
    { pageNumber: 1, text: "مقدمة عامة لا تدخل في هذا الدرس.", extractionMethod: "native" },
    { pageNumber: 2, text: "المادة لها ثلاث حالات.\n\nتختلف الحالات بحسب ترتيب الجسيمات.", extractionMethod: "native" },
    { pageNumber: 3, text: "تتحول المادة من حالة إلى أخرى عند تغير الظروف.", extractionMethod: "native" },
  ]);
  const activity = document("activity", "نشاط العلوم", "science-activity-book", [
    { pageNumber: 8, text: "صنّف الأمثلة الآتية بحسب حالة المادة.", extractionMethod: "native" },
  ]);
  return factory.buildLessonDraft(student, activity, {
    title: "حالات المادة",
    studentPageRange: { startPage: 2, endPage: 3 },
    activityPageRange: { startPage: 8, endPage: 8 },
    ...options,
  });
}
function makeLesson() {
  const draft = makeDraft();
  const lesson = factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science", subjectTitle: "العلوم", language: "ar",
    learningObjectives: ["تمييز حالات المادة كما وردت في الكتاب."],
    exerciseSectionLinks: { [draft.exerciseItems[0].id]: [draft.sections[0].id] },
    exerciseLearningModes: { [draft.exerciseItems[0].id]: "practice" },
  });
  return { draft, lesson };
}
function confirmedOcrSession() {
  const evidence = {
    provider: "mathpix-v3-pdf",
    pageNumber: 2,
    sourcePageRef: "science-student-page-2",
    regions: [
      { id: "heading", kind: "heading", text: "حالات المادة" },
      { id: "paragraph", kind: "paragraph", text: "تتحول المادة من حالة إلى أخرى." },
    ],
    relationships: [],
  };
  let session = ocrReview.createPdfOcrReviewSession(evidence, "review-science-page-2", "2026-12-28T09:00:00.000Z");
  for (const region of evidence.regions) {
    session = ocrReview.appendPdfOcrReviewDecision(session, {
      eventId: "review-" + region.id, actorId: "teacher-1", occurredAt: "2026-12-28T09:10:00.000Z",
      reason: "تمت المقارنة مع صورة الصفحة الأصلية.", decision: "accepted",
      change: { type: "review-region", regionId: region.id, disposition: "verified" },
    });
  }
  return ocrReview.appendPdfOcrReviewDecision(session, {
    eventId: "confirm-review", actorId: "teacher-1", occurredAt: "2026-12-28T09:20:00.000Z",
    reason: "اكتملت مراجعة كل مناطق الصفحة.", decision: "accepted",
    change: { type: "confirm-review" },
  });
}

test("builds a lesson from explicit page ranges instead of treating a whole textbook as one lesson", () => {
  const draft = makeDraft();
  assert.deepEqual(draft.sections.map(section => section.citations[0].pageNumber), [2, 3]);
  assert.deepEqual(draft.exercises.map(section => section.citations[0].pageNumber), [8]);
  assert.equal(draft.metadata.studentPageRange, "2-3");
  assert.equal(draft.metadata.activityPageRange, "8-8");
});

test("uses stable source IDs consistently in lesson citations and the textbook source registry", () => {
  const { lesson } = makeLesson();
  assert.deepEqual(lesson.curriculum.textbookIds.sort(), ["science-activity-book", "science-student-book"]);
  assert.ok(lesson.blocks.every(block => block.citations.every(citation =>
    lesson.curriculum.textbookIds.includes(citation.sourceId))));
});

test("connects official-page scope, source evidence, question generation and lesson readiness", () => {
  const { draft, lesson } = makeLesson();
  const report = orchestrator.inspectLessonFactoryEngines(draft, lesson);
  assert.equal(report.readyForTeacherReview, true, JSON.stringify({ issues: report.issues, curriculum: report.curriculum?.issues, grounding: report.curriculum?.groundingIssues, readiness: report.readiness?.issues }));
  assert.equal(report.curriculum.readyForReview, true);
  assert.equal(report.readiness.readyForTeacherReview, true);
  assert.deepEqual(report.issues, []);
});

test("fails closed when official curriculum identity or edition scope is missing", () => {
  const { draft, lesson } = makeLesson();
  const missingGrade = { ...lesson, curriculum: { ...lesson.curriculum, gradeId: undefined } };
  const report = orchestrator.inspectLessonFactoryEngines(draft, missingGrade);
  assert.equal(report.readyForTeacherReview, false);
  assert.ok(report.issues.some(issue => issue.code === "missing-curriculum-scope"));
});

test("blocks OCR extraction until the citation carries a matching immutable teacher review", () => {
  const student = document("student", "كتاب العلوم", "science-student-book", [
    { pageNumber: 2, text: "حالات المادة", extractionMethod: "ocr", ocrConfidence: 0.97 },
  ]);
  const draft = factory.buildLessonDraft(student, undefined, {
    title: "حالات المادة", studentPageRange: { startPage: 2, endPage: 2 },
  });
  const lesson = factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science", language: "ar", learningObjectives: ["تمييز حالات المادة."],
  });
  const blocked = orchestrator.inspectLessonFactoryEngines(draft, lesson);
  assert.equal(blocked.readyForTeacherReview, false);
  assert.ok(blocked.issues.some(issue => issue.code === "missing-review-reference" || issue.code === "ocr-review-failed"), JSON.stringify(blocked.issues));
});

test("accepts OCR only when the exact confirmed ledger and citation reference are both present", () => {
  const session = confirmedOcrSession();
  const draft = factory.buildLessonDraft(document("student", "كتاب العلوم", "science-student-book", [
    { pageNumber: 2, text: "حالات المادة", extractionMethod: "ocr", ocrConfidence: 0.97,
      ocrReview: { sessionId: "review-science-page-2", sourcePageRef: "science-student-page-2",
        revision: 3, regionIds: ["heading", "paragraph"] } },
  ]), undefined, { title: "حالات المادة", studentPageRange: { startPage: 2, endPage: 2 } });
  const lesson = factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science", language: "ar", learningObjectives: ["تمييز حالات المادة."],
  });
  const report = orchestrator.inspectLessonFactoryEngines(draft, lesson, { ocrReviewSessions: [session] });
  assert.equal(report.readyForTeacherReview, true, JSON.stringify({ issues: report.issues, curriculum: report.curriculum?.issues, grounding: report.curriculum?.groundingIssues, readiness: report.readiness?.issues }));
  assert.equal(report.readiness.ocrReview.verifiedCitationCount, 1);
  assert.equal(report.curriculum.ocrReview.verifiedCitationCount, 1);
});

test("rejects an OCR reference whose source-page image differs from the reviewed page", () => {
  const session = confirmedOcrSession();
  const student = document("student", "كتاب العلوم", "science-student-book", [
    { pageNumber: 2, text: "حالات المادة", extractionMethod: "ocr", ocrConfidence: 0.97,
      ocrReview: { sessionId: "review-science-page-2", sourcePageRef: "another-image",
        revision: 3, regionIds: ["heading", "paragraph"] } },
  ]);
  const draft = factory.buildLessonDraft(student, undefined, { title: "حالات المادة", studentPageRange: { startPage: 2, endPage: 2 } });
  const lesson = factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science", language: "ar", learningObjectives: ["تمييز حالات المادة."],
  });
  const report = orchestrator.inspectLessonFactoryEngines(draft, lesson, { ocrReviewSessions: [session] });
  assert.equal(report.readyForTeacherReview, false);
  assert.ok(report.issues.some(issue => issue.code === "review-page-mismatch"), JSON.stringify(report.issues));
});

test("blocks activity-book exercises until a teacher-confirmed student lesson link exists", () => {
  const draft = makeDraft();
  const lesson = factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science", language: "ar", learningObjectives: ["تمييز حالات المادة."],
    exerciseLearningModes: { [draft.exerciseItems[0].id]: "practice" },
  });
  const report = orchestrator.inspectLessonFactoryEngines(draft, lesson);
  assert.equal(report.readyForTeacherReview, false);
  assert.ok(report.issues.some(issue => issue.code === "activity-exercise-unlinked"), JSON.stringify(report.issues));
});

test("accepts only explicit links to student-book content blocks", () => {
  const draft = makeDraft();
  const lesson = factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science", language: "ar",
    learningObjectives: ["تمييز حالات المادة."],
    exerciseSectionLinks: { [draft.exerciseItems[0].id]: [draft.sections[0].id] },
    exerciseLearningModes: { [draft.exerciseItems[0].id]: "practice" },
  });
  const exercise = lesson.blocks.find(block => block.type === "exercise");
  assert.deepEqual(exercise.evidenceBlockIds, [draft.sections[0].id]);
  assert.equal(exercise.learningMode, "practice");
  const missingMode = factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science", language: "ar",
    learningObjectives: ["تمييز حالات المادة."],
    exerciseSectionLinks: { [draft.exerciseItems[0].id]: [draft.sections[0].id] },
  });
  const modeReport = orchestrator.inspectLessonFactoryEngines(draft, missingMode);
  assert.equal(modeReport.readyForTeacherReview, false);
  assert.ok(modeReport.issues.some(issue => issue.code === "activity-exercise-learning-mode-missing"), JSON.stringify(modeReport.issues));
});


test("a teacher-rejected question candidate is removed from the readiness gate", () => {
  const { draft, lesson } = makeLesson();
  const initial = orchestrator.inspectLessonFactoryEngines(draft, lesson);
  assert.equal(initial.readyForTeacherReview, true);
  assert.equal(initial.curriculum.questions.length, 1);
  const questionId = initial.curriculum.questions[0].id;
  const reviewed = orchestrator.inspectLessonFactoryEngines(draft, lesson, {
    questionDecisions: { [questionId]: "rejected" },
  });
  assert.equal(reviewed.readyForTeacherReview, true, JSON.stringify({ issues: reviewed.issues, curriculum: reviewed.curriculum?.issues, grounding: reviewed.curriculum?.groundingIssues, readiness: reviewed.readiness?.issues }));
  assert.equal(reviewed.curriculum.questions.length, 0);
});
