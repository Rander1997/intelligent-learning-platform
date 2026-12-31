type PageMap<T> = Record<string, T[]>;
type StoredPageRecord = {
  key: string;
  notebookId: string;
  pageNumber: number;
  drawings: unknown[];
  annotations: unknown[];
  updatedAt: number;
  revision: number;
  originDeviceId: string;
  schemaVersion: 2;
  syncState: "pending" | "synced";
  isDeleted: boolean;
};
export type NotebookPageMaps<TDrawing = unknown, TAnnotation = unknown> = { drawings: PageMap<TDrawing>; annotations: PageMap<TAnnotation> };
export type PendingNotebookPageChange = {
  entityId: string;
  entityType: "notebook-page";
  operation: "upsert" | "delete";
  revision: number;
  baseRevision: number;
  originDeviceId: string;
  updatedAt: number;
  payload?: { notebookId: string; pageNumber: number; drawings: unknown[]; annotations: unknown[] };
};
export type NotebookPageChangeAcknowledgement = { entityId: string; revision: number };

const DATABASE_NAME = "rander.notebook.page-content.v1";
const STORE_NAME = "pages";
const OUTBOX_STORE_NAME = "sync_outbox";
const META_STORE_NAME = "meta";
const DATABASE_VERSION = 2;
export const MAX_NOTEBOOK_PAGES = 10000;

function createDeviceId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `device-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

async function getLocalDeviceId(db: IDBDatabase): Promise<string> {
  const transaction = db.transaction(META_STORE_NAME, "readwrite");
  const store = transaction.objectStore(META_STORE_NAME);
  const complete = transactionComplete(transaction);
  const request = store.get("device-id");
  let deviceId = "";
  request.onsuccess = () => {
    const existing = request.result as { key: string; value: string } | undefined;
    deviceId = existing?.value || createDeviceId();
    if (!existing?.value) store.put({ key: "device-id", value: deviceId });
  };
  await complete;
  return deviceId;
}

function pageIdentity(key: string): { notebookId: string; pageNumber: number } | null {
  const marker = key.lastIndexOf(":page:");
  if (marker <= 0) return null;
  const notebookId = key.slice(0, marker);
  const pageText = key.slice(marker + 6);
  if (!/^[1-9]\d*$/.test(pageText)) return null;
  const pageNumber = Number(pageText);
  return notebookId && Number.isSafeInteger(pageNumber) && pageNumber <= MAX_NOTEBOOK_PAGES ? { notebookId, pageNumber } : null;
}

function openPageDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("IndexedDB is unavailable"));
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = (event) => {
      const db = request.result;
      const transaction = request.transaction;
      if (!transaction) return;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "key" });
        store.createIndex("notebookId", "notebookId", { unique: false });
      }
      if (!db.objectStoreNames.contains(OUTBOX_STORE_NAME)) {
        const outbox = db.createObjectStore(OUTBOX_STORE_NAME, { keyPath: "entityId" });
        outbox.createIndex("updatedAt", "updatedAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(META_STORE_NAME)) {
        db.createObjectStore(META_STORE_NAME, { keyPath: "key" }).put({ key: "device-id", value: createDeviceId() });
      }
      // Non-destructively upgrade v1 page records so each has a revision and a
      // queued local change ready for a future sync transport.
      if ((event as IDBVersionChangeEvent).oldVersion < 2) {
        const pages = transaction.objectStore(STORE_NAME);
        const outbox = transaction.objectStore(OUTBOX_STORE_NAME);
        const cursorRequest = pages.openCursor();
        cursorRequest.onsuccess = () => {
          const cursor = cursorRequest.result;
          if (!cursor) return;
          const record = cursor.value as Partial<StoredPageRecord> & { key: string; notebookId: string; pageNumber: number; drawings: unknown[]; annotations: unknown[]; updatedAt: number };
          const revision = Number.isSafeInteger(record.revision) && Number(record.revision) > 0 ? Number(record.revision) : 1;
          const deviceRecord = transaction.objectStore(META_STORE_NAME);
          const deviceRequest = deviceRecord.get("device-id");
          let originDeviceId = "";
          deviceRequest.onsuccess = () => {
            const device = deviceRequest.result as { key: string; value: string } | undefined;
            originDeviceId = device?.value || createDeviceId();
            if (!device?.value) deviceRecord.put({ key: "device-id", value: originDeviceId });
            const upgraded: StoredPageRecord = {
              ...record,
              revision,
              originDeviceId,
              schemaVersion: 2,
              syncState: "pending",
              isDeleted: Boolean(record.isDeleted),
            };
            cursor.update(upgraded);
            outbox.put({
              entityId: record.key,
              entityType: "notebook-page",
              operation: "upsert",
              revision,
              baseRevision: 0,
              originDeviceId,
              updatedAt: record.updatedAt || Date.now(),
            } satisfies PendingNotebookPageChange);
            cursor.continue();
          };
          deviceRequest.onerror = () => transaction.abort();
        };
      }
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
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

function nextRevision(previous: StoredPageRecord | undefined, queued: PendingNotebookPageChange | undefined): number {
  return Math.max(previous?.revision ?? 0, queued?.revision ?? 0) + 1;
}

export async function migrateLegacyNotebookPageMaps<TDrawing, TAnnotation>(legacy: NotebookPageMaps<TDrawing, TAnnotation>, legacyUpdatedAt?: string | number): Promise<number> {
  const db = await openPageDatabase();
  try {
    const originDeviceId = await getLocalDeviceId(db);
    const transaction = db.transaction([STORE_NAME, OUTBOX_STORE_NAME], "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const outbox = transaction.objectStore(OUTBOX_STORE_NAME);
    let migrated = 0;
    const complete = transactionComplete(transaction);
    const pagesRequest = store.getAll();
    const outboxRequest = outbox.getAll();
    let pages: StoredPageRecord[] | null = null;
    let queuedChanges: PendingNotebookPageChange[] | null = null;
    const applyMigration = () => {
      if (!pages || !queuedChanges) return;
      const existingByKey = new Map(pages.map((record) => [record.key, record]));
      const queuedByKey = new Map(queuedChanges.map((change) => [change.entityId, change]));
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
        const updatedAt = Number.isFinite(legacyTimestamp) ? Math.max(Date.now(), legacyTimestamp) : Date.now();
        const queued = queuedByKey.get(key);
        const revision = nextRevision(previous, queued);
        const baseRevision = queued?.baseRevision ?? previous?.revision ?? 0;
        store.put({ key, ...identity, drawings, annotations, updatedAt, revision, originDeviceId, schemaVersion: 2, syncState: "pending", isDeleted: false } satisfies StoredPageRecord);
        outbox.put({
          entityId: key, entityType: "notebook-page", operation: "upsert", revision, baseRevision, originDeviceId, updatedAt,
        } satisfies PendingNotebookPageChange);
        migrated += 1;
      }
    };
    pagesRequest.onsuccess = () => { pages = pagesRequest.result as StoredPageRecord[]; applyMigration(); };
    outboxRequest.onsuccess = () => { queuedChanges = outboxRequest.result as PendingNotebookPageChange[]; applyMigration(); };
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
      if (record.isDeleted) continue;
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
    const originDeviceId = await getLocalDeviceId(db);
    const transaction = db.transaction([STORE_NAME, OUTBOX_STORE_NAME], "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const outbox = transaction.objectStore(OUTBOX_STORE_NAME);
    let changed = 0;
    const complete = transactionComplete(transaction);
    const pagesRequest = store.getAll();
    const outboxRequest = outbox.getAll();
    let pages: StoredPageRecord[] | null = null;
    let queuedChanges: PendingNotebookPageChange[] | null = null;
    const persistChanges = () => {
      if (!pages || !queuedChanges) return;
      const existingByKey = new Map(pages.map((record) => [record.key, record]));
      const queuedByKey = new Map(queuedChanges.map((change) => [change.entityId, change]));
      const keys = new Set([...existingByKey.keys(), ...Object.keys(maps.drawings), ...Object.keys(maps.annotations)]);
      for (const key of keys) {
        const identity = pageIdentity(key);
        if (!identity) continue;
        const drawings = maps.drawings[key] ?? [];
        const annotations = maps.annotations[key] ?? [];
        const previous = existingByKey.get(key);
        const queued = queuedByKey.get(key);
        if (!drawings.length && !annotations.length) {
          if ((previous && !previous.isDeleted) || (queued && queued.operation !== "delete")) {
            const revision = nextRevision(previous, queued);
            const baseRevision = queued?.baseRevision ?? previous?.revision ?? 0;
            const updatedAt = Date.now();
            store.put({
              key, ...identity, drawings: [], annotations: [], updatedAt, revision,
              originDeviceId, schemaVersion: 2, syncState: "pending", isDeleted: true,
            } satisfies StoredPageRecord);
            outbox.put({ entityId: key, entityType: "notebook-page", operation: "delete", revision, baseRevision, originDeviceId, updatedAt } satisfies PendingNotebookPageChange);
            changed += 1;
          }
          continue;
        }
        const unchanged = previous && !previous.isDeleted
          && JSON.stringify(previous.drawings ?? []) === JSON.stringify(drawings)
          && JSON.stringify(previous.annotations ?? []) === JSON.stringify(annotations);
        if (unchanged) continue;
        const revision = nextRevision(previous, queued);
        const baseRevision = queued?.baseRevision ?? previous?.revision ?? 0;
        const updatedAt = Date.now();
        const record: StoredPageRecord = { key, ...identity, drawings, annotations, updatedAt, revision, originDeviceId, schemaVersion: 2, syncState: "pending", isDeleted: false };
        store.put(record);
        outbox.put({
          entityId: key, entityType: "notebook-page", operation: "upsert", revision, baseRevision, originDeviceId, updatedAt,
        } satisfies PendingNotebookPageChange);
        changed += 1;
      }
    };
    pagesRequest.onsuccess = () => { pages = pagesRequest.result as StoredPageRecord[]; persistChanges(); };
    outboxRequest.onsuccess = () => { queuedChanges = outboxRequest.result as PendingNotebookPageChange[]; persistChanges(); };
    await complete;
    if (changed && typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      try { window.dispatchEvent(new Event("rander:notebook-pages-changed")); }
      catch { /* Notification must never invalidate a committed local page save. */ }
    }
    return changed;
  } finally {
    db.close();
  }
}

/** Returns compacted, unsent page mutations with payloads read atomically from page storage. */
export async function listPendingNotebookPageChanges(limit = 250): Promise<PendingNotebookPageChange[]> {
  const db = await openPageDatabase();
  try {
    const transaction = db.transaction([STORE_NAME, OUTBOX_STORE_NAME], "readonly");
    const pages = transaction.objectStore(STORE_NAME);
    const outbox = transaction.objectStore(OUTBOX_STORE_NAME);
    const complete = transactionComplete(transaction);
    const changesPromise = new Promise<PendingNotebookPageChange[]>((resolve, reject) => {
      const request = outbox.getAll();
      request.onerror = () => reject(request.error ?? new Error("Could not read the local sync queue"));
      request.onsuccess = () => {
        const changes = request.result as PendingNotebookPageChange[];
        if (!changes.length) {
          resolve([]);
          return;
        }
        const hydrated = new Array<PendingNotebookPageChange>(changes.length);
        let remaining = changes.length;
        const finishOne = () => {
          remaining -= 1;
          if (remaining === 0) resolve(hydrated);
        };
        changes.forEach((change, index) => {
          if (change.operation === "delete") {
            hydrated[index] = change;
            finishOne();
            return;
          }
          const pageRequest = pages.get(change.entityId);
          pageRequest.onerror = () => reject(pageRequest.error ?? new Error("Could not read a queued notebook page"));
          pageRequest.onsuccess = () => {
            const page = pageRequest.result as StoredPageRecord | undefined;
            hydrated[index] = page && !page.isDeleted && page.revision === change.revision
              ? { ...change, payload: { notebookId: page.notebookId, pageNumber: page.pageNumber, drawings: page.drawings, annotations: page.annotations } }
              : change;
            finishOne();
          };
        });
      };
    });
    const records = await changesPromise;
    await complete;
    const safeLimit = Number.isSafeInteger(limit) ? Math.max(1, Math.min(1000, limit)) : 250;
    return records.sort((a, b) => a.updatedAt - b.updatedAt).slice(0, safeLimit);
  } finally {
    db.close();
  }
}

/** Acknowledges only the exact revision sent, preserving edits made during an upload. */
export async function acknowledgeNotebookPageChanges(acknowledgements: NotebookPageChangeAcknowledgement[]): Promise<number> {
  if (!acknowledgements.length) return 0;
  const db = await openPageDatabase();
  try {
    const transaction = db.transaction([STORE_NAME, OUTBOX_STORE_NAME], "readwrite");
    const pages = transaction.objectStore(STORE_NAME);
    const outbox = transaction.objectStore(OUTBOX_STORE_NAME);
    let acknowledged = 0;
    const complete = transactionComplete(transaction);
    for (const acknowledgement of acknowledgements) {
      const request = outbox.get(acknowledgement.entityId);
      request.onsuccess = () => {
        const queued = request.result as PendingNotebookPageChange | undefined;
        if (!queued || queued.revision !== acknowledgement.revision) return;
        outbox.delete(acknowledgement.entityId);
        const pageRequest = pages.get(acknowledgement.entityId);
        pageRequest.onsuccess = () => {
          const pageRecord = pageRequest.result as StoredPageRecord | undefined;
          if (pageRecord?.revision === acknowledgement.revision) {
            pages.put({ ...pageRecord, syncState: "synced" } satisfies StoredPageRecord);
          }
        };
        acknowledged += 1;
      };
    }
    await complete;
    return acknowledged;
  } finally {
    db.close();
  }
}


export type SyncedNotebookPageSnapshot = {
  entityId: string;
  notebookId: string;
  pageNumber: number;
  drawings: unknown[];
  annotations: unknown[];
  revision: number;
  updatedAt: string;
  originDeviceId?: string;
  isDeleted?: boolean;
  expectedLocalRevision?: number;
};

/**
 * Applies a validated server snapshot without clobbering edits made while the
 * request was in flight. A newer local outbox item is rebased onto the server
 * revision so the next sync can safely continue.
 */
export async function applySyncedNotebookPageSnapshot(snapshot: SyncedNotebookPageSnapshot): Promise<void> {
  if (!snapshot || typeof snapshot.entityId !== "string" || !snapshot.entityId ||
      !Number.isSafeInteger(snapshot.pageNumber) || snapshot.pageNumber < 1 ||
      snapshot.pageNumber > MAX_NOTEBOOK_PAGES ||
      !Number.isSafeInteger(snapshot.revision) || snapshot.revision < 1 ||
      (snapshot.expectedLocalRevision !== undefined &&
        (!Number.isSafeInteger(snapshot.expectedLocalRevision) || snapshot.expectedLocalRevision < 1)) ||
      typeof snapshot.updatedAt !== "string" || !Number.isFinite(Date.parse(snapshot.updatedAt)) ||
      !Array.isArray(snapshot.drawings) || !Array.isArray(snapshot.annotations)) {
    throw new Error("لقطة الصفحة السحابية غير صالحة؛ لم يتم تطبيقها.");
  }
  const identity = pageIdentity(snapshot.entityId);
  if (!identity || identity.notebookId !== snapshot.notebookId || identity.pageNumber !== snapshot.pageNumber) {
    throw new Error("معرّف الصفحة السحابية لا يطابق الدفتر والصفحة؛ لم يتم تطبيقها.");
  }
  const db = await openPageDatabase();
  try {
    const transaction = db.transaction([STORE_NAME, OUTBOX_STORE_NAME], "readwrite");
    const pages = transaction.objectStore(STORE_NAME);
    const outbox = transaction.objectStore(OUTBOX_STORE_NAME);
    const done = transactionComplete(transaction);
    const queuedRequest = outbox.get(snapshot.entityId);
    queuedRequest.onsuccess = () => {
      const queued = queuedRequest.result as PendingNotebookPageChange | undefined;
      const pageRequest = pages.get(snapshot.entityId);
      pageRequest.onsuccess = () => {
        const current = pageRequest.result as StoredPageRecord | undefined;
        if (snapshot.expectedLocalRevision === undefined) {
          // A remote-only hydration must not replace a page edited locally
          // after the initial outbox snapshot was read.
          if (queued || current?.syncState === "pending") return;
        } else {
          const expected = snapshot.expectedLocalRevision;
          if (queued && queued.revision > expected) {
            // The sent revision was accepted, but the user edited again while
            // it was uploading. Preserve the new content and advance its base.
            outbox.put({ ...queued, baseRevision: snapshot.revision });
            return;
          }
          if (queued && queued.revision !== expected) return;
          if (!queued && current && current.revision > expected) return;
          if (queued?.revision === expected) outbox.delete(snapshot.entityId);
        }
        pages.put({
          key: snapshot.entityId,
          notebookId: snapshot.notebookId,
          pageNumber: snapshot.pageNumber,
          drawings: snapshot.drawings,
          annotations: snapshot.annotations,
          updatedAt: Date.parse(snapshot.updatedAt),
          revision: snapshot.revision,
          originDeviceId: snapshot.originDeviceId || "cloud",
          schemaVersion: 2,
          syncState: "synced",
          isDeleted: Boolean(snapshot.isDeleted),
        } satisfies StoredPageRecord);
      };
      pageRequest.onerror = () => {
        try { transaction.abort(); } catch { /* Transaction may already be aborting. */ }
      };
    };
    queuedRequest.onerror = () => {
      try { transaction.abort(); } catch { /* Transaction may already be aborting. */ }
    };
    await done;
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
