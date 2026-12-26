import "fake-indexeddb/auto";
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const DB_NAME = "rander-local-pdfs";
const pdfStore = await loadTypeScriptModule(new URL("../src/lib/local-pdf-store.ts", import.meta.url));

function deleteDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Database deletion was blocked by an open test connection."));
  });
}

beforeEach(async () => {
  await deleteDatabase();
});

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 3);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error ?? new Error("Transaction aborted."));
  });
}

async function readRawPage(id) {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction("page-ink", "readonly").objectStore("page-ink").get(id);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

test("persists, lists, links, reads and deletes PDF documents through IndexedDB", async () => {
  const document = {
    id: "book-1", name: "science.pdf", size: 4, pageCount: 2,
    updatedAt: "2026-12-26T00:00:00.000Z", data: new Uint8Array([1, 2, 3, 4]).buffer,
  };
  await pdfStore.saveLocalPdf(document);
  const loaded = await pdfStore.readLocalPdf("book-1");
  assert.equal(loaded.name, "science.pdf");
  assert.deepEqual([...new Uint8Array(loaded.data)], [1, 2, 3, 4]);
  assert.deepEqual((await pdfStore.listLocalPdfs()).map(({ id, name }) => ({ id, name })), [
    { id: "book-1", name: "science.pdf" },
  ]);

  await pdfStore.updateLocalPdfNotebookLink("book-1", "notebook-1");
  assert.equal((await pdfStore.readLocalPdf("book-1")).linkedNotebookId, "notebook-1");
  await pdfStore.deleteLocalPdf("book-1");
  assert.equal(await pdfStore.readLocalPdf("book-1"), null);
  assert.deepEqual(await pdfStore.listLocalPdfs(), []);
});

test("ink and annotations survive separate transactional writes and reads", async () => {
  const pageId = "book-1:page:1";
  const strokes = [{ points: [{ x: 0.1, y: 0.2 }, { x: 0.3, y: 0.4 }], color: "#123456", width: 2 }];
  const annotations = [{ id: "note-1", type: "text", x: 0.2, y: 0.3, text: "ملاحظة" }];

  await pdfStore.savePdfPageInk(pageId, strokes);
  await pdfStore.savePdfPageAnnotations(pageId, annotations);

  assert.deepEqual(await pdfStore.readPdfPageInk(pageId), strokes);
  assert.deepEqual(await pdfStore.readPdfPageAnnotations(pageId), annotations);
  const raw = await readRawPage(pageId);
  assert.deepEqual(raw.strokes, strokes);
  assert.deepEqual(raw.annotations, annotations);
});

test("rejects invalid page writes without changing the previously committed ink", async () => {
  const pageId = "book-1:page:2";
  const valid = [{ points: [{ x: 0.5, y: 0.5 }], color: "#000000", width: 2 }];
  await pdfStore.savePdfPageInk(pageId, valid);

  await assert.rejects(
    pdfStore.savePdfPageInk(pageId, [{ points: [{ x: Number.NaN, y: 0.5 }], color: "#000000", width: 2 }]),
    /غير صالحة/,
  );
  assert.deepEqual(await pdfStore.readPdfPageInk(pageId), valid);
});

test("aborts both ink and annotation writes when the stored page record is damaged", async () => {
  const pageId = "book-1:page:3";
  await pdfStore.savePdfPageInk(pageId, [
    { points: [{ x: 0.2, y: 0.2 }], color: "#000000", width: 2 },
  ]);
  const damaged = {
    id: pageId,
    strokes: [{ points: [], color: "#000000", width: 2 }],
    annotations: [],
    untouchedMarker: "preserve-me",
  };
  const db = await openDatabase();
  try {
    const transaction = db.transaction("page-ink", "readwrite");
    transaction.objectStore("page-ink").put(damaged);
    await transactionDone(transaction);
  } finally {
    db.close();
  }

  await assert.rejects(
    pdfStore.savePdfPageInk(pageId, [{ points: [{ x: 0.1, y: 0.1 }], color: "#000000", width: 2 }]),
    /تالف/,
  );
  await assert.rejects(
    pdfStore.savePdfPageAnnotations(pageId, [{ id: "new", type: "text", x: 0.1, y: 0.1, text: "new" }]),
    /تالف/,
  );
  assert.deepEqual(await readRawPage(pageId), damaged);
});

test("deleting one document's ink does not delete another document with a shared prefix", async () => {
  const first = "book:page:1";
  const second = "book-archive:page:1";
  const strokes = [{ points: [{ x: 0.1, y: 0.1 }], color: "#000000", width: 2 }];
  await pdfStore.savePdfPageInk(first, strokes);
  await pdfStore.savePdfPageInk(second, strokes);

  await pdfStore.deletePdfInkForDocument("book");
  assert.deepEqual(await pdfStore.readPdfPageInk(first), []);
  assert.deepEqual(await pdfStore.readPdfPageInk(second), strokes);
});


test("deletes a PDF and its page ink atomically without touching similarly prefixed documents", async () => {
  const document = {
    id: "book", name: "book.pdf", size: 2, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: new Uint8Array([7, 8]).buffer,
  };
  const strokes = [{ points: [{ x: 0.4, y: 0.4 }], color: "#000000", width: 2 }];
  await pdfStore.saveLocalPdf(document);
  await pdfStore.savePdfPageInk("book:page:1", strokes);
  await pdfStore.savePdfPageInk("book-archive:page:1", strokes);

  await pdfStore.deleteLocalPdf("book");
  assert.equal(await pdfStore.readLocalPdf("book"), null);
  assert.deepEqual(await pdfStore.readPdfPageInk("book:page:1"), []);
  assert.deepEqual(await pdfStore.readPdfPageInk("book-archive:page:1"), strokes);
});

test("does not mutate a damaged PDF record when updating its notebook link or listing the library", async () => {
  const valid = {
    id: "damaged-book", name: "book.pdf", size: 2, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: new Uint8Array([1, 2]).buffer,
  };
  await pdfStore.saveLocalPdf(valid);
  const damaged = { ...valid, size: 9, untouchedMarker: "preserve-me" };
  const db = await openDatabase();
  try {
    const transaction = db.transaction("documents", "readwrite");
    transaction.objectStore("documents").put(damaged);
    await transactionDone(transaction);
  } finally {
    db.close();
  }

  await assert.rejects(pdfStore.updateLocalPdfNotebookLink("damaged-book", "notebook-1"), /تالف/);
  await assert.rejects(pdfStore.listLocalPdfs(), /تالف/);
  const after = await new Promise(async (resolve, reject) => {
    const readDb = await openDatabase();
    const request = readDb.transaction("documents", "readonly").objectStore("documents").get("damaged-book");
    request.onsuccess = () => { resolve(request.result); readDb.close(); };
    request.onerror = () => { reject(request.error); readDb.close(); };
  });
  assert.equal(after.size, 9);
  assert.equal(after.untouchedMarker, "preserve-me");
});


test("does not overwrite a damaged PDF record when saving a replacement with the same ID", async () => {
  const valid = {
    id: "protected-book", name: "original.pdf", size: 3, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: new Uint8Array([1, 2, 3]).buffer,
  };
  await pdfStore.saveLocalPdf(valid);
  const damaged = { ...valid, size: 8, untouchedMarker: "original-corruption-evidence" };
  const db = await openDatabase();
  try {
    const transaction = db.transaction("documents", "readwrite");
    transaction.objectStore("documents").put(damaged);
    await transactionDone(transaction);
  } finally {
    db.close();
  }

  await assert.rejects(
    pdfStore.saveLocalPdf({
      ...valid, name: "replacement.pdf", data: new Uint8Array([4, 5, 6]).buffer,
    }),
    /تالف/,
  );
  const after = await new Promise(async (resolve, reject) => {
    const readDb = await openDatabase();
    const request = readDb.transaction("documents", "readonly").objectStore("documents").get("protected-book");
    request.onsuccess = () => { resolve(request.result); readDb.close(); };
    request.onerror = () => { reject(request.error); readDb.close(); };
  });
  assert.equal(after.name, "original.pdf");
  assert.equal(after.size, 8);
  assert.equal(after.untouchedMarker, "original-corruption-evidence");
});

test("allows replacing a valid PDF while preserving atomic read-after-write behavior", async () => {
  await pdfStore.saveLocalPdf({
    id: "replaceable-book", name: "old.pdf", size: 2, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: new Uint8Array([1, 2]).buffer,
  });
  await pdfStore.saveLocalPdf({
    id: "replaceable-book", name: "new.pdf", size: 3, pageCount: 2,
    updatedAt: "2026-12-26T00:01:00.000Z", data: new Uint8Array([3, 4, 5]).buffer,
  });
  const loaded = await pdfStore.readLocalPdf("replaceable-book");
  assert.equal(loaded.name, "new.pdf");
  assert.deepEqual([...new Uint8Array(loaded.data)], [3, 4, 5]);
});

test("read operations remain usable after an IndexedDB transaction aborts", async () => {
  await pdfStore.savePdfPageInk("seed:page:1", [
    { points: [{ x: 0.1, y: 0.1 }], color: "#000000", width: 2 },
  ]);
  const db = await openDatabase();
  const transaction = db.transaction("page-ink", "readwrite");
  transaction.abort();
  await new Promise((resolve) => setImmediate(resolve));
  db.close();

  // A fresh read of a missing page is a valid empty result and proves that
  // the aborted transaction did not leave a connection blocking the store.
  assert.deepEqual(await pdfStore.readPdfPageInk("missing:page:1"), []);
  assert.deepEqual(await pdfStore.readPdfPageAnnotations("missing:page:1"), []);
});


test("runtime validators reject null and malformed records without throwing", async () => {
  assert.equal(pdfStore.isValidPdfDocument(null), false);
  assert.equal(pdfStore.isValidPdfDocument(undefined), false);
  assert.equal(pdfStore.isValidPdfDocument("not-a-document"), false);
  assert.equal(pdfStore.isValidPdfPageRecord(null), false);
  assert.equal(pdfStore.isValidPdfPageRecord({ id: "page-1", strokes: null }), false);
});

test("library listing and single-document reads reject malformed stored values safely", async () => {
  await pdfStore.saveLocalPdf({
    id: "seed-library", name: "seed.pdf", size: 1, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: new Uint8Array([1]).buffer,
  });
  const db = await openDatabase();
  try {
    const transaction = db.transaction("documents", "readwrite");
    transaction.objectStore("documents").put({ id: "broken-record", name: null, data: null });
    await transactionDone(transaction);
  } finally {
    db.close();
  }
  await assert.rejects(pdfStore.listLocalPdfs(), /تالف/);
  await assert.rejects(pdfStore.readLocalPdf("broken-record"), /تالفة|غير مكتملة/);
});


test("upgrades an existing version-2 PDF database without losing stored page ink", async () => {
  const request = indexedDB.open(DB_NAME, 2);
  const legacyDb = await new Promise((resolve, reject) => {
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore("documents", { keyPath: "id" });
      db.createObjectStore("page-ink", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  await new Promise((resolve, reject) => {
    const tx = legacyDb.transaction("page-ink", "readwrite");
    tx.objectStore("page-ink").put({
      id: "legacy-book:page:1",
      strokes: [{ points: [{ x: 0.25, y: 0.75 }], color: "#111111", width: 2 }],
    });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
  legacyDb.close();

  assert.deepEqual(await pdfStore.readPdfPageInk("legacy-book:page:1"), [
    { points: [{ x: 0.25, y: 0.75 }], color: "#111111", width: 2 },
  ]);
  assert.deepEqual(await pdfStore.listPdfPageSnapshots("legacy-book:page:1"), []);
});

test("deleting a source PDF removes its page revisions in the same cleanup path", async () => {
  await pdfStore.saveLocalPdf({
    id: "revision-book", name: "revision.pdf", size: 2, pageCount: 1,
    updatedAt: "2026-12-26T00:00:00.000Z", data: new Uint8Array([1, 2]).buffer,
  });
  const pageId = "revision-book:page:1";
  await pdfStore.savePdfPageInk(pageId, [
    { points: [{ x: 0.1, y: 0.1 }], color: "#111111", width: 2 },
  ]);
  await pdfStore.savePdfPageInk(pageId, [
    { points: [{ x: 0.9, y: 0.9 }], color: "#222222", width: 3 },
  ]);
  assert.equal((await pdfStore.listPdfPageSnapshots(pageId)).length, 1);
  await pdfStore.deleteLocalPdf("revision-book");
  assert.deepEqual(await pdfStore.listPdfPageSnapshots(pageId), []);
  assert.deepEqual(await pdfStore.readPdfPageInk(pageId), []);
});
