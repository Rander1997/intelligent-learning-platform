import { validatePdfLearningGraph } from "./pdf-learning-graph";
import type { PdfLearningGraph } from "./pdf-learning-graph";
import { isValidStoredPdfLearningActivity, schedulePdfLearningReview } from "./pdf-learning-activity-bank";
import type { PdfLearningActivityReview, PdfLearningReviewRating, PdfLearningActivityStatus, StoredPdfLearningActivity } from "./pdf-learning-activity-bank";
import type { PdfLearningActivity } from "./pdf-learning-activities";

export type LocalPdfDocument = { id: string; name: string; size: number; pageCount: number; updatedAt: string; lastActivityAt?: string; folderId?: string | null; linkedNotebookId?: string };
type StoredPdfLearningGraph = { documentId: string; graph: PdfLearningGraph; updatedAt: string };
type StoredPdf = LocalPdfDocument & { data: ArrayBuffer };
const DB_NAME = "rander-local-pdfs";
const STORE_NAME = "documents";
const PAGE_SNAPSHOT_STORE = "page-snapshots";
const OCR_PAGE_STORE = "ocr-pages";
const LEARNING_GRAPH_STORE = "learning-graphs";
const LEARNING_ACTIVITY_STORE = "learning-activities";
export function isValidPdfDocument(document: unknown): document is StoredPdf {
  if (!document || typeof document !== "object") return false;
  const candidate = document as Partial<StoredPdf>;
  return typeof candidate.id === "string" && candidate.id.length > 0 && candidate.id.length <= 200 &&
    typeof candidate.name === "string" && candidate.name.length > 0 && candidate.name.length <= 512 &&
    typeof candidate.size === "number" && Number.isSafeInteger(candidate.size) && candidate.size > 0 && candidate.size <= 100 * 1024 * 1024 &&
    candidate.data instanceof ArrayBuffer && candidate.data.byteLength === candidate.size &&
    typeof candidate.pageCount === "number" && Number.isInteger(candidate.pageCount) && candidate.pageCount > 0 && candidate.pageCount <= 100000 &&
    typeof candidate.updatedAt === "string" && Number.isFinite(Date.parse(candidate.updatedAt)) &&
    (candidate.linkedNotebookId === undefined || (typeof candidate.linkedNotebookId === "string" && candidate.linkedNotebookId.length <= 200)) &&
    (candidate.folderId === undefined || candidate.folderId === null || (typeof candidate.folderId === "string" && candidate.folderId.length <= 200)) &&
    (candidate.lastActivityAt === undefined || (typeof candidate.lastActivityAt === "string" && Number.isFinite(Date.parse(candidate.lastActivityAt))));
}

function notifyPdfStorageChanged(): void {
  if (typeof window === "undefined") return;
  try { window.dispatchEvent(new Event("rander:pdf-storage-changed")); } catch { /* Local storage remains authoritative. */ }
}

const PDF_UPDATED_AT_KEY = "rander.pdf.updated-at.v1";
const PDF_DELETE_TOMBSTONES_KEY = "rander.pdf.cloud-delete-tombstones.v1";

function readTimestampMap(key: string): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "{}");
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([id, stamp]) =>
      id.length > 0 && typeof stamp === "string" && Number.isFinite(Date.parse(stamp))));
  } catch {
    return {};
  }
}

function writeTimestampMap(key: string, value: Record<string, string>): void {
  if (typeof window === "undefined") return;
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* Sync stays queued locally if storage is full. */ }
}

function getLocalPdfUpdatedAt(documentId: string, fallback: string): string {
  const stamp = readTimestampMap(PDF_UPDATED_AT_KEY)[documentId];
  return stamp && Date.parse(stamp) > Date.parse(fallback) ? stamp : fallback;
}

function setLocalPdfUpdatedAt(documentId: string, stamp = new Date().toISOString()): void {
  const values = readTimestampMap(PDF_UPDATED_AT_KEY);
  values[documentId] = stamp;
  writeTimestampMap(PDF_UPDATED_AT_KEY, values);
}

function clearLocalPdfUpdatedAt(documentId: string): void {
  const values = readTimestampMap(PDF_UPDATED_AT_KEY);
  delete values[documentId];
  writeTimestampMap(PDF_UPDATED_AT_KEY, values);
}

function recordLocalPdfDeletion(documentId: string): void {
  const values = readTimestampMap(PDF_DELETE_TOMBSTONES_KEY);
  values[documentId] = new Date().toISOString();
  writeTimestampMap(PDF_DELETE_TOMBSTONES_KEY, values);
  clearLocalPdfUpdatedAt(documentId);
}

export function listLocalPdfDeletionTombstones(): Array<{ id: string; deletedAt: string }> {
  return Object.entries(readTimestampMap(PDF_DELETE_TOMBSTONES_KEY))
    .map(([id, deletedAt]) => ({ id, deletedAt }));
}

export function acknowledgeLocalPdfDeletionTombstones(ids: string[]): number {
  if (!Array.isArray(ids) || ids.length === 0) return 0;
  const values = readTimestampMap(PDF_DELETE_TOMBSTONES_KEY);
  let removed = 0;
  for (const id of ids) {
    if (Object.prototype.hasOwnProperty.call(values, id)) {
      delete values[id];
      removed += 1;
    }
  }
  writeTimestampMap(PDF_DELETE_TOMBSTONES_KEY, values);
  return removed;
}

async function markLocalPdfContentModified(documentId: string): Promise<void> {
  if (!documentId || documentId.length > 200) return;
  setLocalPdfUpdatedAt(documentId);
  notifyPdfStorageChanged();
}
function storageError(error: unknown, fallback: string): Error {
  const name = error && typeof error === "object" && "name" in error ? String(error.name) : "";
  if (name === "QuotaExceededError") return new Error("مساحة تخزين المتصفح غير كافية لحفظ هذا الملف أو التعديل. حرّر مساحة أو صدّر ملفاتك المهمة ثم أعد المحاولة.");
  return error instanceof Error ? error : new Error(fallback);
}
function openPdfDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 7);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: "id" });
      if (!db.objectStoreNames.contains(INK_STORE)) db.createObjectStore(INK_STORE, { keyPath: "id" });
      if (!db.objectStoreNames.contains(PAGE_SNAPSHOT_STORE)) {
        const snapshots = db.createObjectStore(PAGE_SNAPSHOT_STORE, { keyPath: "id" });
        snapshots.createIndex("pageId", "pageId", { unique: false });
      }
      if (!db.objectStoreNames.contains(OCR_PAGE_STORE)) {
        const ocrPages = db.createObjectStore(OCR_PAGE_STORE, { keyPath: "id" });
        ocrPages.createIndex("documentId", "documentId", { unique: false });
      }
      if (!db.objectStoreNames.contains(LEARNING_GRAPH_STORE)) {
        db.createObjectStore(LEARNING_GRAPH_STORE, { keyPath: "documentId" });
      }
      if (!db.objectStoreNames.contains(LEARNING_ACTIVITY_STORE)) {
        const activities = db.createObjectStore(LEARNING_ACTIVITY_STORE, { keyPath: "id" });
        activities.createIndex("documentId", "documentId", { unique: false });
        activities.createIndex("dueAt", "dueAt", { unique: false });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error ?? new Error("تعذر فتح مخزن ملفات PDF."));
    request.onblocked = () => reject(new Error("تحديث مخزن الملفات متوقف لأن تبويباً آخر ما زال يستخدم إصداراً قديماً. أغلق التبويبات الأخرى ثم أعد المحاولة."));
  });
}

function isValidStoredPdfLearningGraph(stored: StoredPdfLearningGraph, documentId: string, pageCount: number): boolean {
  if (!stored || typeof stored !== "object" || stored.documentId !== documentId ||
      typeof stored.updatedAt !== "string" || !Number.isFinite(Date.parse(stored.updatedAt)) ||
      !stored.graph || stored.graph.documentId !== documentId || stored.graph.scope !== "personal-pdf" ||
      validatePdfLearningGraph(stored.graph).length > 0) return false;
  return [...stored.graph.nodes, ...stored.graph.edges].every((item) =>
    item.documentId === documentId && item.evidence.pageNumber <= pageCount);
}

/** Save a proposed or reviewed knowledge graph only inside its owning personal PDF. */
export async function savePdfLearningGraph(graph: PdfLearningGraph): Promise<void> {
  if (!graph || validatePdfLearningGraph(graph).length > 0) {
    throw new Error("خريطة المعرفة غير صالحة؛ لم يتم حفظ أي علاقة تعليمية.");
  }
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, LEARNING_GRAPH_STORE], "readwrite");
    const request = tx.objectStore(STORE_NAME).get(graph.documentId);
    let abortReason: Error | null = null;
    request.onsuccess = () => {
      const document = request.result as StoredPdf | undefined;
      if (!document || !isValidPdfDocument(document)) {
        abortReason = new Error("ملف PDF الأصلي غير موجود أو تالف؛ لا يمكن حفظ خريطة معرفة منفصلة عنه.");
        tx.abort(); return;
      }
      if (![...graph.nodes, ...graph.edges].every((item) => item.evidence.pageNumber <= document.pageCount)) {
        abortReason = new Error("تحتوي خريطة المعرفة على مرجع لصفحة خارج نطاق الكتاب؛ لم يتم حفظها.");
        tx.abort(); return;
      }
      tx.objectStore(LEARNING_GRAPH_STORE).put({
        documentId: graph.documentId, graph, updatedAt: new Date().toISOString(),
      } satisfies StoredPdfLearningGraph);
    };
    request.onerror = () => { abortReason = new Error("تعذرت قراءة ملف PDF قبل حفظ خريطة المعرفة."); tx.abort(); };
    tx.oncomplete = () => { db.close(); void markLocalPdfContentModified(graph.documentId).then(resolve, reject); };
    tx.onerror = () => { db.close(); reject(storageError(tx.error, "تعذر حفظ خريطة المعرفة التعليمية.")); };
    tx.onabort = () => { db.close(); reject(abortReason ?? storageError(tx.error, "أُلغيت عملية حفظ خريطة المعرفة.")); };
  });
}

/** Read a graph only while its original personal PDF exists and provenance remains in range. */
export async function readPdfLearningGraph(documentId: string): Promise<PdfLearningGraph | null> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, LEARNING_GRAPH_STORE], "readonly");
    const documentRequest = tx.objectStore(STORE_NAME).get(documentId);
    const graphRequest = tx.objectStore(LEARNING_GRAPH_STORE).get(documentId);
    let result: PdfLearningGraph | null = null;
    let failure: Error | null = null;
    graphRequest.onsuccess = () => {
      const stored = graphRequest.result as StoredPdfLearningGraph | undefined;
      if (!stored) return;
      const document = documentRequest.result as StoredPdf | undefined;
      if (!document || !isValidPdfDocument(document) ||
          !isValidStoredPdfLearningGraph(stored, documentId, document.pageCount)) {
        failure = new Error("خريطة المعرفة لا تطابق ملف PDF الأصلي أو تحتوي على بيانات تالفة؛ لم يتم عرضها.");
        return;
      }
      result = stored.graph;
    };
    graphRequest.onerror = () => { failure = new Error("تعذرت قراءة خريطة المعرفة التعليمية."); };
    documentRequest.onerror = () => { failure = new Error("تعذرت قراءة ملف PDF المرتبط بخريطة المعرفة."); };
    tx.oncomplete = () => { db.close(); if (failure) reject(failure); else resolve(result); };
    tx.onerror = () => { db.close(); reject(failure ?? tx.error ?? new Error("حدث خطأ أثناء قراءة خريطة المعرفة.")); };
    tx.onabort = () => { db.close(); reject(failure ?? tx.error ?? new Error("أُلغيت قراءة خريطة المعرفة.")); };
  });
}

/** Persist generated candidates in the owning student's personal PDF activity bank. */
export async function savePdfLearningActivities(activities: PdfLearningActivity[]): Promise<number> {
  if (!Array.isArray(activities) || activities.length === 0 || activities.length > 500) {
    throw new Error("لا توجد أنشطة صالحة للحفظ أو تجاوز العدد الحد المسموح.");
  }
  if (new Set(activities.map((activity) => activity?.id)).size !== activities.length) {
    throw new Error("تحتوي دفعة الأنشطة على معرفات مكررة؛ لم تُحفظ.");
  }
  if (activities.some((activity) => !activity || activity.reviewState !== "proposed" ||
      !activity.documentId || !activity.id || !Array.isArray(activity.evidence) ||
      activity.evidence.some((source) => source.documentId !== activity.documentId))) {
    throw new Error("تحتوي قائمة الأنشطة على نشاط غير مقترح أو دليل لا يطابق الملف الشخصي.");
  }
  const documentId = activities[0].documentId;
  if (activities.some((activity) => activity.documentId !== documentId)) {
    throw new Error("لا يمكن دمج أنشطة ملفات PDF شخصية مختلفة في عملية حفظ واحدة.");
  }
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, LEARNING_ACTIVITY_STORE], "readwrite");
    const documentRequest = tx.objectStore(STORE_NAME).get(documentId);
    const activityStore = tx.objectStore(LEARNING_ACTIVITY_STORE);
    let abortReason: Error | null = null;
    let inserted = 0;
    documentRequest.onsuccess = () => {
      const document = documentRequest.result as StoredPdf | undefined;
      if (!document || !isValidPdfDocument(document)) {
        abortReason = new Error("ملف PDF الأصلي غير موجود أو تالف؛ لم تُحفظ الأنشطة.");
        tx.abort(); return;
      }
      if (activities.some((activity) => activity.evidence.some((source) => source.pageNumber > document.pageCount))) {
        abortReason = new Error("يتضمن أحد الأنشطة دليلاً خارج صفحات ملف PDF الأصلي؛ أُوقفت العملية.");
        tx.abort(); return;
      }
      const now = new Date().toISOString();
      for (const activity of activities) {
        const record = {
          ...activity, options: [...activity.options],
          evidence: activity.evidence.map((source) => ({
            ...source, sourceWordIndexes: [...source.sourceWordIndexes],
            nodeIds: [...source.nodeIds], edgeIds: [...source.edgeIds],
          })),
          status: "proposed" as const, createdAt: now, updatedAt: now, dueAt: now,
          intervalDays: 0, easeFactor: 2.5, repetitions: 0, lapses: 0,
          lastReviewedAt: null, reviewHistory: [] as PdfLearningActivityReview[],
        } satisfies StoredPdfLearningActivity;
        if (!isValidStoredPdfLearningActivity(record)) {
          abortReason = new Error("أحد الأنشطة لا يطابق مخطط بنك الأنشطة؛ لم تُحفظ الدفعة.");
          tx.abort(); return;
        }
        const existingRequest = activityStore.get(activity.id);
        existingRequest.onsuccess = () => {
          const existing = existingRequest.result as StoredPdfLearningActivity | undefined;
          if (existing) {
            const sameSource = isValidStoredPdfLearningActivity(existing) &&
              existing.documentId === record.documentId &&
              existing.kind === record.kind &&
              existing.prompt === record.prompt &&
              existing.expectedAnswer === record.expectedAnswer &&
              JSON.stringify(existing.options) === JSON.stringify(record.options) &&
              JSON.stringify(existing.evidence) === JSON.stringify(record.evidence);
            if (!sameSource) {
              abortReason = new Error("تعارض معرّف نشاط مع محتوى أو مصدر مختلف؛ أُوقفت العملية لحماية سجل المراجعة الحالي.");
              tx.abort();
            }
            return; // Idempotent: never reset a student's existing review progress.
          }
          activityStore.put(record);
          inserted++;
        };
        existingRequest.onerror = () => { abortReason = new Error("تعذر التحقق من تكرار النشاط قبل الحفظ."); tx.abort(); };
      }
    };
    documentRequest.onerror = () => { abortReason = new Error("تعذرت قراءة ملف PDF قبل حفظ الأنشطة."); tx.abort(); };
    tx.oncomplete = () => { db.close(); if (inserted > 0) void markLocalPdfContentModified(documentId).then(() => resolve(inserted), reject); else resolve(inserted); };
    tx.onerror = () => { db.close(); reject(storageError(tx.error, "تعذر حفظ بنك الأنشطة التعليمية.")); };
    tx.onabort = () => { db.close(); reject(abortReason ?? storageError(tx.error, "أُلغيت عملية حفظ بنك الأنشطة.")); };
  });
}

/** Read activities only while their original personal PDF still exists. */
export async function listPdfLearningActivities(documentId: string): Promise<StoredPdfLearningActivity[]> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, LEARNING_ACTIVITY_STORE], "readonly");
    const documentRequest = tx.objectStore(STORE_NAME).get(documentId);
    const activityRequest = tx.objectStore(LEARNING_ACTIVITY_STORE).index("documentId").getAll(IDBKeyRange.only(documentId));
    let result: StoredPdfLearningActivity[] = [];
    let failure: Error | null = null;
    activityRequest.onsuccess = () => {
      const document = documentRequest.result as StoredPdf | undefined;
      const records = activityRequest.result as StoredPdfLearningActivity[];
      if (records.length && (!document || !isValidPdfDocument(document))) {
        failure = new Error("ملف PDF الأصلي غير موجود أو تالف؛ لم يتم عرض أنشطته.");
        return;
      }
      if (records.some((record) => !isValidStoredPdfLearningActivity(record) ||
          record.documentId !== documentId ||
          record.evidence.some((source) => source.pageNumber > (document?.pageCount ?? 0)))) {
        failure = new Error("يحتوي بنك الأنشطة على بيانات تالفة أو مراجع صفحات غير مطابقة؛ لم يتم عرضها.");
        return;
      }
      result = records.sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
    };
    tx.oncomplete = () => { db.close(); if (failure) reject(failure); else resolve(result); };
    tx.onerror = () => { db.close(); reject(failure ?? tx.error ?? new Error("تعذرت قراءة بنك الأنشطة.")); };
    tx.onabort = () => { db.close(); reject(failure ?? tx.error ?? new Error("أُلغيت قراءة بنك الأنشطة.")); };
  });
}

/** One-way moderation decision; generated candidates never self-approve. */
export async function setPdfLearningActivityStatus(
  id: string, status: Exclude<PdfLearningActivityStatus, "proposed">,
): Promise<void> {
  if (status !== "approved" && status !== "rejected") throw new Error("قرار المراجعة غير صالح.");
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(LEARNING_ACTIVITY_STORE, "readwrite");
    const store = tx.objectStore(LEARNING_ACTIVITY_STORE);
    const request = store.get(id);
    let abortReason: Error | null = null;
    let changedDocumentId = "";
    request.onsuccess = () => {
      const activity = request.result as StoredPdfLearningActivity | undefined;
      if (!activity || !isValidStoredPdfLearningActivity(activity)) {
        abortReason = new Error("النشاط غير موجود أو بياناته تالفة."); tx.abort(); return;
      }
      changedDocumentId = activity.documentId;
      if (activity.status !== "proposed") {
        abortReason = new Error("تم اتخاذ قرار نهائي بشأن هذا النشاط مسبقاً؛ لا يمكن تغييره بصمت."); tx.abort(); return;
      }
      store.put({ ...activity, status, updatedAt: new Date().toISOString() });
    };
    request.onerror = () => { abortReason = new Error("تعذر قراءة النشاط قبل اتخاذ القرار."); tx.abort(); };
    tx.oncomplete = () => { db.close(); if (changedDocumentId) void markLocalPdfContentModified(changedDocumentId).then(resolve, reject); else resolve(); };
    tx.onerror = () => { db.close(); reject(storageError(tx.error, "تعذر تحديث حالة النشاط.")); };
    tx.onabort = () => { db.close(); reject(abortReason ?? storageError(tx.error, "أُلغيت مراجعة النشاط.")); };
  });
}

/** Edit only the learning text of a proposed activity; provenance and scheduling remain immutable. */
export async function updatePdfLearningActivityDraft(
  id: string,
  draft: { prompt: string; options: string[]; expectedAnswer: string; explanation: string | null },
): Promise<StoredPdfLearningActivity> {
  if (!id || id.length > 200 || !draft || typeof draft.prompt !== "string" ||
      !Array.isArray(draft.options) || typeof draft.expectedAnswer !== "string" ||
      !(draft.explanation === null || typeof draft.explanation === "string")) {
    throw new Error("بيانات تعديل النشاط غير صالحة.");
  }
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(LEARNING_ACTIVITY_STORE, "readwrite");
    const store = tx.objectStore(LEARNING_ACTIVITY_STORE);
    const request = store.get(id);
    let result: StoredPdfLearningActivity | null = null;
    let abortReason: Error | null = null;
    request.onsuccess = () => {
      const current = request.result as StoredPdfLearningActivity | undefined;
      if (!current || !isValidStoredPdfLearningActivity(current)) {
        abortReason = new Error("النشاط غير موجود أو بياناته تالفة؛ لم يتم تعديل أي محتوى.");
        tx.abort();
        return;
      }
      if (current.status !== "proposed") {
        abortReason = new Error("لا يمكن تعديل نشاط بعد اعتماده أو رفضه؛ أنشئ مقترحاً جديداً من المصدر.");
        tx.abort();
        return;
      }
      const updated: StoredPdfLearningActivity = {
        ...current,
        prompt: draft.prompt.trim(),
        options: draft.options.map((option) => typeof option === "string" ? option.trim() : option),
        expectedAnswer: draft.expectedAnswer.trim(),
        explanation: draft.explanation?.trim() || null,
        updatedAt: new Date().toISOString(),
      };
      if (!isValidStoredPdfLearningActivity(updated)) {
        abortReason = new Error("التعديل غير صالح: تحقق من نص السؤال والإجابة، ومن فرادة الخيارات وتطابق إجابة واحدة فقط مع مفتاح السؤال.");
        tx.abort();
        return;
      }
      result = updated;
      store.put(updated);
    };
    request.onerror = () => {
      abortReason = new Error("تعذرت قراءة النشاط قبل تعديله.");
      tx.abort();
    };
    tx.oncomplete = () => {
      db.close();
      if (result) void markLocalPdfContentModified(result.documentId).then(() => resolve(result!), reject);
      else reject(new Error("لم يُحفظ تعديل النشاط."));
    };
    tx.onerror = () => { db.close(); reject(storageError(tx.error, "تعذر حفظ تعديل النشاط.")); };
    tx.onabort = () => { db.close(); reject(abortReason ?? storageError(tx.error, "أُلغيت عملية تعديل النشاط.")); };
  });
}

/** Record a learner's recall rating and compute the next review date. */
export async function recordPdfLearningActivityReview(id: string, rating: PdfLearningReviewRating, now = new Date()): Promise<StoredPdfLearningActivity> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(LEARNING_ACTIVITY_STORE, "readwrite");
    const store = tx.objectStore(LEARNING_ACTIVITY_STORE);
    const request = store.get(id);
    let result: StoredPdfLearningActivity | null = null;
    let abortReason: Error | null = null;
    request.onsuccess = () => {
      const activity = request.result as StoredPdfLearningActivity | undefined;
      if (!activity || !isValidStoredPdfLearningActivity(activity)) {
        abortReason = new Error("النشاط غير موجود أو بياناته تالفة."); tx.abort(); return;
      }
      try {
        result = schedulePdfLearningReview(activity, rating, now);
        store.put(result);
      } catch (error) {
        abortReason = error instanceof Error ? error : new Error("تعذرت جدولة مراجعة النشاط.");
        tx.abort();
      }
    };
    request.onerror = () => { abortReason = new Error("تعذرت قراءة النشاط قبل جدولة المراجعة."); tx.abort(); };
    tx.oncomplete = () => {
      db.close();
      if (result) void markLocalPdfContentModified(result.documentId).then(() => resolve(result!), reject);
      else reject(new Error("لم تُحفظ نتيجة المراجعة."));
    };
    tx.onerror = () => { db.close(); reject(storageError(tx.error, "تعذر حفظ موعد المراجعة.")); };
    tx.onabort = () => { db.close(); reject(abortReason ?? storageError(tx.error, "أُلغيت جدولة المراجعة.")); };
  });
}

export async function listLocalPdfs(): Promise<LocalPdfDocument[]> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).getAll();
    let documents: StoredPdf[] = [];
    let failure: Error | null = null;
    request.onsuccess = () => {
      const values = request.result as StoredPdf[];
      if (values.some((document) => !isValidPdfDocument(document))) {
        failure = new Error("تحتوي مكتبة PDF على سجل ملف تالف؛ لم يتم عرضه كملف سليم أو تجاهله بصمت.");
        return;
      }
      documents = values;
    };
    request.onerror = () => { failure = request.error ?? new Error("تعذرت قراءة مكتبة ملفات PDF."); };
    transaction.oncomplete = () => {
      db.close();
      if (failure) reject(failure);
      else resolve(documents.map(({ id, name, size, pageCount, updatedAt, lastActivityAt, folderId, linkedNotebookId }) =>
        ({ id, name, size, pageCount, updatedAt: getLocalPdfUpdatedAt(id, updatedAt), lastActivityAt, folderId, linkedNotebookId })));
    };
    transaction.onerror = () => { db.close(); reject(failure ?? transaction.error ?? new Error("حدث خطأ أثناء قراءة مكتبة ملفات PDF.")); };
    transaction.onabort = () => { db.close(); reject(failure ?? transaction.error ?? new Error("أُلغيت قراءة مكتبة ملفات PDF.")); };
  });
}
export async function saveLocalPdf(document: StoredPdf): Promise<void> {
  if (!isValidPdfDocument(document)) throw new Error("بيانات ملف PDF غير صالحة أو تجاوزت الحد المسموح؛ لم يُحفظ الملف.");
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    let abortReason: Error | null = null;
    const existingRequest = store.get(document.id);
    existingRequest.onsuccess = () => {
      const existing = existingRequest.result as StoredPdf | undefined;
      // An import/update may replace a healthy document, but must never
      // overwrite an unreadable record and destroy the only recoverable copy.
      if (existing && !isValidPdfDocument(existing)) {
        abortReason = new Error("يوجد سجل PDF تالف بالمعرّف نفسه؛ أُوقف الاستبدال لحماية النسخة الأصلية.");
        transaction.abort();
        return;
      }
      store.put(document);
    };
    existingRequest.onerror = () => transaction.abort();
    transaction.oncomplete = () => { db.close(); setLocalPdfUpdatedAt(document.id, document.updatedAt); acknowledgeLocalPdfDeletionTombstones([document.id]); notifyPdfStorageChanged(); resolve(); };
    transaction.onerror = () => { db.close(); reject(storageError(transaction.error, "تعذر حفظ ملف PDF.")); };
    transaction.onabort = () => {
      db.close();
      reject(abortReason ?? storageError(transaction.error, "تم إلغاء حفظ ملف PDF؛ لم تُعتمد التغييرات."));
    };
  });
}
export async function touchLocalPdfActivity(id: string): Promise<void> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(id);
    request.onsuccess = () => {
      const document = request.result as StoredPdf | undefined;
      if (!document || !isValidPdfDocument(document)) {
        transaction.abort();
        return;
      }
      store.put({ ...document, lastActivityAt: new Date().toISOString() });
    };
    request.onerror = () => transaction.abort();
    transaction.oncomplete = () => { db.close(); notifyPdfStorageChanged(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("تعذر تحديث نشاط ملف PDF.")); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("تعذر تحديث نشاط ملف PDF.")); };
  });
}

export async function updateLocalPdfFolder(id: string, folderId: string | null): Promise<void> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(id);
    let abortReason: Error | null = null;
    request.onsuccess = () => {
      const document = request.result as StoredPdf | undefined;
      if (!document || !isValidPdfDocument(document)) {
        abortReason = new Error("ملف PDF غير موجود أو بياناته غير سليمة؛ لم يتغير موقعه.");
        transaction.abort(); return;
      }
      const updatedAt = new Date().toISOString();
      store.put({ ...document, folderId, lastActivityAt: updatedAt, updatedAt });
    };
    request.onerror = () => { abortReason = new Error("تعذرت قراءة ملف PDF قبل نقله."); transaction.abort(); };
    transaction.oncomplete = () => { db.close(); setLocalPdfUpdatedAt(id); notifyPdfStorageChanged(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("تعذر نقل ملف PDF.")); };
    transaction.onabort = () => { db.close(); reject(abortReason ?? transaction.error ?? new Error("أُلغيت عملية نقل ملف PDF.")); };
  });
}

export async function updateLocalPdfNotebookLink(id: string, linkedNotebookId: string | null): Promise<void> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);
    const request = store.get(id);
    let abortReason: Error | null = null;
    request.onsuccess = () => {
      const document = request.result as StoredPdf | undefined;
      if (!document) {
        abortReason = new Error("ملف PDF المطلوب ربطه غير موجود.");
        transaction.abort();
        return;
      }
      if (!isValidPdfDocument(document)) {
        abortReason = new Error("سجل ملف PDF تالف؛ لم يتم تغيير ارتباطه بالدفتر.");
        transaction.abort();
        return;
      }
      const updatedAt = new Date().toISOString();
      if (linkedNotebookId) store.put({ ...document, linkedNotebookId, updatedAt });
      else { const next = { ...document, updatedAt }; delete next.linkedNotebookId; store.put(next); }
    };
    transaction.oncomplete = () => { db.close(); notifyPdfStorageChanged(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("تعذر تحديث ارتباط الكتاب.")); };
    transaction.onabort = () => {
      db.close();
      reject(abortReason ?? transaction.error ?? new Error("لم يتم تحديث ارتباط الكتاب لأن المعاملة أُلغيت."));
    };
  });
}
export async function readLocalPdf(id: string): Promise<StoredPdf | null> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(id);
    let result: StoredPdf | null = null;
    let failure: Error | null = null;
    request.onsuccess = () => {
      const value = (request.result as StoredPdf | undefined) ?? null;
      if (value && !isValidPdfDocument(value)) failure = new Error("بيانات ملف PDF المحفوظ غير مكتملة أو تالفة. لم يتم تعديل الملف.");
      else result = value;
    };
    request.onerror = () => { failure = request.error ?? new Error("تعذرت قراءة ملف PDF."); };
    transaction.oncomplete = () => { db.close(); if (failure) reject(failure); else resolve(result ? { ...result, updatedAt: getLocalPdfUpdatedAt(id, result.updatedAt) } : null); };
    transaction.onerror = () => { db.close(); reject(failure ?? transaction.error ?? new Error("حدث خطأ أثناء قراءة ملف PDF.")); };
    transaction.onabort = () => { db.close(); reject(failure ?? transaction.error ?? new Error("أُلغيت قراءة ملف PDF.")); };
  });
}
export async function deleteLocalPdf(id: string): Promise<void> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    // Remove the document and its page ink in one transaction so a deleted
    // source cannot leave orphaned annotations or partially deleted pages.
    const transaction = db.transaction([STORE_NAME, INK_STORE, PAGE_SNAPSHOT_STORE, OCR_PAGE_STORE, LEARNING_GRAPH_STORE, LEARNING_ACTIVITY_STORE], "readwrite");
    transaction.objectStore(STORE_NAME).delete(id);
    transaction.objectStore(LEARNING_GRAPH_STORE).delete(id);
    const activityCursorRequest = transaction.objectStore(LEARNING_ACTIVITY_STORE).index("documentId").openCursor(IDBKeyRange.only(id));
    activityCursorRequest.onsuccess = () => { const cursor = activityCursorRequest.result; if (cursor) { cursor.delete(); cursor.continue(); } };
    const ocrCursorRequest = transaction.objectStore(OCR_PAGE_STORE).index("documentId").openCursor(IDBKeyRange.only(id));
    ocrCursorRequest.onsuccess = () => { const cursor = ocrCursorRequest.result; if (cursor) { cursor.delete(); cursor.continue(); } };
    const cursorRequest = transaction.objectStore(INK_STORE).openCursor();
    const snapshotCursorRequest = transaction.objectStore(PAGE_SNAPSHOT_STORE).openCursor();
    snapshotCursorRequest.onsuccess = () => {
      const cursor = snapshotCursorRequest.result;
      if (!cursor) return;
      const snapshot = cursor.value as PdfPageSnapshot;
      if (typeof snapshot.pageId === "string" && snapshot.pageId.startsWith(id + ":")) cursor.delete();
      cursor.continue();
    };
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      if (typeof cursor.key === "string" && cursor.key.startsWith(id + ":")) cursor.delete();
      cursor.continue();
    };
    transaction.oncomplete = () => { db.close(); recordLocalPdfDeletion(id); notifyPdfStorageChanged(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("تعذر حذف ملف PDF وبيانات صفحاته.")); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("أُلغيت عملية حذف ملف PDF؛ لم تُعتمد التغييرات.")); };
  });
}

export type PdfInkStroke = { points: Array<{ x: number; y: number }>; color: string; width: number; erase?: boolean };
export type PdfPageAnnotation = { id: string; type: "text" | "shape" | "image"; x: number; y: number; text?: string; shape?: "rectangle" | "square" | "ellipse" | "circle" | "line" | "arrow" | "angle" | "arc" | "curve" | "triangle" | "diamond" | "pentagon" | "hexagon"; width?: number; height?: number; color?: string; strokeWidth?: number; rotation?: number; controlPoints?: Array<{ x: number; y: number }>;
  showAngleMeasures?: boolean; showAngleMarks?: boolean; showSideMeasures?: boolean; showAreaMeasures?: boolean; measurementScale?: number; measurementUnit?: "mm" | "cm" | "m"; dataUrl?: string; alt?: string };
export type PdfPageInk = { id: string; strokes: PdfInkStroke[]; annotations?: PdfPageAnnotation[] };

function isFinitePoint(point: unknown): point is { x: number; y: number } {
  return Boolean(point && typeof point === "object" && "x" in point && "y" in point &&
    typeof point.x === "number" && Number.isFinite(point.x) && Math.abs(point.x) <= 100000 &&
    typeof point.y === "number" && Number.isFinite(point.y) && Math.abs(point.y) <= 100000);
}

function isValidPdfInkStroke(stroke: PdfInkStroke): boolean {
  return Boolean(stroke && typeof stroke.color === "string" && stroke.color.length <= 100 &&
    typeof stroke.width === "number" && Number.isFinite(stroke.width) && stroke.width > 0 && stroke.width <= 100 &&
    (stroke.erase === undefined || typeof stroke.erase === "boolean") && Array.isArray(stroke.points) &&
    stroke.points.length > 0 && stroke.points.length <= 20000 && stroke.points.every(isFinitePoint));
}

function isValidPdfAnnotation(item: PdfPageAnnotation): boolean {
  if (!item || typeof item.id !== "string" || !item.id || item.id.length > 200 ||
      !isFinitePoint({ x: item.x, y: item.y })) return false;
  if (item.type === "text") return typeof item.text === "string" && item.text.length <= 20000 &&
    (item.width === undefined || (Number.isFinite(item.width) && item.width > 0)) &&
    (item.height === undefined || (Number.isFinite(item.height) && item.height > 0));
  if (item.type === "image") return typeof item.dataUrl === "string" && item.dataUrl.length <= 12_000_000 &&
    typeof item.alt === "string" && item.alt.length <= 1000 && typeof item.width === "number" && Number.isFinite(item.width) && item.width > 0 &&
    typeof item.height === "number" && Number.isFinite(item.height) && item.height > 0;
  const shapes = ["rectangle", "square", "ellipse", "circle", "line", "arrow", "angle", "arc", "curve", "triangle", "diamond", "pentagon", "hexagon"];
  return item.type === "shape" && typeof item.shape === "string" && shapes.includes(item.shape) &&
    typeof item.width === "number" && Number.isFinite(item.width) && item.width >= 0 &&
    typeof item.height === "number" && Number.isFinite(item.height) && item.height >= 0 &&
    (item.color === undefined || (typeof item.color === "string" && item.color.length <= 100)) &&
    (item.strokeWidth === undefined || (Number.isFinite(item.strokeWidth) && Number(item.strokeWidth) > 0 && Number(item.strokeWidth) <= 100)) &&
    (item.rotation === undefined || Number.isFinite(item.rotation)) &&
    (item.showAngleMeasures === undefined || typeof item.showAngleMeasures === "boolean") &&
    (item.showAngleMarks === undefined || typeof item.showAngleMarks === "boolean") &&
    (item.showSideMeasures === undefined || typeof item.showSideMeasures === "boolean") &&
    (item.showAreaMeasures === undefined || typeof item.showAreaMeasures === "boolean") &&
    (item.measurementScale === undefined || (Number.isFinite(item.measurementScale) && Number(item.measurementScale) > 0)) &&
    (item.measurementUnit === undefined || ["mm", "cm", "m"].includes(item.measurementUnit)) &&
    (item.controlPoints === undefined || (Array.isArray(item.controlPoints) && item.controlPoints.length <= 100 && item.controlPoints.every(isFinitePoint)));
}

export function isValidPdfPageRecord(record: PdfPageInk): boolean {
  return Boolean(record && typeof record.id === "string" && record.id.length > 0 &&
    Array.isArray(record.strokes) && record.strokes.length <= 100000 && record.strokes.every(isValidPdfInkStroke) &&
    (record.annotations === undefined || (Array.isArray(record.annotations) && record.annotations.length <= 10000 &&
      record.annotations.every(isValidPdfAnnotation) && new Set(record.annotations.map((item) => item.id)).size === record.annotations.length)));
}

export type PdfPageSnapshot = {
  id: string;
  pageId: string;
  createdAt: string;
  record: PdfPageInk;
};

const MAX_PAGE_SNAPSHOTS = 12;
let lastSnapshotTimestamp = 0;

async function sha256Hex(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle) throw new Error("يتطلب التحقق من سلامة النسخة الاحتياطية دعماً آمناً لـ SHA-256 في هذا المتصفح.");
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function isValidPdfPageSnapshot(value: unknown): value is PdfPageSnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Partial<PdfPageSnapshot>;
  return typeof snapshot.id === "string" && snapshot.id.length > 0 && snapshot.id.length <= 500 &&
    typeof snapshot.pageId === "string" && snapshot.pageId.length > 0 && snapshot.pageId.length <= 300 &&
    typeof snapshot.createdAt === "string" && Number.isFinite(Date.parse(snapshot.createdAt)) &&
    isValidPdfPageRecord(snapshot.record as PdfPageInk) && snapshot.record?.id === snapshot.pageId;
}

function isDocumentPageId(pageId: string, documentId: string, pageCount: number): boolean {
  const prefix = documentId + ":";
  if (!pageId.startsWith(prefix)) return false;
  const pageNumber = pageId.slice(prefix.length);
  if (!/^[1-9]\d*$/.test(pageNumber)) return false;
  const numericPage = Number(pageNumber);
  return Number.isSafeInteger(numericPage) && numericPage <= pageCount;
}


export type PdfOcrWordBox = { text: string; x: number; y: number; width: number; height: number; confidence: number | null; direction: "rtl" | "ltr" };
export type PdfOcrPageRecord = {
  id: string; documentId: string; pageNumber: number; sourceSize: number; sourcePageCount: number;
  text: string; originalText: string; confidence: number | null; band: "high" | "review" | "low";
  wordCount: number; warnings: string[]; updatedAt: string; layout?: PdfOcrWordBox[];
};
export function isValidPdfOcrPageRecord(value: unknown): value is PdfOcrPageRecord {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<PdfOcrPageRecord>;
  return typeof item.id === "string" && item.id.length <= 300 &&
    typeof item.documentId === "string" && item.documentId.length > 0 && item.documentId.length <= 200 &&
    item.id === item.documentId + ":" + item.pageNumber &&
    Number.isInteger(item.pageNumber) && Number(item.pageNumber) > 0 &&
    Number.isSafeInteger(item.sourceSize) && Number(item.sourceSize) > 0 &&
    Number.isInteger(item.sourcePageCount) && Number(item.sourcePageCount) > 0 &&
    Number(item.pageNumber) <= Number(item.sourcePageCount) &&
    typeof item.text === "string" && item.text.length <= 1_000_000 &&
    typeof item.originalText === "string" && item.originalText.length <= 1_000_000 &&
    (item.confidence === null || (typeof item.confidence === "number" && Number.isFinite(item.confidence) && item.confidence >= 0 && item.confidence <= 1)) &&
    ["high", "review", "low"].includes(String(item.band)) &&
    Number.isInteger(item.wordCount) && Number(item.wordCount) >= 0 && Number(item.wordCount) <= 200_000 &&
    Array.isArray(item.warnings) && item.warnings.length <= 100 && item.warnings.every((warning) => typeof warning === "string" && warning.length <= 1000) &&
    typeof item.updatedAt === "string" && Number.isFinite(Date.parse(item.updatedAt)) &&
    (item.layout === undefined || (Array.isArray(item.layout) && item.layout.length <= 20000 &&
      item.layout.every((word) => !!word && typeof word === "object" &&
        typeof word.text === "string" && word.text.length > 0 && word.text.length <= 500 &&
        ["rtl", "ltr"].includes(String(word.direction)) &&
        [word.x, word.y, word.width, word.height].every((n) => typeof n === "number" && Number.isFinite(n)) &&
        word.x >= 0 && word.y >= 0 && word.width > 0 && word.height > 0 &&
        word.x + word.width <= 1.001 && word.y + word.height <= 1.001 &&
        (word.confidence === null || (typeof word.confidence === "number" && Number.isFinite(word.confidence) && word.confidence >= 0 && word.confidence <= 1)))));
}
export async function savePdfOcrPage(record: PdfOcrPageRecord): Promise<void> {
  if (!isValidPdfOcrPageRecord(record)) throw new Error("بيانات OCR غير صالحة؛ لم يتم حفظ النص.");
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, OCR_PAGE_STORE], "readwrite");
    const request = tx.objectStore(STORE_NAME).get(record.documentId);
    let abortReason: Error | null = null;
    request.onsuccess = () => {
      const document = request.result as StoredPdf | undefined;
      if (!document || !isValidPdfDocument(document) || document.size !== record.sourceSize || document.pageCount !== record.sourcePageCount) {
        abortReason = new Error("تغيّر مصدر الملف أو لم يعد موجوداً؛ لم يتم ربط نص OCR بكتاب غير مطابق.");
        tx.abort(); return;
      }
      tx.objectStore(OCR_PAGE_STORE).put(record);
    };
    request.onerror = () => { abortReason = new Error("تعذرت قراءة مصدر الكتاب للتحقق من OCR."); tx.abort(); };
    tx.oncomplete = () => { db.close(); void markLocalPdfContentModified(record.documentId).then(resolve, reject); };
    tx.onerror = () => { db.close(); reject(storageError(tx.error, "تعذر حفظ نص OCR.")); };
    tx.onabort = () => { db.close(); reject(abortReason ?? storageError(tx.error, "أُلغيت عملية حفظ OCR؛ لم يتم اعتماد النص.")); };
  });
}
export async function readPdfOcrPage(documentId: string, pageNumber: number, sourceSize: number, sourcePageCount: number): Promise<PdfOcrPageRecord | null> {
  if (!documentId || !Number.isInteger(pageNumber) || pageNumber < 1) return null;
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, OCR_PAGE_STORE], "readonly");
    const documentRequest = tx.objectStore(STORE_NAME).get(documentId);
    const request = tx.objectStore(OCR_PAGE_STORE).get(documentId + ":" + pageNumber);
    let recordResult: PdfOcrPageRecord | null = null;
    let sourceMatchesDocument = false;
    let failure: Error | null = null;
    request.onsuccess = () => {
      const value = request.result as unknown;
      if (value !== undefined) {
        if (!isValidPdfOcrPageRecord(value)) failure = new Error("سجل OCR لهذه الصفحة تالف؛ لم يتم استخدامه.");
        else {
          recordResult = value as PdfOcrPageRecord;
        }
      }
    };
    documentRequest.onsuccess = () => {
      const document = documentRequest.result as StoredPdf | undefined;
      if (!document || !isValidPdfDocument(document)) {
        failure = new Error("الكتاب غير موجود أو بياناته تالفة؛ أُوقف تحميل OCR.");
      } else {
        sourceMatchesDocument = document.size === sourceSize && document.pageCount === sourcePageCount;
      }
    };
    request.onerror = () => { failure = request.error ?? new Error("تعذرت قراءة نص OCR المحفوظ."); };
    documentRequest.onerror = () => { failure = documentRequest.error ?? new Error("تعذر التحقق من مصدر الكتاب."); };
    tx.oncomplete = () => {
      db.close();
      if (failure) reject(failure);
      else resolve(sourceMatchesDocument && recordResult &&
        recordResult.sourceSize === sourceSize && recordResult.sourcePageCount === sourcePageCount
        ? recordResult : null);
    };
    tx.onerror = () => { db.close(); reject(failure ?? tx.error ?? new Error("حدث خطأ أثناء قراءة OCR.")); };
    tx.onabort = () => { db.close(); reject(failure ?? tx.error ?? new Error("أُلغيت قراءة OCR.")); };
  });
}
export async function listPdfOcrPages(documentId: string): Promise<PdfOcrPageRecord[]> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, OCR_PAGE_STORE], "readonly");
    const documentRequest = tx.objectStore(STORE_NAME).get(documentId);
    const request = tx.objectStore(OCR_PAGE_STORE).index("documentId").getAll(IDBKeyRange.only(documentId));
    let records: PdfOcrPageRecord[] = [];
    request.onsuccess = () => {
      const values = request.result as unknown[];
      if (values.some((item) => !isValidPdfOcrPageRecord(item))) { reject(new Error("تحتوي فهرسة OCR على سجل تالف؛ لم يتم إرجاع نتائج جزئية.")); return; }
      records = (values as PdfOcrPageRecord[]).sort((a, b) => a.pageNumber - b.pageNumber);
    };
    documentRequest.onsuccess = () => {
      const document = documentRequest.result as StoredPdf | undefined;
      if (!document || !isValidPdfDocument(document)) { reject(new Error("الكتاب غير موجود أو بياناته تالفة.")); return; }
      records = records.filter((item) => item.sourceSize === document.size && item.sourcePageCount === document.pageCount);
    };
    request.onerror = () => reject(request.error ?? new Error("تعذرت قراءة فهرس OCR."));
    documentRequest.onerror = () => reject(documentRequest.error ?? new Error("تعذر التحقق من الكتاب."));
    tx.oncomplete = () => { db.close(); resolve(records); };
    tx.onerror = () => { db.close(); reject(tx.error ?? new Error("حدث خطأ في فهرس OCR.")); };
    tx.onabort = () => { db.close(); reject(tx.error ?? new Error("أُلغيت قراءة فهرس OCR.")); };
  });
}

function createPageSnapshot(pageId: string, record: PdfPageInk): PdfPageSnapshot {
  lastSnapshotTimestamp = Math.max(Date.now(), lastSnapshotTimestamp + 1);
  const createdAt = new Date(lastSnapshotTimestamp).toISOString();
  const nonce = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
  return { id: `${pageId}:${Date.now()}:${nonce}`, pageId, createdAt, record };
}

/** Atomically checkpoints the previous page before committing changed ink or annotations. */
function commitPdfPageRecord(
  id: string,
  update: (existing: PdfPageInk) => PdfPageInk,
): Promise<void> {
  const dbPromise = openInkDatabase();
  return dbPromise.then((db) => new Promise<void>((resolve, reject) => {
    const tx = db.transaction([INK_STORE, PAGE_SNAPSHOT_STORE], "readwrite");
    const pages = tx.objectStore(INK_STORE);
    const snapshots = tx.objectStore(PAGE_SNAPSHOT_STORE);
    let abortReason: Error | null = null;
    const currentRequest = pages.get(id);
    currentRequest.onsuccess = () => {
      const existing = (currentRequest.result as PdfPageInk | undefined) ?? { id, strokes: [] };
      if (!isValidPdfPageRecord(existing)) {
        abortReason = new Error("سجل الصفحة المحفوظ تالف؛ أُلغيت الكتابة لحماية الحبر والتعليقات الأصلية.");
        tx.abort();
        return;
      }
      const next = update(existing);
      if (!isValidPdfPageRecord(next) || next.id !== id) {
        abortReason = new Error("بيانات الصفحة الجديدة غير صالحة؛ لم يتم اعتماد أي تغيير.");
        tx.abort();
        return;
      }
      if (JSON.stringify(existing) === JSON.stringify(next)) return;
      const historyRequest = snapshots.index("pageId").getAll(id);
      historyRequest.onsuccess = () => {
        const rawHistory = historyRequest.result as unknown[];
        if (rawHistory.some((item) => !isValidPdfPageSnapshot(item))) {
          abortReason = new Error("يحتوي سجل إصدارات الصفحة على بيانات تالفة؛ أُوقف الحفظ لحماية النسخ السابقة.");
          tx.abort();
          return;
        }
        const history = (rawHistory as PdfPageSnapshot[])
          .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
        if (currentRequest.result) snapshots.put(createPageSnapshot(id, existing));
        const overflow = Math.max(0, history.length + (currentRequest.result ? 1 : 0) - MAX_PAGE_SNAPSHOTS);
        for (const old of history.slice(0, overflow)) snapshots.delete(old.id);
        pages.put(next);
      };
      historyRequest.onerror = () => {
        abortReason = new Error("تعذر قراءة سجل إصدارات الصفحة؛ أُوقف الحفظ لحماية النسخة السابقة.");
        tx.abort();
      };
    };
    currentRequest.onerror = () => {
      abortReason = new Error("تعذرت قراءة الصفحة قبل الحفظ؛ لم يتم استبدال بياناتها.");
      tx.abort();
    };
    tx.oncomplete = () => {
      const documentId = id.slice(0, id.lastIndexOf(":"));
      db.close();
      void markLocalPdfContentModified(documentId).then(resolve, reject);
    };
    tx.onerror = () => { db.close(); reject(storageError(tx.error, "تعذر حفظ إصدار الصفحة.")); };
    tx.onabort = () => {
      db.close();
      reject(abortReason ?? storageError(tx.error, "أُلغيت معاملة حفظ الصفحة؛ بقي الإصدار السابق دون تغيير."));
    };
  }));
}

/** Lists the newest validated editable versions for one page. */
export async function listPdfPageSnapshots(pageId: string): Promise<PdfPageSnapshot[]> {
  if (!pageId || pageId.length > 300) throw new Error("معرّف الصفحة غير صالح.");
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PAGE_SNAPSHOT_STORE, "readonly");
    const request = tx.objectStore(PAGE_SNAPSHOT_STORE).index("pageId").getAll(pageId);
    let records: PdfPageSnapshot[] = [];
    let failure: Error | null = null;
    request.onsuccess = () => {
      const values = request.result as unknown[];
      if (values.some((record) => !isValidPdfPageSnapshot(record))) {
        failure = new Error("يحتوي سجل إصدارات الصفحة على نسخة تالفة؛ لم يتم إخفاؤها أو استبدالها.");
        return;
      }
      records = values as PdfPageSnapshot[];
    };
    request.onerror = () => { failure = request.error ?? new Error("تعذر تحميل إصدارات الصفحة."); };
    tx.oncomplete = () => {
      db.close();
      if (failure) reject(failure);
      else resolve(records.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    };
    tx.onerror = () => { db.close(); reject(failure ?? tx.error ?? new Error("حدث خطأ أثناء قراءة إصدارات الصفحة.")); };
    tx.onabort = () => { db.close(); reject(failure ?? tx.error ?? new Error("أُلغيت قراءة إصدارات الصفحة.")); };
  });
}

export async function restorePdfPageSnapshot(snapshotId: string): Promise<void> {
  if (!snapshotId || snapshotId.length > 500) throw new Error("معرّف إصدار الصفحة غير صالح.");
  const db = await openInkDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([INK_STORE, PAGE_SNAPSHOT_STORE], "readwrite");
    const pages = tx.objectStore(INK_STORE);
    const snapshots = tx.objectStore(PAGE_SNAPSHOT_STORE);
    let abortReason: Error | null = null;
    let restoredDocumentId = "";
    const targetRequest = snapshots.get(snapshotId);
    targetRequest.onsuccess = () => {
      const target = targetRequest.result as PdfPageSnapshot | undefined;
      if (!target || !isValidPdfPageSnapshot(target)) {
        abortReason = new Error("الإصدار المطلوب غير موجود أو تالف؛ لم يتم تغيير الصفحة.");
        tx.abort();
        return;
      }
      restoredDocumentId = target.pageId.slice(0, target.pageId.lastIndexOf(":"));
      const currentRequest = pages.get(target.pageId);
      currentRequest.onsuccess = () => {
        const current = currentRequest.result as PdfPageInk | undefined;
        if (current && !isValidPdfPageRecord(current)) {
          abortReason = new Error("الصفحة الحالية تالفة؛ أُوقفت الاستعادة كي لا تضيع بياناتها.");
          tx.abort();
          return;
        }
        if (current) {
          const historyRequest = snapshots.index("pageId").getAll(target.pageId);
          historyRequest.onsuccess = () => {
            const rawHistory = historyRequest.result as unknown[];
            if (rawHistory.some((item) => !isValidPdfPageSnapshot(item))) {
              abortReason = new Error("يحتوي سجل إصدارات الصفحة على بيانات تالفة؛ أُوقفت الاستعادة لحماية النسخ.");
              tx.abort();
              return;
            }
            const history = (rawHistory as PdfPageSnapshot[])
              .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
            snapshots.put(createPageSnapshot(target.pageId, current));
            const overflow = Math.max(0, history.length + 1 - MAX_PAGE_SNAPSHOTS);
            for (const old of history.slice(0, overflow)) snapshots.delete(old.id);
            pages.put(target.record);
          };
          historyRequest.onerror = () => {
            abortReason = new Error("تعذرت حماية الصفحة الحالية قبل الاستعادة؛ لم يتم تغييرها.");
            tx.abort();
          };
        } else {
          pages.put(target.record);
        }
      };
      currentRequest.onerror = () => {
        abortReason = new Error("تعذرت قراءة الصفحة الحالية قبل الاستعادة.");
        tx.abort();
      };
    };
    targetRequest.onerror = () => {
      abortReason = new Error("تعذرت قراءة إصدار الاستعادة.");
      tx.abort();
    };
    tx.oncomplete = () => {
      const pageDocumentId = restoredDocumentId;
      db.close();
      if (pageDocumentId) void markLocalPdfContentModified(pageDocumentId).then(resolve, reject);
      else resolve();
    };
    tx.onerror = () => { db.close(); reject(storageError(tx.error, "تعذرت استعادة إصدار الصفحة.")); };
    tx.onabort = () => {
      db.close();
      reject(abortReason ?? storageError(tx.error, "أُلغيت الاستعادة؛ بقيت الصفحة دون تغيير."));
    };
  });
}
const INK_STORE = "page-ink";
function openInkDatabase(): Promise<IDBDatabase> { return openPdfDatabase(); }
export async function readPdfPageInk(id: string): Promise<PdfInkStroke[]> {
  const db = await openInkDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(INK_STORE, "readonly");
    const request = transaction.objectStore(INK_STORE).get(id);
    let result: PdfInkStroke[] = [];
    let failure: Error | null = null;
    request.onsuccess = () => {
      const record = request.result as PdfPageInk | undefined;
      if (!record) return;
      if (!isValidPdfPageRecord(record)) failure = new Error("بيانات الحبر أو التعليقات المحفوظة لهذه الصفحة غير مكتملة. احتفظ بالملف الأصلي قبل أي محاولة إصلاح.");
      else result = record.strokes;
    };
    request.onerror = () => { failure = request.error ?? new Error("تعذرت قراءة حبر الصفحة."); };
    transaction.oncomplete = () => { db.close(); if (failure) reject(failure); else resolve(result); };
    transaction.onerror = () => { db.close(); reject(failure ?? transaction.error ?? new Error("حدث خطأ أثناء قراءة حبر الصفحة.")); };
    transaction.onabort = () => { db.close(); reject(failure ?? transaction.error ?? new Error("أُلغيت قراءة حبر الصفحة.")); };
  });
}
export async function savePdfPageInk(id: string, strokes: PdfInkStroke[]): Promise<void> {
  if (!id || id.length > 300 || !Array.isArray(strokes) || strokes.length > 100000 || !strokes.every(isValidPdfInkStroke)) {
    throw new Error("بيانات الكتابة على الصفحة غير صالحة؛ لم تُحفظ التعديلات.");
  }
  return commitPdfPageRecord(id, (existing) => ({ ...existing, strokes }));
}

export async function deletePdfInkForDocument(documentId: string): Promise<void> {
  const db = await openInkDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([INK_STORE, PAGE_SNAPSHOT_STORE], "readwrite");
    const request = transaction.objectStore(INK_STORE).openCursor();
    const snapshotRequest = transaction.objectStore(PAGE_SNAPSHOT_STORE).openCursor();
    snapshotRequest.onsuccess = () => {
      const cursor = snapshotRequest.result;
      if (cursor) {
        const snapshot = cursor.value as PdfPageSnapshot;
        if (typeof snapshot.pageId === "string" && snapshot.pageId.startsWith(documentId + ":")) cursor.delete();
        cursor.continue();
      }
    };
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        if (String(cursor.key).startsWith(documentId + ":")) cursor.delete();
        cursor.continue();
      }
    };
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("تعذر حذف بيانات صفحات الملف.")); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("أُلغيت عملية حذف بيانات الصفحات.")); };
  });
}

export async function readPdfPageAnnotations(id: string): Promise<PdfPageAnnotation[]> {
  const db = await openInkDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(INK_STORE, "readonly");
    const request = tx.objectStore(INK_STORE).get(id);
    let result: PdfPageAnnotation[] = [];
    let failure: Error | null = null;
    request.onsuccess = () => {
      const record = request.result as PdfPageInk | undefined;
      if (!record) return;
      if (!isValidPdfPageRecord(record)) failure = new Error("بيانات الحبر أو التعليقات المحفوظة لهذه الصفحة غير مكتملة. لم يتم تجاهلها أو استبدالها.");
      else result = record.annotations ?? [];
    };
    request.onerror = () => { failure = request.error ?? new Error("تعذرت قراءة تعليقات الصفحة."); };
    tx.oncomplete = () => { db.close(); if (failure) reject(failure); else resolve(result); };
    tx.onerror = () => { db.close(); reject(failure ?? tx.error ?? new Error("حدث خطأ أثناء قراءة تعليقات الصفحة.")); };
    tx.onabort = () => { db.close(); reject(failure ?? tx.error ?? new Error("أُلغيت قراءة تعليقات الصفحة.")); };
  });
}
export async function savePdfPageAnnotations(id: string, annotations: PdfPageAnnotation[]): Promise<void> {
  if (!id || id.length > 300 || !Array.isArray(annotations) || annotations.length > 10000 || !annotations.every(isValidPdfAnnotation)) throw new Error("بيانات التعليقات أو الأشكال غير صالحة؛ لم تُحفظ التعديلات.");
  const ids = new Set(annotations.map((item) => item.id));
  if (ids.size !== annotations.length) throw new Error("توجد معرّفات مكررة للتعليقات؛ لم تُحفظ التعديلات.");
  return commitPdfPageRecord(id, (existing) => ({ ...existing, annotations }));
}


/**
 * A portable, editable, single-document backup. Unlike PDF export this keeps
 * the original PDF bytes, current ink/annotations, and page revision history.
 */
export async function exportLocalPdfArchive(documentId: string): Promise<Blob> {
  if (!documentId || documentId.length > 200) throw new Error("معرّف الكتاب غير صالح.");
  const db = await openPdfDatabase();
  const payload = await new Promise<{
    document: StoredPdf;
    pages: PdfPageInk[];
    snapshots: PdfPageSnapshot[];
    ocrPages: PdfOcrPageRecord[];
    learningGraph: StoredPdfLearningGraph | null;
    learningActivities: StoredPdfLearningActivity[];
  }>((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, INK_STORE, PAGE_SNAPSHOT_STORE, OCR_PAGE_STORE, LEARNING_GRAPH_STORE, LEARNING_ACTIVITY_STORE], "readonly");
    const documentRequest = tx.objectStore(STORE_NAME).get(documentId);
    const result: {
      document?: StoredPdf;
      pages: PdfPageInk[];
      snapshots: PdfPageSnapshot[];
      ocrPages: PdfOcrPageRecord[];
      learningGraph: StoredPdfLearningGraph | null;
      learningActivities: StoredPdfLearningActivity[];
    } = {
      pages: [], snapshots: [], ocrPages: [], learningGraph: null, learningActivities: [],
    };
    let failed = false;
    const fail = (message: string) => {
      if (failed) return;
      failed = true;
      reject(new Error(message));
    };
    documentRequest.onsuccess = () => {
      const document = documentRequest.result as StoredPdf | undefined;
      if (!document || !isValidPdfDocument(document)) {
        fail("الكتاب غير موجود أو أن بياناته تالفة؛ لم يتم إنشاء نسخة احتياطية ناقصة.");
        return;
      }
      result.document = { ...document, updatedAt: getLocalPdfUpdatedAt(documentId, document.updatedAt) };
    };
    // Cursor through records instead of getAll(): a one-book export must not
    // clone every other book's large ink/image payload into memory.
    const pagesCursor = tx.objectStore(INK_STORE).openCursor();
    pagesCursor.onsuccess = () => {
      const cursor = pagesCursor.result;
      if (!cursor || failed) return;
      const item = cursor.value as unknown;
      if (item && typeof item === "object" && typeof (item as PdfPageInk).id === "string" &&
          (item as PdfPageInk).id.startsWith(documentId + ":")) {
        const page = item as PdfPageInk;
        if (!isValidPdfPageRecord(page) || !isDocumentPageId(page.id, documentId, result.document?.pageCount ?? 0)) {
          fail("توجد صفحة تالفة أو خارج نطاق صفحات هذا الكتاب؛ أُوقف التصدير كي لا تنتج نسخة احتياطية مضللة.");
          return;
        }
        result.pages.push(page);
      }
      cursor.continue();
    };
    pagesCursor.onerror = () => fail("تعذرت قراءة صفحات الكتاب لإنشاء النسخة الاحتياطية.");
    const snapshotsCursor = tx.objectStore(PAGE_SNAPSHOT_STORE).openCursor();
    snapshotsCursor.onsuccess = () => {
      const cursor = snapshotsCursor.result;
      if (!cursor || failed) return;
      const item = cursor.value as unknown;
      if (item && typeof item === "object" && typeof (item as PdfPageSnapshot).pageId === "string" &&
          (item as PdfPageSnapshot).pageId.startsWith(documentId + ":")) {
        const snapshot = item as PdfPageSnapshot;
        if (!isValidPdfPageSnapshot(snapshot) ||
            !isDocumentPageId(snapshot.pageId, documentId, result.document?.pageCount ?? 0)) {
          fail("توجد نسخة تاريخية تالفة أو خارج نطاق صفحات هذا الكتاب؛ أُوقف التصدير لحماية سلامة النسخة.");
          return;
        }
        result.snapshots.push(snapshot);
      }
      cursor.continue();
    };
    snapshotsCursor.onerror = () => fail("تعذرت قراءة سجل الإصدارات لإنشاء النسخة الاحتياطية.");
    const ocrCursor = tx.objectStore(OCR_PAGE_STORE).index("documentId").openCursor(IDBKeyRange.only(documentId));
    ocrCursor.onsuccess = () => {
      const cursor = ocrCursor.result;
      if (!cursor || failed) return;
      const item = cursor.value as unknown;
      if (!isValidPdfOcrPageRecord(item) || item.documentId !== documentId ||
          item.sourceSize !== result.document?.size || item.sourcePageCount !== result.document?.pageCount) {
        fail("يوجد سجل OCR تالف أو لا يطابق نسخة الكتاب؛ أُوقف التصدير لحماية النسخة الاحتياطية.");
        return;
      }
      result.ocrPages.push(item);
      cursor.continue();
    };
    ocrCursor.onerror = () => fail("تعذرت قراءة فهرس OCR لإنشاء النسخة الاحتياطية.");
    const graphRequest = tx.objectStore(LEARNING_GRAPH_STORE).get(documentId);
    graphRequest.onsuccess = () => {
      const stored = graphRequest.result as StoredPdfLearningGraph | undefined;
      if (!stored) return;
      if (!isValidStoredPdfLearningGraph(stored, documentId, result.document?.pageCount ?? 0)) {
        fail("توجد خريطة معرفة تعليمية تالفة أو لا تطابق الكتاب؛ أُوقف التصدير لحماية النسخة الاحتياطية.");
        return;
      }
      result.learningGraph = stored;
    };
    graphRequest.onerror = () => fail("تعذرت قراءة خريطة المعرفة لإنشاء النسخة الاحتياطية.");
    const activityCursor = tx.objectStore(LEARNING_ACTIVITY_STORE).index("documentId").openCursor(IDBKeyRange.only(documentId));
    activityCursor.onsuccess = () => {
      const cursor = activityCursor.result;
      if (!cursor || failed) return;
      const item = cursor.value as unknown;
      if (!isValidStoredPdfLearningActivity(item) || item.documentId !== documentId ||
          item.evidence.some((source) => source.pageNumber > (result.document?.pageCount ?? 0))) {
        fail("يوجد نشاط تعليمي تالف أو لا يطابق صفحات هذا الكتاب؛ أُوقف التصدير لحماية النسخة الاحتياطية.");
        return;
      }
      result.learningActivities.push(item);
      cursor.continue();
    };
    activityCursor.onerror = () => fail("تعذرت قراءة بنك الأنشطة لإنشاء النسخة الاحتياطية.");

    documentRequest.onerror = () => fail("تعذرت قراءة بيانات الكتاب لإنشاء النسخة الاحتياطية.");
    tx.oncomplete = () => {
      db.close();
      if (!failed && result.document && result.pages && result.snapshots) resolve({
        document: result.document, pages: result.pages, snapshots: result.snapshots,
        ocrPages: result.ocrPages, learningGraph: result.learningGraph,
        learningActivities: result.learningActivities,
      });
    };
    tx.onerror = () => { db.close(); fail("حدث خطأ أثناء تجهيز النسخة الاحتياطية."); };
    tx.onabort = () => { db.close(); fail("أُلغيت عملية النسخ الاحتياطي؛ لم يتم إنشاء ملف جزئي."); };
  });

  const bytes = new Uint8Array(payload.document.data);
  let binary = "";
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)));
  }
  const dataBase64 = btoa(binary);
  const archive = {
    format: "rander-editable-pdf-backup",
    version: 4,
    createdAt: new Date().toISOString(),
    document: {
      id: payload.document.id,
      name: payload.document.name,
      size: payload.document.size,
      pageCount: payload.document.pageCount,
      updatedAt: payload.document.updatedAt,
      ...(payload.document.linkedNotebookId ? { linkedNotebookId: payload.document.linkedNotebookId } : {}),
      dataBase64,
    },
    pages: payload.pages,
    snapshots: payload.snapshots,
    ocrPages: payload.ocrPages,
    learningGraph: payload.learningGraph,
    learningActivities: payload.learningActivities,
  };
  const payloadJson = JSON.stringify(archive);
  const json = JSON.stringify({ ...archive, checksum: { algorithm: "SHA-256", value: await sha256Hex(payloadJson) } });
  if (json.length > 160 * 1024 * 1024) throw new Error("حجم النسخة الاحتياطية أكبر من الحد المدعوم (160 ميغابايت). صدّر الكتاب بعد تقليل المحتوى أو قسّمه.");
  const blob = new Blob([json], { type: "application/vnd.rander.editable-pdf-backup+json" });
  if (blob.size > 160 * 1024 * 1024) throw new Error("حجم النسخة الاحتياطية بعد الترميز يتجاوز الحد المدعوم (160 ميغابايت).");
  return blob;
}

/** Imports an editable backup atomically and refuses to overwrite an existing document ID. */
export async function importLocalPdfArchive(
  json: string,
  validatePdf?: (document: LocalPdfDocument & { data: ArrayBuffer }) => Promise<void>,
): Promise<LocalPdfDocument> {
  if (typeof json !== "string" || json.length === 0 || json.length > 160 * 1024 * 1024) {
    throw new Error("ملف النسخة الاحتياطية فارغ أو يتجاوز الحد المدعوم (160 ميغابايت).");
  }
  let parsed: unknown;
  try { parsed = JSON.parse(json); }
  catch { throw new Error("ملف النسخة الاحتياطية ليس JSON صالحاً؛ لم يتم استيراد أي بيانات."); }
  if (!parsed || typeof parsed !== "object") throw new Error("صيغة النسخة الاحتياطية غير معروفة.");
  const archive = parsed as {
    format?: unknown; version?: unknown; createdAt?: unknown;
    checksum?: { algorithm?: unknown; value?: unknown };
    document?: Record<string, unknown>;
    pages?: unknown; snapshots?: unknown; ocrPages?: unknown; learningGraph?: unknown; learningActivities?: unknown;
  };
  if (archive.format !== "rander-editable-pdf-backup" || ![1, 2, 3, 4].includes(Number(archive.version)) ||
      typeof archive.createdAt !== "string" || !Number.isFinite(Date.parse(archive.createdAt)) ||
      archive.checksum?.algorithm !== "SHA-256" || typeof archive.checksum.value !== "string" ||
      !/^[a-f0-9]{64}$/.test(archive.checksum.value) ||
      !archive.document || typeof archive.document !== "object" ||
      !Array.isArray(archive.pages) || !Array.isArray(archive.snapshots) ||
      (Number(archive.version) >= 2 && !Array.isArray(archive.ocrPages)) ||
      (Number(archive.version) >= 3 && archive.learningGraph !== null &&
        (!archive.learningGraph || typeof archive.learningGraph !== "object")) ||
      (Number(archive.version) >= 4 && !Array.isArray(archive.learningActivities))) {
    throw new Error("صيغة النسخة الاحتياطية أو إصدارها أو بيانات سلامتها غير مدعومة.");
  }
  const payloadJson = JSON.stringify({
    format: archive.format, version: archive.version, createdAt: archive.createdAt,
    document: archive.document, pages: archive.pages, snapshots: archive.snapshots,
    ...(Number(archive.version) >= 2 ? { ocrPages: archive.ocrPages } : {}),
    ...(Number(archive.version) >= 3 ? { learningGraph: archive.learningGraph } : {}),
    ...(Number(archive.version) >= 4 ? { learningActivities: archive.learningActivities } : {}),
  });
  if (await sha256Hex(payloadJson) !== archive.checksum.value) {
    throw new Error("فشل التحقق من سلامة النسخة الاحتياطية (SHA-256). قد يكون الملف ناقصاً أو تم تغييره؛ لم يتم استيراد أي بيانات.");
  }
  const source = archive.document;
  const encoded = source.dataBase64;
  if (typeof encoded !== "string" || encoded.length > 134 * 1024 * 1024 ||
      encoded.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
    throw new Error("بيانات ملف PDF داخل النسخة الاحتياطية غير صالحة.");
  }
  let binary: string;
  try { binary = atob(encoded); }
  catch { throw new Error("تعذر فك ترميز ملف PDF داخل النسخة الاحتياطية."); }
  const data = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) data[index] = binary.charCodeAt(index);
  if (typeof source.id !== "string" || typeof source.name !== "string" ||
      typeof source.size !== "number" || typeof source.pageCount !== "number" ||
      typeof source.updatedAt !== "string" ||
      (source.linkedNotebookId !== undefined && typeof source.linkedNotebookId !== "string")) {
    throw new Error("بيانات تعريف الكتاب في النسخة الاحتياطية غير مكتملة أو من نوع غير صحيح.");
  }
  const document: StoredPdf = {
    id: source.id,
    name: source.name,
    size: source.size,
    pageCount: source.pageCount,
    updatedAt: source.updatedAt,
    ...(source.linkedNotebookId !== undefined ? { linkedNotebookId: source.linkedNotebookId } : {}),
    data: data.buffer,
  };
  if (!isValidPdfDocument(document) || data.length < 5 ||
      String.fromCharCode(...data.subarray(0, 5)) !== "%PDF-") {
    throw new Error("بيانات الكتاب أو ترويسة PDF غير سليمة؛ لم يتم استيراد النسخة.");
  }
  if (validatePdf) {
    try { await validatePdf(document); }
    catch (error) {
      throw new Error(error instanceof Error
        ? `تعذر التحقق من ملف PDF قبل الاستعادة: ${error.message}`
        : "تعذر التحقق من ملف PDF قبل الاستعادة؛ لم يتم حفظ النسخة.");
    }
  }
  const pages = archive.pages as PdfPageInk[];
  const snapshots = archive.snapshots as PdfPageSnapshot[];
  const ocrPages = Number(archive.version) >= 2 ? archive.ocrPages as PdfOcrPageRecord[] : [];
  const learningGraph = Number(archive.version) >= 3 && archive.learningGraph
    ? archive.learningGraph as StoredPdfLearningGraph : null;
  const learningActivities = Number(archive.version) >= 4
    ? archive.learningActivities as StoredPdfLearningActivity[] : [];
  if (learningGraph && !isValidStoredPdfLearningGraph(learningGraph, document.id, document.pageCount)) {
    throw new Error("خريطة المعرفة في النسخة الاحتياطية غير صالحة أو لا تخص هذا الكتاب؛ لم يتم استيرادها.");
  }
  if (learningActivities.length > 50000 ||
      learningActivities.some((activity) => !isValidStoredPdfLearningActivity(activity) ||
        activity.documentId !== document.id ||
        activity.evidence.some((source) => source.pageNumber > document.pageCount)) ||
      pages.length > 100000 || snapshots.length > 120000 || ocrPages.length > document.pageCount ||
      ocrPages.some((record) => !isValidPdfOcrPageRecord(record) || record.documentId !== document.id || record.sourceSize !== document.size || record.sourcePageCount !== document.pageCount) ||
      pages.some((page) => !isValidPdfPageRecord(page) ||
        !isDocumentPageId(page.id, document.id, document.pageCount)) ||
      snapshots.some((snapshot) => !isValidPdfPageSnapshot(snapshot) ||
        !isDocumentPageId(snapshot.pageId, document.id, document.pageCount) ||
        snapshot.record.id !== snapshot.pageId)) {
    throw new Error("تحتوي النسخة الاحتياطية على صفحات أو إصدارات غير صالحة أو خارج نطاق صفحات هذا الكتاب أو لا تخص هذا الكتاب.");
  }
  if (new Set(pages.map((page) => page.id)).size !== pages.length ||
      new Set(snapshots.map((snapshot) => snapshot.id)).size !== snapshots.length ||
      new Set(ocrPages.map((record) => record.id)).size !== ocrPages.length ||
      new Set(learningActivities.map((activity) => activity.id)).size !== learningActivities.length) {
    throw new Error("تحتوي النسخة الاحتياطية على معرّفات مكررة؛ لم يتم استيرادها.");
  }

  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_NAME, INK_STORE, PAGE_SNAPSHOT_STORE, OCR_PAGE_STORE, LEARNING_GRAPH_STORE, LEARNING_ACTIVITY_STORE], "readwrite");
    const documents = tx.objectStore(STORE_NAME);
    let abortReason: Error | null = null;
    const existingRequest = documents.get(document.id);
    existingRequest.onsuccess = () => {
      if (existingRequest.result !== undefined) {
        abortReason = new Error("يوجد كتاب بالمعرّف نفسه. لم نستبدل أي ملف أو ملاحظات موجودة.");
        tx.abort();
        return;
      }
      documents.add(document);
      const pageStore = tx.objectStore(INK_STORE);
      for (const page of pages) pageStore.add(page);
      const snapshotStore = tx.objectStore(PAGE_SNAPSHOT_STORE);
      for (const snapshot of snapshots) snapshotStore.add(snapshot);
      const ocrStore = tx.objectStore(OCR_PAGE_STORE);
      for (const record of ocrPages) ocrStore.add(record);
      if (learningGraph) tx.objectStore(LEARNING_GRAPH_STORE).add(learningGraph);
      const activityStore = tx.objectStore(LEARNING_ACTIVITY_STORE);
      for (const activity of learningActivities) activityStore.add(activity);
    };
    existingRequest.onerror = () => {
      abortReason = new Error("تعذرت قراءة المكتبة قبل الاستيراد؛ لم يتم تعديلها.");
      tx.abort();
    };
    tx.oncomplete = () => {
      db.close();
      resolve({
        id: document.id,
        name: document.name,
        size: document.size,
        pageCount: document.pageCount,
        updatedAt: document.updatedAt,
        ...(document.linkedNotebookId ? { linkedNotebookId: document.linkedNotebookId } : {}),
      });
    };
    tx.onerror = () => { db.close(); reject(storageError(tx.error, "تعذر استيراد النسخة الاحتياطية.")); };
    tx.onabort = () => {
      db.close();
      reject(abortReason ?? storageError(tx.error, "أُلغيت عملية الاستيراد؛ لم تُعتمد أي بيانات جزئية."));
    };
  });
}
