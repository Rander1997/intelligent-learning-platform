export type RegistryBookRole = "student" | "activity" | "workbook" | "reference";
export type RegistryReviewStatus = "pending" | "reviewed" | "approved";

export type RegistryLesson = {
  id: string;
  title: string;
  order: number;
  sourceStartPage?: number;
  sourceEndPage?: number;
  contentPath?: string;
  reviewStatus: RegistryReviewStatus;
};
export type RegistryUnit = { id: string; title: string; order: number; lessons: RegistryLesson[] };
export type RegistryStructureKind = "part" | "unit" | "chapter" | "topic" | "section" | "lesson" | "exercise" | "review";
export type RegistryStructureNode = {
  id: string;
  title: string;
  kind: RegistryStructureKind;
  order: number;
  parentId?: string;
  sourceStartPage?: number;
  sourceEndPage?: number;
  contentPath?: string;
  reviewStatus: RegistryReviewStatus;
};
export type RegistryBook = {
  id: string;
  order: number;
  title: string;
  role: RegistryBookRole;
  editionLabel: string;
  language: string;
  rightsStatus: "pending" | "approved" | "restricted";
  sourceDocumentId?: string;
  linkedBookId?: string;
  units: RegistryUnit[];
  /** Optional full publisher hierarchy; legacy unit/lesson records remain supported. */
  structureNodes?: RegistryStructureNode[];
};
export type RegistrySubject = { id: string; title: string; order: number; domain: string; capabilities: string[]; books: RegistryBook[] };
export type RegistryGrade = { id: string; title: string; order: number; subjects: RegistrySubject[] };
export type RegistrySystem = { id: string; order: number; countryCode: string; countryName: string; title: string; language: string; grades: RegistryGrade[] };
export type CurriculumRegistry = { schemaVersion: "rander-curriculum-registry/1"; updatedAt: string; systems: RegistrySystem[] };

export type RegistryIssue = {
  severity: "error" | "warning";
  code: string;
  path: string;
  message: string;
};

const STORAGE_KEY = "rander.curriculum-registry.v1";
const RECOVERY_KEY = "rander.curriculum-registry.recovery.v1";
const makeId = () => `cr-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;

export function createRegistryItem<T extends { id: string }>(fields: Omit<T, "id">): T {
  return { ...fields, id: makeId() } as T;
}

export function emptyCurriculumRegistry(): CurriculumRegistry {
  return { schemaVersion: "rander-curriculum-registry/1", updatedAt: new Date().toISOString(), systems: [] };
}

const MAX_COLLECTION_ITEMS = 5000;
const MAX_TOTAL_ITEMS = 50_000;
const MAX_SOURCE_PAGE = 1_000_000;
const MAX_REGISTRY_JSON_CHARS = 2_000_000;
function isText(value: unknown): value is string { return typeof value === "string" && value.trim().length > 0; }
function isBoundedText(value: unknown, maxLength: number): value is string {
  return isText(value) && value.length <= maxLength && value === value.trim();
}
function isOptionalPage(value: unknown): boolean { return value === undefined || (Number.isInteger(value) && Number(value) >= 1); }
function isPositiveInteger(value: unknown): boolean { return Number.isInteger(value) && Number(value) > 0; }
function isRecord(value: unknown): value is Record<string, unknown> { return Boolean(value && typeof value === "object" && !Array.isArray(value)); }

/**
 * Schema v1 was initially written by an editor that did not persist order
 * metadata on systems, grades, subjects, and books. Backfill only absent
 * values from the existing array position; never overwrite an explicit value.
 */
function normalizeMissingOrderFields(value: unknown): unknown {
  if (!isRecord(value) || !Array.isArray(value.systems)) return value;
  let visited = 0;
  const normalizeOrdered = (entries: unknown[]) => {
    const remaining = Math.max(0, MAX_TOTAL_ITEMS - visited);
    entries.slice(0, Math.min(MAX_COLLECTION_ITEMS, remaining)).forEach((entry, index) => {
      visited++;
      if (!isRecord(entry)) return;
      if (entry.order === undefined) entry.order = index + 1;
    });
  };
  normalizeOrdered(value.systems);
  for (const system of value.systems) {
    if (!isRecord(system) || !Array.isArray(system.grades)) continue;
    normalizeOrdered(system.grades);
    for (const grade of system.grades) {
      if (!isRecord(grade) || !Array.isArray(grade.subjects)) continue;
      normalizeOrdered(grade.subjects);
      for (const subject of grade.subjects) {
        if (!isRecord(subject) || !Array.isArray(subject.books)) continue;
        normalizeOrdered(subject.books);
        for (const book of subject.books) {
          if (!isRecord(book) || !Array.isArray(book.units)) continue;
          normalizeOrdered(book.units);
          for (const unit of book.units) {
            if (!isRecord(unit) || !Array.isArray(unit.lessons)) continue;
            normalizeOrdered(unit.lessons);
          }
          if (Array.isArray(book.structureNodes)) normalizeOrdered(book.structureNodes);
        }
      }
    }
  }
  return value;
}

function issue(issues: RegistryIssue[], code: string, path: string, message: string, severity: "error" | "warning" = "error") {
  issues.push({ severity, code, path, message });
}

/**
 * Returns actionable validation issues instead of silently discarding a whole
 * imported registry. IDs are globally unique because they are used as stable
 * references by lessons, imports, and future server records.
 */
export function inspectCurriculumRegistry(value: unknown): RegistryIssue[] {
  const issues: RegistryIssue[] = [];
  if (!isRecord(value)) return [{ severity: "error", code: "invalid-root", path: "$", message: "جذر فهرس المناهج يجب أن يكون كائناً." }];
  if (value.schemaVersion !== "rander-curriculum-registry/1") issue(issues, "schema-version", "$.schemaVersion", "إصدار مخطط فهرس المناهج غير مدعوم.");
  if (typeof value.updatedAt !== "string" || !Number.isFinite(Date.parse(value.updatedAt))) {
    issue(issues, "invalid-updated-at", "$.updatedAt", "تاريخ تحديث الفهرس غير صالح.");
  }
  if (!Array.isArray(value.systems)) {
    issue(issues, "invalid-systems", "$.systems", "قائمة الأنظمة التعليمية يجب أن تكون مصفوفة.");
    return issues;
  }

  const ids = new Set<string>();
  let visitedItems = 0;
  const registerId = (id: unknown, path: string) => {
    if (!isBoundedText(id, 200)) { issue(issues, "missing-id", path, "المعرّف مطلوب، ويجب ألا يتجاوز 200 حرفاً أو يحتوي مسافات طرفية."); return false; }
    if (ids.has(id)) { issue(issues, "duplicate-id", path, "المعرّف مستخدم مسبقاً في مكان آخر من الفهرس."); return false; }
    ids.add(id);
    return true;
  };
  const validateOrdered = (
    entries: unknown[],
    path: string,
    validate: (entry: Record<string, unknown>, itemPath: string) => void,
  ) => {
    if (entries.length > MAX_COLLECTION_ITEMS) {
      issue(issues, "collection-too-large", path, `عدد العناصر يتجاوز الحد الآمن (${MAX_COLLECTION_ITEMS}). قسّم الفهرس إلى مستويات أو ملفات أصغر.`);
    }
    const remainingBudget = Math.max(0, MAX_TOTAL_ITEMS - visitedItems);
    if (entries.length > remainingBudget) {
      issue(issues, "registry-too-large", path, `تجاوز الفهرس الحد الإجمالي الآمن البالغ ${MAX_TOTAL_ITEMS} عنصراً.`);
    }
    const orders = new Set<number>();
    entries.slice(0, Math.min(MAX_COLLECTION_ITEMS, remainingBudget)).forEach((entry, index) => {
      visitedItems++;
      const itemPath = `${path}[${index}]`;
      if (!isRecord(entry)) { issue(issues, "invalid-record", itemPath, "العنصر يجب أن يكون كائناً."); return; }
      registerId(entry.id, itemPath + ".id");
      if (!isBoundedText(entry.title, 300)) issue(issues, "missing-title", itemPath + ".title", "العنوان مطلوب ويجب ألا يتجاوز 300 حرف.");
      if (typeof entry.order !== "number" || !Number.isSafeInteger(entry.order) || !isPositiveInteger(entry.order)) issue(issues, "invalid-order", itemPath + ".order", "الترتيب يجب أن يكون عدداً صحيحاً آمناً وموجباً.");
      else if (orders.has(Number(entry.order))) issue(issues, "duplicate-order", itemPath + ".order", "رقم الترتيب مكرر ضمن المستوى نفسه.");
      else orders.add(Number(entry.order));
      validate(entry, itemPath);
    });
  };

  const systems = value.systems;
  const booksBySubject: Array<{ subjectPath: string; books: unknown[] }> = [];
  validateOrdered(systems, "$.systems", (system, systemPath) => {
    if (!/^[A-Z]{2}$/.test(String(system.countryCode ?? ""))) issue(issues, "invalid-country-code", systemPath + ".countryCode", "رمز الدولة يجب أن يتكون من حرفين لاتينيين كبيرين.");
    for (const field of ["countryName", "title", "language"]) {
      if (!isBoundedText(system[field], field === "language" ? 32 : 160)) issue(issues, "missing-system-metadata", systemPath + "." + field, "هذه البيانات مطلوبة ويجب أن تكون ضمن الحد المسموح.");
    }
    if (!Array.isArray(system.grades)) { issue(issues, "invalid-grades", systemPath + ".grades", "قائمة الصفوف يجب أن تكون مصفوفة."); return; }
    validateOrdered(system.grades, systemPath + ".grades", (grade, gradePath) => {
      if (!Array.isArray(grade.subjects)) { issue(issues, "invalid-subjects", gradePath + ".subjects", "قائمة المواد يجب أن تكون مصفوفة."); return; }
      validateOrdered(grade.subjects, gradePath + ".subjects", (subject, subjectPath) => {
        if (!isBoundedText(subject.domain, 100)) issue(issues, "missing-domain", subjectPath + ".domain", "مجال المادة مطلوب وألا يتجاوز 100 حرف.");
        if (!Array.isArray(subject.capabilities) || subject.capabilities.length > 100 ||
            !subject.capabilities.every((capability) => isBoundedText(capability, 80)) ||
            new Set(subject.capabilities).size !== subject.capabilities.length) {
          issue(issues, "invalid-capabilities", subjectPath + ".capabilities", "قدرات المادة يجب أن تكون نصوصاً فريدة غير فارغة.");
        }
        if (!Array.isArray(subject.books)) { issue(issues, "invalid-books", subjectPath + ".books", "قائمة الكتب يجب أن تكون مصفوفة."); return; }
        booksBySubject.push({ subjectPath, books: subject.books.slice(0, Math.min(MAX_COLLECTION_ITEMS, Math.max(0, MAX_TOTAL_ITEMS - visitedItems))) });
        validateOrdered(subject.books, subjectPath + ".books", (book, bookPath) => {
          if (!["student", "activity", "workbook", "reference"].includes(String(book.role))) issue(issues, "invalid-book-role", bookPath + ".role", "نوع الكتاب غير معروف.");
          if (!isBoundedText(book.editionLabel, 100)) issue(issues, "missing-edition", bookPath + ".editionLabel", "بيانات الطبعة مطلوبة ويجب ألا تتجاوز 100 حرف.");
          if (!isBoundedText(book.language, 32)) issue(issues, "missing-language", bookPath + ".language", "لغة الكتاب مطلوبة ويجب ألا تتجاوز 32 حرفاً.");
          if (!["pending", "approved", "restricted"].includes(String(book.rightsStatus))) {
            issue(issues, "invalid-rights-status", bookPath + ".rightsStatus", "حالة حقوق المصدر غير صالحة.");
          } else if (book.rightsStatus === "pending") {
            issue(issues, "rights-pending", bookPath + ".rightsStatus", "حقوق المصدر لم تعتمد؛ لا تنشر محتواه.", "warning");
          } else if (book.rightsStatus === "restricted") {
            issue(issues, "rights-restricted", bookPath + ".rightsStatus", "المصدر مقيّد ولا يجوز نشر محتواه.", "warning");
          }
          if (book.sourceDocumentId !== undefined && !isBoundedText(book.sourceDocumentId, 200)) issue(issues, "invalid-source-document", bookPath + ".sourceDocumentId", "معرّف ملف المصدر غير صالح أو طويل جداً.");
          if (!Array.isArray(book.units)) { issue(issues, "invalid-units", bookPath + ".units", "قائمة الوحدات يجب أن تكون مصفوفة."); return; }
          validateOrdered(book.units, bookPath + ".units", (unit, unitPath) => {
            if (!Array.isArray(unit.lessons)) { issue(issues, "invalid-lessons", unitPath + ".lessons", "قائمة الدروس يجب أن تكون مصفوفة."); return; }
            validateOrdered(unit.lessons, unitPath + ".lessons", (lesson, lessonPath) => {
              if (!["pending", "reviewed", "approved"].includes(String(lesson.reviewStatus))) issue(issues, "invalid-review-status", lessonPath + ".reviewStatus", "حالة مراجعة الدرس غير صالحة.");
              if (!isOptionalPage(lesson.sourceStartPage) || !isOptionalPage(lesson.sourceEndPage) ||
                  (lesson.sourceStartPage !== undefined && Number(lesson.sourceStartPage) > MAX_SOURCE_PAGE) ||
                  (lesson.sourceEndPage !== undefined && Number(lesson.sourceEndPage) > MAX_SOURCE_PAGE) ||
                  (lesson.sourceStartPage !== undefined && lesson.sourceEndPage !== undefined && Number(lesson.sourceEndPage) < Number(lesson.sourceStartPage))) {
                issue(issues, "invalid-source-range", lessonPath, "نطاق صفحات المصدر غير صالح.");
              }
              if (lesson.reviewStatus === "approved" && (lesson.sourceStartPage === undefined || lesson.sourceEndPage === undefined)) {
                issue(issues, "approved-without-source", lessonPath, "اعتماد الدرس يتطلب توثيق نطاق صفحات المصدر.", "warning");
              }
            });
          });
          if (book.structureNodes !== undefined) {
            if (!Array.isArray(book.structureNodes)) {
              issue(issues, "invalid-structure-nodes", bookPath + ".structureNodes", "البنية التفصيلية للكتاب يجب أن تكون قائمة.");
            } else {
              const structureById = new Map<string, Record<string, unknown>>();
              const structureRanks: Record<string, number> = { part: 1, unit: 2, chapter: 3, topic: 4, section: 5, lesson: 6, exercise: 7, review: 7 };
              if (book.structureNodes.length > MAX_COLLECTION_ITEMS) {
                issue(issues, "collection-too-large", bookPath + ".structureNodes", "عدد عناصر بنية الكتاب يتجاوز الحد الآمن.");
              }
              const structureBudget = Math.max(0, MAX_TOTAL_ITEMS - visitedItems);
              if (book.structureNodes.length > structureBudget) {
                issue(issues, "registry-too-large", bookPath + ".structureNodes", "تجاوزت بنية الكتاب الحد الإجمالي الآمن للفهرس.");
              }
              const structureEntries = book.structureNodes.slice(0, Math.min(MAX_COLLECTION_ITEMS, structureBudget));
              const siblingOrders = new Map<string, Set<number>>();
              structureEntries.forEach((candidate, nodeIndex) => {
                visitedItems++;
                const nodePath = bookPath + ".structureNodes[" + nodeIndex + "]";
                if (!isRecord(candidate)) {
                  issue(issues, "invalid-record", nodePath, "عنصر بنية الكتاب يجب أن يكون كائناً.");
                  return;
                }
                const validId = registerId(candidate.id, nodePath + ".id");
                if (!isBoundedText(candidate.title, 300)) issue(issues, "missing-title", nodePath + ".title", "عنوان عنصر البنية مطلوب.");
                if (!Number.isSafeInteger(candidate.order) || !isPositiveInteger(candidate.order)) {
                  issue(issues, "invalid-order", nodePath + ".order", "ترتيب عنصر البنية يجب أن يكون عدداً صحيحاً موجباً.");
                } else {
                  const parentKey = typeof candidate.parentId === "string" ? candidate.parentId : "$root";
                  const orders = siblingOrders.get(parentKey) ?? new Set<number>();
                  if (orders.has(Number(candidate.order))) issue(issues, "duplicate-order", nodePath + ".order", "ترتيب العناصر مكرر بين الإخوة في المستوى نفسه.");
                  orders.add(Number(candidate.order));
                  siblingOrders.set(parentKey, orders);
                }
                if (!["part", "unit", "chapter", "topic", "section", "lesson", "exercise", "review"].includes(String(candidate.kind))) {
                  issue(issues, "invalid-structure-kind", nodePath + ".kind", "نوع عنصر بنية الكتاب غير معروف.");
                }
                if (!["pending", "reviewed", "approved"].includes(String(candidate.reviewStatus))) {
                  issue(issues, "invalid-review-status", nodePath + ".reviewStatus", "حالة مراجعة عنصر البنية غير صالحة.");
                }
                if (candidate.contentPath !== undefined &&
                    (!isBoundedText(candidate.contentPath, 500) ||
                     !candidate.contentPath.startsWith("curricula/books/") ||
                     candidate.contentPath.includes("..") || candidate.contentPath.includes("\\") ||
                     !candidate.contentPath.endsWith(".json"))) {
                  issue(issues, "invalid-content-path", nodePath + ".contentPath", "مسار محتوى الدرس المنشور غير آمن أو غير صالح.");
                }
                if (!isOptionalPage(candidate.sourceStartPage) || !isOptionalPage(candidate.sourceEndPage) ||
                    (candidate.sourceStartPage !== undefined && Number(candidate.sourceStartPage) > MAX_SOURCE_PAGE) ||
                    (candidate.sourceEndPage !== undefined && Number(candidate.sourceEndPage) > MAX_SOURCE_PAGE) ||
                    (candidate.sourceStartPage !== undefined && candidate.sourceEndPage !== undefined && Number(candidate.sourceEndPage) < Number(candidate.sourceStartPage))) {
                  issue(issues, "invalid-source-range", nodePath, "نطاق صفحات عنصر البنية غير صالح.");
                }
                if (candidate.reviewStatus === "approved" && candidate.kind === "lesson" &&
                    (candidate.sourceStartPage === undefined || candidate.sourceEndPage === undefined)) {
                  issue(issues, "approved-without-source", nodePath, "اعتماد الدرس يتطلب توثيق نطاق صفحات المصدر.", "warning");
                }
                if (isText(candidate.id)) structureById.set(candidate.id, candidate);
              });
              for (const [nodeIndex, candidate] of structureEntries.entries()) {
                if (!isRecord(candidate) || candidate.parentId === undefined) continue;
                const nodePath = bookPath + ".structureNodes[" + nodeIndex + "]";
                const parent = structureById.get(String(candidate.parentId));
                if (!parent) {
                  issue(issues, "missing-structure-parent", nodePath + ".parentId", "العنصر مرتبط بأب غير موجود داخل بنية الكتاب.");
                } else if ((structureRanks[String(parent.kind)] ?? 99) >= (structureRanks[String(candidate.kind)] ?? -1)) {
                  issue(issues, "invalid-structure-parent-rank", nodePath + ".parentId", "يجب أن يكون الأب أعلى مستوى بنيوياً من العنصر التابع.");
                }
              }
              for (const [nodeIndex, candidate] of structureEntries.entries()) {
                if (!isRecord(candidate) || candidate.parentId === undefined) continue;
                let parentId: unknown = candidate.parentId;
                const visited = new Set<string>([String(candidate.id)]);
                while (typeof parentId === "string" && structureById.has(parentId)) {
                  if (visited.has(parentId)) {
                    issue(issues, "structure-parent-cycle", bookPath + ".structureNodes[" + nodeIndex + "].parentId", "توجد حلقة في التسلسل الهرمي لبنية الكتاب.");
                    break;
                  }
                  visited.add(parentId);
                  parentId = structureById.get(parentId)?.parentId;
                }
              }
            }
          }
        });
      });
    });
  });

  for (const { subjectPath, books } of booksBySubject) {
    const validBooks = books.filter(isRecord);
    const byId = new Map(validBooks.filter((book) => isText(book.id)).map((book) => [String(book.id), book]));
    books.forEach((candidate, index) => {
      if (!isRecord(candidate)) return;
      const book = candidate;
      if (book.linkedBookId === undefined) return;
      const linkPath = `${subjectPath}.books[${index}].linkedBookId`;
      if (!isBoundedText(book.linkedBookId, 200) || book.linkedBookId === book.id) {
        issue(issues, "invalid-book-link", linkPath, "رابط الكتاب المقابل غير صالح.");
        return;
      }
      const linked = byId.get(String(book.linkedBookId));
      if (!linked) { issue(issues, "missing-linked-book", linkPath, "الكتاب المرتبط غير موجود ضمن المادة نفسها."); return; }
      if (linked.linkedBookId !== undefined && linked.linkedBookId !== book.id) {
        issue(issues, "asymmetric-book-link", linkPath, "رابط الكتاب المقابل لا يشير إلى هذا الكتاب.", "warning");
      }
      if (linked.role === book.role) issue(issues, "same-role-book-link", linkPath, "الكتابان المرتبطان يحملان النوع نفسه.", "warning");
    });
  }
  return issues;
}

export function validateCurriculumRegistry(value: unknown): value is CurriculumRegistry {
  return inspectCurriculumRegistry(value).every((item) => item.severity !== "error");
}

export function loadCurriculumRegistry(): CurriculumRegistry {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyCurriculumRegistry();
    if (raw.length > MAX_REGISTRY_JSON_CHARS) {
      try { if (!window.localStorage.getItem(RECOVERY_KEY)) window.localStorage.setItem(RECOVERY_KEY, raw); } catch { /* Keep the original registry untouched when recovery storage is full. */ }
      return emptyCurriculumRegistry();
    }
    let parsed: unknown;
    try { parsed = normalizeMissingOrderFields(JSON.parse(raw)); }
    catch {
      try { if (!window.localStorage.getItem(RECOVERY_KEY)) window.localStorage.setItem(RECOVERY_KEY, raw); } catch { /* Preserve the original key; storage may be full. */ }
      return emptyCurriculumRegistry();
    }
    if (validateCurriculumRegistry(parsed)) return parsed;
    // Preserve invalid user data for manual recovery instead of silently replacing it.
    try { if (!window.localStorage.getItem(RECOVERY_KEY)) window.localStorage.setItem(RECOVERY_KEY, raw); } catch { /* Preserve the original key; storage may be full. */ }
    return emptyCurriculumRegistry();
  } catch {
    return emptyCurriculumRegistry();
  }
}

/** Returns the untouched recovery payload so an admin can export and inspect it. */
export function getCurriculumRegistryRecovery(): string | null {
  try { return window.localStorage.getItem(RECOVERY_KEY); } catch { return null; }
}

/** Clear the recovery copy only after an administrator has exported or reviewed it. */
export function clearCurriculumRegistryRecovery(): void {
  window.localStorage.removeItem(RECOVERY_KEY);
}

export function saveCurriculumRegistry(registry: CurriculumRegistry): void {
  if (!validateCurriculumRegistry(registry)) throw new Error("بيانات فهرس المناهج غير مكتملة أو غير صالحة.");
  const next = { ...registry, updatedAt: new Date().toISOString() };
  const serialized = JSON.stringify(next);
  if (serialized.length > MAX_REGISTRY_JSON_CHARS) {
    throw new Error("حجم فهرس المناهج أكبر من الحد الآمن للحفظ المحلي. قسّم الفهرس إلى مناهج أو ملفات أصغر.");
  }
  window.localStorage.setItem(STORAGE_KEY, serialized);
}

export function parseCurriculumRegistryImport(raw: string): CurriculumRegistry {
  if (raw.length > MAX_REGISTRY_JSON_CHARS) {
    throw new Error("ملف فهرس المناهج أكبر من الحد الآمن للاستيراد. قسّم الملف إلى أجزاء أصغر.");
  }
  const parsed: unknown = normalizeMissingOrderFields(JSON.parse(raw));
  if (!validateCurriculumRegistry(parsed)) {
    const errors = inspectCurriculumRegistry(parsed).filter((item) => item.severity === "error");
    throw new Error("ملف JSON لا يجتاز التحقق: " + errors.slice(0, 3).map((item) => item.message).join(" "));
  }
  return { ...parsed, updatedAt: new Date().toISOString() };
}

/** A source may be used in published lessons only after its rights status is approved. */
export function canUseRegistryBookForPublishing(book: Pick<RegistryBook, "rightsStatus">): boolean {
  return book.rightsStatus === "approved";
}

export function countRegistryItems(registry: CurriculumRegistry) {
  let grades = 0, subjects = 0, books = 0, units = 0, lessons = 0;
  for (const system of registry.systems) for (const grade of system.grades) {
    grades++;
    for (const subject of grade.subjects) {
      subjects++;
      for (const book of subject.books) {
        books++;
        for (const unit of book.units) { units++; lessons += unit.lessons.length; }
      }
    }
  }
  return { systems: registry.systems.length, grades, subjects, books, units, lessons };
}
