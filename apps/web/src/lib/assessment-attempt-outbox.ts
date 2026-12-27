/**
 * Durable browser outbox for assessment commands.
 *
 * This is a device-local queue only. It never claims server persistence,
 * never sends requests, and never resolves revision conflicts automatically.
 */
export type AssessmentOutboxCommandType = "answer" | "submit" | "expire";
export type AssessmentOutboxStatus = "pending" | "conflict" | "blocked";
export type AssessmentOutboxEntry = {
  sequence: number;
  accountScope: string;
  attemptId: string;
  commandId: string;
  commandType: AssessmentOutboxCommandType;
  expectedRevision: number;
  payload: Record<string, unknown>;
  createdAt: string;
  status: AssessmentOutboxStatus;
  retryCount: number;
  lastError: string | null;
  leaseOwner?: string | null;
  leaseExpiresAt?: string | null;
};
export type AssessmentOutboxEnqueueResult =
  | { status: "queued"; entry: AssessmentOutboxEntry }
  | { status: "already-queued"; entry: AssessmentOutboxEntry }
  | { status: "idempotency-conflict"; entry: AssessmentOutboxEntry };
export type AssessmentOutboxSnapshot = {
  entries: AssessmentOutboxEntry[];
  pendingCount: number;
  blocked: boolean;
  blockedAt: number | null;
};
type StoredEntry = AssessmentOutboxEntry;
const DB_NAME = "rander-assessment-outbox";
const DB_VERSION = 1;
const STORE = "commands";
const KEY_INDEX = "attempt-command";
const ATTEMPT_INDEX = "attempt";
const MAX_PAYLOAD_BYTES = 256 * 1024;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v && typeof v === "object" && !Array.isArray(v));
const isUtc = (v: unknown): v is string => {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)) return false;
  try { return new Date(v).toISOString() === v; } catch { return false; }
};
function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  const record = value as Record<string, unknown>;
  return "{" + Object.keys(record).sort().map((key) =>
    JSON.stringify(key) + ":" + canonical(record[key])).join(",") + "}";
}
function validJson(value: unknown, depth = 0): boolean {
  if (depth > 12) return false;
  if (value === null || typeof value === "string" || typeof value === "boolean") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) {
    if (value.length > 1000 || Reflect.ownKeys(value).length !== value.length + 1) return false;
    for (let index = 0; index < value.length; index += 1) {
      const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
      if (!descriptor || !descriptor.enumerable || !("value" in descriptor) || !validJson(descriptor.value, depth + 1)) return false;
    }
    return true;
  }
  if (!isRecord(value) || (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) return false;
  const keys = Reflect.ownKeys(value);
  if (keys.length > 1000 || keys.length !== Object.keys(value).length) return false;
  for (const key of keys) {
    if (typeof key !== "string" || key.length > 200) return false;
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor?.enumerable || !("value" in descriptor) || !validJson(descriptor.value, depth + 1)) return false;
  }
  return true;
}
function storageFailure(error: unknown): AssessmentOutboxError {
  const name = isRecord(error) && typeof error.name === "string" ? error.name : "";
  if (name === "QuotaExceededError") {
    return new AssessmentOutboxError("مساحة التخزين المحلي ممتلئة. لا تحذف الأوامر المعلّقة؛ اتصل بالإنترنت لمزامنتها ثم أعد المحاولة.", "quota");
  }
  if (name === "DataError" || name === "VersionError" || name === "UnknownError") {
    return new AssessmentOutboxError("تعذر قراءة قاعدة الحفظ المحلي بصورة سليمة.", "corrupt");
  }
  return new AssessmentOutboxError("تعذر إكمال عملية التخزين المحلي.", "unavailable");
}
function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(storageFailure(request.error ?? new Error("IndexedDB request failed.")));
  });
}
function transactionDone(transaction: IDBTransaction): Promise<void> {
  const done = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(storageFailure(transaction.error ?? new Error("IndexedDB transaction aborted.")));
    transaction.onerror = () => reject(storageFailure(transaction.error ?? new Error("IndexedDB transaction failed.")));
  });
  // A request can reject before the caller reaches await done; attach a
  // handler immediately while preserving rejection for the eventual await.
  void done.catch(() => undefined);
  return done;
}
function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
function asEntry(value: StoredEntry): AssessmentOutboxEntry {
  return clone(value);
}
function validateInput(input: {
  accountScope: string; attemptId: string; commandId: string; commandType: AssessmentOutboxCommandType;
  expectedRevision: number; payload: Record<string, unknown>; createdAt: string;
}): void {
  if (!input || typeof input.accountScope !== "string" || !input.accountScope.trim() || input.accountScope.length > 200 ||
      typeof input.attemptId !== "string" || !input.attemptId.trim() || input.attemptId.length > 200 ||
      typeof input.commandId !== "string" || !input.commandId.trim() || input.commandId.length > 200 ||
      !["answer", "submit", "expire"].includes(input.commandType) ||
      !Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0 ||
      !isRecord(input.payload) || !validJson(input.payload) || !isUtc(input.createdAt)) {
    throw new Error("بيانات أمر الحفظ المحلي غير صالحة.");
  }
  if (new TextEncoder().encode(canonical(input.payload)).byteLength > MAX_PAYLOAD_BYTES) {
    throw new Error("حجم أمر الحفظ يتجاوز الحد المسموح به.");
  }
}
export class AssessmentOutboxError extends Error {
  constructor(message: string, readonly code: "unavailable" | "blocked" | "quota" | "corrupt") {
    super(message);
    this.name = "AssessmentOutboxError";
  }
}

export class AssessmentAttemptOutbox {
  private database: IDBDatabase | null = null;
  private opening: Promise<IDBDatabase> | null = null;
  constructor(private readonly factory: IDBFactory = globalThis.indexedDB) {}

  private open(): Promise<IDBDatabase> {
    if (this.database) return Promise.resolve(this.database);
    if (this.opening) return this.opening;
    if (!this.factory) return Promise.reject(new AssessmentOutboxError(
      "التخزين المحلي غير متاح في هذا المتصفح.", "unavailable"));
    let opening: Promise<IDBDatabase>;
    opening = new Promise<IDBDatabase>((resolve, reject) => {
      let settled = false;
      const request = this.factory.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        const store = db.objectStoreNames.contains(STORE)
          ? request.transaction!.objectStore(STORE)
          : db.createObjectStore(STORE, { keyPath: "sequence", autoIncrement: true });
        if (!store.indexNames.contains(KEY_INDEX)) {
          store.createIndex(KEY_INDEX, ["accountScope", "attemptId", "commandId"], { unique: true });
        }
        if (!store.indexNames.contains(ATTEMPT_INDEX)) store.createIndex(ATTEMPT_INDEX, ["accountScope", "attemptId"]);
      };
      request.onblocked = () => {
        if (!settled) {
          settled = true;
          reject(new AssessmentOutboxError(
            "قاعدة الحفظ المحلي مشغولة في نافذة أخرى. أغلق النسخ القديمة من المنصة ثم أعد المحاولة.",
            "blocked"));
        }
      };
      request.onerror = () => {
        if (!settled) {
          settled = true;
          reject(new AssessmentOutboxError(
            "تعذر فتح قاعدة الحفظ المحلي.", "unavailable"));
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        if (settled) { db.close(); return; }
        settled = true;
        db.onversionchange = () => { db.close(); if (this.database === db) this.database = null; };
        db.onclose = () => { if (this.database === db) this.database = null; };
        this.database = db;
        resolve(db);
      };
    }).finally(() => { if (this.opening === opening) this.opening = null; });
    this.opening = opening;
    return opening;
  }

  async enqueue(input: {
    accountScope: string; attemptId: string; commandId: string; commandType: AssessmentOutboxCommandType;
    expectedRevision: number; payload: Record<string, unknown>; createdAt: string;
  }): Promise<AssessmentOutboxEnqueueResult> {
    validateInput(input);
    const db = await this.open();
    const tx = db.transaction(STORE, "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore(STORE);
    const index = store.index(KEY_INDEX);
    const existing = await requestResult(index.get([input.accountScope, input.attemptId, input.commandId])) as StoredEntry | undefined;
    if (existing) {
      await done;
      const same = existing.commandType === input.commandType &&
        existing.expectedRevision === input.expectedRevision &&
        canonical(existing.payload) === canonical(input.payload);
      return { status: same ? "already-queued" : "idempotency-conflict", entry: asEntry(existing) };
    }
    const entry: Omit<StoredEntry, "sequence"> = {
      accountScope: input.accountScope, attemptId: input.attemptId,
      commandId: input.commandId, commandType: input.commandType,
      expectedRevision: input.expectedRevision, payload: clone(input.payload),
      createdAt: input.createdAt, status: "pending", retryCount: 0, lastError: null,
      leaseOwner: null, leaseExpiresAt: null,
    };
    const sequence = await requestResult(store.add(entry)) as number;
    await done;
    return { status: "queued", entry: { ...entry, sequence } };
  }

  async snapshot(accountScope: string, attemptId: string): Promise<AssessmentOutboxSnapshot> {
    if (!accountScope.trim() || !attemptId.trim()) throw new Error("نطاق الحساب ومعرّف المحاولة مطلوبان.");
    const db = await this.open();
    const tx = db.transaction(STORE, "readonly");
    const done = transactionDone(tx);
    const values = await requestResult(tx.objectStore(STORE).index(ATTEMPT_INDEX).getAll([accountScope, attemptId])) as StoredEntry[];
    await done;
    const entries = values.sort((a, b) => a.sequence - b.sequence).map(asEntry);
    const firstBlocked = entries.find((entry) => entry.status !== "pending");
    return { entries, pendingCount: entries.filter((entry) => entry.status === "pending").length,
      blocked: Boolean(firstBlocked), blockedAt: firstBlocked?.sequence ?? null };
  }

  /**
   * Atomically claims the queue head across tabs sharing this IndexedDB database.
   * The lease is advisory coordination only; server idempotency and revision checks
   * remain mandatory because a tab can disappear while its network request is in flight.
   */
  async claimNext(accountScope: string, attemptId: string, leaseOwner: string,
    now: string, leaseDurationMs = 30_000): Promise<AssessmentOutboxEntry | null> {
    if (!accountScope.trim() || !attemptId.trim() || !leaseOwner.trim() || leaseOwner.length > 200 ||
        !isUtc(now) || !Number.isSafeInteger(leaseDurationMs) || leaseDurationMs < 5_000 || leaseDurationMs > 300_000) {
      throw new Error("بيانات حجز أمر المزامنة غير صالحة.");
    }
    const db = await this.open();
    const tx = db.transaction(STORE, "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore(STORE);
    const entries = await requestResult(store.index(ATTEMPT_INDEX).getAll([accountScope, attemptId])) as StoredEntry[];
    const head = entries.sort((a, b) => a.sequence - b.sequence)[0];
    if (!head || head.status !== "pending") { await done; return null; }
    const leaseActive = typeof head.leaseOwner === "string" && head.leaseOwner.length > 0 &&
      typeof head.leaseExpiresAt === "string" && isUtc(head.leaseExpiresAt) &&
      Date.parse(head.leaseExpiresAt) > Date.parse(now);
    if (leaseActive && head.leaseOwner !== leaseOwner) { await done; return null; }
    head.leaseOwner = leaseOwner;
    head.leaseExpiresAt = new Date(Date.parse(now) + leaseDurationMs).toISOString();
    store.put(head);
    await done;
    return asEntry(head);
  }

  /** Returns only the queue head; later commands must never leapfrog it. */
  async next(accountScope: string, attemptId: string): Promise<AssessmentOutboxEntry | null> {
    const state = await this.snapshot(accountScope, attemptId);
    if (!state.entries.length || state.entries[0].status !== "pending") return null;
    return state.entries[0];
  }

  async markRetry(accountScope: string, attemptId: string, commandId: string, reason: string, leaseOwner?: string): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(STORE, "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore(STORE);
    const entry = await requestResult(store.index(KEY_INDEX).get([accountScope, attemptId, commandId])) as StoredEntry | undefined;
    if (!entry) { await done; return; }
    if (entry.status !== "pending" || (leaseOwner && entry.leaseOwner !== leaseOwner)) { await done; return; }
    entry.leaseOwner = null;
    entry.leaseExpiresAt = null;
    entry.retryCount += 1;
    entry.lastError = reason.slice(0, 500);
    store.put(entry);
    await done;
  }

  /** A server revision conflict blocks this command and every later command for the attempt. */
  async markConflict(accountScope: string, attemptId: string, commandId: string, reason: string, leaseOwner?: string): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(STORE, "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore(STORE);
    const entries = await requestResult(store.index(ATTEMPT_INDEX).getAll([accountScope, attemptId])) as StoredEntry[];
    const target = entries.find((entry) => entry.commandId === commandId);
    if (!target || (leaseOwner && target.leaseOwner !== leaseOwner)) { await done; return; }
    for (const entry of entries) {
      if (entry.sequence < target.sequence) continue;
      entry.leaseOwner = null;
      entry.leaseExpiresAt = null;
      if (entry.sequence === target.sequence) {
        entry.status = "conflict";
        entry.lastError = reason.slice(0, 500);
      } else if (entry.status === "pending") {
        entry.status = "blocked";
        entry.lastError = "توقف هذا الأمر لأن أمراً أسبق يحتاج إلى تسوية.";
      }
      store.put(entry);
    }
    await done;
  }

  /** Remove only after the caller has verified a matching server acknowledgement. */
  async acknowledge(accountScope: string, attemptId: string, commandId: string, acknowledgedRevision: number, leaseOwner?: string): Promise<boolean> {
    if (!Number.isSafeInteger(acknowledgedRevision) || acknowledgedRevision < 0) {
      throw new Error("إصدار تأكيد الخادم غير صالح.");
    }
    const db = await this.open();
    const tx = db.transaction(STORE, "readwrite");
    const done = transactionDone(tx);
    const store = tx.objectStore(STORE);
    const entry = await requestResult(store.index(KEY_INDEX).get([accountScope, attemptId, commandId])) as StoredEntry | undefined;
    if (!entry) { await done; return false; }
    if (entry.status !== "pending" || (leaseOwner && entry.leaseOwner !== leaseOwner) || acknowledgedRevision !== entry.expectedRevision + 1) {
      tx.abort();
      try { await done; } catch { /* Expected rollback for an invalid acknowledgement. */ }
      throw new Error("تأكيد الخادم لا يطابق الإصدار التالي المتوقع لهذا الأمر.");
    }
    store.delete(entry.sequence);
    await done;
    return true;
  }

  async close(): Promise<void> {
    const db = this.database;
    this.database = null;
    db?.close();
  }
}

/** Storage estimate and persistence request are advisory, never a durability guarantee. */
export async function inspectAssessmentOutboxStorage(storage: StorageManager | undefined =
  typeof navigator !== "undefined" ? navigator.storage : undefined): Promise<{
    persistent: boolean | null; usage: number | null; quota: number | null;
  }> {
  if (!storage) return { persistent: null, usage: null, quota: null };
  const estimatePromise: Promise<StorageEstimate> =
    typeof storage.estimate === "function"
      ? storage.estimate().catch((): StorageEstimate => ({}))
      : Promise.resolve({});
  const [persistent, estimate] = await Promise.all([
    typeof storage.persisted === "function" ? storage.persisted().catch(() => false) : Promise.resolve(false),
    estimatePromise,
  ]);
  return { persistent, usage: estimate.usage ?? null, quota: estimate.quota ?? null };
}
export async function requestAssessmentOutboxPersistence(storage: StorageManager | undefined =
  typeof navigator !== "undefined" ? navigator.storage : undefined): Promise<boolean> {
  if (!storage || typeof storage.persist !== "function") return false;
  try { return await storage.persist(); } catch { return false; }
}
