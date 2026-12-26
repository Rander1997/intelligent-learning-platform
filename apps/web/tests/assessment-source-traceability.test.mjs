import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const traceability = await loadTypeScriptModule(new URL("../src/lib/assessment-source-traceability.ts", import.meta.url));
const factory = await loadTypeScriptModule(new URL("../src/lib/lesson-factory.ts", import.meta.url));

function makeLesson() {
  const source = {
    schemaVersion: "textbook-extraction/1.0",
    reviewStatus: "reviewed",
    source: { title: "Science Student Book", subject: "Science", grade: "Grade 7", bookRole: "student", edition: "2026" },
    extraction: { pages: [{ pageNumber: 12, text: "Photosynthesis is the process by which green plants make food.", extractionMethod: "native" }] },
  };
  const draft = factory.buildLessonDraft(source);
  return factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science",
    language: "en",
    learningObjectives: ["Explain photosynthesis."],
  });
}

function feedback(sourceRefs) {
  return {
    schemaVersion: "assessment-feedback/1.0",
    attemptId: "attempt-1",
    verdict: "correct",
    confidence: 0.96,
    summary: "The response meets the criterion.",
    nextStep: "Try a transfer question.",
    criteria: [{
      criterionId: "concept",
      expectedEvidence: "Identifies the core concept.",
      observedEvidence: "The student identifies photosynthesis.",
      outcome: "met",
      ...(sourceRefs === undefined ? {} : { sourceRefs }),
    }],
    reviewRequired: false,
  };
}

test("accepts a criterion linked to a stable lesson block ID", () => {
  const lesson = makeLesson();
  const value = feedback([lesson.blocks[0].id]);
  assert.deepEqual(traceability.inspectAssessmentSourceTraceability(value, lesson), []);
  assert.equal(traceability.canFinalizeAssessmentAgainstLesson(value, lesson), true);
});

test("accepts a criterion linked to the cited source document ID", () => {
  const lesson = makeLesson();
  const value = feedback([lesson.blocks[0].citations[0].sourceId]);
  assert.deepEqual(traceability.inspectAssessmentSourceTraceability(value, lesson), []);
});

test("rejects source references that do not belong to the assessed lesson", () => {
  const lesson = makeLesson();
  const issues = traceability.inspectAssessmentSourceTraceability(feedback(["another-lesson-block"]), lesson);
  assert.ok(issues.some((issue) => issue.code === "unknown-source-reference"));
  assert.equal(traceability.canFinalizeAssessmentAgainstLesson(feedback(["another-lesson-block"]), lesson), false);
});

test("requires every criterion to identify its lesson evidence", () => {
  const lesson = makeLesson();
  const issues = traceability.inspectAssessmentSourceTraceability(feedback(), lesson);
  assert.ok(issues.some((issue) => issue.code === "missing-source-reference"));
  assert.equal(traceability.canFinalizeAssessmentAgainstLesson(feedback(), lesson), false);
});

test("fails closed for invalid feedback or lesson records", () => {
  assert.equal(traceability.inspectAssessmentSourceTraceability(null, makeLesson())[0].code, "invalid-feedback");
  assert.equal(traceability.inspectAssessmentSourceTraceability(feedback(["x"]), null)[0].code, "invalid-lesson");
});

test("accepts the exact page-level citation format emitted by the exercise runtime", () => {
  const lesson = makeLesson();
  const citation = lesson.blocks[0].citations[0];
  assert.ok(citation.pageNumber);
  const pageRef = `${citation.sourceId}:page:${citation.pageNumber}`;
  assert.deepEqual(traceability.inspectAssessmentSourceTraceability(feedback([pageRef]), lesson), []);
});

test("rejects a page reference that points to a different page", () => {
  const lesson = makeLesson();
  const citation = lesson.blocks[0].citations[0];
  const wrongPageRef = `${citation.sourceId}:page:${citation.pageNumber + 1}`;
  assert.ok(traceability.inspectAssessmentSourceTraceability(feedback([wrongPageRef]), lesson)
    .some((issue) => issue.code === "unknown-source-reference"));
});
