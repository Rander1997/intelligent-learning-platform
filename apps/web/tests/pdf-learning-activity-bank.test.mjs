import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const bank = await loadTypeScriptModule(new URL("../src/lib/pdf-learning-activity-bank.ts", import.meta.url));
const activity = {
  id: "activity-1", documentId: "personal-pdf-1", kind: "flashcard",
  prompt: "Cell", options: [], expectedAnswer: "Basic unit of life.",
  explanation: null, reviewState: "proposed",
  evidence: [{
    documentId: "personal-pdf-1", pageNumber: 1, evidenceText: "The cell is the basic unit of life.",
    sourceWordIndexes: [0, 1, 2], confidence: 0.98, nodeIds: ["term-1", "definition-1"], edgeIds: ["defines-1"],
  }],
};

test("creates a proposed record with an immediate first-review due date", () => {
  const record = bank.createStoredPdfLearningActivity(activity, "2026-12-26T12:00:00.000Z");
  assert.equal(record.status, "proposed");
  assert.equal(record.dueAt, "2026-12-26T12:00:00.000Z");
  assert.equal(bank.isValidStoredPdfLearningActivity(record), true);
});

test("requires manual approval before scheduling", () => {
  const record = bank.createStoredPdfLearningActivity(activity);
  assert.throws(() => bank.schedulePdfLearningReview(record, "good"), /اعتماد النشاط/);
});

test("uses transparent intervals and preserves a bounded review history", () => {
  let record = { ...bank.createStoredPdfLearningActivity(activity, "2026-12-26T12:00:00.000Z"), status: "approved" };
  record = bank.schedulePdfLearningReview(record, "good", new Date("2026-12-26T12:00:00.000Z"));
  assert.equal(record.intervalDays, 1);
  record = bank.schedulePdfLearningReview(record, "good", new Date("2026-12-27T12:00:00.000Z"));
  assert.equal(record.intervalDays, 3);
  record = bank.schedulePdfLearningReview(record, "again", new Date("2026-12-30T12:00:00.000Z"));
  assert.equal(record.repetitions, 0);
  assert.equal(record.lapses, 1);
  assert.ok(Date.parse(record.dueAt) - Date.parse(record.lastReviewedAt) <= 10 * 60 * 1000);
  assert.equal(record.reviewHistory.length, 3);
});

test("rejects corrupted provenance and invalid schedule values", () => {
  const record = bank.createStoredPdfLearningActivity(activity);
  assert.equal(bank.isValidStoredPdfLearningActivity({ ...record, evidence: [{ ...record.evidence[0], documentId: "other-pdf" }] }), false);
  assert.equal(bank.isValidStoredPdfLearningActivity({ ...record, easeFactor: 0.5 }), false);
});

test("bounds a review session and prioritizes the earliest due approved cards", () => {
  const base = bank.createStoredPdfLearningActivity(activity, "2026-12-26T12:00:00.000Z");
  const approved = (id, dueAt, status = "approved") => ({ ...base, id, status, dueAt });
  const items = [
    approved("later", "2026-12-28T12:00:00.000Z"),
    approved("soon", "2026-12-26T13:00:00.000Z"),
    approved("overdue", "2026-12-25T12:00:00.000Z"),
    approved("proposed", "2026-12-20T12:00:00.000Z", "proposed"),
  ];
  const due = bank.selectDuePdfLearningActivities(items, new Date("2026-12-27T12:00:00.000Z"), 1);
  assert.deepEqual(due.map((item) => item.id), ["overdue"]);
  assert.throws(() => bank.selectDuePdfLearningActivities(items, new Date(), 0), /حد جلسة/);
});

test("rejects duplicate multiple-choice options and malformed provenance references", () => {
  const base = bank.createStoredPdfLearningActivity({
    ...activity, kind: "multiple-choice", options: ["Paris", "London"], expectedAnswer: "Paris",
  });
  assert.equal(bank.isValidStoredPdfLearningActivity({
    ...base, options: ["Paris", " paris "],
  }), false);
  assert.equal(bank.isValidStoredPdfLearningActivity({
    ...base, evidence: [{ ...base.evidence[0], nodeIds: [""] }],
  }), false);
});


test("rejects malformed nested evidence and review-history entries without throwing", () => {
  const record = bank.createStoredPdfLearningActivity(activity);
  assert.equal(bank.isValidStoredPdfLearningActivity({
    ...record, evidence: [null],
  }), false);
  assert.equal(bank.isValidStoredPdfLearningActivity({
    ...record, reviewHistory: [null],
  }), false);
});


test("keeps future reviews out of a learner-selected session and preserves the remaining due queue", () => {
  const base = bank.createStoredPdfLearningActivity(activity, "2026-12-26T12:00:00.000Z");
  const approved = (id, dueAt) => ({ ...base, id, status: "approved", dueAt });
  const items = [
    approved("due-1", "2026-12-25T12:00:00.000Z"),
    approved("due-2", "2026-12-26T11:00:00.000Z"),
    approved("due-3", "2026-12-26T11:30:00.000Z"),
    approved("future", "2026-12-27T12:00:00.000Z"),
  ];
  const now = new Date("2026-12-26T12:00:00.000Z");
  assert.deepEqual(bank.selectDuePdfLearningActivities(items, now, 1).map((item) => item.id), ["due-1"]);
  assert.deepEqual(bank.selectDuePdfLearningActivities(items, now, 2).map((item) => item.id), ["due-1", "due-2"]);
  assert.deepEqual(bank.selectDuePdfLearningActivities(items, now, 20).map((item) => item.id), ["due-1", "due-2", "due-3"]);
  assert.equal(items.filter((item) => item.status === "approved" && Date.parse(item.dueAt) <= now.getTime()).length, 3);
});
