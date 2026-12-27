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


test("recognizes a recurring two-column table candidate without inventing headers", async () => {
  const { detectPdfOcrTableCandidates } = await loadTypeScriptModule(
    new URL("../src/lib/pdf-ocr-table.ts", import.meta.url),
  );
  const candidates = detectPdfOcrTableCandidates([
    word("Name", 0.08, 0.1, 0.08, 0.02), word("Age", 0.62, 0.1, 0.06, 0.02),
    word("Ali", 0.08, 0.16, 0.05, 0.02), word("12", 0.62, 0.16, 0.03, 0.02),
    word("Sara", 0.08, 0.22, 0.06, 0.02), word("13", 0.62, 0.22, 0.03, 0.02),
  ]);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].rowCount, 3);
  assert.equal(candidates[0].columnCount, 2);
  assert.equal(candidates[0].reviewRequired, true);
  assert.deepEqual(candidates[0].cells.map((cell) => cell.text), ["Name", "Age", "Ali", "12", "Sara", "13"]);
  assert.match(candidates[0].warnings.join(" "), /merged cells/);
});

test("rejects ordinary single-column paragraphs as table candidates", async () => {
  const { detectPdfOcrTableCandidates } = await loadTypeScriptModule(
    new URL("../src/lib/pdf-ocr-table.ts", import.meta.url),
  );
  const candidates = detectPdfOcrTableCandidates([
    word("This", 0.08, 0.1, 0.06, 0.02), word("is", 0.15, 0.1, 0.02, 0.02),
    word("a", 0.18, 0.1, 0.02, 0.02), word("paragraph", 0.22, 0.1, 0.14, 0.02),
    word("with", 0.08, 0.16, 0.05, 0.02), word("another", 0.14, 0.16, 0.08, 0.02),
    word("sentence", 0.23, 0.16, 0.12, 0.02),
  ]);
  assert.equal(candidates.length, 0);
});

test("orders detected table columns from right to left for Arabic", async () => {
  const { detectPdfOcrTableCandidates } = await loadTypeScriptModule(
    new URL("../src/lib/pdf-ocr-table.ts", import.meta.url),
  );
  const candidates = detectPdfOcrTableCandidates([
    word("العمر", 0.08, 0.1, 0.08, 0.02, "rtl"),
    word("الاسم", 0.65, 0.1, 0.08, 0.02, "rtl"),
    word("12", 0.08, 0.16, 0.04, 0.02, "ltr"),
    word("علي", 0.65, 0.16, 0.05, 0.02, "rtl"),
    word("13", 0.08, 0.22, 0.04, 0.02, "ltr"),
    word("سارة", 0.65, 0.22, 0.06, 0.02, "rtl"),
  ]);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].direction, "rtl");
  assert.equal(candidates[0].cells[0].text, "الاسم");
  assert.equal(candidates[0].cells[0].columnIndex, 0);
});


test("keeps source OCR word indexes for every provisional table cell", async () => {
  const { detectPdfOcrTableCandidates } = await loadTypeScriptModule(
    new URL("../src/lib/pdf-ocr-table.ts", import.meta.url),
  );
  const candidates = detectPdfOcrTableCandidates([
    word("Course", 0.08, 0.1, 0.08, 0.02), word("Grade", 0.62, 0.1, 0.07, 0.02),
    word("English", 0.08, 0.16, 0.09, 0.02), word("A", 0.62, 0.16, 0.02, 0.02),
    word("Math", 0.08, 0.22, 0.06, 0.02), word("B", 0.62, 0.22, 0.02, 0.02),
  ]);
  assert.equal(candidates.length, 1);
  assert.deepEqual(candidates[0].cells.map((cell) => cell.sourceWordIndexes), [[0], [1], [2], [3], [4], [5]]);
});

test("rejects a row containing an unmatched one-off fragment instead of forcing a column", async () => {
  const { detectPdfOcrTableCandidates } = await loadTypeScriptModule(
    new URL("../src/lib/pdf-ocr-table.ts", import.meta.url),
  );
  const candidates = detectPdfOcrTableCandidates([
    word("Name", 0.08, 0.1, 0.08, 0.02), word("Age", 0.72, 0.1, 0.05, 0.02),
    word("Ali", 0.08, 0.16, 0.05, 0.02), word("12", 0.72, 0.16, 0.03, 0.02),
    word("Sara", 0.08, 0.22, 0.06, 0.02), word("13", 0.72, 0.22, 0.03, 0.02),
    word("aside", 0.42, 0.22, 0.06, 0.02),
  ]);
  assert.equal(candidates.length, 0);
});

test("warns when a provisional table contains low-confidence OCR cells", async () => {
  const { detectPdfOcrTableCandidates } = await loadTypeScriptModule(
    new URL("../src/lib/pdf-ocr-table.ts", import.meta.url),
  );
  const candidates = detectPdfOcrTableCandidates([
    word("Term", 0.08, 0.1, 0.07, 0.02, "ltr", 0.95), word("Meaning", 0.62, 0.1, 0.1, 0.02, "ltr", 0.95),
    word("Apple", 0.08, 0.16, 0.07, 0.02, "ltr", 0.42), word("تفاحة", 0.62, 0.16, 0.08, 0.02, "rtl", 0.9),
    word("Book", 0.08, 0.22, 0.06, 0.02, "ltr", 0.9), word("كتاب", 0.62, 0.22, 0.07, 0.02, "rtl", 0.9),
  ]);
  assert.equal(candidates.length, 1);
  assert.ok(candidates[0].warnings.some((warning) => warning.includes("low recognition confidence")));
  assert.equal(candidates[0].confidence, 0.42);
  assert.equal(candidates[0].confidenceUnknownCellCount, 0);
  assert.ok(candidates[0].warnings.some((warning) => warning.includes("mixed text directions")));
});


test("keeps a provisional table confidence unknown when any cell word has no OCR score", async () => {
  const { detectPdfOcrTableCandidates } = await loadTypeScriptModule(
    new URL("../src/lib/pdf-ocr-table.ts", import.meta.url),
  );
  const words = [
    word("Term", 0.08, 0.1, 0.07, 0.02), word("Meaning", 0.62, 0.1, 0.1, 0.02),
    word("Apple", 0.08, 0.16, 0.07, 0.02), word("تفاحة", 0.62, 0.16, 0.08, 0.02),
    word("Book", 0.08, 0.22, 0.06, 0.02), word("كتاب", 0.62, 0.22, 0.07, 0.02),
  ];
  delete words[2].confidence;
  const candidates = detectPdfOcrTableCandidates(words);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].cells[2].confidence, null);
  assert.equal(candidates[0].confidence, null);
  assert.equal(candidates[0].confidenceUnknownCellCount, 1);
  assert.ok(candidates[0].warnings.some((warning) => warning.includes("confidence is unknown")));
});

test("uses the weakest word score for a table cell instead of its average", async () => {
  const { detectPdfOcrTableCandidates } = await loadTypeScriptModule(
    new URL("../src/lib/pdf-ocr-table.ts", import.meta.url),
  );
  const candidates = detectPdfOcrTableCandidates([
    word("Very", 0.08, 0.1, 0.04, 0.02, "ltr", 0.99),
    word("weak", 0.13, 0.1, 0.05, 0.02, "ltr", 0.2),
    word("Meaning", 0.62, 0.1, 0.1, 0.02, "ltr", 0.99),
    word("Apple", 0.08, 0.16, 0.07, 0.02), word("تفاحة", 0.62, 0.16, 0.08, 0.02),
    word("Book", 0.08, 0.22, 0.06, 0.02), word("كتاب", 0.62, 0.22, 0.07, 0.02),
  ]);
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].cells[0].confidence, 0.2);
  assert.equal(candidates[0].confidence, 0.2);
});

test("rejects table inputs that exceed the bounded OCR word limit", async () => {
  const { detectPdfOcrTableCandidates } = await loadTypeScriptModule(
    new URL("../src/lib/pdf-ocr-table.ts", import.meta.url),
  );
  assert.throws(() => detectPdfOcrTableCandidates(
    Array.from({length: 20001}, () => word("x", 0.1, 0.1)),
  ), /word limit/);
});


test("rejects oversized OCR page structures instead of entering quadratic grouping work", () => {
  assert.throws(() => structure.analyzePdfOcrPageStructure(
    Array.from({length: 4001}, () => word("x", 0.1, 0.1)),
  ), /word limit/);
});


test("marks out-of-range OCR confidence as unknown evidence requiring review", () => {
  const result = structure.analyzePdfOcrPageStructure([
    word("invalid", 0.1, 0.1, 0.08, 0.02, "ltr", 1.2),
    word("score", 0.2, 0.1, 0.08, 0.02, "ltr", 0.99),
  ]);
  assert.equal(result.regions.length, 1);
  assert.equal(result.regions[0].reviewSuggested, true);
});
