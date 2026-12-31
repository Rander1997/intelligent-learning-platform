import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const snapshots = await loadTypeScriptModule(new URL("../src/lib/assessment-attempt-snapshot.ts", import.meta.url));
const runtimeApi = await loadTypeScriptModule(new URL("../src/lib/assessment-attempt-runtime.ts", import.meta.url));
const factory = await loadTypeScriptModule(new URL("../src/lib/lesson-factory.ts", import.meta.url));
const service = await loadTypeScriptModule(new URL("../src/lib/source-grounded-assessment-service.ts", import.meta.url));

const context = { subjectId: "science", curriculumId: "iraq-2026", textbookEditionId: "edition-a", gradeId: "grade-7" };
const at = "2026-12-26T10:00:00.000Z";
function lesson(extractionMethod = "native") {
  const draft = factory.buildLessonDraft({
    schemaVersion: "textbook-extraction/1.0", reviewStatus: "reviewed",
    source: { title: "Science Student Book", subject: "Science", grade: "grade-7", bookRole: "student", edition: "2026" },
    extraction: { pages: [{ pageNumber: 12, text: "Cells are the basic unit of life.", extractionMethod,
      ...(extractionMethod === "ocr" ? { ocrConfidence: 0.98 } : {}) }] },
  });
  const value = factory.convertGeneratedDraftToUniversalLesson(draft, { subjectId: "science", language: "en", learningObjectives: ["Identify the basic unit of life."] });
  value.status = "approved";
  value.review = { required: true, reviewedBy: "teacher-1", reviewedAt: "2026-12-26T09:00:00.000Z" };
  return value;
}
function question(sourceRef = "student:Science Student Book:page:12", lessonId = "lesson-student-page-12") {
  return { schemaVersion: "rander-question/1.0", id: "q1", version: 1, lifecycle: "approved",
    ...context, lessonId, interaction: "choice", stem: "Choose the correct answer.",
    choices: [{ id: "a", text: "A" }, { id: "b", text: "B" }],
    scoring: { mode: "exact-choice", correctChoiceId: "b" }, skillIds: ["skill-1"],
    learningObjectiveIds: ["objective-1"], difficulty: "developing", cognitiveDemand: "apply",
    sourceRefs: [sourceRef], tags: [] };
}
function submitted(q = question(), answer = "b") {
  const built = snapshots.createAssessmentAttemptSnapshot({ attemptId: "attempt-1", blueprintId: "blueprint-1",
    seed: "seed-1", createdAt: at, context, requestedCount: 1,
    objectiveTargets: { "objective-1": 1 }, selected: [{ question: q, objectiveId: "objective-1" }] });
  assert.equal(built.ok, true);
  let state = runtimeApi.createAssessmentAttemptRuntime({ snapshot: built.snapshot, startedAt: "2026-12-26T10:01:00.000Z" }).runtime;
  const saved = runtimeApi.saveAssessmentAttemptAnswer(state, { commandId: "save-1", expectedRevision: 0,
    questionId: q.id, value: answer, savedAt: "2026-12-26T10:02:00.000Z" });
  assert.equal(saved.status, "applied"); state = saved.runtime;
  return runtimeApi.submitAssessmentAttempt(state, { commandId: "submit-1", expectedRevision: state.revision,
    submittedAt: "2026-12-26T10:03:00.000Z" }).runtime;
}

test("returns a grade only when every question reference belongs to the approved lesson", () => {
  const result = service.assessSubmittedAttemptAgainstLesson(submitted(), lesson());
  assert.equal(result.status, "graded");
  assert.equal(result.grade.items[0].outcome, "correct");
});
test("withholds all score details when a question points to another lesson", () => {
  const result = service.assessSubmittedAttemptAgainstLesson(submitted(question("foreign-book:page:99")), lesson());
  assert.equal(result.status, "needs-review");
  assert.equal("grade" in result, false);
  assert.ok(result.sourceIssues.some(issue => issue.code === "unknown-source-reference"));
});
test("does not expose a grade against a draft lesson", () => {
  const draft = lesson(); draft.status = "draft";
  const result = service.assessSubmittedAttemptAgainstLesson(submitted(), draft);
  assert.equal(result.status, "needs-review");
  assert.ok(result.sourceIssues.some(issue => issue.code === "lesson-not-approved"));
});
test("fails closed when OCR-backed evidence has no confirmed review ledger", () => {
  const result = service.assessSubmittedAttemptAgainstLesson(submitted(), lesson("ocr"), []);
  assert.equal(result.status, "needs-review");
  assert.equal("grade" in result, false);
  assert.ok(result.sourceIssues.some(issue => issue.code === "unreviewed-ocr-source-evidence"));
});
test("rejects question items with missing source references", () => {
  const value = submitted();
  value.snapshot.items[0].question.sourceRefs = [];
  // The immutable snapshot integrity check rejects this mutation before source validation.
  const result = service.assessSubmittedAttemptAgainstLesson(value, lesson());
  assert.equal(result.ok, false);
  assert.equal(result.code, "invalid-snapshot");
});

test("accepts OCR-backed grading only with the exact confirmed review session", async () => {
  const ocrReview = await loadTypeScriptModule(new URL("../src/lib/pdf-ocr-review.ts", import.meta.url));
  const value = lesson("ocr");
  const evidence = { provider: "test-provider", pageNumber: 12, sourcePageRef: "ocr-source:page:12",
    regions: [{ id: "region-1", kind: "text", text: "Cells are the basic unit of life." }], relationships: [] };
  let session = ocrReview.createPdfOcrReviewSession(evidence, "review-1", "2026-12-26T08:00:00.000Z");
  session = ocrReview.appendPdfOcrReviewDecision(session, {
    eventId: "verify-region", actorId: "teacher-1", occurredAt: "2026-12-26T08:10:00.000Z",
    reason: "Compared the recognized text with the original page.", decision: "accepted",
    change: { type: "review-region", regionId: "region-1", disposition: "verified" },
  });
  session = ocrReview.appendPdfOcrReviewDecision(session, {
    eventId: "confirm-page", actorId: "teacher-1", occurredAt: "2026-12-26T08:20:00.000Z",
    reason: "Confirmed the complete page review.", decision: "accepted", change: { type: "confirm-review" },
  });
  const projection = ocrReview.projectPdfOcrReviewSession(session);
  value.blocks[0].citations[0].ocrReview = { sessionId: "review-1", revision: projection.revision,
    sourcePageRef: "ocr-source:page:12", regionIds: ["region-1"] };
  const result = service.assessSubmittedAttemptAgainstLesson(submitted(), value, [session]);
  assert.equal(result.status, "graded");
});

test("rejects a question from a different lesson even when it cites the same page", () => {
  const result = service.assessSubmittedAttemptAgainstLesson(submitted(question(
    "student:Science Student Book:page:12", "another-lesson"
  )), lesson());
  assert.equal(result.status, "needs-review");
  assert.ok(result.sourceIssues.some(issue => issue.code === "question-context-mismatch"));
});


test("bounds source evidence payloads and refuses empty or oversized graded attempts", () => {
  const lessonValue = lesson();
  const result = service.assessSubmittedAttemptAgainstLesson(submitted(), lessonValue);
  assert.equal(result.status, "graded");
  const grade = result.grade;
  const oversized = { ...grade, items: new Array(501).fill(grade.items[0]) };
  assert.ok(service.inspectAssessmentGradeSourceEvidence(oversized, lessonValue)
    .some((issue) => issue.code === "invalid-grade"));
  const tooManyRefs = { ...grade, items: [{ ...grade.items[0], sourceRefs: new Array(31).fill("block-1") }] };
  assert.ok(service.inspectAssessmentGradeSourceEvidence(tooManyRefs, lessonValue)
    .some((issue) => issue.code === "missing-source-reference"));
  assert.ok(service.inspectAssessmentGradeSourceEvidence({ ...grade, items: [] }, lessonValue)
    .some((issue) => issue.code === "invalid-grade"));
});

test("rejects excessive OCR review sessions before grading", () => {
  const result = service.assessSubmittedAttemptAgainstLesson(submitted(), lesson(), new Array(101).fill({}));
  assert.equal(result.status, "needs-review");
  assert.ok(result.sourceIssues.some((issue) => issue.code === "oversized-assessment-input"));
});


test("does not expose a provisional manual grade as a final source-grounded result", () => {
  const manual = {
    ...question(),
    id: "manual-question",
    interaction: "essay",
    choices: undefined,
    scoring: { mode: "manual" },
  };
  const result = service.assessSubmittedAttemptAgainstLesson(submitted(manual, "written response"), lesson());
  assert.equal(result.status, "needs-review");
  assert.equal("grade" in result, false);
  assert.ok(result.sourceIssues.some(issue => issue.code === "provisional-grade"));
});
