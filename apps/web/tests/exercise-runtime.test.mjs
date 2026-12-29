import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Buffer } from "node:buffer";
import ts from "typescript";

async function moduleUrl(path, replacements = []) {
  let source = await readFile(new URL(path, import.meta.url), "utf8");
  for (const [from, to] of replacements) source = source.replaceAll(from, to);
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return "data:text/javascript;base64," + Buffer.from(output).toString("base64");
}

const contentUrl = await moduleUrl("../src/lib/learning-content.ts");
const feedbackUrl = await moduleUrl("../src/lib/assessment-feedback.ts");
const attemptsUrl = await moduleUrl("../src/lib/learning-attempts.ts");
const storeUrl = await moduleUrl("../src/lib/local-learning-attempt-store.ts", [
  ['from "./learning-attempts"', `from "${attemptsUrl}"`],
]);
const runtimeUrl = await moduleUrl("../src/lib/exercise-runtime.ts", [
  ['from "./learning-content"', `from "${contentUrl}"`],
  ['from "./assessment-feedback"', `from "${feedbackUrl}"`],
  ['from "./learning-attempts"', `from "${attemptsUrl}"`],
  ['from "./local-learning-attempt-store"', `from "${storeUrl}"`],
]);
const runtime = await import(runtimeUrl);
const attempts = await import(attemptsUrl);

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}
beforeEach(() => { globalThis.window = { localStorage: new MemoryStorage() }; });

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
test("choice grader never accepts an unlisted option or duplicate choices", () => {
  assert.equal(runtime.gradeLearningExercise(exercise(), "D").status, "needs-review");
  assert.equal(runtime.gradeLearningExercise(exercise({ choices: ["A", " B ", "B"] }), "B").status, "needs-review");
});
test("numeric grader supports Arabic and Persian digits without fuzzy guessing", () => {
  const result = runtime.gradeLearningExercise(exercise({
    responseType: "numeric", answerKey: "125.5", choices: undefined,
  }), "۱۲۵٫۵");
  assert.equal(result.feedback.verdict, "correct");
  assert.equal(runtime.parseExerciseNumber("١٢٥٫٥"), 125.5);
  assert.equal(runtime.parseExerciseNumber("1,234.5"), null);
});
test("text grading accepts typographic punctuation variants but preserves meaningful punctuation", () => {
  const item = exercise({
    responseType: "text", answerKey: undefined,
    acceptedAnswers: ["It’s a well-known result."],
  });
  assert.equal(runtime.gradeLearningExercise(item, "It's a well—known result.").feedback.verdict, "correct");
  assert.equal(runtime.gradeLearningExercise(item, "Its a well known result").feedback.verdict, "incorrect");
});

test("numeric grading refuses ambiguous comma separators instead of guessing", () => {
  assert.equal(runtime.parseExerciseNumber("1,234"), null);
  assert.equal(runtime.parseExerciseNumber("1,5"), null);
  assert.equal(runtime.parseExerciseNumber("1,234.5"), null);
  assert.equal(runtime.parseExerciseNumber("١٢٥٫٥"), 125.5);
});

test("numeric tolerance is explicit and bounded by exercise configuration", () => {
  const result = runtime.gradeLearningExercise(exercise({
    responseType: "numeric", answerKey: "10", numericTolerance: 0.1,
  }), "10.05");
  assert.equal(result.feedback.verdict, "correct");
});

test("malformed numeric tolerance cannot auto-grade a response", () => {
  for (const numericTolerance of [-1, Number.POSITIVE_INFINITY, Number.NaN, 1_000_001]) {
    const result = runtime.gradeLearningExercise(exercise({
      responseType: "numeric", answerKey: "10", numericTolerance,
    }), "10");
    assert.equal(result.status, "needs-review");
    assert.equal(result.feedback.verdict, "needs-review");
    assert.equal(result.feedback.reviewRequired, true);
    assert.equal(result.reason, "invalid-numeric-tolerance");
  }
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
  assert.deepEqual(attempt.assessment.criteria[0].sourceRefs, ["student-book:page:12", "exercise-1"]);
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
test("submission orchestration persists a correct attempt idempotently", () => {
  const first = runtime.submitLearningExercise(exercise(), "B", context(), "attempt-persisted");
  const retry = runtime.submitLearningExercise(exercise(), "B", context(), "attempt-persisted");
  assert.equal(first.persistence, "saved");
  assert.equal(retry.persistence, "already-exists");
  const saved = JSON.parse(window.localStorage.getItem("rander.learning-attempts.v1"));
  assert.equal(saved.length, 1);
  assert.equal(saved[0].attemptId, "attempt-persisted");
});
test("submission orchestration persists review-required answers without counting mastery", () => {
  const result = runtime.submitLearningExercise(exercise({ responseType: "drawing" }), "diagram", context(), "attempt-review-persisted");
  assert.equal(result.persistence, "saved");
  assert.equal(result.attempt.assessment.reviewRequired, true);
  assert.equal(attempts.isIndependentAttempt(result.attempt), false);
});

test("authored lesson block evidence and learning mode survive exercise submission", () => {
  const item = exercise({ evidenceBlockIds: ["explain-1", "diagram-1"], learningMode: "transfer" });
  const result = runtime.gradeLearningExercise(item, "B");
  const attempt = runtime.createLearningAttemptFromExercise(item, "B", result, context(), "attempt-evidence");
  assert.equal(attempt.learningMode, "transfer");
  assert.deepEqual(attempt.sourceBlockIds, ["explain-1", "diagram-1", "exercise-1"]);
  assert.deepEqual(attempt.assessment.criteria[0].sourceRefs, [
    "student-book:page:12", "explain-1", "diagram-1", "exercise-1",
  ]);
  assert.equal(attempts.validateLearningAttempt(attempt), true);
});

test("legacy exercises without authored evidence cannot claim a learning mode or source blocks", () => {
  const item = exercise();
  const result = runtime.gradeLearningExercise(item, "B");
  const attempt = runtime.createLearningAttemptFromExercise(item, "B", result, context(), "attempt-legacy");
  assert.equal(attempt.learningMode, undefined);
  assert.equal(attempt.sourceBlockIds, undefined);
});

test("submission replaces placeholder feedback identity with the stable attempt ID", () => {
  const result = runtime.submitLearningExercise(exercise(), "B", context(), "attempt-feedback-id");
  assert.equal(result.grading.feedback.attemptId, "attempt-feedback-id");
  assert.equal(result.attempt.attemptId, "attempt-feedback-id");
});
test("submission rejects a missing stable attempt identity", () => {
  assert.throws(() => runtime.submitLearningExercise(exercise(), "B", context(), "  "));
});
