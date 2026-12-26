import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const runtime = await loadTypeScriptModule(new URL("../src/lib/exercise-runtime.ts", import.meta.url));
const attempts = await loadTypeScriptModule(new URL("../src/lib/learning-attempts.ts", import.meta.url));

function exercise(overrides = {}) {
  return {
    id: "exercise-1", type: "exercise", prompt: "Choose the correct answer.",
    responseType: "choice", choices: ["A", "B", "C"], answerKey: "B",
    skillIds: ["grammar-present-simple"],
    citations: [{ sourceId: "student-book", sourceTitle: "English Student Book", pageNumber: 12 }],
    ...overrides,
  };
}
function context(overrides = {}) {
  return {
    learnerId: "learner-1", curriculumId: "iraq-national",
    textbookEditionId: "2026", lessonId: "lesson-1", subjectId: "english",
    sessionId: "session-1", submittedAt: "2026-12-26T10:00:00.000Z",
    assistance: { hintLevel: 0, usedWorkedExample: false, revealedAnswer: false },
    ...overrides,
  };
}

test("choice grader compares normalized selected choice to an explicit answer key", () => {
  const result = runtime.gradeLearningExercise(exercise(), " b ");
  assert.equal(result.status, "graded");
  assert.equal(result.feedback.verdict, "correct");
  assert.equal(result.feedback.criteria[0].outcome, "met");
});
test("choice grader never accepts an unlisted option", () => {
  const result = runtime.gradeLearningExercise(exercise(), "D");
  assert.equal(result.status, "needs-review");
  assert.equal(result.feedback.reviewRequired, true);
});
test("numeric grader supports Arabic and Persian digits without fuzzy guessing", () => {
  const result = runtime.gradeLearningExercise(exercise({
    responseType: "numeric", answerKey: "125.5", choices: undefined,
  }), "۱۲۵٫۵");
  assert.equal(result.feedback.verdict, "correct");
  assert.equal(runtime.parseExerciseNumber("١٢٥٫٥"), 125.5);
  assert.equal(runtime.parseExerciseNumber("1,234.5"), null);
});
test("numeric tolerance is explicit and bounded by exercise configuration", () => {
  const result = runtime.gradeLearningExercise(exercise({
    responseType: "numeric", answerKey: "10", numericTolerance: 0.1,
  }), "10.05");
  assert.equal(result.feedback.verdict, "correct");
});
test("text auto-grading requires explicit accepted answers", () => {
  const safe = runtime.gradeLearningExercise(exercise({
    responseType: "text", answerKey: undefined, acceptedAnswers: ["photosynthesis", "عملية البناء الضوئي"],
  }), "عملية البناء الضوئي");
  assert.equal(safe.feedback.verdict, "correct");
  const unsafe = runtime.gradeLearningExercise(exercise({
    responseType: "text", answerKey: undefined, acceptedAnswers: undefined,
  }), "It controls the cell.");
  assert.equal(unsafe.status, "needs-review");
  assert.equal(unsafe.feedback.reviewRequired, true);
});
test("drawing, oral and custom responses are never falsely graded by this basic engine", () => {
  for (const responseType of ["drawing", "oral", "custom"]) {
    const result = runtime.gradeLearningExercise(exercise({ responseType }), "response");
    assert.equal(result.status, "unsupported");
    assert.equal(result.feedback.verdict, "needs-review");
  }
});
test("a correct deterministic grade becomes a source-linked learning attempt", () => {
  const item = exercise();
  const result = runtime.gradeLearningExercise(item, "B");
  const attempt = runtime.createLearningAttemptFromExercise(item, "B", result, context(), "attempt-42");
  assert.equal(attempt.exerciseId, "exercise-1");
  assert.equal(attempt.skillIds[0], "grammar-present-simple");
  assert.deepEqual(attempt.assessment.criteria[0].sourceRefs, ["student-book:page:12"]);
  assert.equal(attempt.assessment.verdict, "correct");
  assert.equal(attempts.validateLearningAttempt(attempt), true);
});
test("a review-required response becomes a non-independent attempt", () => {
  const item = exercise({ responseType: "drawing" });
  const result = runtime.gradeLearningExercise(item, "drawing-data");
  const attempt = runtime.createLearningAttemptFromExercise(item, "drawing-data", result, context(), "attempt-review");
  assert.equal(attempt.assessment.verdict, "needs-review");
  assert.equal(attempt.assessment.reviewRequired, true);
  assert.equal(attempts.isIndependentAttempt(attempt), false);
});
test("an unmapped exercise is visibly marked instead of inventing a skill mapping", () => {
  const item = exercise({ skillIds: undefined });
  const result = runtime.gradeLearningExercise(item, "B");
  const attempt = runtime.createLearningAttemptFromExercise(item, "B", result, context(), "attempt-unmapped");
  assert.deepEqual(attempt.skillIds, ["unmapped:english"]);
});
