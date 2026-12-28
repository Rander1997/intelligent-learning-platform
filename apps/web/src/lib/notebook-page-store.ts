type PageMap<T> = Record<string, T[]>;
type StoredPageRecord = { key: string; notebookId: string; pageNumber: number; drawings: unknown[]; annotations: unknown[]; updatedAt: number };
export type NotebookPageMaps<TDrawing = unknown, TAnnotation = unknown> = { drawings: PageMap<TDrawing>; annotations: PageMap<TAnnotation> };

const DATABASE_NAME = "rander.notebook.page-content.v1";
const STORE_NAME = "pages";
const DATABASE_VERSION = 1;

function pageIdentity(key: string): { notebookId: string; pageNumber: number } | null {
  const marker = key.lastIndexOf(":page:");
  if (marker <= 0) return null;
  const notebookId = key.slice(0, marker);
  const pageNumber = Number(key.slice(marker + 6));
  return notebookId && Number.isInteger(pageNumber) && pageNumber > 0 ? { notebookId, pageNumber } : null;
}

function openPageDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB is unavailable"));
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "key" });
        store.createIndex("notebookId", "notebookId", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open notebook page storage"));
    request.onblocked = () => reject(new Error("Notebook page storage upgrade is blocked"));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Notebook page storage request failed"));
  });
}

function transactionComplete(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("Notebook page storage transaction failed"));
    transaction.onabort = () => reject(transaction.error ?? new Error("Notebook page storage transaction was aborted"));
  });
}

export async function migrateLegacyNotebookPageMaps<TDrawing, TAnnotation>(legacy: NotebookPageMaps<TDrawing, TAnnotation>, legacyUpdatedAt?: string | number): Promise<number> {
  const db = await openPageDatabase();
  try {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    let migrated = 0;
    const complete = transactionComplete(transaction);
    const request = store.getAll();
    request.onsuccess = () => {
      const existing = request.result as StoredPageRecord[];
      const existingByKey = new Map(existing.map((record) => [record.key, record]));
      const legacyTimestamp = typeof legacyUpdatedAt === "number" ? legacyUpdatedAt : legacyUpdatedAt ? Date.parse(legacyUpdatedAt) : Number.NaN;
      const keys = new Set([...Object.keys(legacy.drawings), ...Object.keys(legacy.annotations)]);
      for (const key of keys) {
        const identity = pageIdentity(key);
        if (!identity) continue;
        const previous = existingByKey.get(key);
        if (previous && (!Number.isFinite(legacyTimestamp) || previous.updatedAt >= legacyTimestamp)) continue;
        const drawings = legacy.drawings[key] ?? [];
        const annotations = legacy.annotations[key] ?? [];
        if (!drawings.length && !annotations.length) continue;
        store.put({ key, ...identity, drawings, annotations, updatedAt: Number.isFinite(legacyTimestamp) ? Math.max(Date.now(), legacyTimestamp) : Date.now() } satisfies StoredPageRecord);
        migrated += 1;
      }
    };
    await complete;
    return migrated;
  } finally {
    db.close();
  }
}

export async function loadNotebookPageMaps<TDrawing = unknown, TAnnotation = unknown>(): Promise<NotebookPageMaps<TDrawing, TAnnotation>> {
  const db = await openPageDatabase();
  try {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const records = await requestResult(transaction.objectStore(STORE_NAME).getAll()) as StoredPageRecord[];
    const drawings: PageMap<TDrawing> = {};
    const annotations: PageMap<TAnnotation> = {};
    for (const record of records) {
      if (!record || typeof record.key !== "string" || !pageIdentity(record.key)) continue;
      if (Array.isArray(record.drawings) && record.drawings.length) drawings[record.key] = record.drawings as TDrawing[];
      if (Array.isArray(record.annotations) && record.annotations.length) annotations[record.key] = record.annotations as TAnnotation[];
    }
    return { drawings, annotations };
  } finally {
    db.close();
  }
}

export async function saveNotebookPageMaps<TDrawing, TAnnotation>(maps: NotebookPageMaps<TDrawing, TAnnotation>): Promise<number> {
  const db = await openPageDatabase();
  try {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    let changed = 0;
    const complete = transactionComplete(transaction);
    const request = store.getAll();
    request.onsuccess = () => {
      const existing = request.result as StoredPageRecord[];
      const existingByKey = new Map(existing.map((record) => [record.key, record]));
      const keys = new Set([...existingByKey.keys(), ...Object.keys(maps.drawings), ...Object.keys(maps.annotations)]);
      for (const key of keys) {
        const identity = pageIdentity(key);
        if (!identity) continue;
        const drawings = maps.drawings[key] ?? [];
        const annotations = maps.annotations[key] ?? [];
        const previous = existingByKey.get(key);
        if (!drawings.length && !annotations.length) {
          if (previous) {
            store.delete(key);
            changed += 1;
          }
          continue;
        }
        const unchanged = previous
          && JSON.stringify(previous.drawings ?? []) === JSON.stringify(drawings)
          && JSON.stringify(previous.annotations ?? []) === JSON.stringify(annotations);
        if (unchanged) continue;
        store.put({ key, ...identity, drawings, annotations, updatedAt: Date.now() } satisfies StoredPageRecord);
        changed += 1;
      }
    };
    await complete;
    return changed;
  } finally {
    db.close();
  }
}

export async function estimateNotebookPageStorage(): Promise<{ usage?: number; quota?: number }> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) return {};
  const estimate = await navigator.storage.estimate();
  return {
    ...(typeof estimate.usage === "number" ? { usage: estimate.usage } : {}),
    ...(typeof estimate.quota === "number" ? { quota: estimate.quota } : {}),
  };
}

export async function requestNotebookStoragePersistence(): Promise<boolean | null> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return null;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
