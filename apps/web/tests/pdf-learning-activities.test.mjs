import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const graphModule = await loadTypeScriptModule(new URL("../src/lib/pdf-learning-graph.ts", import.meta.url));
const activityModule = await loadTypeScriptModule(new URL("../src/lib/pdf-learning-activities.ts", import.meta.url));
const evidence = (text, confidence = 0.94, pageNumber = 1) => ({
  pageNumber, sourceWordIndexes: [0, 1], evidenceText: text, confidence,
});
const node = (id, kind, text, reviewState = "confirmed", confidence = 0.94) => ({
  id, documentId: "private-book-1", kind, text, evidence: evidence(text, confidence), reviewState,
});
const edge = (id, fromNodeId, toNodeId, relation, reviewState = "confirmed", confidence = 0.94) => ({
  id, documentId: "private-book-1", fromNodeId, toNodeId, relation,
  evidence: evidence("The source page connects these items.", confidence), reviewState,
});
const graph = (nodes, edges = []) => ({
  schemaVersion: 1, scope: "personal-pdf", documentId: "private-book-1", nodes, edges,
});
const completeGraph = () => graph([
  node("q1", "question", "What is the capital of France?"),
  node("o1", "option", "London"), node("o2", "option", "Paris"), node("o3", "option", "Rome"),
  node("a1", "answer", "Paris"), node("e1", "explanation", "Paris is the capital city of France."),
  node("t1", "term", "Photosynthesis"), node("d1", "definition", "The process plants use to convert light into chemical energy."),
], [
  edge("r1", "q1", "o1", "has-option"), edge("r2", "q1", "o2", "has-option"),
  edge("r3", "q1", "o3", "has-option"), edge("r4", "a1", "q1", "answers"),
  edge("r5", "e1", "a1", "explains"), edge("r6", "d1", "t1", "defines"),
]);

test("generates traceable MCQ, short-answer and flashcard candidates from confirmed graph only", () => {
  const result = activityModule.generatePdfLearningActivities(completeGraph());
  assert.deepEqual(result.activities.map((item) => item.kind), ["multiple-choice", "short-answer", "flashcard"]);
  const mcq = result.activities[0];
  assert.equal(mcq.expectedAnswer, "Paris");
  assert.deepEqual(mcq.options, ["London", "Paris", "Rome"]);
  assert.equal(mcq.reviewState, "proposed");
  assert.ok(mcq.evidence.some((item) => item.edgeIds.includes("r4")));
  assert.equal(result.activities[2].prompt, "Photosynthesis");
});

test("ignores unconfirmed nodes and relationships", () => {
  const source = completeGraph();
  source.nodes[4].reviewState = "proposed";
  const result = activityModule.generatePdfLearningActivities(source);
  assert.equal(result.activities.some((item) => item.kind === "multiple-choice"), false);
  assert.equal(result.activities.some((item) => item.kind === "short-answer"), false);
  assert.equal(result.activities.some((item) => item.kind === "flashcard"), true);
});

test("does not invent an answer when no confirmed answer edge exists", () => {
  const source = completeGraph();
  source.edges = source.edges.filter((item) => item.relation !== "answers");
  const result = activityModule.generatePdfLearningActivities(source);
  assert.equal(result.activities.some((item) => item.kind === "multiple-choice" || item.kind === "short-answer"), false);
  assert.equal(result.skipped.missingAnswer, 1);
});

test("rejects an answer that does not match exactly one confirmed option", () => {
  const source = completeGraph();
  source.nodes.find((item) => item.id === "a1").text = "Berlin";
  const result = activityModule.generatePdfLearningActivities(source, { includeShortAnswer: false });
  assert.equal(result.activities.some((item) => item.kind === "multiple-choice"), false);
  assert.equal(result.skipped.ambiguousAnswer, 1);
});

test("rejects duplicate or ambiguous confirmed answer edges", () => {
  const source = completeGraph();
  source.nodes.push(node("a2", "answer", "Rome"));
  source.edges.push(edge("r7", "a2", "q1", "answers"));
  const result = activityModule.generatePdfLearningActivities(source, { includeShortAnswer: false });
  assert.equal(result.activities.some((item) => item.kind === "multiple-choice"), false);
  assert.equal(result.skipped.ambiguousAnswer, 1);
});

test("skips low-confidence OCR evidence but allows manually confirmed evidence without a score", () => {
  const source = completeGraph();
  source.nodes.find((item) => item.id === "q1").evidence.confidence = 0.3;
  const result = activityModule.generatePdfLearningActivities(source);
  assert.equal(result.activities.some((item) => item.kind === "multiple-choice"), false);
  assert.ok(result.skipped.lowConfidence > 0);

  const manual = completeGraph();
  manual.nodes.forEach((item) => { item.evidence.confidence = null; });
  manual.edges.forEach((item) => { item.evidence.confidence = null; });
  const manualResult = activityModule.generatePdfLearningActivities(manual);
  assert.equal(manualResult.activities.length, 3);
});

test("deduplicates normalized prompts and stable IDs", () => {
  const source = completeGraph();
  source.nodes.push(node("q2", "question", " WHAT IS THE CAPITAL OF FRANCE?! "));
  source.nodes.push(node("a2", "answer", "Paris"));
  source.nodes.push(node("o4", "option", "Paris"));
  source.nodes.push(node("o5", "option", "Madrid"));
  source.edges.push(edge("r8", "q2", "o4", "has-option"), edge("r9", "q2", "o5", "has-option"), edge("r10", "a2", "q2", "answers"));
  const result = activityModule.generatePdfLearningActivities(source);
  const mcqs = result.activities.filter((item) => item.kind === "multiple-choice");
  assert.equal(mcqs.length, 1);
  assert.equal(result.skipped.duplicates, 1);
  assert.equal(mcqs[0].id, activityModule.generatePdfLearningActivities(source).activities.find((item) => item.kind === "multiple-choice").id);
});

test("rejects malformed graph scope and invalid confidence threshold", () => {
  const invalid = { ...completeGraph(), scope: "official-curriculum" };
  assert.equal(activityModule.generatePdfLearningActivities(invalid).activities.length, 0);
  assert.equal(activityModule.generatePdfLearningActivities(completeGraph(), { minimumConfidence: 2 }).activities.length, 0);
  assert.ok(graphModule.validatePdfLearningGraph(completeGraph()).length === 0);
});

test("keeps evidence page and OCR word references for every generated activity", () => {
  const result = activityModule.generatePdfLearningActivities(completeGraph());
  for (const activity of result.activities) {
    assert.equal(activity.documentId, "private-book-1");
    assert.ok(activity.evidence.length > 0);
    assert.ok(activity.evidence.every((item) => item.pageNumber === 1 && item.sourceWordIndexes.length === 2));
    assert.ok(activity.evidence.every((item) => item.documentId === "private-book-1"));
  }
});

test("does not expose options whose nodes are not confirmed", () => {
  const source = completeGraph();
  source.nodes.find((item) => item.id === "o1").reviewState = "proposed";
  const result = activityModule.generatePdfLearningActivities(source, { includeShortAnswer: false });
  const mcq = result.activities.find((item) => item.kind === "multiple-choice");
  assert.deepEqual(mcq.options, ["Paris", "Rome"]);
});

test("does not generate a short-answer key when multiple confirmed answers exist", () => {
  const source = completeGraph();
  source.nodes.push(node("a2", "answer", "Rome"));
  source.edges.push(edge("r7", "a2", "q1", "answers"));
  const result = activityModule.generatePdfLearningActivities(source, { includeMultipleChoice: false, includeFlashcards: false });
  assert.equal(result.activities.some((item) => item.kind === "short-answer"), false);
  assert.equal(result.skipped.ambiguousAnswer, 1);
});
