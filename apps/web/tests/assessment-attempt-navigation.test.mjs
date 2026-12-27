import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const navigation = await loadTypeScriptModule(
  new URL("../src/lib/assessment-attempt-navigation.ts", import.meta.url),
);
const questions = [
  { questionId: "q1", order: 1 },
  { questionId: "q2", order: 2 },
  { questionId: "q3", order: 3 },
  { questionId: "q4", order: 4 },
];

test("free navigation derives answered, unanswered, flagged and visited counts in snapshot order", () => {
  const summary = navigation.deriveAssessmentNavigation({
    questions,
    answers: { q1: "A", q2: "  ", q3: 0 },
    flaggedQuestionIds: ["q3", "q4", "unknown"],
    visitedQuestionIds: ["q1", "q2"],
    currentQuestionId: "q3",
  });
  assert.deepEqual(summary.entries.map((entry) => entry.questionId), ["q1", "q2", "q3", "q4"]);
  assert.equal(summary.answered, 2);
  assert.equal(summary.unanswered, 2);
  assert.equal(summary.flagged, 2);
  assert.equal(summary.visited, 3);
  assert.deepEqual(summary.unansweredQuestionIds, ["q2", "q4"]);
  assert.deepEqual(summary.flaggedQuestionIds, ["q3", "q4"]);
  assert.equal(summary.canGoPrevious, true);
  assert.equal(summary.canGoNext, true);
});

test("empty strings, null and empty structured answers remain unanswered; zero and false count as answers", () => {
  const summary = navigation.deriveAssessmentNavigation({
    questions,
    answers: { q1: "", q2: null, q3: [], q4: false },
    currentQuestionId: "q1",
  });
  assert.deepEqual(summary.unansweredQuestionIds, ["q1", "q2", "q3"]);
  assert.equal(summary.answered, 1);
});

test("sequential navigation allows only the current and immediate next question", () => {
  const summary = navigation.deriveAssessmentNavigation({
    questions, answers: {}, currentQuestionId: "q2", method: "sequential",
  });
  assert.deepEqual(summary.entries.map((entry) => entry.canNavigate), [false, true, true, false]);
  assert.equal(summary.canGoPrevious, false);
  assert.equal(navigation.canNavigateAssessmentQuestion({ method: "sequential", currentIndex: 1, targetIndex: 0, total: 4 }), false);
  assert.equal(navigation.canNavigateAssessmentQuestion({ method: "sequential", currentIndex: 1, targetIndex: 2, total: 4 }), true);
  assert.equal(navigation.canNavigateAssessmentQuestion({ method: "free", currentIndex: 1, targetIndex: 3, total: 4 }), true);
});

test("final review warns about unanswered and flagged questions without treating a review flag as a hard lock", () => {
  const summary = navigation.deriveAssessmentNavigation({
    questions, answers: { q1: "A", q2: "B", q3: "C", q4: "D" },
    flaggedQuestionIds: ["q2"], currentQuestionId: "q4",
  });
  const review = navigation.buildAssessmentFinalReview(summary);
  assert.equal(review.readyToSubmit, true);
  assert.equal(review.hasReviewFlags, true);
  assert.deepEqual(review.flaggedQuestionIds, ["q2"]);
  assert.match(review.message, /سؤالاً للمراجعة/);
});

test("final review becomes ready when every question is answered and no review flags remain", () => {
  const summary = navigation.deriveAssessmentNavigation({
    questions, answers: { q1: "A", q2: "B", q3: "C", q4: "D" }, currentQuestionId: "q4",
  });
  assert.equal(navigation.buildAssessmentFinalReview(summary).readyToSubmit, true);
});

test("rejects duplicate, sparse, unordered questions and unknown current question", () => {
  assert.throws(() => navigation.deriveAssessmentNavigation({
    questions: [{ questionId: "q1", order: 1 }, { questionId: "q1", order: 2 }],
    answers: {}, currentQuestionId: "q1",
  }));
  assert.throws(() => navigation.deriveAssessmentNavigation({
    questions: [{ questionId: "q1", order: 2 }], answers: {}, currentQuestionId: "q1",
  }));
  assert.throws(() => navigation.deriveAssessmentNavigation({
    questions, answers: {}, currentQuestionId: "missing",
  }));
  const sparse = new Array(2);
  assert.throws(() => navigation.deriveAssessmentNavigation({
    questions: sparse, answers: {}, currentQuestionId: "q1",
  }));
});

test("ignores flags and visits that do not belong to the immutable snapshot", () => {
  const summary = navigation.deriveAssessmentNavigation({
    questions, answers: {}, flaggedQuestionIds: ["not-in-attempt"],
    visitedQuestionIds: ["not-in-attempt"], currentQuestionId: "q1",
  });
  assert.equal(summary.flagged, 0);
  assert.equal(summary.visited, 1);
});


test("unanswered questions keep the final review incomplete even when other answers are valid", () => {
  const summary = navigation.deriveAssessmentNavigation({
    questions, answers: { q1: "A", q2: "B", q4: "D" }, currentQuestionId: "q4",
  });
  const review = navigation.buildAssessmentFinalReview(summary);
  assert.equal(review.readyToSubmit, false);
  assert.equal(review.hasReviewFlags, false);
  assert.deepEqual(review.unansweredQuestionIds, ["q3"]);
});

test("rejects accessor-backed answer maps and accessor-backed question identity", () => {
  const answers = {};
  Object.defineProperty(answers, "q1", { enumerable: true, get() { throw new Error("must not run"); } });
  assert.throws(() => navigation.deriveAssessmentNavigation({
    questions, answers, currentQuestionId: "q1",
  }));
  const unsafeQuestion = {};
  Object.defineProperty(unsafeQuestion, "questionId", { enumerable: true, get() { throw new Error("must not run"); } });
  Object.defineProperty(unsafeQuestion, "order", { enumerable: true, value: 1 });
  assert.throws(() => navigation.deriveAssessmentNavigation({
    questions: [unsafeQuestion], answers: {}, currentQuestionId: "q1",
  }));
});
