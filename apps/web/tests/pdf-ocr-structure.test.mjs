import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const structure = await loadTypeScriptModule(new URL("../src/lib/pdf-ocr-structure.ts", import.meta.url));
const word = (text, x, y, width = 0.08, height = 0.02, direction = "ltr", confidence = 0.95) =>
  ({ text, x, y, width, height, direction, confidence });

test("groups nearby word boxes into lines while preserving original word indexes", () => {
  const words = [
    word("Hello", 0.1, 0.1), word("world", 0.2, 0.101),
    word("Next", 0.1, 0.2), word("line", 0.2, 0.201),
  ];
  const result = structure.analyzePdfOcrPageStructure(words);
  assert.equal(result.lines.length, 2);
  assert.deepEqual(result.lines[0].wordIndexes, [0, 1]);
  assert.equal(result.lines[0].text, "Hello world");
});

test("orders Arabic line words right-to-left using geometry, not input order", () => {
  const result = structure.analyzePdfOcrPageStructure([
    word("عالم", 0.2, 0.1, 0.08, 0.02, "rtl"),
    word("مرحبا", 0.7, 0.1, 0.08, 0.02, "rtl"),
  ]);
  assert.equal(result.lines[0].text, "مرحبا عالم");
  assert.equal(result.lines[0].direction, "rtl");
});

test("splits distant lines into separate regions and marks uncertain OCR for review", () => {
  const result = structure.analyzePdfOcrPageStructure([
    word("A", 0.1, 0.1, 0.05, 0.03, "ltr", 0.4),
    word("paragraph", 0.17, 0.1, 0.15, 0.03),
    word("Far", 0.1, 0.4, 0.05, 0.03),
    word("away", 0.17, 0.4, 0.08, 0.03),
  ]);
  assert.equal(result.regions.length, 2);
  assert.equal(result.regions[0].reviewSuggested, true);
});

test("returns a safe empty structure for empty or invalid geometry", () => {
  assert.deepEqual(structure.analyzePdfOcrPageStructure([]), {
    lines: [], regions: [], medianLineHeight: 0, mixedDirection: false,
  });
  assert.equal(structure.analyzePdfOcrPageStructure([
    word("bad", -1, 0.1),
  ]).lines.length, 0);
});

test("does not merge distant side-by-side columns into one line or paragraph", () => {
  const result = structure.analyzePdfOcrPageStructure([
    word("Left", 0.08, 0.1, 0.12, 0.02),
    word("column", 0.21, 0.1, 0.12, 0.02),
    word("Right", 0.68, 0.1, 0.12, 0.02),
    word("column", 0.81, 0.1, 0.12, 0.02),
    word("Second", 0.08, 0.15, 0.12, 0.02),
    word("left", 0.21, 0.15, 0.08, 0.02),
    word("Second", 0.68, 0.15, 0.12, 0.02),
    word("right", 0.81, 0.15, 0.08, 0.02),
  ]);
  assert.equal(result.lines.length, 4);
  assert.equal(result.regions.length, 2);
  assert.deepEqual(result.regions.map((region) => region.columnIndex), [0, 1]);
  assert.ok(result.lines.every((line) => !(line.text.includes("Left") && line.text.includes("Right"))));
  assert.ok(result.regions.every((region) => !region.text.includes("Left") || !region.text.includes("Right")));
});


test("reads recurring two-column layouts in column-major order for LTR pages", () => {
  const result = structure.analyzePdfOcrPageStructure([
    word("Left", 0.08, 0.1, 0.12, 0.02), word("column", 0.21, 0.1, 0.12, 0.02),
    word("Right", 0.68, 0.1, 0.12, 0.02), word("column", 0.81, 0.1, 0.08, 0.02),
    word("Second", 0.08, 0.15, 0.12, 0.02), word("left", 0.21, 0.15, 0.08, 0.02),
    word("Second", 0.68, 0.15, 0.12, 0.02), word("right", 0.81, 0.15, 0.08, 0.02),
  ]);
  assert.deepEqual(result.lines.map((line) => line.columnIndex), [0, 0, 1, 1]);
  assert.match(result.regions[0].text, /Left column/);
  assert.match(result.regions[0].text, /Second left/);
  assert.doesNotMatch(result.regions[0].text, /Right/);
});

test("reads recurring two-column layouts right-column first for RTL pages", () => {
  const result = structure.analyzePdfOcrPageStructure([
    word("يسار", 0.08, 0.1, 0.12, 0.02, "rtl"), word("عمود", 0.21, 0.1, 0.12, 0.02, "rtl"),
    word("يمين", 0.68, 0.1, 0.12, 0.02, "rtl"), word("عمود", 0.81, 0.1, 0.08, 0.02, "rtl"),
    word("ثاني", 0.08, 0.15, 0.12, 0.02, "rtl"), word("يسار", 0.21, 0.15, 0.08, 0.02, "rtl"),
    word("ثاني", 0.68, 0.15, 0.12, 0.02, "rtl"), word("يمين", 0.81, 0.15, 0.08, 0.02, "rtl"),
  ]);
  assert.deepEqual(result.lines.map((line) => line.columnIndex), [0, 0, 1, 1]);
  assert.match(result.regions[0].text, /يمين/);
  assert.match(result.regions[0].text, /ثاني/);
  assert.doesNotMatch(result.regions[0].text, /يسار/);
});
