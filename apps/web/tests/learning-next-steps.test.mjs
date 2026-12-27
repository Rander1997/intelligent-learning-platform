import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const attemptsApi = await loadTypeScriptModule(new URL("../src/lib/learning-attempts.ts", import.meta.url));
const planner = await loadTypeScriptModule(new URL("../src/lib/learning-next-steps.ts", import.meta.url));
const now = new Date("2026-12-27T12:00:00.000Z");

function attempt(id, skillId, overrides = {}) {
  return {
    schemaVersion: "learning-attempt/1.0",
    attemptId: id, learnerId: "learner-1",
    curriculumId: "iraq-national", textbookEditionId: "2026",
    lessonId: "lesson-" + skillId, exerciseId: "exercise-" + skillId,
    subjectId: "science", skillIds: [skillId],
    response: { kind: "choice", value: "B" },
    assistance: { hintLevel: 0, usedWorkedExample: false, revealedAnswer: false },
    assessment: {
      verdict: "correct", score: 1, confidence: 1, reviewRequired: false,
      criteria: [{ criterionId: "answer", outcome: "met", expected: "B", observed: "B", sourceRefs: ["book:page:4"] }],
    },
    submittedAt: "2026-12-26T10:00:00.000Z",
    sessionId: "session-1",
    ...overrides,
  };
}

function card(skillId, progressOverrides = {}, attemptOverrides = {}, dueAt = "2026-12-27T10:00:00.000Z") {
  const latestAttempt = attempt("attempt-" + skillId, skillId, attemptOverrides);
  return {
    key: JSON.stringify(["learner-1", "science", "iraq-national", "2026", skillId]),
    skillId, subjectId: "science", curriculumId: "iraq-national",
    textbookEditionId: "2026", displayName: skillId,
    progress: {
      skillId, status: "practicing", totalAttempts: 2,
      independentAttempts: 1, independentCorrect: 1, assistedCorrect: 0,
      incorrect: 0, pendingReview: 0, distinctIndependentStudyDays: 1,
      masteryEvidence: {
        requiredIndependentCorrect: 3, observedIndependentCorrect: 1,
        requiredStudyDays: 2, observedStudyDays: 1,
        lastThreeIndependentAttemptsCorrect: false,
      },
      ...progressOverrides,
    },
    latestAttempt,
    nextReviewAt: dueAt,
    reviewDue: Date.parse(dueAt) <= now.getTime(),
  };
}

test("routes unresolved assessment evidence to teacher review first", () => {
  const unresolved = card("diagram-labels", { status: "needs-review", pendingReview: 1 }, {
    assessment: {
      verdict: "needs-review", score: 0, confidence: 0.4, reviewRequired: true,
      criteria: [{ criterionId: "labels", outcome: "not-assessed", expected: "Label diagram", observed: "drawing" }],
    },
    response: { kind: "drawing", value: "drawing" },
  });
  const ordinary = card("cell-structure");
  const steps = planner.buildLearningNextSteps([ordinary, unresolved], { now });
  assert.equal(steps[0].action, "teacher-review");
  assert.equal(steps[0].reason, "assessment-needs-human-review");
  assert.equal(steps[0].sourceLessonId, "lesson-diagram-labels");
});

test("historical review flags do not permanently force every later attempt to teacher review", () => {
  const later = card("cell-structure", { pendingReview: 2, status: "practicing" });
  const steps = planner.buildLearningNextSteps([later], { now });
  assert.equal(steps[0].action, "guided-practice");
});

test("recent incorrect work recommends revisiting the linked source lesson", () => {
  const incorrect = card("chemical-equations", { incorrect: 1 }, {
    assessment: {
      verdict: "incorrect", score: 0, confidence: 1, reviewRequired: false,
      criteria: [{ criterionId: "balance", outcome: "not-met", expected: "Balanced", observed: "Unbalanced" }],
    },
  });
  const steps = planner.buildLearningNextSteps([incorrect], { now });
  assert.equal(steps[0].action, "revisit-source-lesson");
  assert.equal(steps[0].reason, "recent-errors-need-reteaching");
  assert.equal(steps[0].sourceExerciseId, "exercise-chemical-equations");
});

test("assisted success recommends guided practice rather than declaring mastery", () => {
  const assisted = card("photosynthesis", {
    independentAttempts: 0, independentCorrect: 0, assistedCorrect: 2,
  }, {
    assistance: { hintLevel: 1, usedWorkedExample: false, revealedAnswer: false },
  });
  const steps = planner.buildLearningNextSteps([assisted], { now });
  assert.equal(steps[0].action, "guided-practice");
  assert.equal(steps[0].reason, "success-is-still-assisted");
});

test("provisional progress recommends an independent check", () => {
  const provisional = card("fractions", { status: "provisional", incorrect: 2 });
  const steps = planner.buildLearningNextSteps([provisional], { now });
  assert.equal(steps[0].action, "independent-check");
  assert.equal(steps[0].reason, "mastery-needs-independent-evidence");
});

test("mastered skills are scheduled for spaced review only when due", () => {
  const due = card("cell-types", { status: "mastered" });
  const future = card("genetics", { status: "mastered" }, {}, "2027-01-02T10:00:00.000Z");
  const steps = planner.buildLearningNextSteps([future, due], { now });
  assert.deepEqual(steps.map((item) => item.action), ["spaced-review"]);
  assert.equal(steps[0].skillId, "cell-types");
});

test("optional future recommendations retain their due dates", () => {
  const future = card("genetics", { status: "provisional" }, {}, "2027-01-02T10:00:00.000Z");
  assert.equal(planner.buildLearningNextSteps([future], { now }).length, 0);
  const steps = planner.buildLearningNextSteps([future], { now, includeFutureReviews: true });
  assert.equal(steps.length, 1);
  assert.equal(steps[0].dueAt, "2027-01-02T10:00:00.000Z");
});

test("duplicate skill keys and mismatched curriculum scope fail closed", () => {
  const duplicate = card("duplicate");
  const duplicateCopy = { ...duplicate, subjectId: "biology" };
  const wrongEdition = card("wrong-edition", {}, {
    textbookEditionId: "other-edition",
  });
  const steps = planner.buildLearningNextSteps([duplicate, duplicateCopy, wrongEdition], { now });
  assert.deepEqual(steps, []);
});

test("recommendations retain existing provenance and never synthesize content identifiers", () => {
  const item = card("history-causes");
  const steps = planner.buildLearningNextSteps([item], { now });
  assert.equal(steps[0].sourceLessonId, item.latestAttempt.lessonId);
  assert.equal(steps[0].sourceExerciseId, item.latestAttempt.exerciseId);
  assert.equal(steps[0].evidenceAttemptId, item.latestAttempt.attemptId);
  assert.equal(steps[0].curriculumId, item.curriculumId);
  assert.equal(steps[0].textbookEditionId, item.textbookEditionId);
});

test("rejects invalid limits and timestamps", () => {
  assert.throws(() => planner.buildLearningNextSteps([], { now: new Date("invalid") }));
  assert.throws(() => planner.buildLearningNextSteps([], { now, maxSteps: 0 }));
});
