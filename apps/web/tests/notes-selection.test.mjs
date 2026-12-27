import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadTypeScriptModule, loadTypeScriptSource } from "./helpers/load-typescript.mjs";

const selection = await loadTypeScriptModule(new URL("../src/lib/notes-selection.ts", import.meta.url));
const text = (id, x, y, width = 0.2, height = 0.08) => ({ id, type: "text", x, y, width, height, text: "ملاحظة", fontSize: 18, lineHeight: 1.4, fontWeight: 400, stylePreset: "body", color: "#17243b", align: "right", italic: false, underline: false, background: null });
const ink = (id, points) => ({ id, type: "ink", points, color: "#17243b", width: 4 });
const shape = { id: "shape-1", type: "shape", shape: "rectangle", x: 0.4, y: 0.4, width: 0.2, height: 0.15, controlPoints: [{ x: 0, y: 0 }, { x: 100, y: 100 }], color: "#17243b", strokeWidth: 3, confidence: 0.9, sourceStroke: ink("source-1", [{ x: 400, y: 400 }, { x: 600, y: 550 }]) };

test("lasso normalization removes invalid and near-duplicate samples and clamps to page", () => {
  assert.deepEqual(selection.normalizeLasso([{ x: -5, y: 5 }, { x: 0, y: 5.2 }, { x: 50, y: 50 }, { x: Infinity, y: 1 }]), [{ x: 0, y: 5 }, { x: 50, y: 50 }]);
});

test("point-in-polygon includes boundary points and excludes outside points", () => {
  const polygon = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }];
  assert.equal(selection.pointInLasso({ x: 50, y: 50 }, polygon), true);
  assert.equal(selection.pointInLasso({ x: 0, y: 50 }, polygon), true);
  assert.equal(selection.pointInLasso({ x: 120, y: 50 }, polygon), false);
});

test("lasso selects elements enclosed by or crossing its boundary", () => {
  const elements = [text("inside", 0.2, 0.2), text("outside", 0.8, 0.8), text("crossing", 0.45, 0.2, 0.3, 0.2)];
  const polygon = [{ x: 100, y: 100 }, { x: 600, y: 100 }, { x: 600, y: 600 }, { x: 100, y: 600 }];
  assert.deepEqual(selection.lassoSelectElements(elements, polygon), ["inside", "crossing"]);
});

test("lasso selects a stroke from its physical bounding box", () => {
  const elements = [ink("stroke", [{ x: 200, y: 200 }, { x: 400, y: 400 }]), ink("far", [{ x: 800, y: 800 }, { x: 900, y: 900 }])];
  assert.deepEqual(selection.lassoSelectElements(elements, [{ x: 150, y: 150 }, { x: 450, y: 150 }, { x: 450, y: 450 }, { x: 150, y: 450 }]), ["stroke"]);
});

test("group translation preserves element data and clamps at page edges", () => {
  const original = text("t", 0.8, 0.8);
  const moved = selection.translateNoteElement(original, { x: 400, y: 400 });
  assert.equal(moved.x, 0.8);
  assert.equal(moved.y, 0.92);
  assert.equal(original.x, 0.8);
  assert.equal(original.y, 0.8);
});

test("ink translation preserves pressure and moves all samples", () => {
  const original = ink("i", [{ x: 100, y: 200, pressure: 0.2 }, { x: 300, y: 400, pressure: 0.8 }]);
  const moved = selection.translateNoteElement(original, { x: 20, y: -30 });
  assert.deepEqual(moved.points, [{ x: 120, y: 170, pressure: 0.2 }, { x: 320, y: 370, pressure: 0.8 }]);
});

test("recognized shape translation also moves its retained source ink", () => {
  const moved = selection.translateNoteElement(shape, { x: 50, y: 25 });
  assert.equal(moved.x, 0.45);
  assert.ok(Math.abs(moved.y - 0.425) < 1e-9);
  assert.deepEqual(moved.sourceStroke.points, [{ x: 450, y: 425 }, { x: 650, y: 575 }]);
  assert.deepEqual(shape.sourceStroke.points[0], { x: 400, y: 400 });
});

test("duplicate selection creates independent IDs and offsets a group", () => {
  let next = 0;
  const copies = selection.duplicateNoteElements([text("a", 0.1, 0.1), shape], ["a", "shape-1"], () => "copy-" + (++next));
  assert.equal(copies.length, 2);
  assert.equal(copies[0].id, "copy-1");
  assert.equal(copies[1].id, "copy-2");
  assert.equal(copies[1].sourceStroke.id, "copy-3");
  assert.ok(Math.abs(copies[0].x - 0.124) < 1e-9);
  assert.ok(Math.abs(copies[1].x - 0.424) < 1e-9);
});

test("document budget check rejects invalid and over-limit duplication", () => {
  assert.equal(selection.isSelectionWithinDocumentBudget(8, 2, 10), true);
  assert.equal(selection.isSelectionWithinDocumentBudget(9, 2, 10), false);
  assert.equal(selection.isSelectionWithinDocumentBudget(-1, 1, 10), false);
});

test("selection bounds combine mixed text, ink and shape geometry", () => {
  const bounds = selection.getSelectionBounds([text("t", 0.1, 0.2, 0.2, 0.1), ink("i", [{ x: 500, y: 100 }, { x: 700, y: 300 }]), shape], ["t", "i", "shape-1"]);
  assert.equal(bounds.x, 100);
  assert.equal(bounds.y, 98);
  assert.equal(bounds.width, 602);
  assert.equal(bounds.height, 452);
});

test("selection bounds ignore unknown IDs and return null for an empty selection", () => {
  assert.equal(selection.getSelectionBounds([text("t", 0.1, 0.1)], ["missing"]), null);
  assert.equal(selection.getSelectionBounds([text("t", 0.1, 0.1)], []), null);
});

test("group duplication clamps one shared offset and preserves spacing at page edges", () => {
  let next = 0;
  const elements = [text("left", 0.8, 0.2, 0.1), text("right", 0.9, 0.2, 0.1)];
  const copies = selection.duplicateNoteElements(elements, ["left", "right"], () => "edge-" + (++next), 24);
  assert.equal(copies[0].x, 0.8);
  assert.equal(copies[1].x, 0.9);
  assert.ok(Math.abs((copies[1].x - copies[0].x) - 0.1) < 1e-9);
});

test("group resize scales text, ink, shapes and retained source ink from one shared anchor", () => {
  const outside = text("outside", 0.7, 0.7);
  const elements = [text("t", 0.2, 0.2, 0.2, 0.1), ink("i", [{ x: 400, y: 400, pressure: 0.7 }, { x: 500, y: 500, pressure: 0.9 }]), shape, outside];
  const result = selection.resizeNoteElements(elements, ["t", "i", "shape-1"], 1.5, 1.5, true);
  assert.ok(result);
  assert.equal(result.scaleX, 1.5);
  assert.equal(result.scaleY, 1.5);
  const resizedText = result.elements.find((item) => item.id === "t");
  assert.ok(Math.abs(resizedText.width - 0.3) < 1e-9);
  assert.ok(Math.abs(resizedText.height - 0.15) < 1e-9);
  assert.equal(resizedText.fontSize, 27);
  const resizedInk = result.elements.find((item) => item.id === "i");
  assert.deepEqual(resizedInk.points, [{ x: 500, y: 500, pressure: 0.7 }, { x: 650, y: 650, pressure: 0.9 }]);
  const resizedShape = result.elements.find((item) => item.id === "shape-1");
  assert.ok(Math.abs(resizedShape.width - 0.3) < 1e-9);
  assert.deepEqual(resizedShape.sourceStroke.points[0], { x: 500, y: 500 });
  assert.deepEqual(result.elements.find((item) => item.id === "outside"), outside);
  assert.equal(elements[0].width, 0.2);
});

test("group resize clamps growth to page bounds without distorting shared spacing", () => {
  const elements = [text("a", 0.8, 0.7, 0.1, 0.1), text("b", 0.9, 0.8, 0.08, 0.08)];
  const result = selection.resizeNoteElements(elements, ["a", "b"], 4, 4, true);
  assert.ok(result);
  assert.ok(result.bounds.x + result.bounds.width <= 1000.000001);
  assert.ok(result.bounds.y + result.bounds.height <= 1000.000001);
  assert.ok(result.scaleX < 4);
  assert.ok(result.scaleY < 4);
  assert.equal(result.scaleX, result.scaleY);
  const a = result.elements.find((item) => item.id === "a");
  const b = result.elements.find((item) => item.id === "b");
  assert.ok(Math.abs((b.x - a.x) / (0.9 - 0.8) - result.scaleX) < 1e-9);
});

test("group resize rejects empty or degenerate selections and sanitizes invalid scales", () => {
  assert.equal(selection.resizeNoteElements([text("t", 0.2, 0.2, 0, 0.1)], ["t"], 2, 2), null);
  assert.equal(selection.resizeNoteElements([text("t", 0.2, 0.2)], ["missing"], 2, 2), null);
  const result = selection.resizeNoteElements([text("t", 0.2, 0.2)], ["t"], Number.NaN, Number.POSITIVE_INFINITY);
  assert.ok(result);
  assert.equal(result.scaleX, 1);
  assert.equal(result.scaleY, 1);
});


test("duplicated vector shapes receive independent IDs for the shape and retained source stroke", async () => {
  const storageSource = (await readFile(new URL("../src/lib/notes/editor/storage.ts", import.meta.url), "utf8"))
    .replace(
      'import { normalizeNotebookFontSize, normalizeNotebookLineHeight } from "../../notebook-typography";',
      "const normalizeNotebookFontSize = (value) => Number.isFinite(value) ? value : 16; const normalizeNotebookLineHeight = (value) => Number.isFinite(value) ? value : 1.5;",
    );
  const storage = await loadTypeScriptSource(storageSource);
  let sequence = 0;
  const original = {
    id: "page-original",
    background: "dotted",
    elements: [{ ...shape, sourceStroke: { ...shape.sourceStroke, id: "source-original", points: shape.sourceStroke.points.map((point) => ({ ...point })) } }],
  };
  const copy = storage.clonePage(original, () => "copy-" + (++sequence));
  const copiedShape = copy.elements[0];

  assert.equal(copy.id, "copy-3");
  assert.equal(copiedShape.id, "copy-1");
  assert.equal(copiedShape.sourceStroke.id, "copy-2");
  assert.notEqual(copiedShape.id, copiedShape.sourceStroke.id);
  copiedShape.sourceStroke.points[0].x = 999;
  copiedShape.controlPoints[0].x = 50;
  assert.equal(original.elements[0].sourceStroke.points[0].x, 400);
  assert.equal(original.elements[0].controlPoints[0].x, 0);
});


test("mixed selection rotation preserves pressure, source geometry and independent originals", () => {
  const elements = [
    text("t", 0.2, 0.2, 0.2, 0.1),
    ink("i", [{ x: 450, y: 300, pressure: 0.25 }, { x: 550, y: 400, pressure: 0.9 }]),
    { ...shape, rotationDeg: 350, sourceStroke: ink("source", [{ x: 400, y: 400, pressure: 0.4 }, { x: 600, y: 550, pressure: 0.8 }]) },
    text("outside", 0.8, 0.8),
  ];
  const original = structuredClone(elements);
  const bounds = selection.getSelectionBounds(elements, ["t", "i", "shape-1"]);
  const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  const rotated = selection.rotateNoteElements(elements, ["t", "i", "shape-1"], 20);
  assert.ok(rotated);
  const rotatedText = rotated.find((item) => item.id === "t");
  const rotatedInk = rotated.find((item) => item.id === "i");
  const rotatedShape = rotated.find((item) => item.id === "shape-1");
  assert.equal(rotatedText.rotationDeg, 20);
  assert.equal(rotatedShape.rotationDeg, 10);
  const textCenter = { x: (elements[0].x + elements[0].width / 2) * 1000, y: (elements[0].y + elements[0].height / 2) * 1000 };
  const radiansForCenter = Math.PI / 9;
  const expectedTextCenter = {
    x: center.x + (textCenter.x - center.x) * Math.cos(radiansForCenter) - (textCenter.y - center.y) * Math.sin(radiansForCenter),
    y: center.y + (textCenter.x - center.x) * Math.sin(radiansForCenter) + (textCenter.y - center.y) * Math.cos(radiansForCenter),
  };
  assert.ok(Math.abs((rotatedText.x + rotatedText.width / 2) * 1000 - expectedTextCenter.x) < 1e-8);
  assert.ok(Math.abs((rotatedText.y + rotatedText.height / 2) * 1000 - expectedTextCenter.y) < 1e-8);
  assert.equal(rotatedInk.points[0].pressure, 0.25);
  assert.equal(rotatedShape.sourceStroke.points[1].pressure, 0.8);
  const radians = Math.PI / 9;
  const expectedX = center.x + (450 - center.x) * Math.cos(radians) - (300 - center.y) * Math.sin(radians);
  const expectedY = center.y + (450 - center.x) * Math.sin(radians) + (300 - center.y) * Math.cos(radians);
  assert.ok(Math.abs(rotatedInk.points[0].x - expectedX) < 1e-8);
  assert.ok(Math.abs(rotatedInk.points[0].y - expectedY) < 1e-8);
  assert.deepEqual(rotated.find((item) => item.id === "outside"), original.find((item) => item.id === "outside"));
  assert.deepEqual(elements, original);
});

test("rotated text and shape bounds use their visual axis-aligned envelope", () => {
  const item = { ...text("t", 0.2, 0.3, 0.4, 0.2), rotationDeg: 90 };
  const bounds = selection.getNoteElementBounds(item);
  assert.ok(Math.abs(bounds.width - 200) < 1e-8);
  assert.ok(Math.abs(bounds.height - 400) < 1e-8);
  assert.ok(Math.abs(bounds.x - 300) < 1e-8);
  assert.ok(Math.abs(bounds.y - 200) < 1e-8);
});

test("rotation rejects invalid requests and clamps the rotated group to page bounds", () => {
  const elements = [text("edge", 0.92, 0.92, 0.07, 0.07)];
  assert.equal(selection.rotateNoteElements(elements, ["edge"], Number.NaN), null);
  assert.equal(selection.rotateNoteElements(elements, ["missing"], 45), null);
  const rotated = selection.rotateNoteElements(elements, ["edge"], 45);
  assert.ok(rotated);
  const bounds = selection.getSelectionBounds(rotated, ["edge"]);
  assert.ok(bounds.x >= -1e-7);
  assert.ok(bounds.y >= -1e-7);
  assert.ok(bounds.x + bounds.width <= 1000.000001);
  assert.ok(bounds.y + bounds.height <= 1000.000001);
});


test("lasso uses the true rotated footprint instead of its larger axis-aligned envelope", () => {
  const rotated = { ...text("rotated", 0.3, 0.45, 0.4, 0.1), rotationDeg: 45 };
  const falsePositiveCorner = [{ x: 330, y: 330 }, { x: 350, y: 330 }, { x: 350, y: 350 }, { x: 330, y: 350 }];
  const visibleInterior = [{ x: 490, y: 440 }, { x: 510, y: 440 }, { x: 510, y: 460 }, { x: 490, y: 460 }];

  assert.deepEqual(selection.lassoSelectElements([rotated], falsePositiveCorner), []);
  assert.deepEqual(selection.lassoSelectElements([rotated], visibleInterior), ["rotated"]);
});

test("rotated footprint corners match the rendered rectangle rotation", () => {
  const rotated = { ...text("rotated", 0.3, 0.45, 0.4, 0.1), rotationDeg: 90 };
  const polygon = selection.getNoteElementPolygon(rotated);
  assert.ok(polygon);
  assert.ok(Math.abs(polygon[0].x - 550) < 1e-8);
  assert.ok(Math.abs(polygon[0].y - 300) < 1e-8);
  assert.ok(Math.abs(polygon[1].x - 550) < 1e-8);
  assert.ok(Math.abs(polygon[1].y - 700) < 1e-8);
});


test("precision hit testing chooses the nearest topmost overlapping object", () => {
  const lower = text("lower", 0.2, 0.2, 0.3, 0.2);
  const upper = text("upper", 0.2, 0.2, 0.3, 0.2);
  assert.equal(selection.hitTestNoteElements([lower, upper], { x: 300, y: 300 }), "upper");
  assert.equal(selection.hitTestNoteElements([lower, upper], { x: 300, y: 300 }, 0), "upper");
});

test("precision hit testing follows rotated text geometry, not its empty envelope", () => {
  const rotated = { ...text("rotated", 0.3, 0.45, 0.4, 0.1), rotationDeg: 45 };
  assert.equal(selection.hitTestNoteElements([rotated], { x: 330, y: 330 }, 2), null);
  assert.equal(selection.hitTestNoteElements([rotated], { x: 500, y: 500 }, 2), "rotated");
});

test("precision hit testing uses stroke distance and pressure-independent touch tolerance", () => {
  const stroke = ink("stroke", [{ x: 100, y: 100, pressure: 0.2 }, { x: 300, y: 100, pressure: 0.9 }]);
  assert.equal(selection.hitTestNoteElements([stroke], { x: 200, y: 108 }, 8), "stroke");
  assert.equal(selection.hitTestNoteElements([stroke], { x: 200, y: 120 }, 8), null);
  assert.equal(selection.hitTestNoteElements([stroke], { x: Number.NaN, y: 100 }), null);
});

test("precision hit testing follows a recognized shape source path instead of its empty interior", () => {
  const lineShape = {
    ...shape,
    shape: "line",
    sourceStroke: ink("line-source", [{ x: 400, y: 400 }, { x: 600, y: 550 }]),
  };
  assert.equal(selection.hitTestNoteElements([lineShape], { x: 500, y: 475 }, 5), "shape-1");
  assert.equal(selection.hitTestNoteElements([lineShape], { x: 590, y: 410 }, 5), null);
});


test("precision hit testing follows the editor's actual layer order across element types", () => {
  const topText = text("top-text", 0.4, 0.4, 0.2, 0.2);
  const laterShape = { ...shape, id: "later-shape", x: 0.4, y: 0.4, width: 0.2, height: 0.2 };
  assert.equal(selection.hitTestNoteElements([topText, laterShape], { x: 500, y: 475 }), "top-text");
  assert.equal(selection.hitTestNoteElements([laterShape, topText], { x: 500, y: 475 }), "top-text");
});
