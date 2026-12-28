import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const planner = await loadTypeScriptModule(new URL("../src/lib/learning-review-session.ts", import.meta.url));
const now = new Date("2026-12-27T12:00:00.000Z");

function card(key, subjectId, nextReviewAt, status = "practicing", pendingReview = 0) {
  return {
    key, skillId: key, subjectId, displayName: key,
    curriculumId: "iraq-national", textbookEditionId: "2026",
    progress: {
      skillId: key, status, totalAttempts: 3, independentAttempts: 2,
      independentCorrect: 1, assistedCorrect: 1, incorrect: 1,
      pendingReview, distinctIndependentStudyDays: 1,
      masteryEvidence: {
        requiredIndependentCorrect: 3, observedIndependentCorrect: 1,
        requiredStudyDays: 2, observedStudyDays: 1,
        lastThreeIndependentAttemptsCorrect: false,
      },
    },
    latestAttempt: { attemptId: "attempt-" + key },
    nextReviewAt,
    reviewDue: Date.parse(nextReviewAt) <= now.getTime(),
  };
}

test("builds one review session across subjects without pulling future skills forward", () => {
  const cards = [
    card("english-vocabulary", "english", "2026-12-26T10:00:00.000Z"),
    card("biology-cells", "biology", "2026-12-27T10:00:00.000Z"),
    card("math-fractions", "mathematics", "2026-12-28T10:00:00.000Z"),
  ];
  const plan = planner.buildLearningReviewSession(cards, { now });
  assert.deepEqual(plan.scheduled.map((item) => item.skillId), [
    "english-vocabulary", "biology-cells",
  ]);
  assert.equal(plan.dueSkills, 2);
  assert.equal(plan.overdueSkills, 2);
  assert.equal(plan.nextFutureReviewAt, "2026-12-28T10:00:00.000Z");
  assert.equal(plan.subjectBreakdown.length, 2);
  assert.equal(plan.status, "complete");
});

test("prioritizes skills requiring human review before ordinary due reviews", () => {
  const cards = [
    card("old-normal", "science", "2026-12-20T10:00:00.000Z"),
    card("needs-review", "english", "2026-12-27T11:00:00.000Z", "needs-review", 2),
  ];
  const plan = planner.buildLearningReviewSession(cards, { now });
  assert.deepEqual(plan.scheduled.map((item) => item.skillId), [
    "needs-review", "old-normal",
  ]);
});

test("honors a learner's time budget and reports the deferred skill keys", () => {
  const cards = [
    card("a", "english", "2026-12-25T10:00:00.000Z"),
    card("b", "biology", "2026-12-25T11:00:00.000Z"),
    card("c", "history", "2026-12-25T12:00:00.000Z"),
  ];
  const plan = planner.buildLearningReviewSession(cards, {
    now, timeBudgetMinutes: 5, defaultMinutesPerSkill: 3,
  });
  assert.deepEqual(plan.scheduled.map((item) => item.skillId), ["a"]);
  assert.deepEqual(plan.deferredSkillKeys, ["b", "c"]);
  assert.equal(plan.estimatedMinutes, 3);
  assert.equal(plan.remainingMinutes, 2);
  assert.equal(plan.status, "time-limited");
});

test("supports different time estimates for different subjects", () => {
  const cards = [
    card("math", "mathematics", "2026-12-25T10:00:00.000Z"),
    card("english", "english", "2026-12-25T11:00:00.000Z"),
  ];
  const plan = planner.buildLearningReviewSession(cards, {
    now, timeBudgetMinutes: 6, defaultMinutesPerSkill: 4,
    minutesPerSubject: { mathematics: 5, english: 1 },
  });
  assert.deepEqual(plan.scheduled.map((item) => item.skillId), ["math", "english"]);
  assert.equal(plan.estimatedMinutes, 6);
  assert.deepEqual(plan.subjectBreakdown, [
    { subjectId: "english", skills: 1, estimatedMinutes: 1 },
    { subjectId: "mathematics", skills: 1, estimatedMinutes: 5 },
  ]);
});

test("enforces a maximum skill count and preserves deferred work", () => {
  const cards = [
    card("a", "science", "2026-12-25T10:00:00.000Z"),
    card("b", "science", "2026-12-25T11:00:00.000Z"),
    card("c", "science", "2026-12-25T12:00:00.000Z"),
  ];
  const plan = planner.buildLearningReviewSession(cards, { now, maxSkills: 2 });
  assert.equal(plan.scheduledSkills, 2);
  assert.deepEqual(plan.deferredSkillKeys, ["c"]);
  assert.equal(plan.status, "count-limited");
});

test("ignores malformed cards and does not mutate the source array", () => {
  const cards = [
    card("valid", "science", "2026-12-25T10:00:00.000Z"),
    null,
    { key: "broken", skillId: "broken", subjectId: "science", nextReviewAt: "bad", progress: {} },
  ];
  const before = structuredClone(cards);
  const plan = planner.buildLearningReviewSession(cards, { now });
  assert.equal(plan.dueSkills, 1);
  assert.deepEqual(cards, before);
});

test("counts overdue reviews and returns an empty plan when nothing is due", () => {
  const future = card("future", "history", "2026-12-29T10:00:00.000Z");
  const empty = planner.buildLearningReviewSession([future], { now });
  assert.equal(empty.status, "empty");
  assert.equal(empty.dueSkills, 0);
  assert.equal(empty.scheduledSkills, 0);
  assert.equal(empty.nextFutureReviewAt, future.nextReviewAt);

  const overdue = planner.buildLearningReviewSession([
    card("old", "history", "2026-12-20T10:00:00.000Z"),
    card("today", "history", "2026-12-27T12:00:00.000Z"),
  ], { now });
  assert.equal(overdue.overdueSkills, 1);
});

test("rejects invalid time budgets and subject estimates", () => {
  const cards = [card("a", "science", "2026-12-25T10:00:00.000Z")];
  assert.throws(() => planner.buildLearningReviewSession(cards, { now, timeBudgetMinutes: 0 }), /ميزانيتها/);
  assert.throws(() => planner.buildLearningReviewSession(cards, { now, maxSkills: 101 }), /ميزانيتها/);
  assert.throws(() => planner.buildLearningReviewSession(cards, {
    now, minutesPerSubject: { science: 0 },
  }), /زمن مراجعة المادة/);
});


test("fails closed when duplicate skill keys appear in a cross-subject review queue", () => {
  const duplicate = card("same-key", "english", "2026-12-25T10:00:00.000Z");
  const plan = planner.buildLearningReviewSession([
    duplicate,
    { ...duplicate, subjectId: "biology" },
    card("unique", "history", "2026-12-25T11:00:00.000Z"),
  ], { now });
  assert.equal(plan.duplicateCount, 2);
  assert.deepEqual(plan.scheduled.map((item) => item.skillId), ["unique"]);
});


test("rejects malformed session containers instead of throwing incidental runtime errors", () => {
  assert.throws(() => planner.buildLearningReviewSession(null, { now }), /قائمة المهارات/);
  assert.throws(() => planner.buildLearningReviewSession([], null), /إعدادات جلسة/);
  assert.throws(() => planner.buildLearningReviewSession([], { now, minutesPerSubject: null }), /توزيع أزمنة/);
  assert.throws(() => planner.buildLearningReviewSession([], { now, minutesPerSubject: [] }), /توزيع أزمنة/);
});

test("requires textual review dates and excludes malformed date values", () => {
  const valid = card("valid", "science", "2026-12-25T10:00:00.000Z");
  const malformed = [
    { ...card("numeric-date", "science", "2026-12-25T10:00:00.000Z"), nextReviewAt: 1798192800000 },
    { ...card("object-date", "science", "2026-12-25T10:00:00.000Z"), nextReviewAt: {} },
    { ...card("empty-date", "science", "2026-12-25T10:00:00.000Z"), nextReviewAt: " " },
  ];
  const plan = planner.buildLearningReviewSession([valid, ...malformed], { now });
  assert.equal(plan.dueSkills, 1);
  assert.deepEqual(plan.scheduled.map((item) => item.skillId), ["valid"]);
});
