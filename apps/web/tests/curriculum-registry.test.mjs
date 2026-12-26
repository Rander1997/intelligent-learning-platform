import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const registryApi = await loadTypeScriptModule(new URL("../src/lib/curriculum-registry.ts", import.meta.url));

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
