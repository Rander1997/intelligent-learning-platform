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


test("nested structured answers count only when at least one meaningful leaf exists", () => {
  const summary = navigation.deriveAssessmentNavigation({
    questions,
    answers: { q1: { partA: "", partB: null }, q2: { partA: "  ", partB: [""] },
      q3: { partA: 0 }, q4: { partA: false } },
    currentQuestionId: "q1",
  });
  assert.deepEqual(summary.unansweredQuestionIds, ["q1", "q2"]);
  assert.equal(summary.answered, 2);
});

test("rejects answers for question IDs outside the immutable attempt snapshot", () => {
  assert.throws(() => navigation.deriveAssessmentNavigation({
    questions, answers: { q1: "A", q999: "outside" }, currentQuestionId: "q1",
  }));
});

test("checkpoint round-trips current question and review state for the same attempt and snapshot", () => {
  const checkpoint = navigation.createAssessmentNavigationCheckpoint({
    attemptId: "attempt-1",
    snapshotDigest: "a".repeat(64),
    runtimeRevision: 8,
    questions,
    session: { currentQuestionId: "q3", visitedQuestionIds: ["q1", "q3", "unknown"],
      flaggedQuestionIds: ["q2", "q3", "q2", "unknown"] },
    updatedAt: "2026-12-27T12:00:00.000Z",
  });
  assert.deepEqual(checkpoint.visitedQuestionIds, ["q1", "q3"]);
  assert.deepEqual(checkpoint.flaggedQuestionIds, ["q2", "q3"]);
  assert.deepEqual(navigation.restoreAssessmentNavigationCheckpoint({
    checkpoint, attemptId: "attempt-1", snapshotDigest: "a".repeat(64),
    runtimeRevision: 9, questions,
  }), {
    currentQuestionId: "q3", visitedQuestionIds: ["q1", "q3"], flaggedQuestionIds: ["q2", "q3"],
  });
});

test("checkpoint cannot be restored for another attempt, another snapshot or a future runtime revision", () => {
  const checkpoint = navigation.createAssessmentNavigationCheckpoint({
    attemptId: "attempt-1", snapshotDigest: "a".repeat(64), runtimeRevision: 4,
    questions, session: { currentQuestionId: "q2", visitedQuestionIds: ["q1"],
      flaggedQuestionIds: ["q3"] }, updatedAt: "2026-12-27T12:00:00.000Z",
  });
  const base = { checkpoint, attemptId: "attempt-1", snapshotDigest: "a".repeat(64),
    runtimeRevision: 4, questions };
  assert.equal(navigation.restoreAssessmentNavigationCheckpoint({ ...base, attemptId: "other" }), null);
  assert.equal(navigation.restoreAssessmentNavigationCheckpoint({ ...base, snapshotDigest: "b".repeat(64) }), null);
  assert.equal(navigation.restoreAssessmentNavigationCheckpoint({ ...base, runtimeRevision: 3 }), null);
});

test("checkpoint restore rejects a question that no longer exists in the pinned snapshot", () => {
  const checkpoint = navigation.createAssessmentNavigationCheckpoint({
    attemptId: "attempt-1", snapshotDigest: "a".repeat(64), runtimeRevision: 4,
    questions, session: { currentQuestionId: "q4", visitedQuestionIds: [],
      flaggedQuestionIds: [] }, updatedAt: "2026-12-27T12:00:00.000Z",
  });
  const changed = questions.slice(0, 3);
  assert.equal(navigation.restoreAssessmentNavigationCheckpoint({
    checkpoint, attemptId: "attempt-1", snapshotDigest: "a".repeat(64),
    runtimeRevision: 4, questions: changed,
  }), null);
});

test("navigation transitions preserve immutable inputs and apply free/sequential rules", () => {
  const initial = { currentQuestionId: "q1", visitedQuestionIds: ["q1"], flaggedQuestionIds: [] };
  const next = navigation.transitionAssessmentNavigation({
    questions, session: initial, action: { type: "visit", questionId: "q2" }, method: "sequential",
  });
  assert.equal(initial.currentQuestionId, "q1");
  assert.deepEqual(next.visitedQuestionIds, ["q1", "q2"]);
  assert.throws(() => navigation.transitionAssessmentNavigation({
    questions, session: next, action: { type: "visit", questionId: "q1" }, method: "sequential",
  }));
  const flagged = navigation.transitionAssessmentNavigation({
    questions, session: next, action: { type: "toggle-flag", questionId: "q2" },
  });
  assert.deepEqual(flagged.flaggedQuestionIds, ["q2"]);
  const unflagged = navigation.transitionAssessmentNavigation({
    questions, session: flagged, action: { type: "toggle-flag", questionId: "q2" },
  });
  assert.deepEqual(unflagged.flaggedQuestionIds, []);
});


test("checkpoint creation rejects sparse and accessor-backed session lists", () => {
  const sparse = new Array(2);
  assert.throws(() => navigation.createAssessmentNavigationCheckpoint({
    attemptId: "attempt-1", snapshotDigest: "a".repeat(64), runtimeRevision: 0,
    questions, session: { currentQuestionId: "q1", visitedQuestionIds: sparse,
      flaggedQuestionIds: [] }, updatedAt: "2026-12-27T12:00:00.000Z",
  }));
  const accessor = [];
  Object.defineProperty(accessor, "0", { enumerable: true, get() { throw new Error("must not run"); } });
  accessor.length = 1;
  assert.throws(() => navigation.createAssessmentNavigationCheckpoint({
    attemptId: "attempt-1", snapshotDigest: "a".repeat(64), runtimeRevision: 0,
    questions, session: { currentQuestionId: "q1", visitedQuestionIds: accessor,
      flaggedQuestionIds: [] }, updatedAt: "2026-12-27T12:00:00.000Z",
  }));
});

test("checkpoint restore rejects accessor-backed checkpoint fields without invoking them", () => {
  const checkpoint = {
    schemaVersion: "rander-assessment-navigation/1.0",
    attemptId: "attempt-1", snapshotDigest: "a".repeat(64), runtimeRevision: 0,
    currentQuestionId: "q1", visitedQuestionIds: ["q1"], flaggedQuestionIds: [],
    updatedAt: "2026-12-27T12:00:00.000Z",
  };
  Object.defineProperty(checkpoint, "currentQuestionId", {
    enumerable: true, get() { throw new Error("must not run"); },
  });
  assert.equal(navigation.restoreAssessmentNavigationCheckpoint({
    checkpoint, attemptId: "attempt-1", snapshotDigest: "a".repeat(64),
    runtimeRevision: 0, questions,
  }), null);
});

test("navigation action rejects malformed prior session lists", () => {
  assert.throws(() => navigation.transitionAssessmentNavigation({
    questions,
    session: { currentQuestionId: "q1", visitedQuestionIds: new Array(1), flaggedQuestionIds: [] },
    action: { type: "visit", questionId: "q2" },
  }));
});
