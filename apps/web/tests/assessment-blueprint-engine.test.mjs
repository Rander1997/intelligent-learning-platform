import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const engine = await loadTypeScriptModule(new URL("../src/lib/assessment-blueprint-engine.ts", import.meta.url));
const scope = { subjectId: "science", curriculumId: "iraq", textbookEditionId: "edition-2026", gradeId: "grade-7", lessonId: "lesson-1" };

function item(id, overrides = {}) {
  return {
    schemaVersion: "rander-question/1.0", id, version: 1, lifecycle: "approved",
    ...scope, interaction: "short-text", stem: "سؤال " + id,
    scoring: { mode: "accepted-text", acceptedAnswers: ["إجابة " + id] },
    skillIds: ["skill-a"], learningObjectiveIds: ["objective-a"],
    difficulty: "developing", cognitiveDemand: "understand",
    sourceRefs: ["book-page-1"], tags: [], ...overrides,
  };
}
function blueprint(overrides = {}) {
  return {
    schemaVersion: "rander-assessment-blueprint/1.0", id: "exam-1", scope, itemCount: 3,
    skillCoverage: [{ key: "skill-a", minimumItems: 2 }, { key: "skill-b", minimumItems: 1 }],
    objectiveCoverage: [{ key: "objective-a", minimumItems: 2 }],
    cognitiveDemandMinimums: { understand: 1, apply: 1 },
    difficultyMinimums: { developing: 1, proficient: 1 },
    interactionMinimums: { "short-text": 1, choice: 1 },
    ...overrides,
  };
}

test("validates a multi-dimensional assessment blueprint", () => {
  assert.deepEqual(engine.inspectAssessmentBlueprint(blueprint()), []);
});

test("rejects duplicate skill targets and coverage totals above item count", () => {
  const duplicate = blueprint({ skillCoverage: [{ key: "skill-a", minimumItems: 1 }, { key: "skill-a", minimumItems: 1 }] });
  assert.ok(engine.inspectAssessmentBlueprint(duplicate).some((issue) => issue.code === "duplicate-coverage-key"));
  const excess = blueprint({ skillCoverage: [{ key: "a", minimumItems: 2 }, { key: "b", minimumItems: 2 }] });
  assert.ok(engine.inspectAssessmentBlueprint(excess).some((issue) => issue.code === "coverage-exceeds-item-count"));
});

test("selects approved items within exact curriculum and lesson scope", () => {
  const pool = [
    item("a", { skillIds: ["skill-a"], sourceRefs: ["p1"] }),
    item("b", { skillIds: ["skill-a"], sourceRefs: ["p2"] }),
    item("c", { skillIds: ["skill-b"], sourceRefs: ["p3"], cognitiveDemand: "apply", difficulty: "proficient", interaction: "choice", choices: [{ id: "x", text: "نعم" }, { id: "y", text: "لا" }], scoring: { mode: "exact-choice", correctChoiceId: "x" } }),
    item("foreign", { lessonId: "lesson-2" }),
    item("draft", { lifecycle: "draft" }),
  ];
  const plan = engine.buildAssessmentFromBlueprint(blueprint(), pool);
  assert.equal(plan.selectedCount, 3);
  assert.equal(plan.status, "complete");
  assert.equal(plan.exclusions.outOfScope, 1);
  assert.equal(plan.exclusions.notApproved, 1);
  assert.equal(plan.publishable, false);
});

test("prioritizes unmet skill coverage before softer format and difficulty targets", () => {
  const pool = [
    item("generic", { skillIds: ["other"], sourceRefs: ["p1"] }),
    item("skill-b", { skillIds: ["skill-b"], sourceRefs: ["p2"], cognitiveDemand: "apply", difficulty: "proficient", interaction: "choice", choices: [{ id: "a", text: "A" }, { id: "b", text: "B" }], scoring: { mode: "exact-choice", correctChoiceId: "a" } }),
    item("skill-a", { skillIds: ["skill-a"], sourceRefs: ["p3"] }),
  ];
  const plan = engine.buildAssessmentFromBlueprint(blueprint({ itemCount: 2, skillCoverage: [{ key: "skill-a", minimumItems: 1 }, { key: "skill-b", minimumItems: 1 }], objectiveCoverage: [], cognitiveDemandMinimums: {}, difficultyMinimums: {}, interactionMinimums: {} }), pool);
  assert.deepEqual(plan.selectedItems.map((entry) => entry.id).sort(), ["skill-a", "skill-b"]);
});

test("returns explicit partial coverage gaps when the bank cannot satisfy the blueprint", () => {
  const plan = engine.buildAssessmentFromBlueprint(blueprint(), [item("only-a")]);
  assert.equal(plan.status, "partial");
  assert.ok(plan.skillGaps.some((gap) => gap.key === "skill-b" && gap.missing === 1));
});

test("deduplicates question IDs and fingerprints", () => {
  const same = item("first");
  const duplicateId = item("first", { stem: "سؤال آخر" });
  const duplicateFingerprint = item("different-id", { stem: "سؤال first", scoring: { mode: "accepted-text", acceptedAnswers: ["إجابة first"] } });
  const plan = engine.buildAssessmentFromBlueprint(blueprint({ itemCount: 3, skillCoverage: [{ key: "skill-a", minimumItems: 1 }], objectiveCoverage: [], cognitiveDemandMinimums: {}, difficultyMinimums: {}, interactionMinimums: {} }), [same, duplicateId, duplicateFingerprint]);
  assert.equal(plan.exclusions.duplicateId, 1);
  assert.equal(plan.exclusions.duplicateFingerprint, 1);
  assert.equal(plan.selectedCount, 1);
});

test("respects the maximum number of questions sourced from one page", () => {
  const pool = [item("a"), item("b", { sourceRefs: ["book-page-1"] }), item("c", { sourceRefs: ["book-page-2"] })];
  const plan = engine.buildAssessmentFromBlueprint(blueprint({ itemCount: 3, skillCoverage: [{ key: "skill-a", minimumItems: 1 }], objectiveCoverage: [], cognitiveDemandMinimums: {}, difficultyMinimums: {}, interactionMinimums: {}, maxItemsPerSourceRef: 1 }), pool);
  assert.equal(plan.selectedCount, 2);
  assert.equal(plan.exclusions.sourceLimit, 1);
});

test("does not admit malformed question-bank records", () => {
  const plan = engine.buildAssessmentFromBlueprint(blueprint(), [{ id: "bad" }]);
  assert.equal(plan.exclusions.invalid, 1);
  assert.equal(plan.selectedCount, 0);
});

test("supports all declared subjects through open scope identifiers", () => {
  const customScope = { ...scope, subjectId: "marine-biology", curriculumId: "future-curriculum" };
  const customItem = item("custom", { ...customScope });
  const plan = engine.buildAssessmentFromBlueprint(blueprint({ itemCount: 1, scope: customScope, skillCoverage: [{ key: "skill-a", minimumItems: 1 }], objectiveCoverage: [], cognitiveDemandMinimums: {}, difficultyMinimums: {}, interactionMinimums: {} }), [customItem]);
  assert.equal(plan.selectedCount, 1);
  assert.equal(plan.status, "complete");
});

test("does not claim completion when item count is met but cognitive coverage is not", () => {
  const plan = engine.buildAssessmentFromBlueprint(blueprint({
    itemCount: 2, skillCoverage: [{ key: "skill-a", minimumItems: 1 }],
    objectiveCoverage: [], cognitiveDemandMinimums: { analyze: 1 }, difficultyMinimums: {}, interactionMinimums: {},
  }), [item("a"), item("b", { sourceRefs: ["p2"] })]);
  assert.equal(plan.status, "partial");
  assert.equal(plan.cognitiveDemandGaps[0].missing, 1);
});

test("supports exact lesson-scoped bank selection and preserves the original items", () => {
  const original = item("source-item", { stem: "السؤال الأصلي", sourceRefs: ["book#14"] });
  const plan = engine.buildAssessmentFromBlueprint(blueprint({ itemCount: 1, skillCoverage: [{ key: "skill-a", minimumItems: 1 }], objectiveCoverage: [], cognitiveDemandMinimums: {}, difficultyMinimums: {}, interactionMinimums: {} }), [original]);
  assert.equal(plan.selectedItems[0], original);
  assert.equal(plan.selectedItems[0].stem, "السؤال الأصلي");
});


test("counts a question's repeated source reference only once against the source reuse cap", () => {
  const oneItem = item("same-page", { sourceRefs: ["book-page-1", "book-page-1"] });
  const plan = engine.buildAssessmentFromBlueprint(blueprint({
    itemCount: 1, skillCoverage: [{ key: "skill-a", minimumItems: 1 }],
    objectiveCoverage: [], cognitiveDemandMinimums: {}, difficultyMinimums: {}, interactionMinimums: {},
    maxItemsPerSourceRef: 1,
  }), [oneItem]);
  assert.equal(plan.selectedCount, 1);
  assert.equal(plan.exclusions.sourceLimit, 0);
});


test("prefers distinct source pages and reports a diversity shortfall", () => {
  const pool = [
    item("page-a1", { sourceRefs: ["book-page-1"] }),
    item("page-a2", { sourceRefs: ["book-page-1"] }),
    item("page-b", { sourceRefs: ["book-page-2"] }),
  ];
  const plan = engine.buildAssessmentFromBlueprint(blueprint({
    itemCount: 3, skillCoverage: [{ key: "skill-a", minimumItems: 1 }],
    objectiveCoverage: [], cognitiveDemandMinimums: {}, difficultyMinimums: {}, interactionMinimums: {},
    minimumDistinctSourceRefs: 2,
  }), pool);
  assert.equal(plan.sourceDiversity.actual, 2);
  assert.equal(plan.sourceDiversity.missing, 0);
  assert.equal(plan.status, "complete");
  assert.ok(plan.selectedItems.some((entry) => entry.id === "page-b"));
});

test("does not mark an assessment complete when source diversity cannot be met", () => {
  const plan = engine.buildAssessmentFromBlueprint(blueprint({
    itemCount: 2, skillCoverage: [{ key: "skill-a", minimumItems: 1 }],
    objectiveCoverage: [], cognitiveDemandMinimums: {}, difficultyMinimums: {}, interactionMinimums: {},
    minimumDistinctSourceRefs: 2,
  }), [item("a", { sourceRefs: ["same-page"] }), item("b", { sourceRefs: ["same-page"] })]);
  assert.equal(plan.selectedCount, 2);
  assert.equal(plan.sourceDiversity.actual, 1);
  assert.equal(plan.sourceDiversity.missing, 1);
  assert.equal(plan.status, "partial");
});

test("rejects impossible minimum distinct source counts", () => {
  const issues = engine.inspectAssessmentBlueprint(blueprint({ minimumDistinctSourceRefs: 4 }));
  assert.ok(issues.some((issue) => issue.code === "invalid-source-diversity"));
});
