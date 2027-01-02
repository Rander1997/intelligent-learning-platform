// Syncs the handwriting editor's notebooks (IndexedDB "nb2030") through the learner's account.
import { INK_PREFIX, inkHash, inkRecordId, parseInkRecordId, planInkPage, type InkBase } from "./ink-sync-core";

type Pages = Record<string, unknown[]>;
export type InkRow = { record_id: string; payload: Record<string, unknown>; revision: number };
export type InkWrite<Row extends InkRow> = (recordId: string, payload: Record<string, unknown>, existing?: Row) => Promise<{ row: Row | null; conflict: boolean }>;

const STATE_KEY = "rander.ink-sync.v1";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("nb2030", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("p");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function readAll(db: IDBDatabase): Promise<Map<string, Pages>> {
  return new Promise((resolve, reject) => {
    const found = new Map<string, Pages>();
    const request = db.transaction("p").objectStore("p").openCursor();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return resolve(found);
      found.set(String(cursor.key), (cursor.value ?? {}) as Pages);
      cursor.continue();
    };
    request.onerror = () => reject(request.error);
  });
}

/** Writes pulled pages, leaving any page that changed since it was read. */
function writePages(db: IDBDatabase, key: string, changes: Array<{ page: number; before: unknown[]; after: unknown[] }>): Promise<Set<number>> {
  return new Promise((resolve, reject) => {
    const written = new Set<number>();
    const tx = db.transaction("p", "readwrite");
    const store = tx.objectStore("p");
    const request = store.get(key);
    request.onsuccess = () => {
      const pages = (request.result ?? {}) as Pages;
      for (const change of changes) {
        if (inkHash(pages[change.page] ?? []) !== inkHash(change.before)) continue;
        pages[change.page] = change.after;
        written.add(change.page);
      }
      store.put(pages, key);
    };
    tx.oncomplete = () => resolve(written);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// An open editor keeps its pages in memory and holds this lock, so its notebook is not rewritten.
async function unlessOpen(key: string, work: (free: boolean) => Promise<void>): Promise<void> {
  if (!navigator.locks) return work(false);
  await navigator.locks.request(`rander-nb:${key}`, { ifAvailable: true }, (lock) => work(Boolean(lock)));
}

export async function syncInkNotebooks<Row extends InkRow>(
  userId: string,
  rows: Row[],
  write: InkWrite<Row>,
  options: { includePdfs: boolean; maxBytes: number },
): Promise<{ synced: number; conflicts: number; skippedLarge: number }> {
  let state: Record<string, InkBase> = {};
  try { state = JSON.parse(localStorage.getItem(`${STATE_KEY}.${userId}`) ?? "{}"); } catch { state = {}; }
  const result = { synced: 0, conflicts: 0, skippedLarge: 0 };
  const remote = new Map(rows.filter((row) => row.record_id.startsWith(INK_PREFIX)).map((row) => [row.record_id, row]));
  const db = await openDb();
  try {
    const local = await readAll(db);
    const pagesByKey = new Map<string, Set<number>>();
    const add = (key: string, page: number) => {
      // Notes on a personal PDF leave the device only when PDF backup is on.
      if (key.startsWith("pdf-") && !options.includePdfs) return;
      if (!pagesByKey.has(key)) pagesByKey.set(key, new Set());
      pagesByKey.get(key)!.add(page);
    };
    for (const [key, pages] of local) for (const page of Object.keys(pages)) add(key, Number(page));
    for (const id of [...remote.keys(), ...Object.keys(state)]) {
      const parsed = parseInkRecordId(id);
      if (parsed) add(parsed.key, parsed.page);
    }

    for (const [key, pageNumbers] of pagesByKey) {
      await unlessOpen(key, async (free) => {
        const pulls: Array<{ page: number; before: unknown[]; after: unknown[]; id: string; base: InkBase }> = [];
        for (const page of pageNumbers) {
          const id = inkRecordId(key, page);
          const items = local.get(key)?.[page] ?? [];
          const row = remote.get(id);
          const remoteItems = row && Array.isArray(row.payload.items) ? row.payload.items as unknown[] : [];
          const plan = planInkPage(items, row ? { items: remoteItems, revision: row.revision } : undefined, state[id]);
          if (plan.action === "none") {
            if (row) state[id] = { revision: row.revision, hash: inkHash(items) };
            continue;
          }
          if (plan.action === "pull") {
            if (free) pulls.push({ page, before: items, after: remoteItems, id, base: { revision: row!.revision, hash: inkHash(remoteItems) } });
            continue;
          }
          if (plan.action === "merge" && !free) continue;
          const next = plan.action === "merge" ? plan.items : items;
          const payload = { kind: "ink-page", notebookKey: key, pageNumber: page, items: next, updatedAt: new Date().toISOString() };
          if (new TextEncoder().encode(JSON.stringify(payload)).byteLength > options.maxBytes) {
            result.skippedLarge += 1;
            continue;
          }
          const saved = await write(id, payload, row);
          if (saved.conflict || !saved.row) {
            result.conflicts += 1;
            continue;
          }
          const base = { revision: saved.row.revision, hash: inkHash(next) };
          if (plan.action === "merge") pulls.push({ page, before: items, after: next, id, base });
          else state[id] = base;
          result.synced += 1;
        }
        if (!pulls.length) return;
        const written = await writePages(db, key, pulls);
        for (const pull of pulls) {
          if (!written.has(pull.page)) continue;
          state[pull.id] = pull.base;
          result.synced += 1;
        }
        try { localStorage.setItem(`nbT${key}`, new Date().toISOString()); } catch { /* ordering only */ }
      });
    }
  } finally {
    db.close();
    try { localStorage.setItem(`${STATE_KEY}.${userId}`, JSON.stringify(state)); } catch { /* next sync compares content */ }
  }
  return result;
}
