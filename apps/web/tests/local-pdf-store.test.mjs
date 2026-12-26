import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const pdfStore = await loadTypeScriptModule(new URL("../src/lib/local-pdf-store.ts", import.meta.url));

test("accepts a PDF only when its declared size matches its stored bytes", () => {
  const document = {
    id: "pdf-1", name: "lesson.pdf", size: 4, pageCount: 2,
    updatedAt: "2026-12-26T00:00:00.000Z", data: new ArrayBuffer(4),
  };
  assert.equal(pdfStore.isValidPdfDocument(document), true);
  assert.equal(pdfStore.isValidPdfDocument({ ...document, size: 5 }), false);
  assert.equal(pdfStore.isValidPdfDocument({ ...document, pageCount: 0 }), false);
});

test("accepts valid page ink and rejects malformed coordinates", () => {
  const record = {
    id: "pdf-1:page-1",
    strokes: [{ points: [{ x: 0.2, y: 0.4 }], color: "#111111", width: 2 }],
    annotations: [],
  };
  assert.equal(pdfStore.isValidPdfPageRecord(record), true);
  assert.equal(pdfStore.isValidPdfPageRecord({
    ...record,
    strokes: [{ ...record.strokes[0], points: [{ x: Number.NaN, y: 0.4 }] }],
  }), false);
});

test("rejects duplicate annotation IDs and invalid annotation geometry", () => {
  const annotation = { id: "same", type: "text", x: 0.1, y: 0.2, text: "Note" };
  assert.equal(pdfStore.isValidPdfPageRecord({
    id: "pdf-1:page-1", strokes: [], annotations: [annotation, annotation],
  }), false);
  assert.equal(pdfStore.isValidPdfPageRecord({
    id: "pdf-1:page-1", strokes: [], annotations: [{ ...annotation, x: Number.POSITIVE_INFINITY }],
  }), false);
});
