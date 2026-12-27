import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const bank = await loadTypeScriptModule(new URL("../src/lib/pdf-learning-activity-bank.ts", import.meta.url));
const planner = await loadTypeScriptModule(new URL("../src/lib/pdf-learning-review-plan.ts", import.meta.url));

const source = {
  id: "card-template", documentId: "personal-pdf-1", kind: "flashcard",
  prompt: "Mitochondria", options: [], expectedAnswer: "Produces cellular energy.",
  explanation: null, reviewState: "proposed",
  evidence: [{
    documentId: "personal-pdf-1", pageNumber: 4,
    evidenceText: "Mitochondria produce energy for the cell.",
    sourceWordIndexes: [0, 1, 2, 3], confidence: 0.99,
    nodeIds: ["term-1"], edgeIds: ["defines-1"],
  }],
};

function approved(id, dueAt, overrides = {}) {
  return {
    ...bank.createStoredPdfLearningActivity({ ...source, id }, "2026-12-20T10:00:00.000Z"),
    status: "approved",
    dueAt,
    ...overrides,
  };
}

const now = new Date("2026-12-27T10:00:00.000Z");

test("plans only approved due activities and excludes future or proposed items", () => {
  const items = [
    approved("overdue", "2026-12-25T10:00:00.000Z"),
    approved("future", "2026-12-28T10:00:00.000Z"),
    { ...approved("proposed", "2026-12-20T10:00:00.000Z"), status: "proposed" },
  ];
  const plan = planner.buildPdfLearningReviewPlan(items, { now });
  assert.deepEqual(plan.scheduled.map((item) => item.id), ["overdue"]);
  assert.equal(plan.dueCount, 1);
  assert.equal(plan.futureCount, 1);
  assert.equal(plan.overdueCount, 1);
  assert.equal(plan.status, "complete");
  assert.equal(plan.nextFutureDueAt, "2026-12-28T10:00:00.000Z");
});

test("respects a hard time budget and reports deferred due activities", () => {
  const items = [
    approved("a", "2026-12-26T10:00:00.000Z"),
    approved("b", "2026-12-26T11:00:00.000Z"),
    approved("c", "2026-12-26T12:00:00.000Z"),
  ];
  const plan = planner.buildPdfLearningReviewPlan(items, {
    now, timeBudgetMinutes: 1,
    estimatedSecondsByKind: { flashcard: 30 },
  });
  assert.deepEqual(plan.scheduled.map((item) => item.id), ["a", "b"]);
  assert.deepEqual(plan.deferredDueIds, ["c"]);
  assert.equal(plan.estimatedSeconds, 60);
  assert.equal(plan.remainingBudgetSeconds, 0);
  assert.equal(plan.status, "budget-limited");
});

test("uses stable overdue, lapse and ease priorities", () => {
  const items = [
    approved("low-priority", "2026-12-25T10:00:00.000Z", { lapses: 0, easeFactor: 2.5 }),
    approved("more-lapses", "2026-12-25T10:00:00.000Z", { lapses: 2, easeFactor: 2.5 }),
    approved("lower-ease", "2026-12-25T10:00:00.000Z", { lapses: 2, easeFactor: 1.8 }),
    approved("older", "2026-12-24T10:00:00.000Z", { lapses: 0, easeFactor: 3 }),
  ];
  const plan = planner.buildPdfLearningReviewPlan(items, { now, maxActivities: 4 });
  assert.deepEqual(plan.scheduled.map((item) => item.id), [
    "older", "lower-ease", "more-lapses", "low-priority",
  ]);
});

test("enforces the maximum activity count and preserves the deferred queue", () => {
  const items = [
    approved("a", "2026-12-25T10:00:00.000Z"),
    approved("b", "2026-12-25T11:00:00.000Z"),
    approved("c", "2026-12-25T12:00:00.000Z"),
  ];
  const plan = planner.buildPdfLearningReviewPlan(items, { now, maxActivities: 2 });
  assert.equal(plan.scheduledCount, 2);
  assert.deepEqual(plan.deferredDueIds, ["c"]);
  assert.equal(plan.status, "count-limited");
});

test("reports invalid records without allowing them into the review queue", () => {
  const plan = planner.buildPdfLearningReviewPlan([
    approved("valid", "2026-12-25T10:00:00.000Z"),
    null,
    { id: "tampered", status: "approved", dueAt: "yesterday" },
  ], { now });
  assert.equal(plan.invalidCount, 2);
  assert.deepEqual(plan.scheduled.map((item) => item.id), ["valid"]);
});

test("does not mutate input activity records or their ordering", () => {
  const items = [
    approved("later", "2026-12-26T10:00:00.000Z"),
    approved("earlier", "2026-12-25T10:00:00.000Z"),
  ];
  const before = structuredClone(items);
  planner.buildPdfLearningReviewPlan(items, { now });
  assert.deepEqual(items, before);
});

test("rejects invalid clocks, budgets, limits and duration overrides", () => {
  const items = [approved("a", "2026-12-25T10:00:00.000Z")];
  assert.throws(() => planner.buildPdfLearningReviewPlan(items, { now: new Date("invalid") }), /ميزانيتها/);
  assert.throws(() => planner.buildPdfLearningReviewPlan(items, { now, timeBudgetMinutes: 0 }), /ميزانيتها/);
  assert.throws(() => planner.buildPdfLearningReviewPlan(items, { now, maxActivities: 101 }), /ميزانيتها/);
  assert.throws(() => planner.buildPdfLearningReviewPlan(items, {
    now, estimatedSecondsByKind: { flashcard: 0 },
  }), /تقدير زمن النشاط/);
});

test("returns an empty plan when no approved activity is due", () => {
  const plan = planner.buildPdfLearningReviewPlan([
    approved("future", "2026-12-28T10:00:00.000Z"),
  ], { now });
  assert.equal(plan.status, "empty");
  assert.equal(plan.dueCount, 0);
  assert.equal(plan.scheduledCount, 0);
  assert.equal(plan.futureCount, 1);
});


test("fails closed when duplicate activity IDs are present", () => {
  const duplicate = approved("same-id", "2026-12-25T10:00:00.000Z");
  const plan = planner.buildPdfLearningReviewPlan([
    duplicate, { ...duplicate, dueAt: "2026-12-26T10:00:00.000Z" },
    approved("unique", "2026-12-25T11:00:00.000Z"),
  ], { now });
  assert.equal(plan.duplicateCount, 2);
  assert.deepEqual(plan.scheduled.map((item) => item.id), ["unique"]);
});
