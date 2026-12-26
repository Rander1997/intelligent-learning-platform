import "fake-indexeddb/auto";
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
  await pdfStore.restorePdfPageSnapshot(history[0].id);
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
  const dbRequest = indexedDB.open("rander-local-pdfs", 3);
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
  const reopened = indexedDB.open("rander-local-pdfs", 3);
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
