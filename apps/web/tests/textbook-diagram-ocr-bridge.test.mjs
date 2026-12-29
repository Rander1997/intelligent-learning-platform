import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const bridge = await loadTypeScriptModule(new URL("../src/lib/textbook-diagram-ocr-bridge.ts", import.meta.url));
const words = [
  { text: "The", x: 0.1, y: 0.1, width: 0.04, height: 0.02, confidence: 0.96, direction: "ltr" },
  { text: "nucleus", x: 0.15, y: 0.1, width: 0.09, height: 0.02, confidence: 0.94, direction: "ltr" },
  { text: "contains", x: 0.25, y: 0.1, width: 0.08, height: 0.02, confidence: 0.95, direction: "ltr" },
  { text: "chromatin", x: 0.34, y: 0.1, width: 0.1, height: 0.02, confidence: 0.93, direction: "ltr" },
];

test("prepares a page-local OCR text and normalized line regions", () => {
  const result = bridge.prepareDiagramOcrPage({
    sourceId: "book-1", pageNumber: 4, pageWidth: 800, pageHeight: 1100, words,
  });
  assert.match(result.page.text, /nucleus/);
  assert.equal(result.lines.length, 1);
  assert.ok(result.lines[0].region.width > 0);
  assert.ok(result.confidence > 0.9);
});

test("creates diagram evidence only for literal text present in the selected OCR line", () => {
  const result = bridge.prepareDiagramOcrPage({
    sourceId: "book-1", pageNumber: 4, pageWidth: 800, pageHeight: 1100, words,
  });
  const evidence = bridge.createDiagramEvidenceFromOcrLine(result.page, result.lines[0], "nucleus");
  assert.equal(evidence?.sourceId, "book-1");
  assert.equal(evidence?.pageNumber, 4);
  assert.equal(bridge.createDiagramEvidenceFromOcrLine(result.page, result.lines[0], "mitochondria"), null);
});

test("reports missing OCR and missing confidence instead of claiming a reliable page", () => {
  const result = bridge.prepareDiagramOcrPage({
    sourceId: "book-1", pageNumber: 4, pageWidth: 800, pageHeight: 1100, words: [],
  });
  assert.equal(result.confidence, null);
  assert.ok(result.warnings.length >= 2);
});

test("marks weak OCR lines for review and emits a page warning", () => {
  const weak = words.map((word) => ({ ...word, confidence: 0.5 }));
  const result = bridge.prepareDiagramOcrPage({
    sourceId: "book-1", pageNumber: 4, pageWidth: 800, pageHeight: 1100, words: weak,
  });
  assert.equal(result.lines[0].reviewSuggested, true);
  assert.ok(result.warnings.some((warning) => warning.includes("منخفضة")));
});

test("treats a line as unknown when any word confidence is missing", () => {
  const incomplete = words.map((word, index) => index === 1 ? { ...word, confidence: null } : word);
  const result = bridge.prepareDiagramOcrPage({
    sourceId: "book-1", pageNumber: 4, pageWidth: 800, pageHeight: 1100, words: incomplete,
  });
  assert.equal(result.lines[0].confidence, null);
  assert.equal(result.lines[0].reviewSuggested, true);
  assert.equal(result.confidence, null);
});

test("uses the weakest known line as page confidence instead of averaging strong and weak lines", () => {
  const twoLines = [
    ...words,
    ...words.map((word) => ({ ...word, y: 0.25, confidence: 0.7 })),
  ];
  const result = bridge.prepareDiagramOcrPage({
    sourceId: "book-1", pageNumber: 4, pageWidth: 800, pageHeight: 1100, words: twoLines,
  });
  assert.equal(result.lines.length, 2);
  assert.ok(Math.abs(result.confidence - 0.7) < 1e-10);
});

test("rejects malformed page metadata and invalid evidence regions", () => {
  assert.throws(() => bridge.prepareDiagramOcrPage({
    sourceId: "", pageNumber: 0, pageWidth: 0, pageHeight: 0, words,
  }));
  const result = bridge.prepareDiagramOcrPage({
    sourceId: "book-1", pageNumber: 4, pageWidth: 800, pageHeight: 1100, words,
  });
  assert.equal(bridge.createDiagramEvidenceFromOcrLine(result.page, {
    ...result.lines[0], region: { x: 0.9, y: 0.9, width: 0.5, height: 0.5 },
  }, "nucleus"), null);
});
