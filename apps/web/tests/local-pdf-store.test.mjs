import "fake-indexeddb/auto";
import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const pdfStore = await loadTypeScriptModule(new URL("../src/lib/local-pdf-store.ts", import.meta.url));
const ocrLayout = await loadTypeScriptModule(new URL("../src/lib/pdf-ocr-layout.ts", import.meta.url));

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


test("keeps editable page snapshots and restores without discarding the displaced version", async () => {
  const pageId = "snapshot-test:page-1";
  await pdfStore.savePdfPageInk(pageId, [
    { points: [{ x: 0.1, y: 0.2 }], color: "#111111", width: 2 },
  ]);
  await pdfStore.savePdfPageAnnotations(pageId, [
    { id: "note-1", type: "text", x: 0.2, y: 0.3, text: "النسخة الأولى" },
  ]);
  const firstHistory = await pdfStore.listPdfPageSnapshots(pageId);
  assert.equal(firstHistory.length, 1);
  assert.equal(firstHistory[0].record.annotations, undefined);
  await pdfStore.savePdfPageInk(pageId, [
    { points: [{ x: 0.8, y: 0.9 }], color: "#222222", width: 3 },
  ]);
  const history = await pdfStore.listPdfPageSnapshots(pageId);
  assert.equal(history.length, 2);
  assert.deepEqual((await pdfStore.readPdfPageAnnotations(pageId)).map((item) => item.text), ["النسخة الأولى"]);
  await pdfStore.restorePdfPageSnapshot(history[1].id);
  const restored = await pdfStore.listPdfPageSnapshots(pageId);
  assert.equal(restored.length, 3);
  const strokes = await pdfStore.readPdfPageInk(pageId);
  assert.deepEqual(strokes[0].points, [{ x: 0.1, y: 0.2 }]);
  assert.deepEqual((await pdfStore.readPdfPageAnnotations(pageId)).map((item) => item.text), []);
});

test("bounds page revision history while retaining the newest versions", async () => {
  const pageId = "snapshot-limit:page-1";
  for (let i = 0; i < 16; i++) {
    await pdfStore.savePdfPageInk(pageId, [
      { points: [{ x: i / 20, y: 0.5 }], color: "#111111", width: 2 },
    ]);
  }
  const history = await pdfStore.listPdfPageSnapshots(pageId);
  assert.equal(history.length, 12);
  assert.deepEqual(history.map((item) => item.record.strokes[0].points[0].x), [14 / 20, 13 / 20, 12 / 20, 11 / 20, 10 / 20, 9 / 20, 8 / 20, 7 / 20, 6 / 20, 5 / 20, 4 / 20, 3 / 20]);
});

test("does not write a partial replacement when the stored page record is damaged", async () => {
  const pageId = "snapshot-corrupt:page-1";
  const dbRequest = indexedDB.open("rander-local-pdfs", 5);
  const db = await new Promise((resolve, reject) => {
    dbRequest.onsuccess = () => resolve(dbRequest.result);
    dbRequest.onerror = () => reject(dbRequest.error);
  });
  await new Promise((resolve, reject) => {
    const tx = db.transaction("page-ink", "readwrite");
    tx.objectStore("page-ink").put({ id: pageId, strokes: "damaged" });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
  db.close();
  await assert.rejects(
    pdfStore.savePdfPageInk(pageId, [{ points: [{ x: 0.4, y: 0.4 }], color: "#111111", width: 2 }]),
    /تالف/,
  );
  const reopened = indexedDB.open("rander-local-pdfs", 5);
  const verifyDb = await new Promise((resolve, reject) => {
    reopened.onsuccess = () => resolve(reopened.result);
    reopened.onerror = () => reject(reopened.error);
  });
  const saved = await new Promise((resolve, reject) => {
    const tx = verifyDb.transaction("page-ink", "readonly");
    const request = tx.objectStore("page-ink").get(pageId);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  verifyDb.close();
  assert.equal(saved.strokes, "damaged");
});


test("exports and restores a portable editable backup with PDF bytes, annotations and page revisions", async () => {
  const id = "portable-backup-book";
  const pageId = id + ":1";
  const pdfBytes = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55]);
  await pdfStore.saveLocalPdf({
    id, name: "lesson.pdf", size: pdfBytes.byteLength, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: pdfBytes.buffer,
  });
  await pdfStore.savePdfPageInk(pageId, [
    { points: [{ x: 0.1, y: 0.2 }], color: "#111111", width: 2 },
  ]);
  await pdfStore.savePdfPageAnnotations(pageId, [
    { id: "backup-note", type: "text", x: 0.3, y: 0.4, text: "قابل للتحرير" },
  ]);
  await pdfStore.savePdfPageInk(pageId, [
    { points: [{ x: 0.8, y: 0.9 }], color: "#222222", width: 3 },
  ]);
  const before = await pdfStore.listPdfPageSnapshots(pageId);
  assert.equal(before.length, 2);

  const blob = await pdfStore.exportLocalPdfArchive(id);
  assert.equal(blob.type, "application/vnd.rander.editable-pdf-backup+json");
  const archiveText = await blob.text();
  assert.match(archiveText, /rander-editable-pdf-backup/);

  await pdfStore.deleteLocalPdf(id);
  assert.deepEqual(await pdfStore.listPdfPageSnapshots(pageId), []);
  const restored = await pdfStore.importLocalPdfArchive(archiveText);
  assert.equal(restored.id, id);
  assert.deepEqual([...new Uint8Array((await pdfStore.readLocalPdf(id)).data)], [...pdfBytes]);
  assert.deepEqual((await pdfStore.readPdfPageInk(pageId))[0].points, [{ x: 0.8, y: 0.9 }]);
  assert.deepEqual((await pdfStore.readPdfPageAnnotations(pageId)).map((item) => item.text), ["قابل للتحرير"]);
  assert.equal((await pdfStore.listPdfPageSnapshots(pageId)).length, 2);
});

test("rejects duplicate archive imports without overwriting the existing document", async () => {
  const id = "portable-backup-conflict";
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
  await pdfStore.saveLocalPdf({
    id, name: "original.pdf", size: bytes.length, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: bytes.buffer,
  });
  const backup = await pdfStore.exportLocalPdfArchive(id);
  await assert.rejects(
    pdfStore.importLocalPdfArchive(await backup.text()),
    /يوجد كتاب بالمعرّف نفسه/,
  );
  assert.equal((await pdfStore.readLocalPdf(id)).name, "original.pdf");
});

test("rejects malformed editable archives before writing any records", async () => {
  await assert.rejects(pdfStore.importLocalPdfArchive("{not-json"), /JSON صالح/);
  await assert.rejects(pdfStore.importLocalPdfArchive(JSON.stringify({
    format: "rander-editable-pdf-backup", version: 99, document: {}, pages: [], snapshots: [],
  })), /غير مدعوم/);
  const invalidPdfPayload = {
    format: "rander-editable-pdf-backup", version: 1, createdAt: "2026-12-26T00:00:00.000Z",
    document: { id: "bad", name: "bad.pdf", size: 5, pageCount: 1, updatedAt: "2026-12-26T00:00:00.000Z", dataBase64: "aGVsbG8=" },
    pages: [], snapshots: [],
  };
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(invalidPdfPayload)));
  const checksum = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  await assert.rejects(pdfStore.importLocalPdfArchive(JSON.stringify({
    ...invalidPdfPayload, checksum: { algorithm: "SHA-256", value: checksum },
  })), /ترويسة PDF/);
  assert.equal(await pdfStore.readLocalPdf("bad"), null);
});


test("detects modified backup contents with SHA-256 before importing", async () => {
  const id = "portable-backup-integrity";
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
  await pdfStore.saveLocalPdf({
    id, name: "integrity.pdf", size: bytes.length, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: bytes.buffer,
  });
  const backup = await pdfStore.exportLocalPdfArchive(id);
  const parsed = JSON.parse(await backup.text());
  parsed.document.name = "tampered.pdf";
  await pdfStore.deleteLocalPdf(id);
  await assert.rejects(
    pdfStore.importLocalPdfArchive(JSON.stringify(parsed)),
    /SHA-256/,
  );
  assert.equal(await pdfStore.readLocalPdf(id), null);
});


test("rejects page records outside the PDF page count during archive export", async () => {
  const id = "archive-page-range-export";
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
  await pdfStore.saveLocalPdf({
    id, name: "one-page.pdf", size: bytes.length, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: bytes.buffer,
  });
  await pdfStore.savePdfPageInk(id + ":2", [{ points: [{ x: 0.5, y: 0.5 }], color: "#111111", width: 2 }]);
  await assert.rejects(
    pdfStore.exportLocalPdfArchive(id),
    /خارج نطاق صفحات هذا الكتاب/,
  );
});

test("rejects a correctly checksummed archive whose page ID exceeds the PDF page count", async () => {
  const id = "archive-page-range-import";
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
  await pdfStore.saveLocalPdf({
    id, name: "one-page.pdf", size: bytes.length, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: bytes.buffer,
  });
  const blob = await pdfStore.exportLocalPdfArchive(id);
  const archive = JSON.parse(await blob.text());
  archive.pages.push({ id: id + ":2", strokes: [], annotations: [] });
  const payload = {
    format: archive.format,
    version: archive.version,
    createdAt: archive.createdAt,
    document: archive.document,
    pages: archive.pages,
    snapshots: archive.snapshots,
    ocrPages: archive.ocrPages,
    learningGraph: archive.learningGraph,
    learningActivities: archive.learningActivities,
  };
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(payload)),
  );
  archive.checksum = {
    algorithm: "SHA-256",
    value: Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""),
  };
  await assert.rejects(
    pdfStore.importLocalPdfArchive(JSON.stringify(archive)),
    /خارج نطاق صفحات هذا الكتاب/,
  );
  assert.equal(await pdfStore.readLocalPdf(id + "-unexpected"), null);
});


test("persists OCR page text and returns only records matching the source document revision", async () => {
  const id = "ocr-persist-book";
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
  await pdfStore.saveLocalPdf({ id, name: "ocr.pdf", size: bytes.length, pageCount: 2, updatedAt: "2026-12-26T00:00:00.000Z", data: bytes.buffer });
  const record = { id: id + ":1", documentId: id, pageNumber: 1, sourceSize: bytes.length, sourcePageCount: 2, text: "النص الأصلي English", originalText: "النص الأصلي English", confidence: 0.91, band: "high", wordCount: 3, warnings: [], updatedAt: "2026-12-26T01:00:00.000Z", layout: [{ text: "النص", x: 0.6, y: 0.1, width: 0.2, height: 0.04, confidence: 0.91, direction: "rtl" }] };
  await pdfStore.savePdfOcrPage(record);
  assert.equal((await pdfStore.readPdfOcrPage(id, 1, bytes.length, 2)).text, record.text);
  assert.deepEqual((await pdfStore.readPdfOcrPage(id, 1, bytes.length, 2)).layout, record.layout);
  assert.equal(pdfStore.isValidPdfOcrPageRecord({ ...record, layout: [{ ...record.layout[0], x: 1.2 }] }), false);
  await pdfStore.savePdfOcrPage({ ...record, text: "النص المصحح English", band: "review", confidence: 0.74, updatedAt: "2026-12-26T02:00:00.000Z" });
  assert.equal((await pdfStore.listPdfOcrPages(id))[0].text, "النص المصحح English");
  assert.equal(await pdfStore.readPdfOcrPage(id, 1, bytes.length + 1, 2), null);
  await assert.rejects(pdfStore.savePdfOcrPage({ ...record, pageNumber: 3, id: id + ":3" }), /غير صالحة/);
});

test("includes OCR records in the version 4 portable backup and restores them atomically", async () => {
  const id = "ocr-archive-book";
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
  await pdfStore.saveLocalPdf({ id, name: "ocr.pdf", size: bytes.length, pageCount: 1, updatedAt: "2026-12-26T00:00:00.000Z", data: bytes.buffer });
  await pdfStore.savePdfOcrPage({ id: id + ":1", documentId: id, pageNumber: 1, sourceSize: bytes.length, sourcePageCount: 1, text: "درس محفوظ", originalText: "درس محفوظ", confidence: 0.88, band: "high", wordCount: 2, warnings: [], updatedAt: "2026-12-26T01:00:00.000Z", layout: [{ text: "درس", x: 0.2, y: 0.3, width: 0.15, height: 0.05, confidence: 0.88, direction: "rtl" }] });
  const archive = await pdfStore.exportLocalPdfArchive(id);
  const archiveText = await archive.text();
  const parsed = JSON.parse(archiveText);
  assert.equal(parsed.version, 4);
  assert.equal(parsed.ocrPages.length, 1);
  await pdfStore.deleteLocalPdf(id);
  await pdfStore.importLocalPdfArchive(archiveText);
  const restoredOcr = await pdfStore.readPdfOcrPage(id, 1, bytes.length, 1);
  assert.equal(restoredOcr.text, "درس محفوظ");
  assert.equal(restoredOcr.layout[0].text, "درس");
});


test("continues to import legacy version 1 backups without OCR records", async () => {
  const id = "legacy-v1-backup";
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
  await pdfStore.saveLocalPdf({ id, name: "legacy.pdf", size: bytes.length, pageCount: 1, updatedAt: "2026-12-26T00:00:00.000Z", data: bytes.buffer });
  const exported = JSON.parse(await (await pdfStore.exportLocalPdfArchive(id)).text());
  const legacy = { ...exported, version: 1 };
  delete legacy.ocrPages;
  delete legacy.checksum;
  const payload = JSON.stringify({ format: legacy.format, version: legacy.version, createdAt: legacy.createdAt, document: legacy.document, pages: legacy.pages, snapshots: legacy.snapshots });
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(payload));
  const checksum = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  legacy.checksum = { algorithm: "SHA-256", value: checksum };
  await pdfStore.deleteLocalPdf(id);
  const restored = await pdfStore.importLocalPdfArchive(JSON.stringify(legacy));
  assert.equal(restored.id, id);
  assert.deepEqual(await pdfStore.listPdfOcrPages(id), []);
});


test("parses bounded OCR word boxes and restores Arabic right-to-left line order", () => {
  const hocr = [
    '<span class="ocrx_word" title="bbox 350 100 480 150; x_wconf 96">مرحبا</span>',
    '<span class="ocrx_word" title="bbox 200 100 330 150; x_wconf 88">بكم</span>',
    '<span class="ocrx_word" title="bbox 100 220 220 260; x_wconf 91">Hello</span>',
    '<span class="ocrx_word" title="bbox 240 220 360 260; x_wconf 92">world&amp;!</span>',
  ].join("");
  const boxes = ocrLayout.parsePdfOcrHocr(hocr, 1000, 500);
  assert.deepEqual(boxes.map((word) => word.text), ["مرحبا", "بكم", "Hello", "world&!"]);
  assert.equal(boxes[0].x, 0.35);
  assert.equal(boxes[0].direction, "rtl");
  assert.equal(boxes[2].direction, "ltr");
  assert.equal(boxes[0].confidence, 0.96);
  assert.deepEqual(ocrLayout.parsePdfOcrHocr(hocr, 0, 500), []);
  assert.deepEqual(ocrLayout.parsePdfOcrHocr("x".repeat(8_000_001), 1000, 500), []);
});

test("ignores malformed OCR boxes and strips nested markup from recognized text", () => {
  const hocr = [
    '<span class="ocrx_word" title="bbox 10 10 10 20; x_wconf 99">invalid</span>',
    '<span class="ocrx_word" title="bbox 10 10 20 20; x_wconf 99"><img src=x onerror=alert(1)>Safe</span>',
    '<span class="ocrx_word" title="bbox -20 10 20 20; x_wconf 40">Clipped</span>',
  ].join("");
  const boxes = ocrLayout.parsePdfOcrHocr(hocr, 100, 100);
  assert.deepEqual(boxes.map((word) => word.text), ["Clipped", "Safe"]);
  assert.equal(boxes[0].x, 0);
  assert.equal(boxes[0].text.includes("<img"), false);
});


test("stores a provenance-checked personal learning graph and removes it with its PDF", async () => {
  const id = "learning-graph-personal";
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
  await pdfStore.saveLocalPdf({
    id, name: "private-notes.pdf", size: bytes.length, pageCount: 2,
    updatedAt: "2026-12-26T00:00:00.000Z", data: bytes.buffer,
  });
  const graph = {
    schemaVersion: 1, scope: "personal-pdf", documentId: id,
    nodes: [
      { id: "q", documentId: id, kind: "question", text: "What is 2 + 2?",
        evidence: { pageNumber: 1, sourceWordIndexes: [0, 1], evidenceText: "What is 2 + 2?", confidence: 0.98 },
        reviewState: "proposed" },
      { id: "a", documentId: id, kind: "answer", text: "4",
        evidence: { pageNumber: 1, sourceWordIndexes: [2], evidenceText: "4", confidence: 0.96 },
        reviewState: "proposed" },
    ],
    edges: [
      { id: "answer-link", documentId: id, fromNodeId: "a", toNodeId: "q", relation: "answers",
        evidence: { pageNumber: 1, sourceWordIndexes: [2], evidenceText: "4", confidence: 0.96 },
        reviewState: "proposed" },
    ],
  };
  await pdfStore.savePdfLearningGraph(graph);
  assert.deepEqual(await pdfStore.readPdfLearningGraph(id), graph);
  const backup = await pdfStore.exportLocalPdfArchive(id);
  const archive = JSON.parse(await backup.text());
  assert.equal(archive.version, 4);
  assert.equal(archive.learningGraph.graph.nodes.length, 2);
  await pdfStore.deleteLocalPdf(id);
  assert.equal(await pdfStore.readPdfLearningGraph(id), null);
});

test("refuses to persist a learning graph whose evidence page is outside its source PDF", async () => {
  const id = "learning-graph-page-guard";
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
  await pdfStore.saveLocalPdf({
    id, name: "one-page.pdf", size: bytes.length, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: bytes.buffer,
  });
  const graph = {
    schemaVersion: 1, scope: "personal-pdf", documentId: id,
    nodes: [{ id: "term", documentId: id, kind: "term", text: "Term",
      evidence: { pageNumber: 2, sourceWordIndexes: [0], evidenceText: "Term", confidence: 0.9 },
      reviewState: "proposed" }],
    edges: [],
  };
  await assert.rejects(pdfStore.savePdfLearningGraph(graph), /خارج نطاق الكتاب/);
  assert.equal(await pdfStore.readPdfLearningGraph(id), null);
});

test("round-trips the personal learning graph in a version 4 backup", async () => {
  const id = "learning-graph-backup-roundtrip";
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
  await pdfStore.saveLocalPdf({
    id, name: "lesson.pdf", size: bytes.length, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: bytes.buffer,
  });
  const graph = {
    schemaVersion: 1, scope: "personal-pdf", documentId: id,
    nodes: [{ id: "term", documentId: id, kind: "term", text: "Photosynthesis",
      evidence: { pageNumber: 1, sourceWordIndexes: [0], evidenceText: "Photosynthesis", confidence: 0.9 },
      reviewState: "confirmed" }],
    edges: [],
  };
  await pdfStore.savePdfLearningGraph(graph);
  const backup = await pdfStore.exportLocalPdfArchive(id);
  const json = await backup.text();
  await pdfStore.deleteLocalPdf(id);
  await pdfStore.importLocalPdfArchive(json);
  assert.deepEqual(await pdfStore.readPdfLearningGraph(id), graph);
});

test("rejects tampered learning graph backup data before importing", async () => {
  const id = "learning-graph-backup-tamper";
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
  await pdfStore.saveLocalPdf({
    id, name: "lesson.pdf", size: bytes.length, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: bytes.buffer,
  });
  const backup = await pdfStore.exportLocalPdfArchive(id);
  const archive = JSON.parse(await backup.text());
  archive.learningGraph = { documentId: id, graph: { invalid: true }, updatedAt: "2026-12-26T00:00:00.000Z" };
  await pdfStore.deleteLocalPdf(id);
  await assert.rejects(pdfStore.importLocalPdfArchive(JSON.stringify(archive)), /SHA-256/);
  assert.equal(await pdfStore.readLocalPdf(id), null);
});


test("continues to import version 2 editable backups without a learning graph", async () => {
  const id = "learning-graph-legacy-v2";
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
  await pdfStore.saveLocalPdf({
    id, name: "legacy.pdf", size: bytes.length, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: bytes.buffer,
  });
  const exported = await pdfStore.exportLocalPdfArchive(id);
  const archive = JSON.parse(await exported.text());
  archive.version = 2;
  delete archive.learningGraph;
  const legacyPayload = {
    format: archive.format, version: archive.version, createdAt: archive.createdAt,
    document: archive.document, pages: archive.pages, snapshots: archive.snapshots,
    ocrPages: archive.ocrPages,
  };
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256", new TextEncoder().encode(JSON.stringify(legacyPayload)),
  );
  archive.checksum = {
    algorithm: "SHA-256",
    value: Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""),
  };
  await pdfStore.deleteLocalPdf(id);
  const restored = await pdfStore.importLocalPdfArchive(JSON.stringify(archive));
  assert.equal(restored.id, id);
  assert.equal(await pdfStore.readPdfLearningGraph(id), null);
});


test("persists personal PDF activities, requires approval, and schedules reviewed cards", async () => {
  const documentId = "activity-bank-lifecycle";
  await pdfStore.saveLocalPdf({
    id: documentId, name: "private.pdf", size: 4, pageCount: 2,
    updatedAt: new Date().toISOString(), data: new ArrayBuffer(4),
  });
  const activity = {
    id: "activity-bank-card-1", documentId, kind: "flashcard",
    prompt: "Mitochondria", options: [],
    expectedAnswer: "The organelle responsible for most cellular ATP production.",
    explanation: null, reviewState: "proposed",
    evidence: [{
      documentId, pageNumber: 1, evidenceText: "Mitochondria produce ATP.",
      sourceWordIndexes: [0, 1, 2], confidence: 0.95, nodeIds: ["term-1", "definition-1"], edgeIds: ["defines-1"],
    }],
  };
  assert.equal(await pdfStore.savePdfLearningActivities([activity]), 1);
  assert.equal(await pdfStore.savePdfLearningActivities([activity]), 0);
  let records = await pdfStore.listPdfLearningActivities(documentId);
  assert.equal(records.length, 1);
  assert.equal(records[0].status, "proposed");
  await assert.rejects(
    () => pdfStore.recordPdfLearningActivityReview(activity.id, "good"),
    /اعتماد النشاط/,
  );
  await pdfStore.setPdfLearningActivityStatus(activity.id, "approved");
  const reviewed = await pdfStore.recordPdfLearningActivityReview(activity.id, "good", new Date("2026-12-26T12:00:00.000Z"));
  assert.equal(reviewed.repetitions, 1);
  assert.equal(reviewed.intervalDays, 1);
  assert.equal(reviewed.lastReviewedAt, "2026-12-26T12:00:00.000Z");
  assert.equal(reviewed.reviewHistory.length, 1);
  assert.equal(Date.parse(reviewed.dueAt), Date.parse("2026-12-27T12:00:00.000Z"));
  records = await pdfStore.listPdfLearningActivities(documentId);
  assert.equal(records[0].status, "approved");
  assert.equal(records[0].reviewHistory.length, 1);
});

test("rejects activity batches with mixed document ownership or out-of-range evidence", async () => {
  const documentId = "activity-bank-validation";
  await pdfStore.saveLocalPdf({
    id: documentId, name: "private.pdf", size: 3, pageCount: 1,
    updatedAt: new Date().toISOString(), data: new ArrayBuffer(3),
  });
  const base = {
    id: "activity-invalid-page", documentId, kind: "flashcard", prompt: "Term", options: [],
    expectedAnswer: "Definition", explanation: null, reviewState: "proposed",
    evidence: [{ documentId, pageNumber: 2, evidenceText: "Evidence", sourceWordIndexes: [0], confidence: 0.9, nodeIds: ["n1"], edgeIds: ["e1"] }],
  };
  await assert.rejects(() => pdfStore.savePdfLearningActivities([base]), /خارج صفحات/);
  await assert.rejects(() => pdfStore.savePdfLearningActivities([
    { ...base, id: "a1", evidence: [{ ...base.evidence[0], pageNumber: 1 }] },
    { ...base, id: "a2", documentId: "another-pdf", evidence: [{ ...base.evidence[0], documentId: "another-pdf", pageNumber: 1 }] },
  ]), /ملفات PDF شخصية مختلفة/);
});

test("deleting a personal PDF atomically removes its activity bank", async () => {
  const documentId = "activity-bank-delete";
  await pdfStore.saveLocalPdf({
    id: documentId, name: "private.pdf", size: 3, pageCount: 1,
    updatedAt: new Date().toISOString(), data: new ArrayBuffer(3),
  });
  const activity = {
    id: "activity-bank-delete-1", documentId, kind: "flashcard",
    prompt: "Term", options: [], expectedAnswer: "Definition", explanation: null, reviewState: "proposed",
    evidence: [{ documentId, pageNumber: 1, evidenceText: "Evidence", sourceWordIndexes: [0], confidence: 0.9, nodeIds: ["n1"], edgeIds: ["e1"] }],
  };
  await pdfStore.savePdfLearningActivities([activity]);
  assert.equal((await pdfStore.listPdfLearningActivities(documentId)).length, 1);
  await pdfStore.deleteLocalPdf(documentId);
  assert.deepEqual(await pdfStore.listPdfLearningActivities(documentId), []);
});

test("rejects an activity ID collision across personal PDF documents", async () => {
  const firstId = "activity-owner-one";
  const secondId = "activity-owner-two";
  for (const id of [firstId, secondId]) {
    await pdfStore.saveLocalPdf({
      id, name: "private.pdf", size: 2, pageCount: 1,
      updatedAt: new Date().toISOString(), data: new ArrayBuffer(2),
    });
  }
  const source = (documentId) => ({
    id: "same-activity-id", documentId, kind: "flashcard", prompt: "Term",
    options: [], expectedAnswer: "Definition", explanation: null, reviewState: "proposed",
    evidence: [{ documentId, pageNumber: 1, evidenceText: "Evidence", sourceWordIndexes: [0], confidence: 0.9, nodeIds: ["n1"], edgeIds: ["e1"] }],
  });
  await pdfStore.savePdfLearningActivities([source(firstId)]);
  await assert.rejects(() => pdfStore.savePdfLearningActivities([source(secondId)]), /تعارض معرّف نشاط/);
  assert.equal((await pdfStore.listPdfLearningActivities(firstId)).length, 1);
  assert.deepEqual(await pdfStore.listPdfLearningActivities(secondId), []);
});


test("round-trips approved activity bank progress in version 4 backups", async () => {
  const id = "activity-backup-roundtrip";
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
  await pdfStore.saveLocalPdf({
    id, name: "study.pdf", size: bytes.length, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: bytes.buffer,
  });
  const activity = {
    id: "activity-backup-1", documentId: id, kind: "flashcard",
    prompt: "Mitosis", options: [], expectedAnswer: "Cell division producing two genetically identical daughter cells.",
    explanation: null, reviewState: "proposed",
    evidence: [{ documentId: id, pageNumber: 1, evidenceText: "Mitosis produces two daughter cells.", sourceWordIndexes: [0, 1, 2], confidence: 0.96, nodeIds: ["term", "definition"], edgeIds: ["defines"] }],
  };
  await pdfStore.savePdfLearningActivities([activity]);
  await pdfStore.setPdfLearningActivityStatus(activity.id, "approved");
  await pdfStore.recordPdfLearningActivityReview(activity.id, "good", new Date("2026-12-26T12:00:00.000Z"));
  const backup = await pdfStore.exportLocalPdfArchive(id);
  const archive = JSON.parse(await backup.text());
  assert.equal(archive.version, 4);
  assert.equal(archive.learningActivities.length, 1);
  await pdfStore.deleteLocalPdf(id);
  await pdfStore.importLocalPdfArchive(await backup.text());
  const restored = await pdfStore.listPdfLearningActivities(id);
  assert.equal(restored.length, 1);
  assert.equal(restored[0].status, "approved");
  assert.equal(restored[0].repetitions, 1);
  assert.equal(restored[0].reviewHistory.length, 1);
  assert.equal(restored[0].dueAt, "2026-12-27T12:00:00.000Z");
});

test("continues to import version 3 archives without an activity bank", async () => {
  const id = "legacy-v3-without-activity-bank";
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
  await pdfStore.saveLocalPdf({
    id, name: "legacy.pdf", size: bytes.length, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: bytes.buffer,
  });
  const exported = await pdfStore.exportLocalPdfArchive(id);
  const archive = JSON.parse(await exported.text());
  archive.version = 3;
  delete archive.learningActivities;
  const legacyPayload = {
    format: archive.format, version: archive.version, createdAt: archive.createdAt,
    document: archive.document, pages: archive.pages, snapshots: archive.snapshots,
    ocrPages: archive.ocrPages, learningGraph: archive.learningGraph,
  };
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256", new TextEncoder().encode(JSON.stringify(legacyPayload)),
  );
  archive.checksum = {
    algorithm: "SHA-256",
    value: Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join(""),
  };
  await pdfStore.deleteLocalPdf(id);
  await pdfStore.importLocalPdfArchive(JSON.stringify(archive));
  assert.deepEqual(await pdfStore.listPdfLearningActivities(id), []);
});


test("rejects an activity-bank backup whose contents were changed after export", async () => {
  const id = "activity-backup-tamper";
  const bytes = new Uint8Array([37, 80, 68, 70, 45, 49]);
  await pdfStore.saveLocalPdf({
    id, name: "private.pdf", size: bytes.length, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: bytes.buffer,
  });
  const activity = {
    id: "activity-backup-tamper-card", documentId: id, kind: "flashcard",
    prompt: "Cell", options: [], expectedAnswer: "The basic unit of life.",
    explanation: null, reviewState: "proposed",
    evidence: [{
      documentId: id, pageNumber: 1, evidenceText: "The cell is the basic unit of life.",
      sourceWordIndexes: [0, 1, 2], confidence: 0.95, nodeIds: ["cell"], edgeIds: ["defines"],
    }],
  };
  await pdfStore.savePdfLearningActivities([activity]);
  const backup = await pdfStore.exportLocalPdfArchive(id);
  const archive = JSON.parse(await backup.text());
  archive.learningActivities[0].expectedAnswer = "Tampered answer";
  await pdfStore.deleteLocalPdf(id);
  await assert.rejects(
    pdfStore.importLocalPdfArchive(JSON.stringify(archive)),
    /SHA-256/,
  );
  assert.equal(await pdfStore.readLocalPdf(id), null);
  assert.deepEqual(await pdfStore.listPdfLearningActivities(id), []);
});


test("allows editing proposed activity text while preserving evidence and forbids editing approved records", async () => {
  const documentId = "activity-draft-edit";
  await pdfStore.saveLocalPdf({
    id: documentId, name: "private.pdf", size: 4, pageCount: 1,
    updatedAt: new Date().toISOString(), data: new ArrayBuffer(4),
  });
  const activity = {
    id: "activity-draft-edit-1", documentId, kind: "multiple-choice",
    prompt: "What is the capital?", options: ["Paris", "Rome"],
    expectedAnswer: "Paris", explanation: null, reviewState: "proposed",
    evidence: [{
      documentId, pageNumber: 1, evidenceText: "Paris is the capital of France.",
      sourceWordIndexes: [0, 1, 2], confidence: 0.94, nodeIds: ["q", "a", "o1", "o2"], edgeIds: ["has-option", "answers"],
    }],
  };
  await pdfStore.savePdfLearningActivities([activity]);
  const before = (await pdfStore.listPdfLearningActivities(documentId))[0];
  const updated = await pdfStore.updatePdfLearningActivityDraft(activity.id, {
    prompt: "Which city is the capital of France?",
    options: ["Paris", "Lyon", "Marseille"],
    expectedAnswer: "Paris",
    explanation: "Paris is the capital city of France.",
  });
  assert.equal(updated.prompt, "Which city is the capital of France?");
  assert.deepEqual(updated.evidence, before.evidence);
  assert.equal(updated.status, "proposed");
  await assert.rejects(
    pdfStore.updatePdfLearningActivityDraft(activity.id, {
      prompt: "Question", options: ["Paris", " paris "], expectedAnswer: "Paris", explanation: null,
    }),
    /التعديل غير صالح/,
  );
  await pdfStore.setPdfLearningActivityStatus(activity.id, "approved");
  await assert.rejects(
    pdfStore.updatePdfLearningActivityDraft(activity.id, {
      prompt: "Changed", options: ["Paris", "Lyon"], expectedAnswer: "Paris", explanation: null,
    }),
    /لا يمكن تعديل نشاط/,
  );
  const after = (await pdfStore.listPdfLearningActivities(documentId))[0];
  assert.equal(after.prompt, "Which city is the capital of France?");
  assert.deepEqual(after.evidence, before.evidence);
});
