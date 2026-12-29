import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const engine = await loadTypeScriptModule(new URL("../src/lib/worked-solution-assessment-engine.ts", import.meta.url));
const factory = await loadTypeScriptModule(new URL("../src/lib/lesson-factory.ts", import.meta.url));
const ocrReview = await loadTypeScriptModule(new URL("../src/lib/pdf-ocr-review.ts", import.meta.url));

function reviewedOcrSession() {
  const evidence = { provider: "test-provider", pageNumber: 18, sourcePageRef: "ocr-source:page:18",
    regions: [{ id: "region-1", kind: "text", text: "Equivalent transformations preserve equality." }], relationships: [] };
  let session = ocrReview.createPdfOcrReviewSession(evidence, "review-1", "2026-12-29T09:00:00.000Z");
  session = ocrReview.appendPdfOcrReviewDecision(session, {
    eventId: "review-region-1", actorId: "teacher-1", occurredAt: "2026-12-29T09:10:00.000Z",
    reason: "Compared OCR text with the source page image.", decision: "accepted",
    change: { type: "review-region", regionId: "region-1", disposition: "verified" },
  });
  session = ocrReview.appendPdfOcrReviewDecision(session, {
    eventId: "confirm-review", actorId: "teacher-1", occurredAt: "2026-12-29T09:20:00.000Z",
    reason: "Confirmed the complete page review.", decision: "accepted",
    change: { type: "confirm-review" },
  });
  return session;
}

function lesson() {
  const source = { schemaVersion: "textbook-extraction/1.0", reviewStatus: "reviewed",
    source: { title: "Math Student Book", subject: "Mathematics", grade: "Grade 8", bookRole: "student", edition: "2026" },
    extraction: { pages: [{ pageNumber: 18, text: "Equivalent transformations preserve equality. Solve 2x = 8.", extractionMethod: "native" }] } };
  const draft = factory.buildLessonDraft(source);
  return factory.convertGeneratedDraftToUniversalLesson(draft, { subjectId: "mathematics", language: "en", learningObjectives: ["Solve a linear equation."] });
}
function assessment(overrides = {}) {
  const l = lesson(), ref = l.blocks[0].id;
  const step = (stepId, index, outcome = "valid", credit = outcome === "valid" ? 1 : 0, dependencies = []) => ({
    stepId, index, observedWork: "step " + index, outcome, rationale: "The transformation is supported by the lesson.",
    sourceRefs: [ref], credit, ...(dependencies.length ? { dependsOnStepIds: dependencies } : {}) });
  return { schemaVersion: "worked-solution-assessment/1.0", attemptId: "attempt-1", mode: "worked-solution",
    finalAnswer: { outcome: "correct", observed: "x = 4", rationale: "Matches the result.", sourceRefs: [ref] },
    paths: [{ pathId: "standard", methodLabel: "standard", validationBasis: "lesson-explicit", status: "valid",
      sourceRefs: [ref], steps: [step("s0", 0), step("s1", 1, "valid", 1, ["s0"])] }], ...overrides };
}
test("accepts a fully source-linked valid worked solution", () => {
  const result = engine.decideWorkedSolutionAssessment(assessment(), lesson());
  assert.equal(result.verdict, "correct"); assert.equal(result.requiresHumanReview, false);
  assert.deepEqual(result.acceptedPathIds, ["standard"]);
});
test("accepts an alternative valid method with a different step structure", () => {
  const l = lesson(), ref = l.blocks[0].id;
  const value = assessment({ paths: [{ pathId: "alternative", methodLabel: "Equivalent rearrangement",
    validationBasis: "teacher-approved-alternative", status: "valid", sourceRefs: [ref],
    steps: [{ stepId: "a", index: 0, observedWork: "8 / 2 = 4, then x = 4", outcome: "valid",
      rationale: "Equivalent operation.", sourceRefs: [ref], credit: 1 }] }] });
  const result = engine.decideWorkedSolutionAssessment(value, l);
  assert.equal(result.verdict, "correct"); assert.deepEqual(result.acceptedPathIds, ["alternative"]);
});
test("a flawed candidate path does not cancel a separate valid path", () => {
  const value = assessment();
  value.paths.push({ ...value.paths[0], pathId: "flawed", status: "invalid",
    steps: [{ ...value.paths[0].steps[0], stepId: "bad", outcome: "invalid", credit: 0 }] });
  const result = engine.decideWorkedSolutionAssessment(value, lesson());
  assert.equal(result.verdict, "correct"); assert.deepEqual(result.rejectedPathIds, ["flawed"]);
  assert.equal(result.provisionalCredit, 2); assert.equal(result.provisionalCreditPossible, 2);
});
test("partial credit remains provisional and requires review", () => {
  const value = assessment();
  value.paths[0].steps[1] = { ...value.paths[0].steps[1], outcome: "uncertain", credit: 0.5 };
  value.paths[0].status = "uncertain";
  const result = engine.decideWorkedSolutionAssessment(value, lesson());
  assert.equal(result.verdict, "needs-review"); assert.equal(result.provisionalCredit, 1.5);
  assert.equal(result.requiresHumanReview, true);
});
test("ambiguous reasoning requires human review", () => {
  const value = assessment();
  value.paths[0].steps[0] = { ...value.paths[0].steps[0], outcome: "uncertain", credit: 0.5 };
  value.paths[0].status = "uncertain";
  assert.equal(engine.decideWorkedSolutionAssessment(value, lesson()).verdict, "needs-review");
});
test("rejects a source reference from another lesson", () => {
  const value = assessment(); value.paths[0].steps[0].sourceRefs = ["foreign-block"];
  assert.ok(engine.inspectWorkedSolutionAssessment(value, lesson()).some(issue => issue.code === "unknown-source-reference"));
});
test("rejects invalid dependencies and non-contiguous step indexes", () => {
  const value = assessment(); value.paths[0].steps[0].dependsOnStepIds = ["missing"]; value.paths[0].steps[1].index = 3;
  const issues = engine.inspectWorkedSolutionAssessment(value, lesson());
  assert.ok(issues.some(issue => issue.code === "invalid-dependency")); assert.ok(issues.some(issue => issue.code === "invalid-step-order"));
});
test("answer-only mode does not require a reasoning path", () => {
  const l = lesson(), ref = l.blocks[0].id;
  const value = { schemaVersion: "worked-solution-assessment/1.0", attemptId: "attempt-1", mode: "answer-only",
    finalAnswer: { outcome: "correct", observed: "x = 4", rationale: "Exact accepted result.", sourceRefs: [ref] }, paths: [] };
  assert.equal(engine.decideWorkedSolutionAssessment(value, l, [reviewedOcrSession()]).verdict, "correct");
});
test("detects a conflict between a valid path and an incorrect final answer", () => {
  const value = assessment(); value.finalAnswer.outcome = "incorrect";
  const result = engine.decideWorkedSolutionAssessment(value, lesson());
  assert.equal(result.verdict, "needs-review"); assert.ok(result.issues.some(issue => issue.code === "answer-reasoning-conflict"));
});
test("requires source evidence for every assessed step", () => {
  const value = assessment(); value.paths[0].steps[0].sourceRefs = [];
  assert.ok(engine.inspectWorkedSolutionAssessment(value, lesson()).some(issue => issue.code === "missing-step-evidence"));
});

test("does not aggregate points across competing alternative paths", () => {
  const value = assessment();
  value.paths.push({ ...value.paths[0], pathId: "second-valid", steps: [
    { ...value.paths[0].steps[0], stepId: "b0" },
  ] });
  const result = engine.decideWorkedSolutionAssessment(value, lesson());
  assert.equal(result.provisionalCredit, 2);
  assert.equal(result.provisionalCreditPossible, 2);
});

test("answer-only results still require lesson source provenance", () => {
  const value = assessment({ mode: "answer-only", paths: [], finalAnswer: {
    outcome: "correct", observed: "x = 4", rationale: "Exact accepted result.", sourceRefs: [],
  } });
  const result = engine.decideWorkedSolutionAssessment(value, lesson());
  assert.equal(result.verdict, "needs-review");
  assert.equal(result.requiresHumanReview, true);
});

test("all-not-assessed paths remain explicitly not-assessed", () => {
  const value = assessment();
  value.paths[0].steps = value.paths[0].steps.map(step => ({ ...step, outcome: "not-assessed", credit: 0 }));
  value.paths[0].status = "not-assessed";
  const result = engine.decideWorkedSolutionAssessment(value, lesson());
  assert.equal(result.verdict, "needs-review");
  assert.equal(result.requiresHumanReview, true);
});

test("a rejected path with valid earlier work can receive provisional partial credit", () => {
  const value = assessment();
  value.paths[0].steps[1] = { ...value.paths[0].steps[1], outcome: "invalid", credit: 0 };
  value.paths[0].status = "invalid";
  value.finalAnswer.outcome = "incorrect";
  const result = engine.decideWorkedSolutionAssessment(value, lesson());
  assert.equal(result.verdict, "partially-correct");
  assert.equal(result.provisionalCredit, 1);
  assert.equal(result.requiresHumanReview, true);
});

test("OCR evidence below the confidence threshold cannot support automatic grading", () => {
  const l = lesson(), block = l.blocks[0];
  block.citations = [{ sourceId: "ocr-source", sourceTitle: "Scanned page", pageNumber: 18,
    extractionMethod: "ocr", ocrConfidence: 0.72,
    ocrReview: { sessionId: "review-1", revision: 1, sourcePageRef: "ocr-source:page:18", regionIds: ["region-1"] } }];
  const value = assessment();
  value.finalAnswer.sourceRefs = ["ocr-source:page:18"];
  value.paths[0].sourceRefs = ["ocr-source:page:18"];
  value.paths[0].steps.forEach(step => { step.sourceRefs = ["ocr-source:page:18"]; });
  assert.ok(engine.inspectWorkedSolutionAssessment(value, l).some(issue => issue.code === "low-confidence-source-evidence"));
  assert.equal(engine.decideWorkedSolutionAssessment(value, l).verdict, "needs-review");
});

test("OCR evidence without a teacher review trace cannot support automatic grading", () => {
  const l = lesson(), block = l.blocks[0];
  block.citations = [{ sourceId: "ocr-source", sourceTitle: "Scanned page", pageNumber: 18,
    extractionMethod: "ocr", ocrConfidence: 0.99 }];
  const value = assessment();
  value.finalAnswer.sourceRefs = ["ocr-source:page:18"];
  value.paths[0].sourceRefs = ["ocr-source:page:18"];
  value.paths[0].steps.forEach(step => { step.sourceRefs = ["ocr-source:page:18"]; });
  assert.ok(engine.inspectWorkedSolutionAssessment(value, l).some(issue => issue.code === "unreviewed-ocr-source-evidence"));
  assert.equal(engine.decideWorkedSolutionAssessment(value, l).verdict, "needs-review");
});

test("teacher-reviewed high-confidence OCR evidence remains eligible for assessment", () => {
  const l = lesson(), block = l.blocks[0];
  block.citations = [{ sourceId: "ocr-source", sourceTitle: "Scanned page", pageNumber: 18,
    extractionMethod: "ocr", ocrConfidence: 0.96,
    ocrReview: { sessionId: "review-1", revision: 2, sourcePageRef: "ocr-source:page:18", regionIds: ["region-1"] } }];
  const value = assessment();
  value.finalAnswer.sourceRefs = ["ocr-source:page:18"];
  value.paths[0].sourceRefs = ["ocr-source:page:18"];
  value.paths[0].steps.forEach(step => { step.sourceRefs = ["ocr-source:page:18"]; });
  assert.equal(engine.decideWorkedSolutionAssessment(value, l, [reviewedOcrSession()]).verdict, "correct");
});

test("an uncertain step prevents an otherwise incorrect path from being auto-finalized", () => {
  const value = assessment();
  value.paths[0].steps[0] = { ...value.paths[0].steps[0], outcome: "invalid", credit: 0 };
  value.paths[0].steps[1] = { ...value.paths[0].steps[1], outcome: "uncertain", credit: 0 };
  value.paths[0].status = "uncertain";
  value.finalAnswer.outcome = "incorrect";
  const result = engine.decideWorkedSolutionAssessment(value, lesson());
  assert.equal(result.verdict, "needs-review");
  assert.equal(result.requiresHumanReview, true);
  assert.deepEqual(result.uncertainPathIds, ["standard"]);
});


test("high-confidence OCR metadata without the actual review session is blocked", () => {
  const l = lesson(), block = l.blocks[0];
  block.citations = [{ sourceId: "ocr-source", sourceTitle: "Scanned page", pageNumber: 18,
    extractionMethod: "ocr", ocrConfidence: 0.96,
    ocrReview: { sessionId: "review-1", revision: 2, sourcePageRef: "ocr-source:page:18", regionIds: ["region-1"] } }];
  const value = assessment();
  value.finalAnswer.sourceRefs = ["ocr-source:page:18"];
  value.paths[0].sourceRefs = ["ocr-source:page:18"];
  value.paths[0].steps.forEach(step => { step.sourceRefs = ["ocr-source:page:18"]; });
  assert.equal(engine.decideWorkedSolutionAssessment(value, l).verdict, "needs-review");
});

test("decision API forwards the supplied OCR review ledger", () => {
  const l = lesson(), block = l.blocks[0];
  block.citations = [{ sourceId: "ocr-source", sourceTitle: "Scanned page", pageNumber: 18,
    extractionMethod: "ocr", ocrConfidence: 0.96,
    ocrReview: { sessionId: "review-1", revision: 2, sourcePageRef: "ocr-source:page:18", regionIds: ["region-1"] } }];
  const value = assessment();
  value.finalAnswer.sourceRefs = ["ocr-source:page:18"];
  value.paths[0].sourceRefs = ["ocr-source:page:18"];
  value.paths[0].steps.forEach(step => { step.sourceRefs = ["ocr-source:page:18"]; });
  assert.equal(engine.decideWorkedSolutionAssessment(value, l, [reviewedOcrSession()]).verdict, "correct");
});
