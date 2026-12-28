import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const registryApi = await loadTypeScriptModule(new URL("../src/lib/curriculum-registry.ts", import.meta.url));
const curriculumApi = await loadTypeScriptModule(new URL("../src/lib/curriculum.ts", import.meta.url));

function validRegistry() {
  return {
    schemaVersion: "rander-curriculum-registry/1",
    updatedAt: "2026-12-26T00:00:00.000Z",
    systems: [{
      id: "system-iraq", order: 1, countryCode: "IQ", countryName: "Iraq", title: "National curriculum", language: "ar",
      grades: [{
        id: "grade-1", title: "Grade 1", order: 1,
        subjects: [{
          id: "subject-science", title: "Science", order: 1, domain: "science", capabilities: ["experiments"],
          books: [{
            id: "book-student", title: "Student Book", order: 1, role: "student", editionLabel: "2026",
            language: "en", rightsStatus: "approved",
            units: [{
              id: "unit-1", title: "Unit 1", order: 1,
              lessons: [{ id: "lesson-1", title: "Lesson 1", order: 1, sourceStartPage: 2, sourceEndPage: 4, reviewStatus: "approved" }],
            }],
          }],
        }],
      }],
    }],
  };
}

test("accepts a valid subject-neutral curriculum hierarchy", () => {
  const registry = validRegistry();
  assert.equal(registryApi.validateCurriculumRegistry(registry), true);
  assert.deepEqual(registryApi.countRegistryItems(registry), {
    systems: 1, grades: 1, subjects: 1, books: 1, units: 1, lessons: 1,
  });
});

test("reports globally duplicated IDs with a stable issue code", () => {
  const registry = validRegistry();
  registry.systems[0].grades[0].subjects[0].books[0].units[0].id = "grade-1";
  const issues = registryApi.inspectCurriculumRegistry(registry);
  assert.ok(issues.some((item) => item.code === "duplicate-id"));
});

test("rejects lessons whose source page range is reversed", () => {
  const registry = validRegistry();
  registry.systems[0].grades[0].subjects[0].books[0].units[0].lessons[0].sourceStartPage = 8;
  const issues = registryApi.inspectCurriculumRegistry(registry);
  assert.ok(issues.some((item) => item.code === "invalid-source-range"));
  assert.equal(registryApi.validateCurriculumRegistry(registry), false);
});

test("blocks publishing unless textbook rights are approved", () => {
  assert.equal(registryApi.canUseRegistryBookForPublishing({ rightsStatus: "approved" }), true);
  assert.equal(registryApi.canUseRegistryBookForPublishing({ rightsStatus: "pending" }), false);
  assert.equal(registryApi.canUseRegistryBookForPublishing({ rightsStatus: "restricted" }), false);
});

test("flags a linked companion book that does not exist", () => {
  const registry = validRegistry();
  registry.systems[0].grades[0].subjects[0].books[0].linkedBookId = "missing-book";
  assert.ok(registryApi.inspectCurriculumRegistry(registry).some((item) => item.code === "missing-linked-book"));
});


test("rejects oversized curriculum collections without traversing unbounded entries", () => {
  const registry = validRegistry();
  registry.systems = Array.from({ length: 5001 }, (_, index) => ({
    id: `system-${index}`, title: `System ${index}`, order: index + 1,
    countryCode: "IQ", countryName: "Iraq", language: "ar", grades: [],
  }));
  const issues = registryApi.inspectCurriculumRegistry(registry);
  assert.ok(issues.some((item) => item.code === "collection-too-large" && item.path === "$.systems"));
  assert.equal(registryApi.validateCurriculumRegistry(registry), false);
});

test("rejects unbounded identifiers, titles, and capability metadata", () => {
  const registry = validRegistry();
  const subject = registry.systems[0].grades[0].subjects[0];
  subject.capabilities = Array.from({ length: 101 }, (_, index) => `capability-${index}`);
  subject.books[0].title = "x".repeat(301);
  subject.books[0].id = "x".repeat(201);
  const issues = registryApi.inspectCurriculumRegistry(registry);
  assert.ok(issues.some((item) => item.code === "missing-id"));
  assert.ok(issues.some((item) => item.code === "missing-title"));
  assert.ok(issues.some((item) => item.code === "invalid-capabilities"));
});

test("rejects source page references outside the supported safe range", () => {
  const registry = validRegistry();
  registry.systems[0].grades[0].subjects[0].books[0].units[0].lessons[0].sourceEndPage = 1_000_001;
  assert.ok(registryApi.inspectCurriculumRegistry(registry).some((item) => item.code === "invalid-source-range"));
  assert.equal(registryApi.validateCurriculumRegistry(registry), false);
});

test("rejects unsafe numeric order values instead of accepting imprecise integers", () => {
  const registry = validRegistry();
  registry.systems[0].grades[0].order = Number.MAX_SAFE_INTEGER + 1;
  assert.ok(registryApi.inspectCurriculumRegistry(registry).some((item) => item.code === "invalid-order"));
});


test("caps total hierarchy traversal even when every individual collection is within its limit", () => {
  const registry = validRegistry();
  registry.systems = Array.from({ length: 11 }, (_, systemIndex) => ({
    id: `system-${systemIndex}`, title: `System ${systemIndex}`, order: systemIndex + 1,
    countryCode: "IQ", countryName: "Iraq", language: "ar",
    grades: Array.from({ length: 5000 }, (_, gradeIndex) => ({
      id: `grade-${systemIndex}-${gradeIndex}`, title: `Grade ${gradeIndex}`,
      order: gradeIndex + 1, subjects: [],
    })),
  }));
  const issues = registryApi.inspectCurriculumRegistry(registry);
  assert.ok(issues.some((item) => item.code === "registry-too-large"));
  assert.equal(registryApi.validateCurriculumRegistry(registry), false);
});


test("rejects oversized curriculum imports before JSON parsing", () => {
  assert.throws(
    () => registryApi.parseCurriculumRegistryImport(" ".repeat(2_000_001)),
    /أكبر من الحد الآمن للاستيراد/,
  );
});

test("preserves an oversized local registry in recovery storage without parsing it", () => {
  const previousWindow = globalThis.window;
  const values = new Map([
    ["rander.curriculum-registry.v1", "x".repeat(2_000_001)],
  ]);
  globalThis.window = {
    localStorage: {
      getItem(key) { return values.get(key) ?? null; },
      setItem(key, value) { values.set(key, value); },
      removeItem(key) { values.delete(key); },
    },
  };
  try {
    const loaded = registryApi.loadCurriculumRegistry();
    assert.deepEqual(loaded.systems, []);
    assert.equal(registryApi.getCurriculumRegistryRecovery(), "x".repeat(2_000_001));
    assert.equal(values.get("rander.curriculum-registry.v1").length, 2_000_001);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});

test("refuses to save a valid but oversized registry to browser storage", () => {
  const previousWindow = globalThis.window;
  let writes = 0;
  globalThis.window = {
    localStorage: {
      setItem() { writes++; },
    },
  };
  const registry = validRegistry();
  registry.systems = Array.from({ length: 5000 }, (_, index) => ({
    id: `system-${index}`, title: "S".repeat(160), order: index + 1,
    countryCode: "IQ", countryName: "C".repeat(160), language: "ar", grades: [],
  }));
  try {
    assert.throws(() => registryApi.saveCurriculumRegistry(registry), /أكبر من الحد الآمن للحفظ المحلي/);
    assert.equal(writes, 0);
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
});


test("migrates legacy hierarchy records that predate required order fields", () => {
  const legacy = validRegistry();
  const system = legacy.systems[0];
  const grade = system.grades[0];
  const subject = grade.subjects[0];
  const book = subject.books[0];
  delete system.order;
  delete grade.order;
  delete subject.order;
  delete book.order;
  const migrated = registryApi.parseCurriculumRegistryImport(JSON.stringify(legacy));
  assert.equal(migrated.systems[0].order, 1);
  assert.equal(migrated.systems[0].grades[0].order, 1);
  assert.equal(migrated.systems[0].grades[0].subjects[0].order, 1);
  assert.equal(migrated.systems[0].grades[0].subjects[0].books[0].order, 1);
  assert.equal(registryApi.validateCurriculumRegistry(migrated), true);
});

test("does not silently repair explicitly invalid hierarchy order values", () => {
  const legacy = validRegistry();
  delete legacy.systems[0].grades[0].subjects[0].books[0].order;
  legacy.systems[0].grades[0].subjects[0].order = 0;
  assert.throws(
    () => registryApi.parseCurriculumRegistryImport(JSON.stringify(legacy)),
    /لا يجتاز التحقق/,
  );
});


test("publishes only rights-approved books and reviewed lessons with source page ranges", () => {
  const registry = validRegistry();
  const book = registry.systems[0].grades[0].subjects[0].books[0];
  book.units[0].lessons.push({
    id: "lesson-pending", title: "Unreviewed lesson", order: 2,
    sourceStartPage: 5, sourceEndPage: 6, reviewStatus: "pending",
  });
  book.units[0].lessons.push({
    id: "lesson-no-source", title: "Lesson without page trace", order: 3,
    reviewStatus: "approved",
  });
  const catalog = curriculumApi.toPublishedCurriculumCatalog(registry);
  assert.equal(catalog.length, 1);
  assert.equal(catalog[0].grades[0].subjects[0].books.length, 1);
  assert.deepEqual(
    catalog[0].grades[0].subjects[0].books[0].units[0].lessons.map((lesson) => lesson.id),
    ["lesson-1"],
  );

  book.rightsStatus = "pending";
  assert.deepEqual(curriculumApi.toPublishedCurriculumCatalog(registry), []);
});

test("accepts and validates publisher-specific nested part/chapter/topic/lesson structures", () => {
  const registry = validRegistry();
  const book = registry.systems[0].grades[0].subjects[0].books[0];
  book.structureNodes = [
    { id: "part-1", title: "Part 1", kind: "part", order: 1, reviewStatus: "approved" },
    { id: "chapter-1", title: "Chapter 1", kind: "chapter", order: 1, parentId: "part-1", reviewStatus: "approved" },
    { id: "topic-1", title: "Cell structure", kind: "topic", order: 1, parentId: "chapter-1", reviewStatus: "approved" },
    { id: "lesson-1-structure", title: "Cell parts", kind: "lesson", order: 1, parentId: "topic-1", sourceStartPage: 3, sourceEndPage: 5, reviewStatus: "approved" },
  ];
  assert.equal(registryApi.validateCurriculumRegistry(registry), true);
});
test("rejects structural nodes whose parent is missing or at the same/lower hierarchy level", () => {
  const registry = validRegistry();
  const book = registry.systems[0].grades[0].subjects[0].books[0];
  book.structureNodes = [
    { id: "topic-1", title: "Topic", kind: "topic", order: 1, parentId: "missing", reviewStatus: "pending" },
    { id: "lesson-1", title: "Lesson", kind: "lesson", order: 2, parentId: "topic-1", reviewStatus: "pending" },
    { id: "chapter-1", title: "Chapter", kind: "chapter", order: 3, parentId: "lesson-1", reviewStatus: "pending" },
  ];
  const codes = registryApi.inspectCurriculumRegistry(registry).map((item) => item.code);
  assert.ok(codes.includes("missing-structure-parent"));
  assert.ok(codes.includes("invalid-structure-parent-rank"));
});
test("preserves legacy unit-only registry imports", () => {
  const registry = validRegistry();
  assert.equal(registryApi.validateCurriculumRegistry(registry), true);
  assert.equal(registry.systems[0].grades[0].subjects[0].books[0].structureNodes, undefined);
});

test("published catalogue uses actual chapter/topic hierarchy and hides unapproved nodes", () => {
  const registry = validRegistry();
  const book = registry.systems[0].grades[0].subjects[0].books[0];
  book.structureNodes = [
    { id: "part-1", title: "Part 1", kind: "part", order: 1, reviewStatus: "approved" },
    { id: "chapter-1", title: "Chapter 1", kind: "chapter", order: 1, parentId: "part-1", reviewStatus: "approved" },
    { id: "topic-1", title: "Cell structure", kind: "topic", order: 1, parentId: "chapter-1", reviewStatus: "approved" },
    { id: "lesson-published", title: "Cell parts", kind: "lesson", order: 1, parentId: "topic-1", sourceStartPage: 3, sourceEndPage: 5, reviewStatus: "approved" },
    { id: "lesson-pending", title: "Unreviewed topic", kind: "lesson", order: 2, parentId: "topic-1", sourceStartPage: 6, sourceEndPage: 7, reviewStatus: "pending" },
  ];
  const catalogue = curriculumApi.toPublishedCurriculumCatalog(registry);
  const sections = catalogue[0].grades[0].subjects[0].books[0].units;
  const topic = sections.find((item) => item.id === "topic-1");
  assert.deepEqual(topic.path, ["Part 1", "Chapter 1", "Cell structure"]);
  assert.deepEqual(topic.lessons.map((item) => item.id), ["lesson-published"]);
});
test("a present but unapproved structural hierarchy never falls back to stale legacy unit lessons", () => {
  const registry = validRegistry();
  const book = registry.systems[0].grades[0].subjects[0].books[0];
  book.structureNodes = [
    { id: "chapter-1", title: "Chapter 1", kind: "chapter", order: 1, reviewStatus: "pending" },
    { id: "lesson-1-structure", title: "Pending lesson", kind: "lesson", order: 1, parentId: "chapter-1", sourceStartPage: 2, sourceEndPage: 4, reviewStatus: "pending" },
  ];
  const catalogue = curriculumApi.toPublishedCurriculumCatalog(registry);
  assert.equal(catalogue.length, 0);
});

test("supports exercise and review nodes in the extracted publisher hierarchy", () => {
  const registry = validRegistry();
  const book = registry.systems[0].grades[0].subjects[0].books[0];
  book.structureNodes = [
    { id: "chapter-2", title: "Chapter 2", kind: "chapter", order: 1, reviewStatus: "approved" },
    { id: "lesson-2", title: "Lesson 2", kind: "lesson", order: 1, parentId: "chapter-2", reviewStatus: "approved", sourceStartPage: 4, sourceEndPage: 5 },
    { id: "exercise-2", title: "Practice", kind: "exercise", order: 2, parentId: "lesson-2", reviewStatus: "approved", sourceStartPage: 6, sourceEndPage: 6 },
    { id: "review-2", title: "Review", kind: "review", order: 3, parentId: "chapter-2", reviewStatus: "pending" },
  ];
  assert.equal(registryApi.validateCurriculumRegistry(registry), true);
});

test("projects root-level approved lessons without inventing a publisher chapter or unit", () => {
  const registry = validRegistry();
  const book = registry.systems[0].grades[0].subjects[0].books[0];
  book.structureNodes = [
    { id: "root-lesson", title: "Introduction", kind: "lesson", order: 1, sourceStartPage: 1, sourceEndPage: 2, reviewStatus: "approved" },
  ];
  const catalogue = curriculumApi.toPublishedCurriculumCatalog(registry);
  const section = catalogue[0].grades[0].subjects[0].books[0].units[0];
  assert.equal(section.title, "دروس الكتاب");
  assert.deepEqual(section.lessons.map((lesson) => lesson.id), ["root-lesson"]);
});

test("checks sibling order uniqueness without rejecting repeated order numbers in different parent levels", () => {
  const registry = validRegistry();
  const book = registry.systems[0].grades[0].subjects[0].books[0];
  book.structureNodes = [
    { id: "part-1", title: "Part 1", kind: "part", order: 1, reviewStatus: "approved" },
    { id: "chapter-1", title: "Chapter 1", kind: "chapter", order: 1, parentId: "part-1", reviewStatus: "approved" },
    { id: "topic-1", title: "Topic 1", kind: "topic", order: 1, parentId: "chapter-1", reviewStatus: "approved" },
    { id: "lesson-1-nested", title: "Lesson 1", kind: "lesson", order: 1, parentId: "topic-1", reviewStatus: "approved", sourceStartPage: 2, sourceEndPage: 3 },
  ];
  assert.equal(registryApi.validateCurriculumRegistry(registry), true);
  book.structureNodes.push({ id: "topic-2", title: "Topic 2", kind: "topic", order: 1, parentId: "chapter-1", reviewStatus: "pending" });
  assert.ok(registryApi.inspectCurriculumRegistry(registry).some((item) => item.code === "duplicate-order"));
});
