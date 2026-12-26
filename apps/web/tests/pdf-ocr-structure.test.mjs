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
