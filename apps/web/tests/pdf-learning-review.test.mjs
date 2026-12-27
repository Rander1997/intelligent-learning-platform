import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const graphModule = await loadTypeScriptModule(new URL("../src/lib/pdf-learning-graph.ts", import.meta.url));
const reviewModule = await loadTypeScriptModule(new URL("../src/lib/pdf-learning-review.ts", import.meta.url));
const evidence = { pageNumber: 1, sourceWordIndexes: [0], evidenceText: "Question source", confidence: 0.9 };
const graph = {
  schemaVersion: 1, scope: "personal-pdf", documentId: "student-pdf-1",
  nodes: [{ id: "q1", documentId: "student-pdf-1", kind: "question", text: "Question", evidence, reviewState: "proposed" }],
  edges: [],
};
const input = (overrides = {}) => ({
  graph, targetType: "node", targetId: "q1", action: "mark-reviewed",
  actorId: "teacher-1", eventId: "event-1", occurredAt: "2026-12-26T18:00:00.000Z",
  ...overrides,
});

test("moves proposed content to reviewed and returns an audit event without mutating source", () => {
  const result = reviewModule.applyPdfLearningReview(input());
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.graph.nodes[0].reviewState, "reviewed");
  assert.equal(graph.nodes[0].reviewState, "proposed");
  assert.equal(result.event.previousState, "proposed");
  assert.equal(result.event.nextState, "reviewed");
  assert.equal(result.event.actorId, "teacher-1");
});

test("requires a reviewed state before confirmation", () => {
  const result = reviewModule.applyPdfLearningReview(input({ action: "confirm" }));
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, "invalid-transition");
});

test("allows reviewed content to be confirmed", () => {
  const reviewed = { ...graph, nodes: [{ ...graph.nodes[0], reviewState: "reviewed" }] };
  const result = reviewModule.applyPdfLearningReview(input({ graph: reviewed, action: "confirm" }));
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.graph.nodes[0].reviewState, "confirmed");
});

test("rejects stale review writes with optimistic state checking", () => {
  const result = reviewModule.applyPdfLearningReview(input({ expectedState: "reviewed" }));
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, "state-conflict");
});

test("rejects edits to terminal decisions", () => {
  const rejected = { ...graph, nodes: [{ ...graph.nodes[0], reviewState: "rejected" }] };
  const result = reviewModule.applyPdfLearningReview(input({ graph: rejected }));
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, "invalid-transition");
});

test("refuses malformed graphs and unknown targets", () => {
  const invalid = { ...graph, scope: "official-curriculum" };
  const badGraph = reviewModule.applyPdfLearningReview(input({ graph: invalid }));
  const missing = reviewModule.applyPdfLearningReview(input({ targetId: "missing" }));
  assert.equal(badGraph.ok, false);
  if (!badGraph.ok) assert.equal(badGraph.code, "invalid-graph");
  assert.equal(missing.ok, false);
  if (!missing.ok) assert.equal(missing.code, "not-found");
});

test("validates event metadata and normalizes the timestamp", () => {
  const bad = reviewModule.applyPdfLearningReview(input({ actorId: " ", occurredAt: "not-a-date" }));
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.code, "invalid-input");
  const good = reviewModule.applyPdfLearningReview(input({ note: "  checked against page 1  " }));
  assert.equal(good.ok, true);
  if (good.ok) assert.equal(good.event.note, "checked against page 1");
});

test("graph validator still accepts the base review fixture", () => {
  assert.deepEqual(graphModule.validatePdfLearningGraph(graph), []);
});
