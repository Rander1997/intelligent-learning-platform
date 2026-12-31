import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const assessment = await loadTypeScriptModule(new URL("../src/lib/assessment-feedback.ts", import.meta.url));
const factory = await loadTypeScriptModule(new URL("../src/lib/lesson-factory.ts", import.meta.url));
const lessonValidation = await loadTypeScriptModule(new URL("../src/lib/lesson-validation.ts", import.meta.url));

function feedback(overrides = {}) {
  return {
    schemaVersion: "assessment-feedback/1.0",
    attemptId: "attempt-1",
    verdict: "correct",
    confidence: 0.96,
    summary: "Your answer meets the assessed criteria.",
    nextStep: "Try a transfer question without hints.",
    criteria: [{
      criterionId: "concept",
      expectedEvidence: "Identifies the core concept.",
      observedEvidence: "The student names the core concept.",
      outcome: "met",
      sourceRefs: ["lesson-block-1"],
    }],
    reviewRequired: false,
    ...overrides,
  };
}

test("allows evidence-backed high-confidence feedback to be finalized", () => {
  const value = feedback();
  assert.equal(assessment.validateAssessmentFeedback(value), true);
  assert.deepEqual(assessment.inspectAssessmentFeedback(value), []);
  assert.equal(assessment.canAutoFinalizeAssessmentFeedback(value), true);
  assert.equal(assessment.requiresHumanReview(value), false);
});

test("rejects malformed or out-of-range confidence values", () => {
  assert.equal(assessment.validateAssessmentFeedback(feedback({ confidence: 1.01 })), false);
  assert.equal(assessment.validateAssessmentFeedback(feedback({ confidence: Number.NaN })), false);
  assert.equal(assessment.requiresHumanReview(null), true);
});

test("does not allow a correct verdict when any criterion is not met", () => {
  const value = feedback({ criteria: [
    feedback().criteria[0],
    { criterionId: "working", expectedEvidence: "Shows a valid step.", observedEvidence: "The operation is reversed.", outcome: "not-met" },
  ] });
  assert.ok(assessment.inspectAssessmentFeedback(value).some((issue) => issue.code === "verdict-evidence-conflict"));
  assert.equal(assessment.canAutoFinalizeAssessmentFeedback(value), false);
});

test("does not allow an incorrect verdict when all criteria are met", () => {
  const value = feedback({ verdict: "incorrect" });
  assert.ok(assessment.inspectAssessmentFeedback(value).some((issue) => issue.code === "verdict-evidence-conflict"));
});

test("low-confidence grading is escalated rather than silently finalized", () => {
  const value = feedback({ confidence: 0.7, reviewRequired: true });
  assert.ok(assessment.inspectAssessmentFeedback(value).length === 0);
  assert.equal(assessment.canAutoFinalizeAssessmentFeedback(value), false);
  assert.equal(assessment.requiresHumanReview(value), true);
});

test("low-confidence grading without a review flag is an explicit policy violation", () => {
  const value = feedback({ confidence: 0.7 });
  assert.ok(assessment.inspectAssessmentFeedback(value).some((issue) => issue.code === "low-confidence-review"));
});

test("missing student evidence cannot support a final correctness judgement", () => {
  const value = feedback({ criteria: [{
    criterionId: "concept",
    expectedEvidence: "Identifies the core concept.",
    outcome: "met",
  }] });
  assert.ok(assessment.inspectAssessmentFeedback(value).some((issue) => issue.code === "missing-observed-evidence"));
  assert.equal(assessment.canAutoFinalizeAssessmentFeedback(value), false);
});

test("duplicate criteria and unassessed criteria are flagged", () => {
  const criterion = feedback().criteria[0];
  const duplicate = feedback({ criteria: [criterion, { ...criterion }] });
  assert.ok(assessment.inspectAssessmentFeedback(duplicate).some((issue) => issue.code === "duplicate-criterion"));
  const incomplete = feedback({ verdict: "needs-review", reviewRequired: true, criteria: [
    { criterionId: "concept", expectedEvidence: "Core concept.", outcome: "not-assessed" },
  ] });
  assert.ok(assessment.inspectAssessmentFeedback(incomplete).some((issue) => issue.code === "unassessed-criterion"));
  assert.equal(assessment.requiresHumanReview(incomplete), true);
});

test("choice exercises cannot pass approval without a matching answer key", () => {
  const source = {
    schemaVersion: "textbook-extraction/1.0",
    reviewStatus: "reviewed",
    source: { title: "Science Student Book", subject: "Science", grade: "Grade 7", bookRole: "student", edition: "2026" },
    extraction: { pages: [{ pageNumber: 12, text: "Photosynthesis is the process by which green plants make food.", extractionMethod: "native" }] },
  };
  const draft = factory.buildLessonDraft(source);
  const lesson = factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science",
    language: "en",
    learningObjectives: ["Explain photosynthesis."],
  });
  lesson.blocks.push({
    id: "choice-1",
    type: "exercise",
    prompt: "Which option is correct?",
    responseType: "choice",
    choices: ["A", "B"],
    citations: lesson.blocks[0].citations,
  });
  const blockers = lessonValidation.getLessonApprovalBlockers(lesson);
  assert.ok(blockers.some((issue) => issue.code === "unanswered-exercise"));
});

test("partially-correct verdict requires actual partial or mixed evidence", () => {
  const allWrong = feedback({
    verdict: "partially-correct",
    criteria: [
      { criterionId: "a", expectedEvidence: "Correct concept.", observedEvidence: "Wrong concept.", outcome: "not-met" },
      { criterionId: "b", expectedEvidence: "Valid method.", observedEvidence: "Invalid method.", outcome: "not-met", sourceRefs: ["lesson-block-1"] },
    ],
  });
  assert.ok(assessment.inspectAssessmentFeedback(allWrong).some((issue) => issue.code === "verdict-evidence-conflict"));
  const mixed = feedback({
    verdict: "partially-correct",
    criteria: [
      { criterionId: "a", expectedEvidence: "Correct concept.", observedEvidence: "Correct concept.", outcome: "met", sourceRefs: ["lesson-block-1"] },
      { criterionId: "b", expectedEvidence: "Valid method.", observedEvidence: "Invalid method.", outcome: "not-met", sourceRefs: ["lesson-block-1"] },
    ],
  });
  assert.equal(assessment.inspectAssessmentFeedback(mixed).length, 0);
});

test("choice exercises reject duplicate options and answer keys outside the option set", () => {
  const source = {
    schemaVersion: "textbook-extraction/1.0",
    reviewStatus: "reviewed",
    source: { title: "Science Student Book", subject: "Science", grade: "Grade 7", bookRole: "student", edition: "2026" },
    extraction: { pages: [{ pageNumber: 12, text: "Photosynthesis is the process by which green plants make food.", extractionMethod: "native" }] },
  };
  const draft = factory.buildLessonDraft(source);
  const lesson = factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science",
    language: "en",
    learningObjectives: ["Explain photosynthesis."],
  });
  const citations = lesson.blocks[0].citations;
  for (const exercise of [
    { id: "duplicate-options", choices: ["A", "A"], answerKey: "A" },
    { id: "unknown-answer", choices: ["A", "B"], answerKey: "C" },
  ]) {
    const candidate = {
      ...lesson,
      blocks: [...lesson.blocks, {
        id: exercise.id,
        type: "exercise",
        prompt: "Choose the correct answer.",
        responseType: "choice",
        choices: exercise.choices,
        answerKey: exercise.answerKey,
        citations,
      }],
    };
    assert.ok(lessonValidation.getLessonApprovalBlockers(candidate).some((issue) => issue.code === "unanswered-exercise"));
  }
});

test("detects the correct-answer trap when the final answer is right but reasoning is flawed", () => {
  const value = feedback({
    assessmentMode: "worked-solution",
    verdict: "correct",
    criteria: [
      {
        criterionId: "final",
        expectedEvidence: "Obtains the correct final value.",
        observedEvidence: "The final value matches the expected value.",
        outcome: "met",
        evidenceType: "final-answer",
      sourceRefs: ["lesson-block-1"],
      },
      {
        criterionId: "reasoning-1",
        expectedEvidence: "Uses a valid operation on both sides.",
        observedEvidence: "The student applies an invalid operation but arrives at the expected value by cancellation.",
        outcome: "not-met",
        evidenceType: "reasoning-step",
      sourceRefs: ["lesson-block-1"],
      },
    ],
  });
  const issues = assessment.inspectAssessmentFeedback(value);
  assert.ok(issues.some((issue) => issue.code === "correct-answer-flawed-reasoning"));
  assert.ok(issues.some((issue) => issue.code === "verdict-evidence-conflict"));
  assert.equal(assessment.canAutoFinalizeAssessmentFeedback(value), false);
  assert.equal(assessment.requiresHumanReview(value), true);
});

test("worked-solution assessment requires both reasoning and final-answer criteria", () => {
  const noReasoning = feedback({
    assessmentMode: "worked-solution",
    criteria: [{
      criterionId: "final",
      expectedEvidence: "Correct final answer.",
      observedEvidence: "Correct final answer.",
      outcome: "met",
      evidenceType: "final-answer",
      sourceRefs: ["lesson-block-1"],
    }],
  });
  assert.ok(assessment.inspectAssessmentFeedback(noReasoning).some((issue) => issue.code === "missing-reasoning-criteria"));
  const noFinal = feedback({
    assessmentMode: "worked-solution",
    criteria: [{
      criterionId: "reasoning",
      expectedEvidence: "Valid reasoning.",
      observedEvidence: "Valid reasoning.",
      outcome: "met",
      evidenceType: "reasoning-step",
      sourceRefs: ["lesson-block-1"],
    }],
  });
  assert.ok(assessment.inspectAssessmentFeedback(noFinal).some((issue) => issue.code === "missing-final-answer-criteria"));
});

test("a worked solution with correct answer and valid reasoning may pass", () => {
  const value = feedback({
    assessmentMode: "worked-solution",
    criteria: [
      {
        criterionId: "final",
        expectedEvidence: "Correct final answer.",
        observedEvidence: "The final answer matches.",
        outcome: "met",
        evidenceType: "final-answer",
        sourceRefs: ["lesson-block-1"],
      },
      {
        criterionId: "reasoning",
        expectedEvidence: "Valid reasoning.",
        observedEvidence: "Each transformation is valid.",
        outcome: "met",
        evidenceType: "reasoning-step",
        sourceRefs: ["lesson-block-1"],
      },
    ],
  });
  assert.deepEqual(assessment.inspectAssessmentFeedback(value), []);
  assert.equal(assessment.canAutoFinalizeAssessmentFeedback(value), true);
});


test("source references are mandatory before automatic finalization", () => {
  const value = feedback({ criteria: [{
    criterionId: "concept",
    expectedEvidence: "Identifies the core concept.",
    observedEvidence: "The student names the concept.",
    outcome: "met",
  }] });
  assert.ok(assessment.inspectAssessmentFeedback(value).some((issue) => issue.code === "missing-source-reference"));
  assert.equal(assessment.canAutoFinalizeAssessmentFeedback(value), false);
  assert.equal(assessment.requiresHumanReview(value), true);
});


test("rejects oversized assessment feedback before inspecting criteria", () => {
  assert.equal(assessment.validateAssessmentFeedback(feedback({ summary: "x".repeat(10001) })), false);
  assert.equal(assessment.validateAssessmentFeedback(feedback({ criteria: new Array(101).fill(feedback().criteria[0]) })), false);
  assert.equal(assessment.validateAssessmentFeedback(feedback({ criteria: [{
    ...feedback().criteria[0],
    sourceRefs: new Array(21).fill("lesson-block-1"),
  }] })), false);
});
