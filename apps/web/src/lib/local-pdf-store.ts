export type LocalPdfDocument = { id: string; name: string; size: number; pageCount: number; updatedAt: string; linkedNotebookId?: string };
type StoredPdf = LocalPdfDocument & { data: ArrayBuffer };
const DB_NAME = "rander-local-pdfs";
const STORE_NAME = "documents";
export function isValidPdfDocument(document: unknown): document is StoredPdf {
  if (!document || typeof document !== "object") return false;
  const candidate = document as Partial<StoredPdf>;
  return typeof candidate.id === "string" && candidate.id.length > 0 && candidate.id.length <= 200 &&
    typeof candidate.name === "string" && candidate.name.length > 0 && candidate.name.length <= 512 &&
    typeof candidate.size === "number" && Number.isSafeInteger(candidate.size) && candidate.size > 0 && candidate.size <= 100 * 1024 * 1024 &&
    candidate.data instanceof ArrayBuffer && candidate.data.byteLength === candidate.size &&
    typeof candidate.pageCount === "number" && Number.isInteger(candidate.pageCount) && candidate.pageCount > 0 && candidate.pageCount <= 100000 &&
    typeof candidate.updatedAt === "string" && Number.isFinite(Date.parse(candidate.updatedAt)) &&
    (candidate.linkedNotebookId === undefined || (typeof candidate.linkedNotebookId === "string" && candidate.linkedNotebookId.length <= 200));
}

function storageError(error: unknown, fallback: string): Error {
  const name = error && typeof error === "object" && "name" in error ? String(error.name) : "";
  if (name === "QuotaExceededError") return new Error("مساحة تخزين المتصفح غير كافية لحفظ هذا الملف أو التعديل. حرّر مساحة أو صدّر ملفاتك المهمة ثم أعد المحاولة.");
  return error instanceof Error ? error : new Error(fallback);
}
function openPdfDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: "id" });
      if (!db.objectStoreNames.contains(INK_STORE)) db.createObjectStore(INK_STORE, { keyPath: "id" });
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
export async function listLocalPdfs(): Promise<LocalPdfDocument[]> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => {
      const documents = request.result as StoredPdf[];
      if (documents.some((document) => !isValidPdfDocument(document))) {
        reject(new Error("تحتوي مكتبة PDF على سجل ملف تالف؛ لم يتم عرضه كملف سليم أو تجاهله بصمت."));
        return;
      }
      resolve(documents.map(({ id, name, size, pageCount, updatedAt, linkedNotebookId }) => ({ id, name, size, pageCount, updatedAt, linkedNotebookId })));
    };
    request.onerror = () => reject(request.error ?? new Error("تعذرت قراءة مكتبة ملفات PDF."));
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => { db.close(); reject(transaction.error); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("أُلغيت قراءة مكتبة ملفات PDF.")); };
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
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(storageError(transaction.error, "تعذر حفظ ملف PDF.")); };
    transaction.onabort = () => {
      db.close();
      reject(abortReason ?? storageError(transaction.error, "تم إلغاء حفظ ملف PDF؛ لم تُعتمد التغييرات."));
    };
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
      if (linkedNotebookId) store.put({ ...document, linkedNotebookId, updatedAt: new Date().toISOString() });
      else { const next = { ...document, updatedAt: new Date().toISOString() }; delete next.linkedNotebookId; store.put(next); }
    };
    transaction.oncomplete = () => { db.close(); resolve(); };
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
    request.onsuccess = () => {
      const result = (request.result as StoredPdf | undefined) ?? null;
      if (result && !isValidPdfDocument(result)) { reject(new Error("بيانات ملف PDF المحفوظ غير مكتملة أو تالفة. لم يتم تعديل الملف.")); return; }
      resolve(result);
    };
    request.onerror = () => reject(request.error ?? new Error("تعذرت قراءة ملف PDF."));
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("حدث خطأ أثناء قراءة ملف PDF.")); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("أُلغيت قراءة ملف PDF.")); };
  });
}
export async function deleteLocalPdf(id: string): Promise<void> {
  const db = await openPdfDatabase();
  return new Promise((resolve, reject) => {
    // Remove the document and its page ink in one transaction so a deleted
    // source cannot leave orphaned annotations or partially deleted pages.
    const transaction = db.transaction([STORE_NAME, INK_STORE], "readwrite");
    transaction.objectStore(STORE_NAME).delete(id);
    const cursorRequest = transaction.objectStore(INK_STORE).openCursor();
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      if (typeof cursor.key === "string" && cursor.key.startsWith(id + ":")) cursor.delete();
      cursor.continue();
    };
    transaction.oncomplete = () => { db.close(); resolve(); };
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
const INK_STORE = "page-ink";
function openInkDatabase(): Promise<IDBDatabase> { return openPdfDatabase(); }
export async function readPdfPageInk(id: string): Promise<PdfInkStroke[]> {
  const db = await openInkDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(INK_STORE, "readonly");
    const request = transaction.objectStore(INK_STORE).get(id);
    request.onsuccess = () => {
      const record = request.result as PdfPageInk | undefined;
      if (!record) { resolve([]); return; }
      if (!isValidPdfPageRecord(record)) { reject(new Error("بيانات الحبر أو التعليقات المحفوظة لهذه الصفحة غير مكتملة. احتفظ بالملف الأصلي قبل أي محاولة إصلاح.")); return; }
      resolve(record.strokes);
    };
    request.onerror = () => reject(request.error ?? new Error("تعذرت قراءة حبر الصفحة."));
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("حدث خطأ أثناء قراءة حبر الصفحة.")); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("أُلغيت قراءة حبر الصفحة.")); };
  });
}
export async function savePdfPageInk(id: string, strokes: PdfInkStroke[]): Promise<void> {
  if (!id || id.length > 300 || !Array.isArray(strokes) || strokes.length > 100000 || !strokes.every(isValidPdfInkStroke)) throw new Error("بيانات الكتابة على الصفحة غير صالحة؛ لم تُحفظ التعديلات.");
  const db = await openInkDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(INK_STORE, "readwrite");
    const store = transaction.objectStore(INK_STORE);
    const request = store.get(id);
    let abortReason: Error | null = null;
    request.onsuccess = () => {
      const existing = (request.result as PdfPageInk | undefined) ?? { id, strokes: [] };
      // Never let a normal save silently replace a damaged record and erase
      // annotations that the caller did not load or understand.
      if (!isValidPdfPageRecord(existing)) {
        abortReason = new Error("سجل الصفحة المحفوظ تالف؛ أُلغيت الكتابة لحماية الحبر والتعليقات الأصلية.");
        transaction.abort();
        return;
      }
      store.put({ ...existing, strokes });
    };
    transaction.oncomplete = () => { db.close(); resolve(); };
    transaction.onerror = () => { db.close(); reject(storageError(transaction.error, "تعذر حفظ حبر الصفحة.")); };
    transaction.onabort = () => {
      db.close();
      reject(abortReason ?? storageError(transaction.error, "أُلغيت معاملة حفظ حبر الصفحة؛ لم تُعتمد التغييرات."));
    };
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
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error("تعذر حذف بيانات صفحات الملف.")); };
    transaction.onabort = () => { db.close(); reject(transaction.error ?? new Error("أُلغيت عملية حذف بيانات الصفحات.")); };
  });
}

export async function readPdfPageAnnotations(id: string): Promise<PdfPageAnnotation[]> {
  const db = await openInkDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(INK_STORE, "readonly");
    const request = tx.objectStore(INK_STORE).get(id);
    request.onsuccess = () => {
      const record = request.result as PdfPageInk | undefined;
      if (!record) { resolve([]); return; }
      if (!isValidPdfPageRecord(record)) { reject(new Error("بيانات الحبر أو التعليقات المحفوظة لهذه الصفحة غير مكتملة. لم يتم تجاهلها أو استبدالها.")); return; }
      resolve(record.annotations ?? []);
    };
    request.onerror = () => reject(request.error ?? new Error("تعذرت قراءة تعليقات الصفحة."));
    tx.oncomplete = () => db.close();
    tx.onerror = () => { db.close(); reject(tx.error ?? new Error("حدث خطأ أثناء قراءة تعليقات الصفحة.")); };
    tx.onabort = () => { db.close(); reject(tx.error ?? new Error("أُلغيت قراءة تعليقات الصفحة.")); };
  });
}
export async function savePdfPageAnnotations(id: string, annotations: PdfPageAnnotation[]): Promise<void> {
  if (!id || id.length > 300 || !Array.isArray(annotations) || annotations.length > 10000 || !annotations.every(isValidPdfAnnotation)) throw new Error("بيانات التعليقات أو الأشكال غير صالحة؛ لم تُحفظ التعديلات.");
  const ids = new Set(annotations.map((item) => item.id));
  if (ids.size !== annotations.length) throw new Error("توجد معرّفات مكررة للتعليقات؛ لم تُحفظ التعديلات.");
  const db = await openInkDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(INK_STORE, "readwrite");
    const store = tx.objectStore(INK_STORE);
    const request = store.get(id);
    let abortReason: Error | null = null;
    request.onsuccess = () => {
      const existing = (request.result as PdfPageInk | undefined) ?? { id, strokes: [] };
      // Preserve the original record on corruption; annotation writes must not
      // turn unreadable ink into an apparently healthy, partially empty page.
      if (!isValidPdfPageRecord(existing)) {
        abortReason = new Error("سجل الصفحة المحفوظ تالف؛ أُلغيت الكتابة لحماية الحبر والتعليقات الأصلية.");
        tx.abort();
        return;
      }
      store.put({ ...existing, annotations });
    };
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(storageError(tx.error, "تعذر حفظ تعليقات الصفحة.")); };
    tx.onabort = () => {
      db.close();
      reject(abortReason ?? storageError(tx.error, "أُلغيت معاملة حفظ تعليقات الصفحة؛ لم تُعتمد التغييرات."));
    };
  });
}
