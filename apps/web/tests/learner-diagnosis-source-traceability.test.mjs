import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const traceability = await loadTypeScriptModule(new URL("../src/lib/learner-diagnosis-source-traceability.ts", import.meta.url));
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
    subjectId: "science", language: "en", learningObjectives: ["Explain photosynthesis."],
  });
}

function diagnosis(sourceRef) {
  return {
    schemaVersion: "learner-error-diagnosis/1.0",
    attemptId: "attempt-1",
    subjectId: "science",
    skillId: "photosynthesis",
    status: "confirmed",
    primaryCategory: "conceptual",
    explanation: "The learner confuses the source-defined process.",
    confidence: 0.96,
    evidence: [{
      evidenceId: "step-1",
      observed: "The learner says plants obtain food from soil.",
      expected: "The learner identifies the process described in the selected lesson.",
      sourceRef,
    }],
    alternatives: [],
    intervention: {
      kind: "clarifying-question",
      learningTarget: "Identify the process in the selected lesson.",
      instruction: "Re-read the cited passage and explain it in your own words.",
      successSignal: "The learner accurately explains the same concept independently.",
      maxHintLevel: 1,
      requireIndependentRetry: true,
    },
    reviewRequired: false,
  };
}

test("accepts diagnosis evidence linked to a block in the selected lesson", () => {
  const lesson = makeLesson();
  const value = diagnosis(lesson.blocks[0].id);
  assert.deepEqual(traceability.inspectLearnerDiagnosisSourceTraceability(value, lesson), []);
  assert.equal(traceability.canAutoAssignInterventionAgainstLesson(value, lesson), true);
});

test("accepts exact source and page references cited by the selected lesson", () => {
  const lesson = makeLesson();
  const citation = lesson.blocks[0].citations[0];
  assert.deepEqual(traceability.inspectLearnerDiagnosisSourceTraceability(diagnosis(citation.sourceId), lesson), []);
  assert.deepEqual(traceability.inspectLearnerDiagnosisSourceTraceability(
    diagnosis(`${citation.sourceId}:page:${citation.pageNumber}`), lesson), []);
});

test("rejects a reference that exists in another lesson or page", () => {
  const lesson = makeLesson();
  const value = diagnosis("unrelated-lesson-source");
  assert.ok(traceability.inspectLearnerDiagnosisSourceTraceability(value, lesson)
    .some((issue) => issue.code === "unknown-source-reference"));
  assert.equal(traceability.canAutoAssignInterventionAgainstLesson(value, lesson), false);
});

test("rejects a missing source reference for confirmed diagnosis", () => {
  const lesson = makeLesson();
  const value = diagnosis(undefined);
  assert.ok(traceability.inspectLearnerDiagnosisSourceTraceability(value, lesson)
    .some((issue) => issue.code === "missing-source-reference"));
  assert.equal(traceability.canAutoAssignInterventionAgainstLesson(value, lesson), false);
});

test("fails closed for malformed diagnosis or lesson", () => {
  assert.equal(traceability.inspectLearnerDiagnosisSourceTraceability(null, makeLesson())[0].code, "invalid-diagnosis");
  assert.equal(traceability.inspectLearnerDiagnosisSourceTraceability(diagnosis("x"), null)[0].code, "invalid-lesson");
});

test("tentative diagnosis may remain unlinked while awaiting clarification", () => {
  const lesson = makeLesson();
  const value = { ...diagnosis(undefined), status: "tentative", confidence: 0.9,
    intervention: { ...diagnosis(undefined).intervention, kind: "clarifying-question" } };
  assert.deepEqual(traceability.inspectLearnerDiagnosisSourceTraceability(value, lesson), []);
  assert.equal(traceability.canAutoAssignInterventionAgainstLesson(value, lesson), true);
});
