import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const typography = await loadTypeScriptModule(new URL("../src/lib/notebook-typography.ts", import.meta.url));

test("defines stable Notability-inspired Arabic note presets", () => {
  assert.deepEqual(typography.NOTEBOOK_TEXT_STYLES.map((style) => style.id), ["title", "heading", "body", "caption"]);
  assert.equal(typography.DEFAULT_NOTEBOOK_TEXT_STYLE.fontSize, 16);
  assert.equal(typography.DEFAULT_NOTEBOOK_TEXT_STYLE.lineHeight, 1.55);
});
test("normalizes font sizes without allowing unreadable or extreme values", () => {
  assert.equal(typography.normalizeNotebookFontSize(18.4), 18);
  assert.equal(typography.normalizeNotebookFontSize(2), 8);
  assert.equal(typography.normalizeNotebookFontSize(200), 72);
  assert.equal(typography.normalizeNotebookFontSize(Number.NaN), 16);
});
test("normalizes line spacing and avoids hidden whitespace inflation", () => {
  assert.equal(typography.normalizeNotebookLineHeight(1.333), 1.33);
  assert.equal(typography.normalizeNotebookLineHeight(0.5), 1);
  assert.equal(typography.normalizeNotebookLineHeight(4), 2.5);
  assert.equal(typography.normalizeNotebookLineHeight(Infinity), 1.55);
});
test("style presets return a complete stable formatting patch", () => {
  assert.deepEqual(typography.getNotebookTextStylePatch("body"), {
    stylePreset: "body", fontSize: 16, lineHeight: 1.55, fontWeight: 400,
  });
  assert.equal(typography.getNotebookTextStyle("invalid").id, "body");
});
