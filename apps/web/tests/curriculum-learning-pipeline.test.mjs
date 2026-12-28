import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const pipeline = await loadTypeScriptModule(new URL("../src/lib/curriculum-learning-pipeline.ts", import.meta.url));
const ocrReview = await loadTypeScriptModule(new URL("../src/lib/pdf-ocr-review.ts", import.meta.url));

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
    sourcePageRef: "student-page-12",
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

test("requires a confirmed OCR review session and exact reviewed regions before curriculum review", () => {
  const ocrCitation = {
    ...citation,
    extractionMethod: "ocr",
    ocrConfidence: 0.96,
    ocrReview: { sessionId: "review-page-12", sourcePageRef: "student-page-12", revision: 3, regionIds: ["term", "meaning"] },
  };
  const base = makeInput();
  const lesson = {
    ...base.lesson,
    blocks: [{ ...base.lesson.blocks[0], citations: [ocrCitation] }],
  };
  const input = { ...base, lesson };
  const blocked = pipeline.createCurriculumLessonPipelineReport(input);
  assert.equal(blocked.readyForReview, false);
  assert.ok(blocked.issues.some((issue) => issue.code === "ocr-review-evidence-blocked"));

  let session = ocrReview.createPdfOcrReviewSession({
    provider: "mathpix-v3-pdf",
    pageNumber: 12,
    sourcePageRef: "student-page-12",
    regions: [
      { id: "term", kind: "text", text: "usually" },
      { id: "meaning", kind: "text", text: "عادةً" },
    ],
    relationships: [],
  }, "review-page-12", "2026-12-27T09:00:00.000Z");
  for (const regionId of ["term", "meaning"]) {
    session = ocrReview.appendPdfOcrReviewDecision(session, {
      eventId: `review-${regionId}`, actorId: "teacher-1",
      occurredAt: "2026-12-27T09:30:00.000Z",
      reason: "Compared this OCR region against the official page image.",
      decision: "accepted",
      change: { type: "review-region", regionId, disposition: "verified" },
    });
  }
  session = ocrReview.appendPdfOcrReviewDecision(session, {
    eventId: "confirm-page-12",
    actorId: "teacher-1",
    occurredAt: "2026-12-27T10:00:00.000Z",
    reason: "Compared both OCR regions against the official page image.",
    decision: "accepted",
    change: { type: "confirm-review" },
  });
  const ready = pipeline.createCurriculumLessonPipelineReport({
    ...input,
    ocrReviewSessions: [session],
  });
  assert.equal(ready.ocrReviewGate.verifiedCitationCount, 1);
  assert.equal(ready.readyForReview, true);
  assert.deepEqual(ready.questions[0].citation.ocrReview, ocrCitation.ocrReview);
});

test("blocks generated questions that change or drop the source block's OCR review provenance", () => {
  const ocrCitation = {
    ...citation,
    extractionMethod: "ocr",
    ocrConfidence: 0.96,
    ocrReview: { sessionId: "review-page-12", sourcePageRef: "student-page-12", revision: 1, regionIds: ["term", "meaning"] },
  };
  const base = makeInput();
  const lesson = {
    ...base.lesson,
    blocks: [{ ...base.lesson.blocks[0], citations: [ocrCitation] }],
  };
  const question = {
    id: "altered-review-question",
    sourceBlockId: "vocab-1",
    kind: "short-answer",
    prompt: "ما معنى usually؟",
    answerKey: "عادةً",
    evidenceExcerpt: "المصطلح: usually\nالمعنى: عادةً",
    citation: { ...ocrCitation, ocrReview: { ...ocrCitation.ocrReview, revision: 0 } },
    citations: [{ ...ocrCitation, ocrReview: { ...ocrCitation.ocrReview, revision: 0 } }],
    reviewState: "review-required",
    issues: [],
    generationRule: "vocabulary-definition",
  };
  const report = pipeline.createCurriculumLessonPipelineReport({
    ...base, lesson, questions: [question],
  });
  assert.ok(report.issues.some((issue) => issue.code === "question-ocr-review-mismatch"));
});

test("rejects malformed OCR review references on externally supplied question candidates", () => {
  const malformed = {
    ...citation,
    ocrReview: { sessionId: "", revision: -1, regionIds: [] },
  };
  assert.throws(() => pipeline.createCurriculumLessonPipelineReport(makeInput({
    questions: [{
      id: "malformed-review-question",
      sourceBlockId: "vocab-1",
      kind: "short-answer",
      prompt: "ما معنى usually؟",
      answerKey: "عادةً",
      evidenceExcerpt: "المصطلح: usually",
      citation: malformed,
      citations: [malformed],
      reviewState: "review-required",
      issues: [],
      generationRule: "teacher-authored",
    }],
  })), /مراجع سليمة/);
});

test("rejects malformed OCR review metadata on official lesson block citations", () => {
  const input = makeInput();
  input.lesson.blocks[0].citations = [{
    ...citation,
    extractionMethod: "ocr",
    ocrReview: { sessionId: "review", sourcePageRef: "student-page-12", revision: -1, regionIds: [] },
  }];
  assert.throws(() => pipeline.createCurriculumLessonPipelineReport(input), /التحقق البنيوي/);
});

test("blocks OCR review sessions whose page image identity differs from the official page", () => {
  const ocrCitation = {
    ...citation,
    extractionMethod: "ocr",
    ocrConfidence: 0.96,
    ocrReview: { sessionId: "review-page-12", sourcePageRef: "student-page-12", revision: 2, regionIds: ["term"] },
  };
  const base = makeInput();
  const lesson = { ...base.lesson, blocks: [{ ...base.lesson.blocks[0], citations: [ocrCitation] }] };
  let session = ocrReview.createPdfOcrReviewSession({
    provider: "mathpix-v3-pdf", pageNumber: 12, sourcePageRef: "student-page-12",
    regions: [{ id: "term", kind: "text", text: "usually" }], relationships: [],
  }, "review-page-12", "2026-12-27T09:00:00.000Z");
  session = ocrReview.appendPdfOcrReviewDecision(session, {
    eventId: "review-term", actorId: "teacher-1",
    occurredAt: "2026-12-27T09:30:00.000Z",
    reason: "Compared this OCR region against the official page image.",
    decision: "accepted",
    change: { type: "review-region", regionId: "term", disposition: "verified" },
  });
  session = ocrReview.appendPdfOcrReviewDecision(session, {
    eventId: "confirm-page-12", actorId: "teacher-1",
    occurredAt: "2026-12-27T10:00:00.000Z",
    reason: "Compared against the official page image.", decision: "accepted",
    change: { type: "confirm-review" },
  });
  const report = pipeline.createCurriculumLessonPipelineReport({
    ...base, lesson,
    officialPages: base.officialPages.map((page) => ({ ...page, sourcePageRef: "different-page-image" })),
    ocrReviewSessions: [session],
  });
  assert.ok(report.issues.some((issue) => issue.code === "ocr-page-reference-mismatch"));
});

test("blocks a question that substitutes a different OCR page image under the same session", () => {
  const ocrCitation = {
    ...citation,
    extractionMethod: "ocr",
    ocrConfidence: 0.96,
    ocrReview: { sessionId: "review-page-12", sourcePageRef: "student-page-12", revision: 1, regionIds: ["term"] },
  };
  const base = makeInput();
  const lesson = { ...base.lesson, blocks: [{ ...base.lesson.blocks[0], citations: [ocrCitation] }] };
  const altered = {
    id: "wrong-page-question", sourceBlockId: "vocab-1", kind: "short-answer",
    prompt: "ما معنى usually؟", answerKey: "عادةً",
    evidenceExcerpt: "المصطلح: usually",
    citation: { ...ocrCitation, ocrReview: { ...ocrCitation.ocrReview, sourcePageRef: "other-image" } },
    citations: [{ ...ocrCitation, ocrReview: { ...ocrCitation.ocrReview, sourcePageRef: "other-image" } }],
    reviewState: "review-required", issues: [], generationRule: "teacher-authored",
  };
  const report = pipeline.createCurriculumLessonPipelineReport({
    ...base, lesson, questions: [altered],
  });
  assert.ok(report.issues.some((issue) => issue.code === "question-ocr-review-mismatch"));
});


test("blocks a curriculum question when its answer or distractors are not in the exact source block", () => {
  const input = makeInput({
    questions: [{
      id: "unsupported-choice",
      sourceBlockId: "vocab-1",
      kind: "choice",
      prompt: "اختر معنى usually",
      answerKey: "معنى مخترع",
      choices: ["عادةً", "معنى مخترع"],
      evidenceExcerpt: "usually",
      citation,
      citations: [citation],
      reviewState: "review-required",
      issues: [],
      generationRule: "teacher-authored-test",
    }],
  });
  const report = pipeline.createCurriculumLessonPipelineReport(input);
  assert.equal(report.questionEvidenceAudit.blocked, 1);
  assert.equal(report.questionEvidenceAudit.readyForTeacherReview, 0);
  assert.ok(report.issues.some((issue) => issue.code === "question-evidence-audit-blocked"));
  assert.equal(report.readyForReview, false);
});

test("exposes a clean independent evidence audit for source-grounded generated questions", () => {
  const report = pipeline.createCurriculumLessonPipelineReport(makeInput());
  assert.equal(report.questionEvidenceAudit.total, 1);
  assert.equal(report.questionEvidenceAudit.readyForTeacherReview, 1);
  assert.equal(report.questionEvidenceAudit.blocked, 0);
  assert.equal(report.questionEvidenceAudit.publishable, false);
});
