import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const engine = await loadTypeScriptModule(new URL("../src/lib/lesson-visual-construction-engine.ts", import.meta.url));
const evidence = ["block-1"];
const point = (id, x, y, visibleFromStep = 0) => ({
  id, type: "point", at: { x, y }, sourceBlockIds: evidence, visibleFromStep,
});
const doc = (constructions, overrides = {}) => ({
  schemaVersion: "lesson-geometry/1.0", lessonId: "lesson-1", stepCount: 6, constructions, ...overrides,
});

test("compiles a source-linked triangle construction into normalized primitives", () => {
  const compiled = engine.compileGeometryConstruction("lesson-1", evidence, doc([
    point("A", 0.1, 0.2), point("B", 0.8, 0.2), point("C", 0.4, 0.8),
    { id: "triangle", type: "polygon", points: ["A", "B", "C"], sourceBlockIds: evidence, visibleFromStep: 3 },
  ]));
  assert.equal(compiled.issues.length, 0);
  assert.equal(compiled.primitives.length, 4);
  assert.equal(engine.getGeometryConstructionState(compiled, 2).length, 3);
  assert.equal(engine.getGeometryConstructionState(compiled, 3).length, 4);
});

test("rejects a lesson mismatch and unknown source evidence", () => {
  const invalid = doc([point("A", 0.2, 0.2)], { lessonId: "other" });
  assert.ok(engine.inspectGeometryConstruction("lesson-1", evidence, invalid).some((issue) => issue.code === "invalid-document"));
  const missing = doc([{ ...point("A", 0.2, 0.2), sourceBlockIds: ["missing"] }]);
  assert.ok(engine.inspectGeometryConstruction("lesson-1", evidence, missing).some((issue) => issue.code === "unknown-source-block"));
});

test("rejects duplicate IDs and forward dependencies", () => {
  const invalid = doc([
    { id: "AB", type: "segment", from: "A", to: "B", sourceBlockIds: evidence, visibleFromStep: 0 },
    point("A", 0.1, 0.1), point("B", 0.8, 0.8),
    point("A", 0.2, 0.2),
  ]);
  const issues = engine.inspectGeometryConstruction("lesson-1", evidence, invalid);
  assert.ok(issues.some((issue) => issue.code === "invalid-dependency-order"));
  assert.ok(issues.some((issue) => issue.code === "duplicate-id"));
});

test("rejects out-of-range coordinates, non-finite radius and invalid step numbers", () => {
  const invalid = doc([
    point("A", 1.2, 0.2),
    { id: "circle", type: "circle", center: "A", radius: Number.POSITIVE_INFINITY, sourceBlockIds: evidence, visibleFromStep: 8 },
  ]);
  assert.ok(engine.inspectGeometryConstruction("lesson-1", evidence, invalid).some((issue) => issue.code === "invalid-construction"));
});

test("rejects zero-length segments", () => {
  const invalid = doc([point("A", 0.4, 0.4), point("B", 0.4, 0.4),
    { id: "AB", type: "segment", from: "A", to: "B", sourceBlockIds: evidence, visibleFromStep: 0 }]);
  assert.ok(engine.inspectGeometryConstruction("lesson-1", evidence, invalid).some((issue) => issue.code === "degenerate-line"));
});

test("constructs parallel and perpendicular lines from declared line geometry", () => {
  const compiled = engine.compileGeometryConstruction("lesson-1", evidence, doc([
    point("A", 0.1, 0.3), point("B", 0.8, 0.3), point("P", 0.5, 0.7),
    { id: "AB", type: "line", from: "A", to: "B", sourceBlockIds: evidence, visibleFromStep: 1 },
    { id: "parallel", type: "parallel", through: "P", toLineId: "AB", sourceBlockIds: evidence, visibleFromStep: 2 },
    { id: "perp", type: "perpendicular", through: "P", toLineId: "AB", sourceBlockIds: evidence, visibleFromStep: 3 },
  ]));
  assert.equal(compiled.issues.length, 0);
  const parallel = compiled.primitives.find((item) => item.id === "parallel");
  const perpendicular = compiled.primitives.find((item) => item.id === "perp");
  assert.equal(parallel?.kind, "path");
  assert.equal(perpendicular?.kind, "path");
  if (parallel?.kind === "path" && perpendicular?.kind === "path") {
    const pdx = parallel.points[1].x - parallel.points[0].x;
    const pdy = parallel.points[1].y - parallel.points[0].y;
    const qdx = perpendicular.points[1].x - perpendicular.points[0].x;
    const qdy = perpendicular.points[1].y - perpendicular.points[0].y;
    assert.ok(Math.abs(pdx * qdx + pdy * qdy) < 1e-8);
  }
});

test("rejects non-line dependencies for parallel/perpendicular constructions", () => {
  const invalid = doc([point("A", 0.1, 0.1),
    { id: "bad", type: "parallel", through: "A", toLineId: "A", sourceBlockIds: evidence, visibleFromStep: 1 }]);
  assert.ok(engine.inspectGeometryConstruction("lesson-1", evidence, invalid).some((issue) => issue.code === "invalid-line-dependency"));
});

test("rejects degenerate angles and zero-area polygons", () => {
  const invalid = doc([point("V", 0.5, 0.5), point("A", 0.2, 0.5), point("B", 0.8, 0.5),
    point("C", 0.1, 0.1), point("D", 0.2, 0.2), point("E", 0.3, 0.3),
    { id: "angle", type: "angle", vertex: "V", from: "A", to: "B", sourceBlockIds: evidence, visibleFromStep: 1 },
    { id: "flat", type: "polygon", points: ["C", "D", "E"], sourceBlockIds: evidence, visibleFromStep: 2 }]);
  const issues = engine.inspectGeometryConstruction("lesson-1", evidence, invalid);
  assert.ok(issues.some((issue) => issue.code === "degenerate-angle"));
  assert.ok(issues.some((issue) => issue.code === "degenerate-polygon"));
});

test("supports labels and textbook-authored measurements without calculating or inventing values", () => {
  const compiled = engine.compileGeometryConstruction("lesson-1", evidence, doc([
    point("A", 0.2, 0.3),
    { id: "label-A", type: "label", targetId: "A", text: "A", sourceBlockIds: evidence, visibleFromStep: 1 },
    { id: "measure", type: "measurement", targetId: "A", value: "5", unit: "cm", sourceBlockIds: evidence, visibleFromStep: 2 },
  ]));
  assert.equal(compiled.issues.length, 0);
  const measurement = compiled.primitives.find((item) => item.id === "measure");
  assert.equal(measurement?.kind, "measurement");
  if (measurement?.kind === "measurement") assert.equal(measurement.text, "5 cm");
});

test("reduced motion preserves construction information and removes ghost emphasis", () => {
  const compiled = engine.compileGeometryConstruction("lesson-1", evidence, doc([
    { ...point("A", 0.2, 0.3), emphasis: "ghost" },
  ]));
  assert.equal(engine.getGeometryConstructionState(compiled, 0, true)[0].emphasis, "none");
});

test("fails closed for oversized and malformed documents", () => {
  const invalid = doc(Array.from({ length: 251 }, (_, index) => point("P" + index, 0.2, 0.2)));
  assert.ok(engine.inspectGeometryConstruction("lesson-1", evidence, invalid).some((issue) => issue.code === "invalid-document"));
  assert.deepEqual(engine.compileGeometryConstruction("lesson-1", evidence, null).primitives, []);
});

test("does not expose constructions before their authored reveal step", () => {
  const compiled = engine.compileGeometryConstruction("lesson-1", evidence, doc([
    point("A", 0.2, 0.2), { id: "label", type: "label", targetId: "A", text: "A",
      sourceBlockIds: evidence, visibleFromStep: 4 },
  ]));
  assert.equal(engine.getGeometryConstructionState(compiled, 3).length, 1);
  assert.equal(engine.getGeometryConstructionState(compiled, 4).length, 2);
});

test("rejects a segment that references non-point construction objects", () => {
  const invalid = doc([
    point("A", 0.1, 0.1),
    { id: "label", type: "label", targetId: "A", text: "A", sourceBlockIds: evidence, visibleFromStep: 0 },
    { id: "bad-segment", type: "segment", from: "A", to: "label", sourceBlockIds: evidence, visibleFromStep: 1 },
  ]);
  assert.ok(engine.inspectGeometryConstruction("lesson-1", evidence, invalid)
    .some((issue) => issue.code === "invalid-point-dependency"));
});

test("fails closed when geometry snapshot inputs are malformed or tampered", () => {
  assert.deepEqual(engine.getGeometryConstructionState(null, 0), []);
  assert.deepEqual(engine.getGeometryConstructionState({ issues: [], stepCount: 3, primitives: [] }, 0), []);
  const valid = engine.compileGeometryConstruction("lesson-1", evidence, doc([
    point("A", 0.2, 0.2),
    point("B", 0.8, 0.8, 1),
    { id: "AB", type: "segment", from: "A", to: "B", sourceBlockIds: evidence, visibleFromStep: 2 },
  ]));
  const tampered = structuredClone(valid);
  tampered.primitives[0].x = 9;
  assert.deepEqual(engine.getGeometryConstructionState(tampered, 0), []);
  const duplicate = structuredClone(valid);
  duplicate.primitives[1].id = duplicate.primitives[0].id;
  assert.deepEqual(engine.getGeometryConstructionState(duplicate, 0), []);
});

test("reduced motion only activates for an explicit boolean true", () => {
  const valid = engine.compileGeometryConstruction("lesson-1", evidence, doc([
    { ...point("A", 0.2, 0.2), emphasis: "ghost" },
  ]));
  assert.equal(engine.getGeometryConstructionState(valid, 0, "true")[0].emphasis, "ghost");
  assert.equal(engine.getGeometryConstructionState(valid, 0, true)[0].emphasis, "none");
});

test("rejects malformed source registries before geometry inspection", () => {
  assert.ok(engine.inspectGeometryConstruction("lesson-1", null, doc([point("A", 0.2, 0.2)]))
    .some((issue) => issue.code === "invalid-lesson-evidence"));
});



test("rejects restored annotations with missing or chained targets", () => {
  const valid = engine.compileGeometryConstruction("lesson-1", evidence, doc([
    point("A", 0.2, 0.3),
    { id: "label-A", type: "label", targetId: "A", text: "A", sourceBlockIds: evidence, visibleFromStep: 1 },
  ]));
  const missing = structuredClone(valid);
  missing.primitives[1].targetId = "missing";
  assert.deepEqual(engine.getGeometryConstructionState(missing, 1), []);
  const chained = structuredClone(valid);
  chained.primitives[1].targetId = "label-A";
  assert.deepEqual(engine.getGeometryConstructionState(chained, 1), []);
});


test("rejects impossible closed paths in restored geometry snapshots", () => {
  const valid = engine.compileGeometryConstruction("lesson-1", evidence, doc([
    point("A", 0.2, 0.3), point("B", 0.8, 0.3),
    { id: "AB", type: "segment", from: "A", to: "B", sourceBlockIds: evidence, visibleFromStep: 0 },
  ]));
  const tampered = structuredClone(valid);
  const path = tampered.primitives.find((item) => item.kind === "path");
  path.closed = true;
  assert.deepEqual(engine.getGeometryConstructionState(tampered, 0), []);
});
