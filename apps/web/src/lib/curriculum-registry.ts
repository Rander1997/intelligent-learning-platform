export type RegistryBookRole = "student" | "activity" | "workbook" | "reference";
export type RegistryReviewStatus = "pending" | "reviewed" | "approved";

export type RegistryLesson = {
  id: string;
  title: string;
  order: number;
  sourceStartPage?: number;
  sourceEndPage?: number;
  reviewStatus: RegistryReviewStatus;
};
export type RegistryUnit = { id: string; title: string; order: number; lessons: RegistryLesson[] };
export type RegistryBook = {
  id: string;
  title: string;
  role: RegistryBookRole;
  editionLabel: string;
  language: string;
  rightsStatus: "pending" | "approved" | "restricted";
  sourceDocumentId?: string;
  units: RegistryUnit[];
};
export type RegistrySubject = { id: string; title: string; domain: string; capabilities: string[]; books: RegistryBook[] };
export type RegistryGrade = { id: string; title: string; subjects: RegistrySubject[] };
export type RegistrySystem = { id: string; countryCode: string; countryName: string; title: string; language: string; grades: RegistryGrade[] };
export type CurriculumRegistry = { schemaVersion: "rander-curriculum-registry/1"; updatedAt: string; systems: RegistrySystem[] };

const STORAGE_KEY = "rander.curriculum-registry.v1";
const makeId = () => `cr-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;

export function createRegistryItem<T extends { id: string }>(fields: Omit<T, "id">): T {
  return { id: makeId(), ...fields } as T;
}

export function emptyCurriculumRegistry(): CurriculumRegistry {
  return { schemaVersion: "rander-curriculum-registry/1", updatedAt: new Date().toISOString(), systems: [] };
}

function isText(value: unknown): value is string { return typeof value === "string" && value.trim().length > 0; }
function isOptionalPage(value: unknown): boolean { return value === undefined || (Number.isInteger(value) && Number(value) >= 1); }

export function validateCurriculumRegistry(value: unknown): value is CurriculumRegistry {
  if (!value || typeof value !== "object") return false;
  const registry = value as Partial<CurriculumRegistry>;
  if (registry.schemaVersion !== "rander-curriculum-registry/1" || !Array.isArray(registry.systems)) return false;
  const ids = new Set<string>();
  const unique = (id: unknown) => { if (!isText(id) || ids.has(id)) return false; ids.add(id); return true; };
  return registry.systems.every((system) =>
    !!system && unique(system.id) && isText(system.countryCode) && isText(system.countryName) && isText(system.title) && isText(system.language) && Array.isArray(system.grades) &&
    system.grades.every((grade) =>
      !!grade && unique(grade.id) && isText(grade.title) && Array.isArray(grade.subjects) &&
      grade.subjects.every((subject) =>
        !!subject && unique(subject.id) && isText(subject.title) && typeof subject.domain === "string" && Array.isArray(subject.capabilities) && subject.capabilities.every(isText) && Array.isArray(subject.books) &&
        subject.books.every((book) =>
          !!book && unique(book.id) && isText(book.title) && ["student", "activity", "workbook", "reference"].includes(book.role) && typeof book.editionLabel === "string" && typeof book.language === "string" && ["pending", "approved", "restricted"].includes(book.rightsStatus) && (book.sourceDocumentId === undefined || typeof book.sourceDocumentId === "string") && Array.isArray(book.units) &&
          book.units.every((unit) =>
            !!unit && unique(unit.id) && isText(unit.title) && Number.isInteger(unit.order) && Array.isArray(unit.lessons) &&
            unit.lessons.every((lesson) => !!lesson && unique(lesson.id) && isText(lesson.title) && Number.isInteger(lesson.order) && ["pending", "reviewed", "approved"].includes(lesson.reviewStatus) && isOptionalPage(lesson.sourceStartPage) && isOptionalPage(lesson.sourceEndPage) && (lesson.sourceStartPage === undefined || lesson.sourceEndPage === undefined || lesson.sourceEndPage >= lesson.sourceStartPage))
          )
        )
      )
    )
  );
}

export function loadCurriculumRegistry(): CurriculumRegistry {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyCurriculumRegistry();
    const parsed: unknown = JSON.parse(raw);
    return validateCurriculumRegistry(parsed) ? parsed : emptyCurriculumRegistry();
  } catch {
    return emptyCurriculumRegistry();
  }
}

export function saveCurriculumRegistry(registry: CurriculumRegistry): void {
  if (!validateCurriculumRegistry(registry)) throw new Error("بيانات فهرس المناهج غير مكتملة أو غير صالحة.");
  const next = { ...registry, updatedAt: new Date().toISOString() };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

export function parseCurriculumRegistryImport(raw: string): CurriculumRegistry {
  const parsed: unknown = JSON.parse(raw);
  if (!validateCurriculumRegistry(parsed)) throw new Error("ملف JSON لا يطابق مخطط فهرس المناهج في راندَر.");
  return { ...parsed, updatedAt: new Date().toISOString() };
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
