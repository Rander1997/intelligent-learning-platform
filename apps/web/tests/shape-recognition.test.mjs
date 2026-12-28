import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const recognition = await loadTypeScriptModule(new URL("../src/lib/shape-recognition.ts", import.meta.url));

const polygonStroke = (vertices, samplesPerEdge = 8) => {
  const points = [];
  for (let index = 0; index < vertices.length; index += 1) {
    const start = vertices[index];
    const end = vertices[(index + 1) % vertices.length];
    for (let step = 0; step < samplesPerEdge; step += 1) {
      const t = step / samplesPerEdge;
      points.push({ x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t });
    }
  }
  points.push({ ...vertices[0] });
  return points;
};

const ellipseStroke = (rx, ry, count = 72) =>
  Array.from({ length: count + 1 }, (_, index) => {
    const angle = (index / count) * Math.PI * 2;
    return { x: 100 + Math.cos(angle) * rx, y: 100 + Math.sin(angle) * ry };
  });

test("recognizes a hand-drawn rectangle without changing its proportions", () => {
  const result = recognition.recognizeGeometry(polygonStroke([
    { x: 20, y: 30 }, { x: 180, y: 30 }, { x: 180, y: 110 }, { x: 20, y: 110 },
  ]));
  assert.equal(result?.shape, "rectangle");
  assert.ok(result.confidence >= 0.82);
  assert.ok(Math.abs(result.width / result.height - 2) < 0.08);
});

test("recognizes a square and triangle as distinct polygon families", () => {
  const square = recognition.recognizeGeometry(polygonStroke([
    { x: 30, y: 30 }, { x: 130, y: 30 }, { x: 130, y: 130 }, { x: 30, y: 130 },
  ]));
  const triangle = recognition.recognizeGeometry(polygonStroke([
    { x: 100, y: 15 }, { x: 185, y: 165 }, { x: 15, y: 165 },
  ]));
  assert.equal(square?.shape, "square");
  assert.equal(triangle?.shape, "triangle");
});

test("recognizes circles and ellipses using normalized radial fit", () => {
  assert.equal(recognition.recognizeGeometry(ellipseStroke(70, 70))?.shape, "circle");
  assert.equal(recognition.recognizeGeometry(ellipseStroke(90, 42))?.shape, "ellipse");
});

test("does not force an irregular quadrilateral into a diamond", () => {
  const result = recognition.recognizeGeometry(polygonStroke([
    { x: 25, y: 30 }, { x: 175, y: 45 }, { x: 145, y: 125 }, { x: 40, y: 105 },
  ]));
  assert.equal(result, null);
});

test("does not classify a short open U-shaped gesture as a closed polygon", () => {
  const result = recognition.recognizeGeometry([
    { x: 20, y: 20 }, { x: 20, y: 60 }, { x: 25, y: 100 },
    { x: 45, y: 120 }, { x: 80, y: 120 }, { x: 115, y: 100 },
    { x: 120, y: 60 }, { x: 120, y: 25 },
  ]);
  assert.equal(result, null);
});

test("rejects degenerate strokes and safely ignores non-finite samples", () => {
  assert.equal(recognition.recognizeGeometry(Array.from({ length: 12 }, (_, index) => ({ x: index, y: 0 }))), null);
  const triangle = polygonStroke([{ x: 10, y: 10 }, { x: 80, y: 10 }, { x: 80, y: 80 }]);
  assert.equal(recognition.recognizeGeometry([...triangle, { x: Number.NaN, y: 0 }])?.shape, "triangle");
});

test("preserves the actual orientation of a rotated rectangle in editable SVG points", () => {
  const angle = Math.PI / 6;
  const rotate = (x, y) => ({
    x: 100 + x * Math.cos(angle) - y * Math.sin(angle),
    y: 100 + x * Math.sin(angle) + y * Math.cos(angle),
  });
  const result = recognition.recognizeGeometry(polygonStroke([
    rotate(-80, -40), rotate(80, -40), rotate(80, 40), rotate(-80, 40),
  ]));
  assert.equal(result?.shape, "rectangle");
  assert.equal(result?.controlPoints?.length, 4);
  assert.ok(result.controlPoints.some((point) => Math.abs(point.x - 5) > 10 && Math.abs(point.y - 5) > 10));
});

test("recognizes a hand-drawn arrow and preserves both head wings in editable SVG geometry", () => {
  const stroke = [
    { x: 10, y: 50 },
    { x: 90, y: 50 },
    { x: 72, y: 30 },
    { x: 90, y: 50 },
    { x: 72, y: 70 },
  ];
  const result = recognition.recognizeGeometry(stroke);
  assert.equal(result?.shape, "arrow");
  assert.equal(result?.controlPoints?.length, 4);
  assert.equal(result.rotation, 0);
  const path = recognition.editableShapePath("arrow", result.controlPoints);
  assert.match(path, /M 0 50 L 100 50/);
  assert.match(path, /M 77\.5 0 L 100 50 L 77\.5 100/);
});

test("does not turn an ordinary V-shaped mark into an arrow", () => {
  const result = recognition.recognizeGeometry([
    { x: 20, y: 20 }, { x: 50, y: 70 }, { x: 80, y: 20 },
    { x: 50, y: 70 }, { x: 20, y: 20 },
  ]);
  assert.notEqual(result?.shape, "arrow");
});

test("recognizes an arrow when the learner draws the arrowhead before the shaft", () => {
  const result = recognition.recognizeGeometry([
    { x: 90, y: 50 },
    { x: 72, y: 30 },
    { x: 90, y: 50 },
    { x: 72, y: 70 },
    { x: 10, y: 50 },
  ]);
  assert.equal(result?.shape, "arrow");
  assert.equal(result?.controlPoints?.length, 4);
  const path = recognition.editableShapePath("arrow", result.controlPoints);
  assert.match(path, /M 0 50 L 100 50/);
});

test("recognizes a diagonal line and stores its true endpoints as editable points", () => {
  const result = recognition.recognizeGeometry(Array.from({ length: 30 }, (_, index) => ({
    x: 20 + index * 5,
    y: 40 + index * 2.5,
  })));
  assert.equal(result?.shape, "line");
  assert.equal(result?.controlPoints?.length, 2);
  assert.ok(Math.abs(result.controlPoints[0].x) < 1e-9);
  assert.ok(Math.abs(result.controlPoints[0].y) < 1e-9);
  assert.ok(Math.abs(result.controlPoints[1].x - 100) < 1e-9);
  assert.ok(Math.abs(result.controlPoints[1].y - 100) < 1e-9);
});

test("keeps nearly vertical lines centered inside their editable hit area", () => {
  const result = recognition.recognizeGeometry(Array.from({ length: 30 }, (_, index) => ({
    x: 100 + (index % 2) * 4,
    y: 20 + index * 5,
  })));
  assert.equal(result?.shape, "line");
  assert.equal(result?.controlPoints?.length, 2);
  assert.ok(result.controlPoints.every((point) => point.x > 0 && point.x < 100));
  assert.ok(result.controlPoints[0].y < result.controlPoints[1].y);
});

test("measures a right angle and returns an SVG arc and bisector label", () => {
  const result = recognition.measureThreePointAngle([
    { x: 10, y: 50 }, { x: 50, y: 50 }, { x: 50, y: 10 },
  ]);
  assert.ok(result);
  assert.equal(Math.round(result.degrees), 90);
  assert.match(result.arcPath, /^M .* A /);
  assert.ok(Number.isFinite(result.labelX));
  assert.ok(Number.isFinite(result.labelY));
});

test("measures obtuse angles and rejects degenerate angle points", () => {
  const obtuse = recognition.measureThreePointAngle([
    { x: 0, y: 0 }, { x: 50, y: 50 }, { x: 100, y: 20 },
  ]);
  assert.ok(obtuse);
  assert.ok(obtuse.degrees > 90 && obtuse.degrees < 180);
  assert.equal(recognition.measureThreePointAngle([{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 1, y: 1 }]), null);
  assert.equal(recognition.measureThreePointAngle([{ x: 0, y: 0 }, { x: 1, y: 1 }]), null);
});
