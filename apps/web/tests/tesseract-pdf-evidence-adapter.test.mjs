import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const adapter = await loadTypeScriptModule(new URL("../src/lib/tesseract-pdf-evidence-adapter.ts", import.meta.url));

const base = {
  pageNumber: 3,
  sourcePageRef: "local-pdf:source-123:page:3",
  extractionMethod: "ocr",
  text: "Unit 1\\nRead and answer",
  pageConfidence: 0.91,
  regions: [
    { id: "line-1", text: "Unit 1", bbox: { x: 0.1, y: 0.1, width: 0.4, height: 0.08 }, confidence: 0.96 },
    { id: "line-2", text: "Read and answer", bbox: { x: 0.1, y: 0.22, width: 0.7, height: 0.06 }, confidence: 0.72 },
  ],
};

test("maps Tesseract line geometry and line confidence into provider-neutral OCR regions", () => {
  const evidence = adapter.createTesseractPdfPageEvidence(base);
  assert.equal(evidence.provider, "tesseract.js-local");
  assert.equal(evidence.pageNumber, 3);
  assert.equal(evidence.sourcePageRef, base.sourcePageRef);
  assert.equal(evidence.regions.length, 2);
  assert.deepEqual(evidence.regions[0].bbox, base.regions[0].bbox);
  assert.equal(evidence.regions[0].confidence.text, 0.96);
  assert.equal(evidence.regions[1].confidence.text, 0.72);
  assert.equal(evidence.regions[0].parseStatus, "parsed");
});

test("keeps page confidence separate from line and layout confidence", () => {
  const evidence = adapter.createTesseractPdfPageEvidence(base);
  assert.equal(evidence.pageConfidence.text, 0.91);
  assert.equal(evidence.pageConfidence.layout, null);
  assert.equal(evidence.pageConfidence.combined, null);
  assert.equal(evidence.regions[0].confidence.layout, null);
  assert.equal(evidence.regions[0].confidence.combined, null);
});

test("does not copy page confidence into a line whose confidence is missing", () => {
  const evidence = adapter.createTesseractPdfPageEvidence({
    ...base,
    regions: [{ ...base.regions[0], confidence: null }],
  });
  assert.equal(evidence.pageConfidence.text, 0.91);
  assert.equal(evidence.regions[0].confidence.text, null);
});

test("retains text with unknown geometry when line boxes are absent", () => {
  const evidence = adapter.createTesseractPdfPageEvidence({
    ...base, regions: [{ id: "line-without-box", text: "A text line", bbox: null, confidence: 0.8 }],
  });
  assert.equal(evidence.regions[0].text, "A text line");
  assert.equal(evidence.regions[0].bbox, null);
  assert.ok(evidence.warnings.some((warning) => warning.includes("حدود هندسية")));
});

test("splits native PDF text into individually reviewable regions without inventing confidence or geometry", () => {
  const evidence = adapter.createTesseractPdfPageEvidence({
    pageNumber: 5, sourcePageRef: "native-source-page-5",
    extractionMethod: "native", text: "First line\\nSecond line", pageConfidence: null,
  });
  assert.equal(evidence.provider, "pdfjs-native-text");
  assert.equal(evidence.regions.length, 2);
  assert.equal(evidence.regions[0].text, "First line");
  assert.equal(evidence.regions[1].text, "Second line");
  assert.equal(evidence.regions[0].bbox, null);
  assert.equal(evidence.regions[0].confidence.text, null);
});

test("keeps an empty page explicitly reviewable instead of allowing vacuous page confirmation", () => {
  const evidence = adapter.createTesseractPdfPageEvidence({
    pageNumber: 8, sourcePageRef: "empty-source-page-8",
    extractionMethod: "empty", text: "",
  });
  assert.equal(evidence.regions.length, 1);
  assert.equal(evidence.regions[0].text, "");
  assert.equal(evidence.regions[0].parseStatus, "unknown");
});

test("invalid or out-of-page geometry is rejected to unknown geometry while preserving text", () => {
  const evidence = adapter.createTesseractPdfPageEvidence({
    ...base,
    regions: [{ id: "bad-box", text: "Keep this text", bbox: { x: 0.8, y: 0.2, width: 0.5, height: 0.1 }, confidence: 0.9 }],
  });
  assert.equal(evidence.regions[0].text, "Keep this text");
  assert.equal(evidence.regions[0].bbox, null);
  assert.ok(evidence.warnings.some((warning) => warning.includes("geometry")));
});

test("rejects malformed page identity and confidence values", () => {
  assert.throws(() => adapter.createTesseractPdfPageEvidence({ ...base, pageNumber: 0 }), /Invalid local PDF/);
  const evidence = adapter.createTesseractPdfPageEvidence({
    ...base, pageConfidence: 1.5, regions: [{ ...base.regions[0], confidence: -0.1 }],
  });
  assert.equal(evidence.pageConfidence.text, null);
  assert.equal(evidence.regions[0].confidence.text, null);
});

test("warns when page-level or line-level confidence is malformed", () => {
  const evidence = adapter.createTesseractPdfPageEvidence({
    ...base,
    pageConfidence: 1.4,
    regions: [{ ...base.regions[0], confidence: 120 }],
  });
  assert.equal(evidence.pageConfidence.text, null);
  assert.equal(evidence.regions[0].confidence.text, null);
  assert.ok(evidence.warnings.some((warning) => warning.includes("Page-level Tesseract confidence")));
  assert.ok(evidence.warnings.some((warning) => warning.includes("line confidence values")));
});
