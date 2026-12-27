import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { loadTypeScriptModule, loadTypeScriptSource } from "./helpers/load-typescript.mjs";

const typography = await loadTypeScriptModule(new URL("../src/lib/notebook-typography.ts", import.meta.url));
let source = await readFile(new URL("../src/lib/notes/editor/storage.ts", import.meta.url), "utf8");
source = source.replace(
  'import { normalizeNotebookFontSize, normalizeNotebookLineHeight } from "../../notebook-typography";',
  `const DEFAULT_NOTEBOOK_TEXT_STYLE = { fontSize: 16, lineHeight: 1.55 };
const normalizeNotebookFontSize = ${typography.normalizeNotebookFontSize.toString()};
const normalizeNotebookLineHeight = ${typography.normalizeNotebookLineHeight.toString()};`,
);
const storage = await loadTypeScriptSource(source);

test("creates a new document with one blank dotted page", () => {
  const doc = storage.createEmptyDocument("math", "الرياضيات");
  assert.equal(doc.schemaVersion, 1);
  assert.equal(doc.subjectId, "math");
  assert.equal(doc.pages.length, 1);
  assert.equal(doc.pages[0].background, "dotted");
  assert.deepEqual(doc.pages[0].elements, []);
  assert.equal(doc.activePageId, doc.pages[0].id);
});

test("duplicates a page with fresh IDs while preserving editable content and source strokes", () => {
  const original = {
    id: "page-original",
    background: "grid",
    elements: [
      { id: "text-original", type: "text", x: .1, y: .1, width: .4, height: .05, text: "ملاحظة" },
      { id: "ink-original", type: "ink", points: [{ x: 1, y: 2, pressure: .5 }], color: "#17243b", width: 3 },
      { id: "shape-original", type: "shape", shape: "arrow", x: .1, y: .2, width: .3, height: .1, controlPoints: [{ x: 5, y: 50 }, { x: 95, y: 50 }], color: "#1565c0", strokeWidth: 3, confidence: .9, sourceStroke: { id: "shape-original", type: "ink", points: [{ x: 100, y: 200 }, { x: 400, y: 200 }], color: "#1565c0", width: 3 } },
    ],
  };
  let sequence = 0;
  const clone = storage.clonePage(original, () => "copy-" + (++sequence));
  assert.equal(clone.id, "copy-5");
  assert.equal(clone.background, "grid");
  assert.deepEqual(clone.elements.map((item) => item.id), ["copy-1", "copy-2", "copy-3"]);
  assert.equal(clone.elements[0].text, "ملاحظة");
  assert.notEqual(clone.elements[1].points, original.elements[1].points);
  assert.equal(clone.elements[2].sourceStroke.id, "copy-4");
  assert.notEqual(clone.elements[2].controlPoints, original.elements[2].controlPoints);
  assert.notEqual(clone.elements[2].sourceStroke.points, original.elements[2].sourceStroke.points);
});

test("creates independent pages with stable identifiers", () => {
  const first = storage.createPage("lined");
  const second = storage.createPage("grid");
  assert.equal(first.background, "lined");
  assert.equal(second.background, "grid");
  assert.notEqual(first.id, second.id);
});

test("normalizes malformed stored pages and bounds text content", () => {
  const normalized = storage.normalizeDocument({
    schemaVersion: 1,
    subjectId: "arabic",
    subjectName: "الأحياء",
    activePageId: "missing",
    pages: [{
      id: "page-1",
      background: "unknown",
      elements: [{ id: "text-1", type: "text", x: 4, y: 4, width: 4, height: 0, text: "x".repeat(21000), fontSize: 500, bold: true, lineHeight: 4 }],
    }],
  }, "arabic");
  assert.equal(normalized.pages[0].background, "dotted");
  assert.equal(normalized.activePageId, "page-1");
  assert.equal(normalized.pages[0].elements[0].x, 0.88);
  assert.equal(normalized.pages[0].elements[0].y, 0.965);
  assert.equal(normalized.pages[0].elements[0].fontSize, 72);
  assert.equal(normalized.pages[0].elements[0].lineHeight, 2.5);
  assert.equal(normalized.pages[0].elements[0].fontWeight, 700);
  assert.equal(normalized.pages[0].elements[0].text.length, 10000);
});

test("rejects data for a different notebook", () => {
  const doc = storage.createEmptyDocument("math", "الرياضيات");
  assert.equal(storage.normalizeDocument(doc, "physics"), null);
});

test("persists editable vector shapes with bounded control points and a reversible source stroke", () => {
  const normalized = storage.normalizeDocument({
    schemaVersion: 1,
    subjectId: "chemistry",
    subjectName: "الكيمياء",
    pages: [{ id: "page-shape", background: "grid", elements: [{
      id: "shape-1",
      type: "shape",
      shape: "arrow",
      x: 0.1,
      y: 0.2,
      width: 0.6,
      height: 0.2,
      controlPoints: [{ x: 5, y: 50 }, { x: 95, y: 50 }, { x: 70, y: 20 }, { x: 70, y: 80 }, { x: 999, y: 999 }],
      color: "#1565c0",
      strokeWidth: 3,
      confidence: 0.94,
      sourceStroke: {
        id: "shape-1",
        type: "ink",
        color: "#1565c0",
        width: 3,
        points: [{ x: 100, y: 200, pressure: 0.2 }, { x: 900, y: 200, pressure: 1 }],
      },
    }] }],
  }, "chemistry");
  const shape = normalized.pages[0].elements[0];
  assert.equal(shape.type, "shape");
  assert.equal(shape.shape, "arrow");
  assert.equal(shape.controlPoints.length, 5);
  assert.equal(shape.controlPoints[4].x, 110);
  assert.equal(shape.sourceStroke.points[0].pressure, 0.2);
  assert.equal(shape.sourceStroke.points[1].pressure, 1);
});

test("drops malformed shape records rather than trusting their geometry", () => {
  const normalized = storage.normalizeDocument({
    schemaVersion: 1,
    subjectId: "biology",
    subjectName: "الأحياء",
    pages: [{ id: "page-bad-shape", background: "plain", elements: [{
      id: "shape-bad",
      type: "shape",
      shape: "explosion",
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      controlPoints: [{ x: 0, y: 0 }, { x: 100, y: 100 }],
      color: "#123456",
      strokeWidth: 3,
      confidence: 0.99,
      sourceStroke: { id: "source", type: "ink", points: [{ x: 0, y: 0 }, { x: 10, y: 10 }] },
    }] }],
  }, "biology");
  assert.deepEqual(normalized.pages[0].elements, []);
});

test("preserves pressure-aware ink samples in page coordinates", () => {
  const normalized = storage.normalizeDocument({
    schemaVersion: 1,
    subjectId: "physics",
    subjectName: "الفيزياء",
    pages: [{ id: "page-ink", background: "plain", elements: [{
      id: "stroke-1", type: "ink", color: "#1565c0", width: 12,
      points: [{ x: 120, y: 240, pressure: 0.2 }, { x: 800, y: 900, pressure: 1 }],
    }] }],
  }, "physics");
  const stroke = normalized.pages[0].elements[0];
  assert.equal(stroke.width, 8);
  assert.equal(stroke.points[0].x, 120);
  assert.equal(stroke.points[0].pressure, 0.2);
  assert.equal(stroke.points[1].pressure, 1);
});
test("caps restored stroke samples at the same limit used by live capture", () => {
  const points = Array.from({ length: 12050 }, (_, index) => ({ x: index % 1000, y: (index * 3) % 1000, pressure: 0.5 }));
  const normalized = storage.normalizeDocument({
    schemaVersion: 1,
    subjectId: "english",
    subjectName: "اللغة الإنكليزية",
    pages: [{ id: "page-long-stroke", background: "plain", elements: [{
      id: "stroke-long", type: "ink", points, color: "#17243b", width: 3,
    }] }],
  }, "english");
  assert.equal(normalized.pages[0].elements[0].points.length, 12000);
});

