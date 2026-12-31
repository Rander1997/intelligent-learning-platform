export type BookRole = "student" | "activity" | "workbook" | "reference";

export type CurriculumLesson = {
  id: string;
  title: string;
  order: number;
  contentPath?: string;
};

export type CurriculumUnit = {
  id: string;
  title: string;
  order: number;
  kind?: "part" | "unit" | "chapter" | "topic" | "section";
  path?: string[];
  lessons: CurriculumLesson[];
};

export type TextbookRecord = {
  id: string;
  title: string;
  role: BookRole;
  linkedBookId?: string;
  editionLabel: string;
  language: string;
  rightsStatus: "pending" | "approved" | "restricted";
  units: CurriculumUnit[];
};

export type CurriculumSubject = {
  id: string;
  title: string;
  /** Open identifier: new subjects can be registered without changing this schema. */
  domain?: string;
  /** Capabilities select one or more learning engines; never a closed subject enum. */
  capabilities?: string[];
  books: TextbookRecord[];
};

export type CurriculumGrade = {
  id: string;
  title: string;
  subjects: CurriculumSubject[];
};

export type EducationSystem = {
  id: string;
  countryCode: string;
  countryName: string;
  title: string;
  language: string;
  grades: CurriculumGrade[];
};

/**
 * Clearly marked UI seed data only.
 * Replace unit/lesson placeholders with verified textbook metadata during ingestion.
 * No textbook lesson content or official edition is asserted here.
 */
export const curriculumCatalog: EducationSystem[] = [
  {
    id: "iraq-national-demo",
    countryCode: "IQ",
    countryName: "Iraq",
    title: "Iraqi Curriculum — Sample Data",
    language: "Arabic",
    grades: [
      {
        id: "iraq-grade-9-demo",
        title: "Grade 9 — Sample Interface",
        subjects: [
          {
            id: "english-demo",
            title: "English",
            books: [
              {
                id: "english-student-demo",
                title: "Student Book",
                role: "student",
                linkedBookId: "english-activity-demo",
                editionLabel: "Unverified edition — awaiting official source",
                language: "English",
                rightsStatus: "pending",
                units: [{ id: "english-unit-1-demo", title: "Unit 1 — awaiting textbook ingestion", order: 1, lessons: [{ id: "english-lesson-1-demo", title: "Lesson 1 — awaiting textbook ingestion", order: 1 }] }],
              },
              {
                id: "english-activity-demo",
                title: "Activity Book",
                role: "activity",
                linkedBookId: "english-student-demo",
                editionLabel: "Unverified edition — awaiting official source",
                language: "English",
                rightsStatus: "pending",
                units: [{ id: "english-activity-unit-1-demo", title: "Unit 1 — awaiting Student Book matching", order: 1, lessons: [{ id: "english-activity-lesson-1-demo", title: "Lesson 1 exercises — awaiting textbook ingestion", order: 1 }] }],
              },
            ],
          },
          {
            id: "math-demo",
            title: "Mathematics",
            books: [
              {
                id: "math-student-demo",
                title: "Mathematics Textbook",
                role: "student",
                linkedBookId: "math-activity-demo",
                editionLabel: "Unverified edition — awaiting official source",
                language: "Arabic",
                rightsStatus: "pending",
                units: [{ id: "math-unit-1-demo", title: "Chapter 1 — awaiting textbook ingestion", order: 1, lessons: [{ id: "math-lesson-1-demo", title: "Lesson 1 — awaiting textbook ingestion", order: 1 }] }],
              },
              {
                id: "math-activity-demo",
                title: "Mathematics Activity Book",
                role: "activity",
                linkedBookId: "math-student-demo",
                editionLabel: "Unverified edition — awaiting official source",
                language: "Arabic",
                rightsStatus: "pending",
                units: [{ id: "math-activity-unit-1-demo", title: "Chapter 1 activities", order: 1, lessons: [{ id: "math-activity-lesson-1-demo", title: "Lesson 1 exercises", order: 1 }] }],
              },
            ],
          },
          ...["Arabic", "Biology", "Physics", "Chemistry", "History", "Geography"].map((title) => ({
            id: `subject-${title.toLowerCase()}-placeholder`,
            title,
            domain: title.toLowerCase(),
            capabilities: [],
            books: [],
          })),
        ],
      },
    ],
  },
];

export function getLinkedBook(book: TextbookRecord, subjects: CurriculumSubject[]): TextbookRecord | undefined {
  if (!book.linkedBookId) return undefined;
  return subjects.flatMap((subject) => subject.books).find((candidate) => candidate.id === book.linkedBookId);
}

/**
 * Build the learner-facing catalogue from the managed registry.
 * Only rights-approved books and lessons with approved review + source pages
 * are exposed. Pending editorial content remains visible to administrators only.
 */
export function toPublishedCurriculumCatalog(registry: import("./curriculum-registry").CurriculumRegistry): EducationSystem[] {
  return registry.systems.map((system) => ({
    id: system.id,
    countryCode: system.countryCode,
    countryName: system.countryName,
    title: system.title,
    language: system.language,
    grades: system.grades.map((grade) => ({
      id: grade.id,
      title: grade.title,
      subjects: grade.subjects.map((subject) => ({
        id: subject.id,
        title: subject.title,
        domain: subject.domain,
        capabilities: subject.capabilities,
        books: subject.books
          .filter((book) => book.rightsStatus === "approved")
          .map((book) => ({
            id: book.id,
            title: book.title,
            role: book.role,
            linkedBookId: book.linkedBookId,
            editionLabel: book.editionLabel,
            language: book.language,
            rightsStatus: book.rightsStatus,
            units: (() => {
              const approvedLessons = (items: Array<{ id: string; title: string; order: number; parentId?: string; kind: string; reviewStatus: string; sourceStartPage?: number; sourceEndPage?: number; contentPath?: string }>) => {
                const byId = new Map<string, (typeof items)[number]>(items.map((item) => [item.id, item] as const));
                const descendants = (parentId: string) => items.filter((item) => {
                  if (item.kind !== "lesson" || item.reviewStatus !== "approved" ||
                      item.sourceStartPage === undefined || item.sourceEndPage === undefined) return false;
                  let current = item.parentId;
                  const seen = new Set<string>();
                  while (current && !seen.has(current)) {
                    if (current === parentId) return true;
                    seen.add(current);
                    current = byId.get(current)?.parentId;
                  }
                  return false;
                }).map(({ id, title, order, contentPath }) => ({ id, title, order, contentPath }));
                return items.filter((item) => item.kind !== "lesson" && ["part", "unit", "chapter", "topic", "section"].includes(item.kind))
                  .map((item) => {
                    const path: string[] = [];
                    let current: string | undefined = item.id;
                    const seen = new Set<string>();
                    while (current && !seen.has(current)) {
                      seen.add(current);
                      const ancestor = byId.get(current);
                      if (!ancestor) break;
                      path.unshift(ancestor.title);
                      current = ancestor.parentId;
                    }
                    return { id: item.id, title: item.title, order: item.order,
                      kind: item.kind as "part" | "unit" | "chapter" | "topic" | "section",
                      path, lessons: descendants(item.id) };
                  }).filter((section) => section.lessons.length > 0)
                  .sort((a, b) => a.order - b.order || a.path.join(" / ").localeCompare(b.path.join(" / ")));
              };
              const sections = book.structureNodes?.length
                ? approvedLessons(book.structureNodes)
                : [];
              if (book.structureNodes?.length) {
                const rootLessons = book.structureNodes.filter((node) => node.kind === "lesson" &&
                  !node.parentId && node.reviewStatus === "approved" &&
                  node.sourceStartPage !== undefined && node.sourceEndPage !== undefined)
                  .map(({ id, title, order, contentPath }) => ({ id, title, order, contentPath }));
                if (rootLessons.length) sections.push({
                  id: book.id + ":root-lessons", title: "دروس الكتاب", order: 0,
                  kind: "section" as const, path: ["دروس الكتاب"], lessons: rootLessons,
                });
                return sections;
              }
              return book.units.map((unit) => ({
                id: unit.id, title: unit.title, order: unit.order, kind: "unit" as const,
                path: [unit.title],
                lessons: unit.lessons
                  .filter((lesson) => lesson.reviewStatus === "approved" &&
                    lesson.sourceStartPage !== undefined && lesson.sourceEndPage !== undefined)
                  .map(({ id, title, order, contentPath }) => ({ id, title, order, contentPath })),
              })).filter((unit) => unit.lessons.length > 0);
            })(),
          }))
          .filter((book) => book.units.length > 0),
      })).filter((subject) => subject.books.length > 0),
    })).filter((grade) => grade.subjects.length > 0),
  })).filter((system) => system.grades.length > 0);
}
