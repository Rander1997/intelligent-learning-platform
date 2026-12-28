import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadTypeScriptSource } from "./helpers/load-typescript.mjs";

let source = await readFile(new URL("../src/lib/notes/editor/shapes.ts", import.meta.url), "utf8");
source = source.replace(
  'import { editableShapePath, recognizeGeometry, type RecognizedGeometry } from "../../shape-recognition";',
  `type RecognizedGeometry = { shape: "line" | "arrow" | "arc" | "curve" | "ellipse" | "circle" | "rectangle" | "square" | "triangle" | "diamond" | "pentagon" | "hexagon"; controlPoints?: Array<{x:number;y:number}>; centerX:number; centerY:number; width:number; height:number; rotation:number; confidence:number };
let testGeometry = null;
const recognizeGeometry = () => testGeometry;
export function setTestGeometry(value) { testGeometry = value; }
const editableShapePath = (_shape, points) => points.map((point) => point.x + "," + point.y).join(" ");`,
);
const shapes = await loadTypeScriptSource(source);

const stroke = {
  id: "stroke-1",
  type: "ink",
  points: [{ x: 100, y: 150, pressure: 0.2 }, { x: 500, y: 250, pressure: 0.7 }, { x: 900, y: 150, pressure: 1 }],
  color: "#1565c0",
  width: 3.5,
};

const geometry = {
  shape: "arrow",
  controlPoints: [{ x: 5, y: 50 }, { x: 95, y: 50 }, { x: 72, y: 20 }, { x: 72, y: 80 }],
  centerX: 500,
  centerY: 200,
  width: 800,
  height: 100,
  rotation: 0,
  confidence: 0.94,
};

test("creates a vector shape while preserving the untouched original ink", () => {
  const shape = shapes.shapeElementFromRecognition(stroke, geometry);
  assert.equal(shape.type, "shape");
  assert.equal(shape.shape, "arrow");
  assert.equal(shape.confidence, 0.94);
  assert.equal(shape.x, 0.1);
  assert.equal(shape.y, 0.15);
  assert.equal(shape.width, 0.8);
  assert.equal(shape.height, 0.1);
  assert.deepEqual(shape.sourceStroke, stroke);
  assert.notEqual(shape.sourceStroke.points, stroke.points);
});

test("restores the exact source stroke as a fresh object", () => {
  const shape = shapes.shapeElementFromRecognition(stroke, geometry);
  const restored = shapes.restoreShapeSource(shape);
  assert.deepEqual(restored, stroke);
  assert.notEqual(restored, shape.sourceStroke);
  assert.notEqual(restored.points, shape.sourceStroke.points);
});

test("maps dragged page coordinates back into editable local control points", () => {
  const shape = shapes.shapeElementFromRecognition(stroke, geometry);
  const point = shapes.shapePointFromPage(shape, 480, 220, { left: 0, top: 0, width: 1000, height: 1000 });
  assert.ok(Math.abs(point.x - 47.5) < 1e-9);
  assert.ok(Math.abs(point.y - 70) < 1e-9);
});

test("creates a path from the current editable control points", () => {
  const shape = shapes.shapeElementFromRecognition(stroke, geometry);
  assert.equal(shapes.shapeSvgPath(shape), "5,50 95,50 72,20 72,80");
});

test("automatic conversion respects its confidence gate while manual conversion can be explicit", () => {
  shapes.setTestGeometry({ ...geometry, confidence: 0.84 });
  assert.equal(shapes.recognizeInkStroke(stroke), null);
  const manuallyAccepted = shapes.recognizeInkStroke(stroke, 0.8);
  assert.equal(manuallyAccepted?.shape, "arrow");
  shapes.setTestGeometry({ ...geometry, confidence: 0.9 });
  assert.equal(shapes.recognizeInkStroke(stroke)?.confidence, 0.9);
});


test("shape conversion ignores malformed samples for geometry but retains the exact source payload", () => {
  const malformed = {
    ...stroke,
    points: [
      { x: Number.NaN, y: 0 },
      { x: 100, y: 150, pressure: 0.2 },
      { x: 500, y: 250, pressure: 0.7 },
      { x: Number.POSITIVE_INFINITY, y: 20 },
      { x: 900, y: 150, pressure: 1 },
    ],
  };
  const shape = shapes.shapeElementFromRecognition(malformed, geometry);
  assert.equal(shape.x, 0.1);
  assert.equal(shape.y, 0.15);
  assert.deepEqual(shape.sourceStroke, malformed);
  assert.ok(shape.controlPoints.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)));
});

test("shape conversion falls back from invalid control points and normalizes unsafe metadata", () => {
  const unsafeGeometry = {
    ...geometry,
    controlPoints: [{ x: Number.NaN, y: 50 }, { x: 95, y: Number.POSITIVE_INFINITY }],
    confidence: Number.NaN,
  };
  const unsafeStroke = { ...stroke, width: Number.NaN };
  const shape = shapes.shapeElementFromRecognition(unsafeStroke, unsafeGeometry);
  assert.equal(shape.controlPoints.length, 2);
  assert.ok(shape.controlPoints.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)));
  assert.equal(shape.confidence, 0);
  assert.equal(shape.strokeWidth, 2);
});

test("invalid confidence thresholds use the safe default instead of bypassing the gate", () => {
  shapes.setTestGeometry({ ...geometry, confidence: 0.84 });
  assert.equal(shapes.recognizeInkStroke(stroke, Number.NaN), null);
  assert.equal(shapes.recognizeInkStroke(stroke, Number.POSITIVE_INFINITY), null);
  assert.equal(shapes.recognizeInkStroke(stroke, 0.8)?.shape, "arrow");
});
