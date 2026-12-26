import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const geometry = await loadTypeScriptModule(new URL("../src/lib/notes/editor/geometry.ts", import.meta.url));

test("a single tap creates a text box at 40 percent page width and one line high", () => {
  const box = geometry.createTextElement("text-1", { x: 0.2, y: 0.3 });
  assert.equal(box.width, 0.4);
  assert.equal(box.height, 0.05);
  assert.equal(box.x, 0.2);
  assert.equal(box.y, 0.3);
  assert.equal(box.fontSize, 16);
  assert.equal(box.lineHeight, 1.55);
  assert.equal(box.stylePreset, "body");
});

test("tap positions are clamped so the initial text box stays inside the page", () => {
  const box = geometry.createTextElement("text-2", { x: 0.98, y: 1.2 });
  assert.equal(box.x, 0.6);
  assert.equal(box.y, 0.95);
});

test("moving a text box keeps its bounds inside the page", () => {
  const box = geometry.createTextElement("text-3", { x: 0.4, y: 0.4 });
  const moved = geometry.moveTextElement(box, 0.9, 0.9);
  assert.equal(moved.x, 0.6);
  assert.equal(moved.y, 0.95);
});

test("corner resizing respects minimum dimensions and page edges", () => {
  const box = geometry.createTextElement("text-4", { x: 0.2, y: 0.2 });
  const grown = geometry.resizeTextElement(box, "se", 0.2, 0.2);
  assert.ok(Math.abs(grown.width - 0.6) < 1e-9);
  assert.ok(Math.abs(grown.height - 0.25) < 1e-9);
  const shrunk = geometry.resizeTextElement(box, "se", -1, -1);
  assert.equal(shrunk.width, 0.12);
  assert.equal(shrunk.height, 0.035);
});

test("pointer coordinates normalize against the page rectangle", () => {
  assert.deepEqual(
    geometry.toNormalizedPoint(150, 250, { left: 100, top: 200, width: 200, height: 100 }),
    { x: 0.25, y: 0.5 },
  );
});
