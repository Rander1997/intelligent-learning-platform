import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const engine = await loadTypeScriptModule(new URL("../src/lib/textbook-diagram-teaching-engine.ts", import.meta.url));
const page = {
  sourceId: "official-bio", pageNumber: 12, width: 1000, height: 1400,
  text: "The nucleus contains chromatin and a nucleolus. The nuclear envelope surrounds the nucleus.",
};
const evidence = (quote, region = { x: 0.1, y: 0.1, width: 0.2, height: 0.2 }) => ({
  sourceId: page.sourceId, pageNumber: page.pageNumber, modality: "text", quote, region,
});
const diagram = (overrides = {}) => ({
  schemaVersion: "textbook-diagram/1.0", id: "nucleus-diagram", lessonId: "lesson-1",
  kind: "anatomical", title: "Nucleus", sourceId: page.sourceId, pageNumber: page.pageNumber,
  pageWidth: page.width, pageHeight: page.height,
  nodes: [
    { id: "nucleus", kind: "part", label: "nucleus", evidence: [evidence("nucleus")], confidence: 0.98, explanationBlockIds: ["block-1"], shape: [
      { x: 0.2, y: 0.2 }, { x: 0.4, y: 0.2 }, { x: 0.4, y: 0.4 }, { x: 0.2, y: 0.4 },
    ] },
    { id: "chromatin", kind: "part", label: "chromatin", evidence: [evidence("chromatin")], confidence: 0.98, explanationBlockIds: ["block-1"] },
    { id: "nucleolus", kind: "part", label: "nucleolus", evidence: [evidence("nucleolus")], confidence: 0.98, explanationBlockIds: ["block-1"] },
  ],
  relations: [{ id: "contains-chromatin", fromNodeId: "nucleus", toNodeId: "chromatin",
    kind: "part-of", evidence: [evidence("contains chromatin")], confidence: 0.98, explanationBlockIds: ["block-1"] }],
  ...overrides,
});

test("compiles overview, isolated parts, relationships, reconstruction and recall", () => {
  const compiled = engine.compileTextbookDiagram("lesson-1", ["block-1"], page, diagram());
  assert.deepEqual(compiled.issues, []);
  assert.equal(compiled.steps.length, 10);
  assert.equal(compiled.steps[0].kind, "overview");
  assert.equal(compiled.steps[1].kind, "part-focus");
  assert.equal(compiled.steps[5].kind, "reconstruction");
  assert.equal(compiled.steps[8].kind, "active-recall");
  assert.equal(compiled.steps[9].kind, "answer-review");
  assert.equal(compiled.marks.filter((mark) => mark.kind === "label").length, 3);
  assert.deepEqual(compiled.marks.find((mark) => mark.kind === "region" && mark.nodeId === "nucleus").explanationBlockIds, ["block-1"]);
  assert.equal(compiled.marks.filter((mark) => mark.kind === "connector").length, 1);
  const connector = compiled.marks.find((mark) => mark.kind === "connector");
  assert.notDeepEqual(connector.from, connector.to);
});

test("rejects labels not literally supported by page evidence", () => {
  const invalid = diagram({ nodes: [{ id: "x", kind: "part", label: "mitochondria", evidence: [evidence("nucleus")], confidence: 0.98, explanationBlockIds: ["block-1"] }] });
  assert.ok(engine.inspectTextbookDiagram("lesson-1", ["block-1"], page, invalid)
    .some((item) => item.code === "node-label-not-grounded"));
});

test("rejects evidence from another page and quotations missing from extracted page text", () => {
  const invalid = diagram({ nodes: [{ id: "x", kind: "part", label: "nucleus", evidence: [
    { ...evidence("nucleus"), pageNumber: 99 },
  ], confidence: 0.98, explanationBlockIds: ["block-1"] }] });
  assert.ok(engine.inspectTextbookDiagram("lesson-1", ["block-1"], page, invalid)
    .some((item) => item.code === "evidence-page-mismatch"));
  const missing = diagram({ nodes: [{ id: "x", kind: "part", label: "nucleus", evidence: [evidence("not on page")], confidence: 0.98, explanationBlockIds: ["block-1"] }] });
  assert.ok(engine.inspectTextbookDiagram("lesson-1", ["block-1"], page, missing)
    .some((item) => item.code === "evidence-quote-not-found"));
});

test("rejects invalid page coordinates, regions and page dimensions", () => {
  const invalid = diagram({ nodes: [{ id: "x", kind: "part", label: "nucleus",
    evidence: [evidence("nucleus", { x: 0.9, y: 0.9, width: 0.5, height: 0.5 })], confidence: 0.98, explanationBlockIds: ["block-1"] }] });
  assert.ok(engine.inspectTextbookDiagram("lesson-1", ["block-1"], page, invalid)
    .some((item) => item.code === "invalid-diagram-node"));
  assert.ok(engine.inspectTextbookDiagram("lesson-1", ["block-1"], { ...page, width: 0 }, diagram())
    .some((item) => item.code === "invalid-source-page"));
});

test("rejects unknown relationship endpoints", () => {
  const invalid = diagram({ relations: [{ id: "bad", fromNodeId: "nucleus", toNodeId: "missing",
    kind: "flows-to", evidence: [evidence("contains chromatin")], confidence: 0.98, explanationBlockIds: ["block-1"] }] });
  assert.ok(engine.inspectTextbookDiagram("lesson-1", ["block-1"], page, invalid)
    .some((item) => item.code === "unknown-relation-node"));
});

test("rejects duplicate node and relation identities", () => {
  const base = diagram();
  const invalid = diagram({ nodes: [...base.nodes, { ...base.nodes[0] }],
    relations: [...base.relations, { ...base.relations[0] }] });
  const issues = engine.inspectTextbookDiagram("lesson-1", ["block-1"], page, invalid);
  assert.ok(issues.some((item) => item.code === "duplicate-node-id"));
  assert.ok(issues.some((item) => item.code === "duplicate-relation-id"));
});

test("teaching plan cannot refer to a missing block or diagram node", () => {
  const issues = engine.inspectDiagramTeachingPlan(diagram(), ["block-1"], [
    { id: "bad", kind: "part-focus", focusNodeIds: ["not-here"], focusRelationIds: [], explanationBlockIds: ["foreign-block"] },
  ]);
  assert.ok(issues.some((item) => item.code === "invalid-teaching-step"));
});

test("part-focus isolates one node and relationship steps require a relation", () => {
  const issues = engine.inspectDiagramTeachingPlan(diagram(), ["block-1"], [
    { id: "bad-part", kind: "part-focus", focusNodeIds: ["nucleus", "chromatin"], focusRelationIds: [], explanationBlockIds: ["block-1"] },
    { id: "bad-rel", kind: "relationship", focusNodeIds: ["nucleus"], focusRelationIds: [], explanationBlockIds: ["block-1"] },
  ]);
  assert.ok(issues.some((item) => item.code === "part-focus-not-isolated"));
  assert.ok(issues.some((item) => item.code === "relationship-step-without-relation"));
});

test("active recall hides labels while preserving the expected node set", () => {
  const compiled = engine.compileTextbookDiagram("lesson-1", ["block-1"], page, diagram());
  const state = engine.getDiagramTeachingStepState(compiled, compiled.steps.length - 2);
  assert.equal(state?.step.kind, "active-recall");
  assert.deepEqual(state?.hiddenNodeIds, ["nucleus", "chromatin", "nucleolus"]);
  assert.equal(state?.visibleMarks.some((mark) => mark.kind === "label"), false);
});

test("clamps navigation and fails closed for invalid compiled output", () => {
  const compiled = engine.compileTextbookDiagram("lesson-1", ["block-1"], page, diagram());
  assert.equal(engine.getDiagramTeachingStepState(compiled, 999)?.step.id, "answer-review");
  assert.equal(engine.getDiagramTeachingStepState({ ...compiled, issues: [{ code: "bad", message: "bad" }] }, 0), null);
});

test("rejects oversized diagrams and lesson mismatch", () => {
  const oversized = diagram({ nodes: Array.from({ length: 161 }, (_, i) => ({
    id: "n" + i, kind: "part", label: "nucleus", evidence: [evidence("nucleus")], confidence: 0.98, explanationBlockIds: ["block-1"],
  })) });
  assert.ok(engine.inspectTextbookDiagram("lesson-1", ["block-1"], page, oversized)
    .some((item) => item.code === "invalid-diagram-document"));
  assert.ok(engine.inspectTextbookDiagram("lesson-1", ["block-1"], page, diagram({ lessonId: "other" }))
    .some((item) => item.code === "invalid-diagram-document"));
});

test("creates a deterministic plan for a geography map as well as a science diagram", () => {
  const map = diagram({ kind: "geographical-map", title: "Map",
    nodes: [{ id: "river", kind: "landmark", label: "river", evidence: [evidence("river")], confidence: 0.98, explanationBlockIds: ["block-1"] }],
    relations: [] });
  assert.deepEqual(engine.createDiagramTeachingPlan(map, ["block-1"]),
    engine.createDiagramTeachingPlan(map, ["block-1"]));
  assert.equal(engine.createDiagramTeachingPlan(map, ["block-1"])[1].focusNodeIds[0], "river");
});


test("blocks low-confidence node and relationship extraction", () => {
  const lowNode = diagram({ nodes: [{ id: "x", kind: "part", label: "nucleus",
    evidence: [evidence("nucleus")], confidence: 0.4, explanationBlockIds: ["block-1"] }] });
  assert.ok(engine.inspectTextbookDiagram("lesson-1", ["block-1"], page, lowNode)
    .some((item) => item.code === "low-confidence-node"));
  const lowRelation = diagram({ relations: [{ id: "weak", fromNodeId: "nucleus", toNodeId: "chromatin",
    kind: "part-of", evidence: [evidence("contains chromatin")], confidence: 0.4, explanationBlockIds: ["block-1"] }] });
  assert.ok(engine.inspectTextbookDiagram("lesson-1", ["block-1"], page, lowRelation)
    .some((item) => item.code === "low-confidence-relation"));
});

test("part-focus preserves the full figure context but emphasizes only the selected label", () => {
  const compiled = engine.compileTextbookDiagram("lesson-1", ["block-1"], page, diagram());
  const state = engine.getDiagramTeachingStepState(compiled, 1);
  assert.equal(state?.visibleMarks.filter((mark) => mark.kind === "region").length, 3);
  assert.deepEqual(state?.visibleMarks.filter((mark) => mark.kind === "label").map((mark) => mark.nodeId), ["nucleus"]);
  assert.equal(state?.visibleMarks.some((mark) => mark.kind === "connector"), true);
});

test("compiled diagram preserves source page aspect ratio", () => {
  const compiled = engine.compileTextbookDiagram("lesson-1", ["block-1"], page, diagram());
  assert.ok(Math.abs(compiled.pageAspectRatio - (1000 / 1400)) < 1e-10);
});


test("reconstruction reveals the textbook figure progressively in a stable drawing order", () => {
  const compiled = engine.compileTextbookDiagram("lesson-1", ["block-1"], page, diagram());
  const firstRebuild = compiled.steps.findIndex((step) => step.kind === "reconstruction");
  const first = engine.getDiagramTeachingStepState(compiled, firstRebuild);
  const last = engine.getDiagramTeachingStepState(compiled, firstRebuild + 2);
  assert.equal(first?.visibleMarks.filter((mark) => mark.kind === "region").length, 1);
  assert.equal(first?.visibleMarks.filter((mark) => mark.kind === "label").length, 1);
  assert.equal(first?.visibleMarks.filter((mark) => mark.kind === "connector").length, 0);
  assert.equal(last?.visibleMarks.filter((mark) => mark.kind === "region").length, 3);
  assert.equal(last?.visibleMarks.filter((mark) => mark.kind === "connector").length, 1);
});


test("active recall suppresses explanation blocks until the explicit answer-review step", () => {
  const compiled = engine.compileTextbookDiagram("lesson-1", ["block-1"], page, diagram());
  const recall = compiled.steps.at(-2);
  const answer = compiled.steps.at(-1);
  assert.equal(recall.kind, "active-recall");
  assert.deepEqual(recall.explanationBlockIds, []);
  assert.equal(answer.kind, "answer-review");
  assert.ok(answer.explanationBlockIds.includes("block-1"));
});


test("rejects diagram parts and relations mapped to explanation blocks outside the selected lesson", () => {
  const base = diagram();
  const invalidNode = diagram({ nodes: base.nodes.map((node, index) =>
    index === 0 ? { ...node, explanationBlockIds: ["foreign-block"] } : node) });
  const invalidRelation = diagram({ relations: [{ ...base.relations[0], explanationBlockIds: ["foreign-block"] }] });
  assert.ok(engine.inspectTextbookDiagram("lesson-1", ["block-1"], page, invalidNode)
    .some((item) => item.code === "invalid-diagram-node"));
  assert.ok(engine.inspectTextbookDiagram("lesson-1", ["block-1"], page, invalidRelation)
    .some((item) => item.code === "invalid-diagram-relation"));
});


test("keeps maximum-size diagram teaching plans within the validated step limit", () => {
  const nodes = Array.from({ length: 160 }, (_, index) => ({
    id: "node-" + index,
    kind: "part",
    label: "nucleus",
    evidence: [evidence("nucleus")],
    confidence: 0.98,
    explanationBlockIds: ["block-1"],
  }));
  const relations = Array.from({ length: 320 }, (_, index) => ({
    id: "relation-" + index,
    fromNodeId: "node-" + (index % 160),
    toNodeId: "node-" + ((index + 1) % 160),
    kind: "connects-to",
    evidence: [evidence("contains chromatin")],
    confidence: 0.98,
    explanationBlockIds: ["block-1"],
  }));
  const largePage = { ...page, text: page.text + " nucleus" };
  const largeDiagram = diagram({ nodes, relations });
  const plan = engine.createDiagramTeachingPlan(largeDiagram, ["block-1"]);
  assert.ok(plan.length <= 500);
  assert.equal(engine.inspectDiagramTeachingPlan(largeDiagram, ["block-1"], plan).length, 0);
  const compiled = engine.compileTextbookDiagram("lesson-1", ["block-1"], largePage, largeDiagram);
  assert.deepEqual(compiled.issues, []);
  assert.ok(compiled.steps.length <= 500);
});


test("uses one canonical polygon validator even when diagram compilation bypasses OCR extraction", () => {
  const invalid = diagram({ nodes: diagram().nodes.map((node, index) => index === 0 ? {
    ...node,
    shape: [{x:0.1,y:0.1},{x:0.3,y:0.3},{x:0.1,y:0.3},{x:0.3,y:0.1}],
  } : node) });
  assert.equal(engine.isSimpleDiagramPolygon(invalid.nodes[0].shape), false);
  assert.ok(engine.inspectTextbookDiagram("lesson-1", ["block-1"], page, invalid)
    .some((item) => item.code === "invalid-diagram-node"));
  assert.ok(engine.compileTextbookDiagram("lesson-1", ["block-1"], page, invalid).issues.length > 0);
});

test("accepts a valid concave simple polygon without requiring convexity", () => {
  const concave = [
    {x:0.1,y:0.1},{x:0.4,y:0.1},{x:0.25,y:0.2},{x:0.4,y:0.4},{x:0.1,y:0.4},
  ];
  assert.equal(engine.isSimpleDiagramPolygon(concave), true);
});
