export type PublishedLessonPayload = {
  status: "published";
  lessonTitle: string;
  bookTitle: string;
  subject: string;
  grade: string;
  [key: string]: unknown;
};

export type OfficialCurriculumCacheRecord = {
  path: string;
  bookId: string;
  unitId: string;
  title: string;
  bookTitle: string;
  subject: string;
  grade: string;
  payload: PublishedLessonPayload;
  bytes: number;
  cachedAt: string;
  lastUsedAt: string;
  pinned: boolean;
};

export type OfficialCurriculumDownloadTarget = {
  path: string;
  bookId: string;
  unitId: string;
  bookTitle: string;
  title: string;
  subject: string;
  grade: string;
};

export type OfficialCurriculumCacheSummary = {
  lessonCount: number;
  pinnedCount: number;
  bytes: number;
  maxBytes: number;
};

const DB_NAME = "rander.official-curriculum-cache.v1";
const DB_VERSION = 1;
const STORE = "lessons";
export const MAX_OFFICIAL_CURRICULUM_CACHE_BYTES = 150 * 1024 * 1024;
const MAX_LESSON_BYTES = 12 * 1024 * 1024;

function validPath(path: unknown): path is string {
  return typeof path === "string" && path.length > 0 && path.length <= 500 &&
    path.startsWith("curricula/books/") && path.endsWith(".json") &&
    !path.includes("..") && !path.includes("\\") &&
    !/[\u0000-\u001f\u007f]/.test(path);
}

function validateTarget(target: OfficialCurriculumDownloadTarget): void {
  if (!target || !validPath(target.path) ||
      ![target.bookId, target.unitId, target.bookTitle, target.title, target.subject, target.grade]
        .every((value) => typeof value === "string" && value.trim().length > 0 && value.length <= 300)) {
    throw new Error("بيانات تنزيل المنهج غير صالحة.");
  }
}

function validatePayload(value: unknown): value is PublishedLessonPayload {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const payload = value as Record<string, unknown>;
  return payload.status === "published" &&
    typeof payload.lessonTitle === "string" &&
    typeof payload.bookTitle === "string" &&
    typeof payload.subject === "string" &&
    typeof payload.grade === "string" &&
    Array.isArray(payload.sections) &&
    Array.isArray(payload.questions);
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("التخزين المحلي غير متاح في هذا المتصفح."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "path" });
        store.createIndex("bookId", "bookId", { unique: false });
        store.createIndex("unitId", "unitId", { unique: false });
        store.createIndex("lastUsedAt", "lastUsedAt", { unique: false });
        store.createIndex("pinned", "pinned", { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("تعذر فتح مخزن المناهج المحلي."));
    request.onblocked = () => reject(new Error("مخزن المناهج المحلي مشغول في نافذة أخرى."));
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("تعذر قراءة مخزن المناهج."));
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("فشل تحديث مخزن المناهج."));
    transaction.onabort = () => reject(transaction.error ?? new Error("تم إلغاء تحديث مخزن المناهج."));
  });
}

export async function listOfficialCurriculumCache(): Promise<OfficialCurriculumCacheRecord[]> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE, "readonly");
    const done = transactionDone(transaction);
    const records = await requestResult(transaction.objectStore(STORE).getAll()) as OfficialCurriculumCacheRecord[];
    await done;
    return records.sort((a, b) => Date.parse(b.lastUsedAt) - Date.parse(a.lastUsedAt));
  } finally {
    db.close();
  }
}

export async function getOfficialCurriculumCacheSummary(): Promise<OfficialCurriculumCacheSummary> {
  const records = await listOfficialCurriculumCache();
  return {
    lessonCount: records.length,
    pinnedCount: records.filter((item) => item.pinned).length,
    bytes: records.reduce((total, item) => total + item.bytes, 0),
    maxBytes: MAX_OFFICIAL_CURRICULUM_CACHE_BYTES,
  };
}

export async function getCachedPublishedLesson(path: string): Promise<PublishedLessonPayload | null> {
  if (!validPath(path)) throw new Error("مسار محتوى الدرس غير صالح.");
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE, "readwrite");
    const done = transactionDone(transaction);
    const store = transaction.objectStore(STORE);
    const record = await requestResult(store.get(path)) as OfficialCurriculumCacheRecord | undefined;
    if (!record || !validatePayload(record.payload)) {
      if (record) store.delete(path);
      await done;
      return null;
    }
    store.put({ ...record, lastUsedAt: new Date().toISOString() });
    await done;
    return record.payload;
  } finally {
    db.close();
  }
}

export async function savePublishedLessonToCache(
  target: OfficialCurriculumDownloadTarget,
  payload: unknown,
  options: { pinned?: boolean } = {},
): Promise<OfficialCurriculumCacheRecord> {
  validateTarget(target);
  if (!validatePayload(payload)) throw new Error("محتوى الدرس غير منشور أو لا يطابق مخطط راندر.");
  const serialized = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(serialized).byteLength;
  if (bytes <= 0 || bytes > MAX_LESSON_BYTES) {
    throw new Error("حجم ملف الدرس يتجاوز الحد المحلي المسموح به.");
  }

  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE, "readwrite");
    const done = transactionDone(transaction);
    const store = transaction.objectStore(STORE);
    const existing = await requestResult(store.get(target.path)) as OfficialCurriculumCacheRecord | undefined;
    const all = await requestResult(store.getAll()) as OfficialCurriculumCacheRecord[];
    const totalWithoutCurrent = all.reduce((sum, item) =>
      sum + (item.path === target.path ? 0 : item.bytes), 0);
    const requiredBytes = totalWithoutCurrent + bytes;
    const incomingPinned = options.pinned ?? existing?.pinned ?? false;

    if (requiredBytes > MAX_OFFICIAL_CURRICULUM_CACHE_BYTES) {
      const evictable = all
        .filter((item) => item.path !== target.path && !item.pinned)
        .sort((a, b) => Date.parse(a.lastUsedAt) - Date.parse(b.lastUsedAt));
      let total = requiredBytes;
      for (const item of evictable) {
        if (total <= MAX_OFFICIAL_CURRICULUM_CACHE_BYTES) break;
        store.delete(item.path);
        total -= item.bytes;
      }
      if (total > MAX_OFFICIAL_CURRICULUM_CACHE_BYTES) {
        transaction.abort();
        try { await done; } catch { /* Expected rollback after cache capacity validation. */ }
        throw new Error("مساحة المناهج المحفوظة ممتلئة. احذف بعض الدروس المنزّلة أو ألغِ تثبيتها ثم أعد المحاولة.");
      }
    }

    const now = new Date().toISOString();
    const record: OfficialCurriculumCacheRecord = {
      ...target,
      payload,
      bytes,
      cachedAt: existing?.cachedAt ?? now,
      lastUsedAt: now,
      pinned: incomingPinned,
    };
    store.put(record);
    await done;
    return record;
  } finally {
    db.close();
  }
}

export async function setOfficialCurriculumLessonPinned(path: string, pinned: boolean): Promise<boolean> {
  if (!validPath(path)) throw new Error("مسار محتوى الدرس غير صالح.");
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE, "readwrite");
    const done = transactionDone(transaction);
    const store = transaction.objectStore(STORE);
    const record = await requestResult(store.get(path)) as OfficialCurriculumCacheRecord | undefined;
    if (!record) {
      await done;
      return false;
    }
    store.put({ ...record, pinned, lastUsedAt: new Date().toISOString() });
    await done;
    return true;
  } finally {
    db.close();
  }
}

export async function removeOfficialCurriculumLessonFromCache(path: string): Promise<boolean> {
  if (!validPath(path)) throw new Error("مسار محتوى الدرس غير صالح.");
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE, "readwrite");
    const done = transactionDone(transaction);
    const store = transaction.objectStore(STORE);
    const existing = await requestResult(store.get(path));
    if (!existing) {
      await done;
      return false;
    }
    store.delete(path);
    await done;
    return true;
  } finally {
    db.close();
  }
}

export async function fetchAndCachePublishedLesson(
  target: OfficialCurriculumDownloadTarget,
  options: { pin?: boolean; basePath?: string } = {},
): Promise<PublishedLessonPayload> {
  validateTarget(target);
  const cached = await getCachedPublishedLesson(target.path).catch(() => null);
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  if (offline) {
    if (cached) return cached;
    throw new Error("هذا الدرس غير محفوظ على هذا الجهاز. اتصل بالإنترنت لتنزيله أولاً.");
  }

  const path = `${options.basePath ?? ""}/${target.path}`;
  try {
    const response = await fetch(path, { cache: "no-store", credentials: "same-origin" });
    if (!response.ok) throw new Error("لم يتم العثور على محتوى هذا الدرس المنشور.");
    const value: unknown = await response.json();
    if (!validatePayload(value)) throw new Error("ملف الدرس المنشور لا يطابق المخطط المطلوب.");
    await savePublishedLessonToCache(target, value, { pinned: options.pin ?? false });
    return value;
  } catch (error) {
    if (cached) return cached;
    throw error;
  }
}

export async function downloadPublishedLessonBatch(
  targets: OfficialCurriculumDownloadTarget[],
  options: { basePath?: string; onProgress?: (completed: number, total: number, failed: number) => void } = {},
): Promise<{ downloaded: number; failed: number; bytes: number }> {
  if (!Array.isArray(targets) || targets.length === 0 || targets.length > 1000) {
    throw new Error("قائمة الدروس المراد تنزيلها غير صالحة أو كبيرة جداً.");
  }
  const unique = new Map<string, OfficialCurriculumDownloadTarget>();
  for (const target of targets) {
    validateTarget(target);
    unique.set(target.path, target);
  }
  let downloaded = 0;
  let failed = 0;
  const summary = { downloaded, failed, bytes: 0 };
  const items = [...unique.values()];
  for (let index = 0; index < items.length; index += 1) {
    const target = items[index];
    try {
      const payload = await fetchAndCachePublishedLesson(target, {
        pin: true,
        basePath: options.basePath,
      });
      await setOfficialCurriculumLessonPinned(target.path, true);
      const bytes = new TextEncoder().encode(JSON.stringify(payload)).byteLength;
      downloaded += 1;
      summary.bytes += bytes;
    } catch {
      failed += 1;
    }
    options.onProgress?.(index + 1, items.length, failed);
  }
  return { downloaded, failed, bytes: summary.bytes };
}

export async function clearUnpinnedOfficialCurriculumCache(): Promise<number> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(STORE, "readwrite");
    const done = transactionDone(transaction);
    const store = transaction.objectStore(STORE);
    const records = await requestResult(store.getAll()) as OfficialCurriculumCacheRecord[];
    const removable = records.filter((item) => !item.pinned);
    for (const item of removable) store.delete(item.path);
    await done;
    return removable.length;
  } finally {
    db.close();
  }
}


export async function loadPublishedLessonWithCache(
  path: string,
  options: { basePath?: string } = {},
): Promise<{ payload: PublishedLessonPayload; fromCache: boolean }> {
  if (!validPath(path)) throw new Error("مسار محتوى الدرس غير صالح.");
  const cached = await getCachedPublishedLesson(path).catch(() => null);
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    if (cached) return { payload: cached, fromCache: true };
    throw new Error("هذا الدرس غير محفوظ على هذا الجهاز. اتصل بالإنترنت لتنزيله أولاً.");
  }
  try {
    const response = await fetch(`${options.basePath ?? ""}/${path}`, {
      cache: "no-store",
      credentials: "same-origin",
    });
    if (!response.ok) throw new Error("لم يتم العثور على محتوى هذا الدرس المنشور.");
    const payload: unknown = await response.json();
    if (!validatePayload(payload)) throw new Error("ملف الدرس المنشور لا يطابق المخطط المطلوب.");
    try {
      await savePublishedLessonToCache({
        path,
        bookId: path,
        unitId: path,
        bookTitle: payload.bookTitle,
        title: payload.lessonTitle,
        subject: payload.subject,
        grade: payload.grade,
      }, payload);
    } catch {
      // Online lesson reading must not fail because the optional offline cache is full.
    }
    return { payload, fromCache: false };
  } catch (error) {
    if (cached) return { payload: cached, fromCache: true };
    throw error;
  }
}
