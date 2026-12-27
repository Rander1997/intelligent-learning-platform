import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const graphModule = await loadTypeScriptModule(new URL("../src/lib/pdf-learning-graph.ts", import.meta.url));
const evidence = (text, pageNumber = 1) => ({
  pageNumber, sourceWordIndexes: [0, 1], evidenceText: text,
  confidence: 0.94, bounds: { x: 0.1, y: 0.1, width: 0.3, height: 0.08 },
});
const node = (id, kind, text, documentId = "student-pdf-1") => ({
  id, documentId, kind, text, evidence: evidence(text), reviewState: "proposed",
});
const edge = (id, fromNodeId, toNodeId, relation, documentId = "student-pdf-1") => ({
  id, documentId, fromNodeId, toNodeId, relation,
  evidence: evidence("Source supports this proposed relation"), reviewState: "proposed",
});
const graph = (nodes, edges = []) => ({
  schemaVersion: 1, scope: "personal-pdf", documentId: "student-pdf-1", nodes, edges,
});

test("accepts a traceable proposed question, options, answer and explanation graph", () => {
  const result = graphModule.validatePdfLearningGraph(graph([
    node("q1", "question", "What is 2 + 2?"),
    node("o1", "option", "3"), node("o2", "option", "4"),
    node("a1", "answer", "4"), node("e1", "explanation", "Adding two and two gives four."),
  ], [
    edge("r1", "q1", "o1", "has-option"),
    edge("r2", "q1", "o2", "has-option"),
    edge("r3", "a1", "q1", "answers"),
    edge("r4", "e1", "a1", "explains"),
  ]));
  assert.deepEqual(result, []);
});

test("rejects cross-document nodes and edge endpoints", () => {
  const result = graphModule.validatePdfLearningGraph(graph([
    node("q1", "question", "Question"),
    node("a1", "answer", "Answer", "another-pdf"),
  ], [edge("r1", "a1", "q1", "answers")]));
  assert.ok(result.some((issue) => issue.code === "cross-document-link"));
});

test("rejects missing endpoints and incompatible relation types", () => {
  const result = graphModule.validatePdfLearningGraph(graph([
    node("term", "term", "Photosynthesis"),
    node("answer", "answer", "A response"),
  ], [
    edge("missing", "answer", "not-here", "answers"),
    edge("wrong", "answer", "term", "defines"),
  ]));
  assert.ok(result.some((issue) => issue.code === "missing-endpoint"));
  assert.ok(result.some((issue) => issue.code === "incompatible-relation"));
});

test("rejects invalid confidence, OCR indexes and page geometry", () => {
  const broken = node("n1", "paragraph", "Text");
  broken.evidence.confidence = 1.4;
  broken.evidence.sourceWordIndexes = [0, -2, 1.5];
  broken.evidence.bounds = { x: 0.9, y: 0.9, width: 0.4, height: 0.2 };
  const result = graphModule.validatePdfLearningGraph(graph([broken]));
  assert.ok(result.some((issue) => issue.code === "invalid-confidence"));
  assert.ok(result.some((issue) => issue.code === "invalid-word-index"));
  assert.ok(result.some((issue) => issue.code === "invalid-bounds"));
});

test("rejects cycles in the document hierarchy", () => {
  const result = graphModule.validatePdfLearningGraph(graph([
    node("s1", "section", "Section 1"),
    node("l1", "lesson", "Lesson 1"),
  ], [
    edge("r1", "s1", "l1", "contains"),
    edge("r2", "l1", "s1", "contains"),
  ]));
  assert.ok(result.some((issue) => issue.code === "hierarchy-cycle"));
});

test("rejects self-links and duplicate identifiers", () => {
  const result = graphModule.validatePdfLearningGraph(graph([
    node("q1", "question", "Question"),
    node("q1", "question", "Duplicate"),
  ], [edge("r1", "q1", "q1", "has-option")]));
  assert.ok(result.some((issue) => issue.code === "duplicate-node-id"));
  assert.ok(result.some((issue) => issue.code === "self-link"));
});

test("requires personal-pdf scope and supported schema version", () => {
  const invalid = { ...graph([]), scope: "official-curriculum", schemaVersion: 2 };
  const result = graphModule.validatePdfLearningGraph(invalid);
  assert.equal(result.length, 1);
  assert.equal(result[0].code, "invalid-graph");
});

test("allows review states without silently promoting proposed AI facts", () => {
  const proposed = node("q1", "question", "Question");
  proposed.reviewState = "proposed";
  const result = graphModule.validatePdfLearningGraph(graph([proposed]));
  assert.deepEqual(result, []);
  assert.equal(proposed.reviewState, "proposed");
});


test("rejects empty evidence text and duplicate OCR word references", () => {
  const broken = node("n1", "paragraph", "Text");
  broken.evidence.evidenceText = "   ";
  broken.evidence.sourceWordIndexes = [2, 2, 4];
  const result = graphModule.validatePdfLearningGraph(graph([broken]));
  assert.ok(result.some((issue) => issue.code === "empty-evidence"));
  assert.ok(result.some((issue) => issue.code === "duplicate-word-index"));
});

test("rejects learning nodes with blank labels", () => {
  const result = graphModule.validatePdfLearningGraph(graph([
    node("n1", "question", "   "),
  ]));
  assert.ok(result.some((issue) => issue.code === "empty-node-text"));
});
