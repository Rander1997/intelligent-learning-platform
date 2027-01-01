import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const r = await loadTypeScriptModule(new URL("../src/lib/shape-recognition.ts", import.meta.url));
const path = (vertices, n = 25) => vertices.slice(1).flatMap(([x, y], i) => {
  const [px, py] = vertices[i];
  return Array.from({ length: n }, (_, k) => ({ x: px + (x - px) * (k + 1) / n, y: py + (y - py) * (k + 1) / n }));
});

test("single-barb and triangular-head arrows", () => {
  assert.equal(r.recognizeGeometry(path([[0, 100], [200, 100], [165, 70]]))?.shape, "arrow");
  assert.equal(r.recognizeGeometry(path([[0, 100], [200, 100], [170, 80], [170, 120], [200, 100]]))?.shape, "arrow");
});

test("a separate V completes an arrow, other strokes do not", () => {
  const start = { x: 0, y: 100 }, end = { x: 200, y: 100 };
  assert.equal(r.recognizeArrowHead(start, end, path([[170, 80], [202, 100], [170, 122]]))?.shape, "arrow");
  assert.equal(r.recognizeArrowHead(start, end, path([[30, 80], [0, 100], [30, 122]]))?.shape, "arrow");
  assert.equal(r.recognizeArrowHead(start, end, path([[100, 80], [130, 100], [100, 120]])), null);
  assert.equal(r.recognizeArrowHead(start, end, path([[200, 70], [200, 130]])), null);
});

test("stars are left as drawn and near-level lines are levelled", () => {
  assert.equal(r.recognizeGeometry(path([[100, 0], [130, 180], [0, 60], [200, 60], [70, 180], [100, 0]])), null);
  const line = r.recognizeGeometry(path([[0, 100], [200, 104]]));
  assert.equal(line?.shape, "line");
  assert.equal(line.controlPoints[0].y, line.controlPoints[1].y);
});
