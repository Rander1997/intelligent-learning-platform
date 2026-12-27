import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const pipeline = await loadTypeScriptModule(new URL("../src/lib/curriculum-learning-pipeline.ts", import.meta.url));

const scope = {
  subjectId: "english",
  curriculumId: "iraq-national",
  gradeId: "grade-1",
  textbookEditionId: "2026",
  lessonId: "lesson-1",
};

const citation = {
  sourceId: "student-book-pdf",
  sourceTitle: "English Student Book",
  pageNumber: 12,
  extractionMethod: "native",
  bookRole: "student",
  edition: "2026",
};

function makeInput(overrides = {}) {
  const lesson = {
    schemaVersion: "universal-lesson/1.0",
    id: "lesson-1",
    status: "draft",
    curriculum: {
      countryCode: "IQ",
      curriculumId: "iraq-national",
      gradeId: "grade-1",
      subjectId: "english",
      subjectTitle: "English",
      language: "ar",
      textbookIds: ["student-book-id"],
    },
    title: "Adverbs of frequency",
    learningObjectives: ["Understand the meaning of usually."],
    capabilities: ["explanation", "vocabulary", "practice"],
    blocks: [{
      id: "vocab-1",
      type: "vocabulary",
      term: "usually",
      meaning: "عادةً",
      citations: [citation],
    }],
    review: { required: true },
  };
  const officialPages = [{
    sourceId: "student-book-pdf",
    textbookId: "student-book-id",
    edition: "2026",
    bookRole: "student",
    pageNumber: 12,
    text: "المصطلح: usually\nالمعنى: عادةً",
  }];
  const contentUnits = [{
    id: "vocab-1",
    kind: "explanation",
    text: "usually تعني عادةً",
    scope,
    origin: "textbook",
    evidence: [{
      sourceId: "student-book-pdf",
      pageNumber: 12,
      quote: "المصطلح: usually\nالمعنى: عادةً",
    }],
  }];
  return {
    scope,
    lesson,
    officialPages,
    contentUnits,
    generatedAt: "2026-12-27T00:00:00.000Z",
    ...overrides,
  };
}

test("unifies official textbook scope, verbatim evidence, question generation and review readiness", () => {
  const report = pipeline.createCurriculumLessonPipelineReport(makeInput());
  assert.equal(report.questions.length, 1);
  assert.equal(report.questions[0].reviewState, "review-required");
  assert.equal(report.lessonReview.readyForApproval, true);
  assert.deepEqual(report.issues, []);
  assert.deepEqual(report.groundingIssues, []);
  assert.equal(report.readyForReview, true);
});

test("submits only a fully source-grounded lesson to the teacher review queue", () => {
  const result = pipeline.submitCurriculumLessonForReview(makeInput());
  assert.equal(result.readyForReview, true);
  assert.equal(result.lesson.status, "needs-review");
  assert.equal(result.lesson.review.required, true);
});

test("blocks source pages from another edition even when their page number is valid", () => {
  const input = makeInput({
    officialPages: [{
      sourceId: "student-book-pdf", textbookId: "student-book-id",
      edition: "2025", bookRole: "student", pageNumber: 12,
      text: "المصطلح: usually\nالمعنى: عادةً",
    }],
  });
  const report = pipeline.createCurriculumLessonPipelineReport(input);
  assert.equal(report.readyForReview, false);
  assert.ok(report.issues.some((issue) => issue.code === "official-page-edition-mismatch"));
});

test("blocks evidence that is not verbatim in the selected official page", () => {
  const input = makeInput({
    contentUnits: [{
      id: "vocab-1", kind: "explanation", text: "usually تعني غالباً",
      scope, origin: "textbook",
      evidence: [{ sourceId: "student-book-pdf", pageNumber: 12, quote: "غالباً تعني دائماً" }],
    }],
  });
  const report = pipeline.createCurriculumLessonPipelineReport(input);
  assert.equal(report.readyForReview, false);
  assert.ok(report.groundingIssues.some((issue) => issue.code === "evidence-not-verbatim"));
  assert.throws(() => pipeline.submitCurriculumLessonForReview(input), /إصلاح عيوب النطاق والمصدر والدليل/);
});

test("rejects external analogies when they are used as assessed content", () => {
  const input = makeInput({
    contentUnits: [...makeInput().contentUnits, {
      id: "analogy-1", kind: "analogy", text: "An everyday comparison.",
      scope, origin: "external-analogy", assessed: true, evidence: [],
    }],
  });
  const report = pipeline.createCurriculumLessonPipelineReport(input);
  assert.equal(report.readyForReview, false);
  assert.ok(report.groundingIssues.some((issue) => issue.code === "analogy-used-as-assessment"));
});

test("requires every lesson block to have its own source-grounded content unit", () => {
  const report = pipeline.createCurriculumLessonPipelineReport(makeInput({ contentUnits: [] }));
  assert.equal(report.readyForReview, false);
  assert.ok(report.issues.some((issue) => issue.code === "block-content-unit-missing"));
});

test("rejects a lesson whose subject, curriculum, grade or lesson identity drifts from the selected scope", () => {
  const input = makeInput({
    lesson: {
      ...makeInput().lesson,
      curriculum: { ...makeInput().lesson.curriculum, gradeId: "grade-2" },
    },
  });
  const report = pipeline.createCurriculumLessonPipelineReport(input);
  assert.equal(report.readyForReview, false);
  assert.ok(report.issues.some((issue) => issue.code === "lesson-scope-mismatch"));
});

test("rejects official pages that are not linked to the lesson's official textbook list", () => {
  const input = makeInput({
    officialPages: [{
      sourceId: "student-book-pdf", textbookId: "unlinked-book",
      edition: "2026", bookRole: "student", pageNumber: 12,
      text: "المصطلح: usually\nالمعنى: عادةً",
    }],
  });
  const report = pipeline.createCurriculumLessonPipelineReport(input);
  assert.equal(report.readyForReview, false);
  assert.ok(report.issues.some((issue) => issue.code === "official-page-not-linked"));
});


test("rejects block evidence that points to a different official page than its citation", () => {
  const base = makeInput();
  const input = {
    ...base,
    officialPages: [...base.officialPages, {
      sourceId: "student-book-pdf", textbookId: "student-book-id",
      edition: "2026", bookRole: "student", pageNumber: 13,
      text: "هذه صفحة أخرى",
    }],
    contentUnits: [{
      id: "vocab-1", kind: "explanation", text: "usually تعني عادةً",
      scope, origin: "textbook",
      evidence: [{ sourceId: "student-book-pdf", pageNumber: 13, quote: "هذه صفحة أخرى" }],
    }],
  };
  const report = pipeline.createCurriculumLessonPipelineReport(input);
  assert.equal(report.readyForReview, false);
  assert.ok(report.issues.some((issue) => issue.code === "block-evidence-citation-mismatch"));
});


test("rejects malformed lesson and scope objects before dereferencing untrusted data", () => {
  assert.throws(() => pipeline.createCurriculumLessonPipelineReport({
    ...makeInput(), lesson: null,
  }), /التحقق البنيوي/);
  assert.throws(() => pipeline.createCurriculumLessonPipelineReport({
    ...makeInput(), scope: null,
  }), /تحديد المادة/);
  assert.throws(() => pipeline.createCurriculumLessonPipelineReport({
    ...makeInput(), officialPages: {},
  }), /قوائم صالحة/);
  assert.throws(() => pipeline.createCurriculumLessonPipelineReport({
    ...makeInput(), contentUnits: null,
  }), /قوائم صالحة/);
});


test("rejects malformed question records and reports malformed block evidence without crashing", () => {
  assert.throws(() => pipeline.createCurriculumLessonPipelineReport(makeInput({
    questions: [null],
  })), /مراجع سليمة/);

  const report = pipeline.createCurriculumLessonPipelineReport(makeInput({
    contentUnits: [{
      id: "vocab-1", kind: "explanation", text: "usually تعني عادةً",
      scope, origin: "textbook", evidence: null,
    }],
  }));
  assert.equal(report.readyForReview, false);
  assert.ok(report.issues.some((issue) => issue.code === "block-evidence-citation-mismatch"));
  assert.ok(report.groundingIssues.some((issue) => issue.code === "missing-evidence"));
});


test("rejects assessment questions that do not reference a real block in the selected lesson", () => {
  const input = makeInput({
    questions: [{
      id: "orphan-question",
      sourceBlockId: "lesson-from-another-unit",
      kind: "short-answer",
      prompt: "ما معنى usually؟",
      answerKey: "عادةً",
      evidenceExcerpt: "المصطلح: usually",
      citation,
      citations: [citation],
      reviewState: "review-required",
      issues: [],
      generationRule: "teacher-authored",
    }],
  });
  const report = pipeline.createCurriculumLessonPipelineReport(input);
  assert.equal(report.readyForReview, false);
  assert.ok(report.issues.some((issue) => issue.code === "question-source-block-missing"));
});

test("rejects assessment evidence borrowed from another page in the same official book", () => {
  const base = makeInput();
  const otherPageCitation = { ...citation, pageNumber: 13 };
  const input = {
    ...base,
    officialPages: [...base.officialPages, {
      sourceId: "student-book-pdf",
      textbookId: "student-book-id",
      edition: "2026",
      bookRole: "student",
      pageNumber: 13,
      text: "هذا محتوى من درس آخر",
    }],
    questions: [{
      id: "borrowed-page-question",
      sourceBlockId: "vocab-1",
      kind: "short-answer",
      prompt: "ما المعلومة الواردة هنا؟",
      answerKey: "هذا محتوى من درس آخر",
      evidenceExcerpt: "هذا محتوى من درس آخر",
      citation: otherPageCitation,
      citations: [otherPageCitation],
      reviewState: "review-required",
      issues: [],
      generationRule: "teacher-authored",
    }],
  };
  const report = pipeline.createCurriculumLessonPipelineReport(input);
  assert.equal(report.readyForReview, false);
  assert.ok(report.issues.some((issue) => issue.code === "question-source-citation-mismatch"));
});


test("runs the independent typed-block evidence audit before allowing teacher review", () => {
  const input = makeInput({
    questions: [{
      id: "fabricated-answer-question",
      sourceBlockId: "vocab-1",
      kind: "short-answer",
      prompt: "ما حقيقة خارجية عن الفضاء؟",
      answerKey: "المجرة الحلزونية",
      evidenceExcerpt: "المجرات الحلزونية",
      citation,
      citations: [citation],
      reviewState: "review-required",
      issues: [],
      generationRule: "teacher-authored",
    }],
  });
  const report = pipeline.createCurriculumLessonPipelineReport(input);
  assert.equal(report.questionEvidenceAudit.blocked, 1);
  assert.equal(report.readyForReview, false);
  assert.ok(report.issues.some((issue) => issue.code === "question-evidence-audit-blocked"));
  assert.ok(report.questionEvidenceAudit.items[0].issues.some(
    (issue) => issue.code === "answer-not-in-source" || issue.code === "evidence-excerpt-not-in-source",
  ));
});
