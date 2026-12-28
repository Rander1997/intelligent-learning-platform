import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const strokes = await loadTypeScriptModule(new URL("../src/lib/stroke-processing.ts", import.meta.url));

test("stroke smoothing preserves endpoints and the original input", () => {
  const source = [{ x: 0, y: 0 }, { x: 5, y: 1 }, { x: 10, y: 0 }, { x: 15, y: 1 }];
  const snapshot = structuredClone(source);
  const result = strokes.prepareStrokePoints(source, 0.5);
  assert.deepEqual(result[0], source[0]);
  assert.deepEqual(result.at(-1), source.at(-1));
  assert.deepEqual(source, snapshot);
  assert.notDeepEqual(result[1], source[1]);
});

test("zero smoothing leaves the stroke geometry unchanged", () => {
  const source = [{ x: 0, y: 0 }, { x: 5, y: 3 }, { x: 10, y: 0 }];
  assert.deepEqual(strokes.prepareStrokePoints(source, 0), source);
});

test("strong smoothing does not round off intentional sharp corners", () => {
  const source = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 10 }];
  const result = strokes.prepareStrokePoints(source, 1);
  assert.deepEqual(result[1], source[1]);
  assert.deepEqual(result[2], source[2]);
});

test("duplicate and invalid samples are removed safely", () => {
  const result = strokes.prepareStrokePoints([
    { x: 0, y: 0 }, { x: 0.01, y: 0 }, { x: Number.NaN, y: 2 },
    { x: 5, y: 2 }, { x: 10, y: 0 },
  ]);
  assert.equal(result.length, 3);
  assert.ok(result.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)));
});

test("coalesced pointer samples are compacted without losing endpoints", () => {
  const result = strokes.appendStrokeSamples([{ x: 0, y: 0 }], [
    { x: 0.1, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }, { x: Number.NaN, y: 4 },
  ]);
  assert.deepEqual(result, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }]);
});

test("sample cap preserves gesture endpoints and bounded smoothing preferences", () => {
  const points = Array.from({ length: 150 }, (_, index) => ({ x: index, y: Math.sin(index / 5) }));
  const compact = strokes.appendStrokeSamples([], points, 0, 32);
  assert.equal(compact.length, 32);
  assert.deepEqual(compact[0], points[0]);
  assert.deepEqual(compact.at(-1), points.at(-1));
  assert.equal(strokes.normalizeStrokeSmoothing(0.567), 0.57);
  assert.equal(strokes.normalizeStrokeSmoothing(9), 1);
  assert.equal(strokes.normalizeStrokeSmoothing(-1), 0);
  assert.equal(strokes.normalizeStrokeSmoothing(Number.NaN), 0.25);
});


test("appendStrokeSamples preserves normalized pressure metadata", () => {
  const points = strokes.appendStrokeSamples([], [
    { x: 1, y: 2, pressure: 1.4 },
    { x: 3, y: 4, pressure: 0.25 },
    { x: 5, y: 6, pressure: Number.NaN },
  ]);
  assert.deepEqual(points, [
    { x: 1, y: 2, pressure: 1 },
    { x: 3, y: 4, pressure: 0.25 },
    { x: 5, y: 6 },
  ]);
});

test("display smoothing retains pressure metadata on each sample", () => {
  const points = strokes.prepareStrokePoints([
    { x: 0, y: 0, pressure: 0.2 },
    { x: 5, y: 1, pressure: 0.7 },
    { x: 10, y: 0, pressure: 1 },
  ], 0.5);
  assert.deepEqual(points.map((point) => point.pressure), [0.2, 0.7, 1]);
});

test("sample caps of zero and one never create undefined pointer samples", () => {
  const source = [{ x: 1, y: 2 }, { x: 3, y: 4 }, { x: 5, y: 6 }];
  assert.deepEqual(strokes.appendStrokeSamples(source, [], 0, 0), []);
  assert.deepEqual(strokes.appendStrokeSamples(source, [], 0, 1), [source[0]]);
});
