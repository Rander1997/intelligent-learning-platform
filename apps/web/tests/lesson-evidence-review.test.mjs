import test from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";

const tempDir = await mkdtemp(join(tmpdir(), "rander-review-tests-"));
const transpile = async (path, outputName) => {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const outputPath = join(tempDir, outputName);
  await writeFile(outputPath, output, "utf8");
  return outputPath;
};
const enginePath = await transpile("../src/lib/curriculum-question-engine.ts", "curriculum-question-engine.js");
await transpile("../src/lib/lesson-validation.ts", "lesson-validation.js");
const reviewPath = await transpile("../src/lib/lesson-evidence-review.ts", "lesson-evidence-review.js");
const engine = await import(pathToFileURL(enginePath).href);
const review = await import(pathToFileURL(reviewPath).href);
test("cleanup transpiled test modules", async () => {
  await rm(tempDir, { recursive: true, force: true });
});

const citation = {
  sourceId: "iraq-book-2026", sourceTitle: "الكتاب المدرسي", pageNumber: 12,
  extractionMethod: "native", bookRole: "student", edition: "2026",
};
const lesson = (overrides = {}) => ({
  schemaVersion: "universal-lesson/1.0",
  id: "lesson-1", status: "needs-review",
  curriculum: {
    countryCode: "IQ", curriculumId: "iraq-national", gradeId: "grade-1",
    subjectId: "english", subjectTitle: "اللغة الإنجليزية", language: "ar",
    textbookIds: ["student-book-1"],
  },
  title: "الوحدة الأولى: الدرس الأول",
  learningObjectives: ["تمييز المفردات الواردة في الدرس"],
  capabilities: ["vocabulary", "practice"],
  blocks: [{ id: "vocab-1", type: "vocabulary", term: "usually", meaning: "عادةً", citations: [citation] }],
  review: { required: true },
  ...overrides,
});

test("valid lesson report allows teacher review but does not publish automatically", () => {
  const [question] = engine.generateCurriculumQuestionCandidates(lesson().blocks);
  const report = review.createLessonReviewReport(lesson(), [question], "2026-12-27T10:00:00.000Z");
  assert.equal(report.readyForApproval, true);
  assert.equal(report.readyForPublication, false);
  assert.equal(report.blockCount, 1);
  assert.equal(report.citedBlockCount, 1);
  assert.equal(report.questionCount, 1);
  assert.ok(report.issues.some((item) => item.code === "question-review-required"));
});

test("missing textbook, objective, source, or page blocks approval", () => {
  const invalid = lesson({
    curriculum: { subjectId: "english", subjectTitle: "English", textbookIds: [], language: "ar" },
    learningObjectives: [],
    blocks: [{ id: "b1", type: "vocabulary", term: "word", meaning: "كلمة", citations: [] }],
  });
  const report = review.createLessonReviewReport(invalid);
  assert.equal(report.readyForApproval, false);
  const codes = report.issues.map((item) => item.code);
  assert.ok(codes.includes("textbook-not-linked"));
  assert.ok(codes.includes("learning-objectives-missing"));
  assert.ok(codes.includes("block-source-missing"));
});

test("duplicate block identifiers and questions pointing outside the lesson are rejected", () => {
  const invalid = lesson({
    blocks: [
      { id: "same", type: "vocabulary", term: "one", meaning: "١", citations: [citation] },
      { id: "same", type: "vocabulary", term: "two", meaning: "٢", citations: [citation] },
    ],
  });
  const report = review.createLessonReviewReport(invalid, [{
    id: "q-outside", sourceBlockId: "missing", kind: "short-answer",
    prompt: "سؤال", answerKey: "جواب", evidenceExcerpt: "دليل",
    citation, citations: [citation], reviewState: "review-required", issues: [], generationRule: "test",
  }]);
  const codes = report.issues.map((item) => item.code);
  assert.ok(codes.includes("duplicate-block-id"));
  assert.ok(codes.includes("question-not-in-lesson"));
});

test("question evidence must match the exact cited source block", () => {
  const wrongSource = { ...citation, sourceId: "different-book", pageNumber: 99 };
  const report = review.createLessonReviewReport(lesson(), [{
    id: "q-wrong-source", sourceBlockId: "vocab-1", kind: "short-answer",
    prompt: "ما معنى usually؟", answerKey: "عادةً", evidenceExcerpt: "usually — عادةً",
    citation: wrongSource, citations: [wrongSource],
    reviewState: "review-required", issues: [], generationRule: "test",
  }]);
  assert.ok(report.issues.some((item) => item.code === "question-source-mismatch"));
  assert.equal(report.readyForApproval, false);
});

test("blocked questions prevent lesson approval", () => {
  const [question] = engine.generateCurriculumQuestionCandidates([{
    id: "vocab-bad", type: "vocabulary", term: "word", meaning: "كلمة",
    citations: [{ sourceId: "book", sourceTitle: "Book" }],
  }]);
  const report = review.createLessonReviewReport(lesson(), [question]);
  assert.equal(report.readyForApproval, false);
  assert.ok(report.issues.some((item) => item.code === "question-blocked"));
});

test("draft submission requires a complete source-backed lesson", () => {
  const draft = lesson({ status: "draft" });
  const submitted = review.submitLessonForReview(draft);
  assert.equal(submitted.status, "needs-review");
  assert.equal(submitted.review.required, true);
  assert.throws(() => review.submitLessonForReview(lesson()), /حالة المسودة/);
  const invalid = lesson({
    status: "draft",
    blocks: [{ id: "no-source", type: "vocabulary", term: "word", meaning: "كلمة", citations: [] }],
  });
  assert.throws(() => review.submitLessonForReview(invalid), /إصلاح أخطاء المصدر/);
});

test("approval requires review state, reviewer identity, valid time, and a clean report", () => {
  const cleanLesson = lesson();
  const [question] = engine.generateCurriculumQuestionCandidates(cleanLesson.blocks);
  assert.throws(() => review.approveLessonForPublication(lesson({ status: "draft" }), [question], {
    reviewerId: "teacher-1", reviewedAt: "2026-12-27T10:00:00.000Z", reviewedQuestionIds: [],
  }), /إرساله إلى المراجعة/);
  assert.throws(() => review.approveLessonForPublication(lesson(), [question], {
    reviewerId: "", reviewedAt: "2026-12-27T10:00:00.000Z", reviewedQuestionIds: [],
  }), /هوية المعلم/);
  assert.throws(() => review.approveLessonForPublication(cleanLesson, [question], {
    reviewerId: "teacher-1", reviewedAt: "2026-12-27T10:00:00.000Z", reviewedQuestionIds: [],
  }), /مراجعة كل سؤال/);
  assert.throws(() => review.approveLessonForPublication(cleanLesson, [question], {
    reviewerId: "teacher-1", reviewedAt: "2026-12-27T10:00:00.000Z",
    reviewedQuestionIds: [question.id, question.id],
  }), /مراجعة كل سؤال/);
  assert.throws(() => review.approveLessonForPublication(cleanLesson, [question], {
    reviewerId: "teacher-1", reviewedAt: "2026-12-27T10:00:00.000Z",
    reviewedQuestionIds: [question.id, "question-from-another-lesson"],
  }), /مراجعة كل سؤال/);
  const approved = review.approveLessonForPublication(cleanLesson, [question], {
    reviewerId: "teacher-1", reviewedAt: "2026-12-27T10:00:00.000Z", reviewedQuestionIds: [question.id],
    notes: ["تمت مطابقة الإجابات مع الكتاب."],
  });
  assert.equal(approved.status, "approved");
  assert.equal(approved.review.required, false);
  assert.equal(approved.review.reviewedBy, "teacher-1");
});

test("publishing is a separate step and cannot bypass teacher approval", () => {
  const cleanLesson = lesson();
  assert.throws(() => review.publishApprovedLesson(cleanLesson), /اعتماد المعلم/);
  const [question] = engine.generateCurriculumQuestionCandidates(cleanLesson.blocks);
  const approved = review.approveLessonForPublication(cleanLesson, [question], {
    reviewerId: "teacher-1", reviewedAt: "2026-12-27T10:00:00.000Z", reviewedQuestionIds: [question.id],
  });
  const published = review.publishApprovedLesson(approved);
  assert.equal(published.status, "published");
});


test("malformed lesson and question payloads fail closed without crashing the review report", () => {
  const malformedLesson = review.createLessonReviewReport(null);
  assert.equal(malformedLesson.readyForApproval, false);
  assert.ok(malformedLesson.issues.some((item) => item.code === "lesson-structure-invalid"));

  const report = review.createLessonReviewReport(lesson(), [
    null,
    { id: "q-incomplete", sourceBlockId: "vocab-1" },
  ]);
  assert.equal(report.readyForApproval, false);
  assert.equal(report.blockedQuestionCount, 2);
  assert.ok(report.issues.some((item) => item.code === "question-evidence-missing"));
  assert.ok(report.issues.some((item) => item.code === "question-blocked"));
});


test("malformed teacher approval payloads are rejected before property access", () => {
  const cleanLesson = lesson();
  const [question] = engine.generateCurriculumQuestionCandidates(cleanLesson.blocks);
  assert.throws(() => review.approveLessonForPublication(cleanLesson, [question], null), /بيانات قرار المعلم/);
  assert.throws(() => review.approveLessonForPublication(cleanLesson, null, {
    reviewerId: "teacher-1", reviewedAt: "2026-12-27T10:00:00.000Z", reviewedQuestionIds: [question.id],
  }), /قائمة الأسئلة/);
  assert.throws(() => review.approveLessonForPublication(cleanLesson, [question], {
    reviewerId: "teacher-1", reviewedAt: "2026-12-27T10:00:00.000Z",
    reviewedQuestionIds: [question.id], notes: "not-an-array",
  }), /ملاحظات المعلم/);
});
