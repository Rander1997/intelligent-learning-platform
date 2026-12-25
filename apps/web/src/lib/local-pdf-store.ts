export type LocalPdfDocument = { id: string; name: string; size: number; pageCount: number; updatedAt: string };
type StoredPdf = LocalPdfDocument & { data: ArrayBuffer };
const DB_NAME = "rander-local-pdfs";
const STORE_NAME = "documents";
function openPdfDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("تعذر فتح مخزن ملفات PDF."));
  });
}
export async function listLocalPdfs(): Promise<LocalPdfDocument[]> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve((request.result as StoredPdf[]).map(({ id, name, size, pageCount, updatedAt }) => ({ id, name, size, pageCount, updatedAt })));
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
