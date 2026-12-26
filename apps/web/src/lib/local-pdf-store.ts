export type LocalPdfDocument = { id: string; name: string; size: number; pageCount: number; updatedAt: string; linkedNotebookId?: string };
type StoredPdf = LocalPdfDocument & { data: ArrayBuffer };
const DB_NAME = "rander-local-pdfs";
const STORE_NAME = "documents";
function openPdfDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: "id" });
      if (!db.objectStoreNames.contains(INK_STORE)) db.createObjectStore(INK_STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("تعذر فتح مخزن ملفات PDF."));
  });
}
export async function listLocalPdfs(): Promise<LocalPdfDocument[]> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve((request.result as StoredPdf[]).map(({ id, name, size, pageCount, updatedAt, linkedNotebookId }) => ({ id, name, size, pageCount, updatedAt, linkedNotebookId })));
    request.onerror = () => reject(request.error);
    request.transaction?.addEventListener("complete", () => db.close());
  });
}
export async function saveLocalPdf(document: StoredPdf): Promise<void> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(document);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error); };
    transaction.onabort = () => { db.close(); reject(transaction.error); };
  });
}
export async function updateLocalPdfNotebookLink(id: string, linkedNotebookId: string | null): Promise<void> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(id);
    request.onsuccess = () => {
      const document = request.result as StoredPdf | undefined;
      if (!document) return;
      if (linkedNotebookId) store.put({ ...document, linkedNotebookId, updatedAt: new Date().toISOString() });
      else { const next = { ...document, updatedAt: new Date().toISOString() }; delete next.linkedNotebookId; store.put(next); }
    };
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error); };
  });
}
export async function readLocalPdf(id: string): Promise<StoredPdf | null> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(id);
    request.onsuccess = () => resolve((request.result as StoredPdf | undefined) ?? null);
    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => db.close();
  });
}
export async function deleteLocalPdf(id: string): Promise<void> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(id);
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error); };
  });
}

export type PdfInkStroke = { points: Array<{ x: number; y: number }>; color: string; width: number; erase?: boolean };
export type PdfPageAnnotation = { id: string; type: "text" | "shape" | "image"; x: number; y: number; text?: string; shape?: "rectangle" | "square" | "ellipse" | "circle" | "line" | "arrow" | "angle" | "arc" | "curve" | "triangle" | "diamond" | "pentagon" | "hexagon"; width?: number; height?: number; color?: string; strokeWidth?: number; rotation?: number; controlPoints?: Array<{ x: number; y: number }>;
  showAngleMeasures?: boolean; showAngleMarks?: boolean; showSideMeasures?: boolean; showAreaMeasures?: boolean; measurementScale?: number; measurementUnit?: "mm" | "cm" | "m"; dataUrl?: string; alt?: string };
export type PdfPageInk = { id: string; strokes: PdfInkStroke[]; annotations?: PdfPageAnnotation[] };
const INK_STORE = "page-ink";
function openInkDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: "id" });
      if (!db.objectStoreNames.contains(INK_STORE)) db.createObjectStore(INK_STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("تعذر فتح قاعدة بيانات التعليقات."));
  });
}
export async function readPdfPageInk(id: string): Promise<PdfInkStroke[]> {
  const db = await openInkDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(INK_STORE, "readonly");
    const request = transaction.objectStore(INK_STORE).get(id);
    request.onsuccess = () => resolve((request.result as PdfPageInk | undefined)?.strokes ?? []);
    request.onerror = () => reject(request.error);
    transaction.oncomplete = () => db.close();
  });
}
export async function savePdfPageInk(id: string, strokes: PdfInkStroke[]): Promise<void> {
  const db = await openInkDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(INK_STORE, "readwrite");
    const store = transaction.objectStore(INK_STORE);
    const request = store.get(id);
    request.onsuccess = () => {
      const existing = (request.result as PdfPageInk | undefined) ?? { id, strokes: [] };
      store.put({ ...existing, strokes });
    };
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error); };
    transaction.onabort = () => { db.close(); reject(transaction.error); };
  });
}
export async function deletePdfInkForDocument(documentId: string): Promise<void> {
  const db = await openInkDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(INK_STORE, "readwrite");
    const request = transaction.objectStore(INK_STORE).openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        if (String(cursor.key).startsWith(documentId + ":")) cursor.delete();
        cursor.continue();
      }
    };
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error); };
  });
}

export async function readPdfPageAnnotations(id: string): Promise<PdfPageAnnotation[]> {
  const db = await openInkDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(INK_STORE, "readonly");
    const request = tx.objectStore(INK_STORE).get(id);
    request.onsuccess = () => resolve((request.result as PdfPageInk | undefined)?.annotations ?? []);
    request.onerror = () => reject(request.error);
    tx.oncomplete = () => db.close();
  });
}
export async function savePdfPageAnnotations(id: string, annotations: PdfPageAnnotation[]): Promise<void> {
  const db = await openInkDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(INK_STORE, "readwrite");
    const store = tx.objectStore(INK_STORE);
    const request = store.get(id);
    request.onsuccess = () => {
      const existing = (request.result as PdfPageInk | undefined) ?? { id, strokes: [] };
      store.put({ ...existing, annotations });
    };
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  });
}
