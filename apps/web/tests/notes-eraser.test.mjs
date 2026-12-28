import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const eraser = await loadTypeScriptModule(new URL("../src/lib/notes-eraser.ts", import.meta.url));
const stroke = {
  id: "stroke-1",
  type: "ink",
  color: "#17243b",
  width: 2,
  points: [
    { x: 0, y: 50, pressure: 0.2 },
    { x: 25, y: 50, pressure: 0.4 },
    { x: 50, y: 50, pressure: 0.6 },
    { x: 75, y: 50, pressure: 0.8 },
    { x: 100, y: 50, pressure: 1 },
  ],
};

test("erasing the middle of a stroke preserves two clean fragments and the original data", () => {
  const snapshot = structuredClone(stroke);
  const fragments = eraser.eraseStrokeAtPoint(stroke, { x: 50, y: 50 }, 8);
  assert.equal(fragments.length, 2);
  assert.deepEqual(fragments[0].points[0], stroke.points[0]);
  assert.ok(fragments[0].points.at(-1).x < 50);
  assert.ok(fragments[1].points[0].x > 50);
  assert.deepEqual(fragments[1].points.at(-1), stroke.points.at(-1));
  assert.deepEqual(stroke, snapshot);
});

test("eraser removes a complete short stroke when its full path is covered", () => {
  const fragments = eraser.eraseStrokeAtPoint(stroke, { x: 50, y: 50 }, 80);
  assert.deepEqual(fragments, []);
});

test("eraser leaves a distant stroke unchanged", () => {
  const fragments = eraser.eraseStrokeAtPoint(stroke, { x: 50, y: 90 }, 5);
  assert.equal(fragments.length, 1);
  assert.deepEqual(fragments[0].points, stroke.points);
  assert.equal(fragments[0].id, stroke.id);
});

test("eraser handles a single-point mark and zero radius safely", () => {
  const dot = { ...stroke, points: [{ x: 12, y: 12, pressure: 0.7 }] };
  assert.deepEqual(eraser.eraseStrokeAtPoint(dot, { x: 12, y: 12 }, 0), []);
  assert.equal(eraser.eraseStrokeAtPoint(dot, { x: 30, y: 30 }, 0).length, 1);
});

test("hit testing includes the rendered stroke width", () => {
  assert.equal(eraser.isPointNearStroke(stroke, { x: 50, y: 52 }, 1), true);
  assert.equal(eraser.isPointNearStroke(stroke, { x: 50, y: 60 }, 1), false);
});

test("eraser computes smooth cut points even when the brush crosses between sparse samples", () => {
  const sparse = { ...stroke, points: [{ x: 0, y: 0, pressure: 0.2 }, { x: 100, y: 0, pressure: 0.8 }] };
  const fragments = eraser.eraseStrokeAtPoint(sparse, { x: 50, y: 0 }, 10);
  assert.equal(fragments.length, 2);
  assert.ok(Math.abs(fragments[0].points.at(-1).x - 40) < 0.001);
  assert.ok(Math.abs(fragments[1].points[0].x - 60) < 0.001);
  assert.ok(Math.abs(fragments[0].points.at(-1).pressure - 0.44) < 0.001);
  assert.ok(Math.abs(fragments[1].points[0].pressure - 0.56) < 0.001);
});

test("each newly created fragment receives an independent stable identifier", () => {
  const fragments = eraser.eraseStrokeAtPoint(stroke, { x: 50, y: 50 }, 8);
  assert.notEqual(fragments[0].id, fragments[1].id);
  assert.equal(fragments[0].id, stroke.id);
});

test("eraser remains circular in physical pixels on a non-square page", () => {
  const closeVertically = { ...stroke, points: [{ x: 50, y: 62 }] };
  const outsideVertically = { ...stroke, points: [{ x: 50, y: 64 }] };
  assert.deepEqual(eraser.eraseStrokeAtPoint(closeVertically, { x: 50, y: 50 }, 10, 0.7778), []);
  assert.equal(eraser.eraseStrokeAtPoint(outsideVertically, { x: 50, y: 50 }, 10, 0.7778).length, 1);
});
