import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const snapshots = await loadTypeScriptModule(new URL("../src/lib/assessment-attempt-snapshot.ts", import.meta.url));
const context = { subjectId: "english", curriculumId: "iraq-2026", textbookEditionId: "edition-a", gradeId: "grade-6" };

function question(overrides = {}) {
  return {
    schemaVersion: "rander-question/1.0", id: "q-1", version: 3, lifecycle: "approved",
    ...context, lessonId: "unit-1-lesson-1", interaction: "choice",
    stem: "Choose the correct verb.",
    choices: [{ id: "a", text: "go" }, { id: "b", text: "goes" }],
    scoring: { mode: "exact-choice", correctChoiceId: "b" },
    skillIds: ["verb-agreement"], learningObjectiveIds: ["objective-a"],
    difficulty: "developing", cognitiveDemand: "apply",
    sourceRefs: ["student-book:page:12"], tags: ["grammar"],
    ...overrides,
  };
}
const selected = [{ question: question(), objectiveId: "objective-a" }];
const input = {
  attemptId: "attempt-1", blueprintId: "blueprint-1", seed: "seed-1",
  createdAt: "2026-12-26T12:00:00.000Z", context, requestedCount: 1, objectiveTargets: { "objective-a": 1 }, selected,
};

test("creates a self-contained immutable snapshot with stable identity and order", () => {
  const result = snapshots.createAssessmentAttemptSnapshot(input);
  assert.equal(result.ok, true);
  assert.deepEqual(snapshots.inspectAssessmentAttemptSnapshot(result.snapshot), []);
  assert.equal(result.snapshot.items[0].questionVersion, 3);
  assert.equal(result.snapshot.items[0].order, 1);
});

test("pinned question retrieval remains unchanged after the source bank question is revised", () => {
  const result = snapshots.createAssessmentAttemptSnapshot(input);
  const revised = question({ version: 4, stem: "Revised wording", lifecycle: "approved" });
  assert.notEqual(revised.stem, result.snapshot.items[0].question.stem);
  assert.equal(snapshots.getPinnedAssessmentQuestion(result.snapshot, "q-1").stem, "Choose the correct verb.");
});

test("snapshot detects changed question content and changed scoring key", () => {
  const result = snapshots.createAssessmentAttemptSnapshot(input);
  const tampered = structuredClone(result.snapshot);
  tampered.items[0].question.stem = "Changed after attempt start";
  assert.ok(snapshots.inspectAssessmentAttemptSnapshot(tampered)
    .some((issue) => issue.code === "question-content-mismatch"));
  const changedKey = structuredClone(result.snapshot);
  changedKey.items[0].question.scoring.correctChoiceId = "a";
  assert.ok(snapshots.inspectAssessmentAttemptSnapshot(changedKey)
    .some((issue) => issue.code === "question-content-mismatch"));
});

test("snapshot detects reordered, duplicated or identity-mismatched items", () => {
  const result = snapshots.createAssessmentAttemptSnapshot({
    ...input, requestedCount: 2, objectiveTargets: { "objective-a": 2 },
    selected: [selected[0], { question: question({ id: "q-2" }), objectiveId: "objective-a" }],
  });
  assert.equal(result.ok, true);
  const reordered = structuredClone(result.snapshot);
  reordered.items[0].order = 2;
  assert.ok(snapshots.inspectAssessmentAttemptSnapshot(reordered)
    .some((issue) => issue.code === "order-mismatch"));
  const duplicate = structuredClone(result.snapshot);
  duplicate.items[1].questionId = "q-1";
  assert.ok(snapshots.inspectAssessmentAttemptSnapshot(duplicate)
    .some((issue) => issue.code === "duplicate-question"));
});

test("builder refuses incomplete plans, duplicate questions, unapproved items and wrong curriculum", () => {
  assert.equal(snapshots.createAssessmentAttemptSnapshot({ ...input, requestedCount: 2 }).ok, false);
  assert.equal(snapshots.createAssessmentAttemptSnapshot({
    ...input, selected: [selected[0], selected[0]], requestedCount: 2,
  }).ok, false);
  assert.equal(snapshots.createAssessmentAttemptSnapshot({
    ...input, selected: [{ question: question({ lifecycle: "draft" }), objectiveId: "objective-a" }],
  }).ok, false);
  assert.equal(snapshots.createAssessmentAttemptSnapshot({
    ...input, selected: [{ question: question({ textbookEditionId: "edition-b" }), objectiveId: "objective-a" }],
  }).ok, false);
});

test("snapshot integrity digest detects metadata tampering and invalid timestamps fail closed", () => {
  const result = snapshots.createAssessmentAttemptSnapshot(input);
  const changed = structuredClone(result.snapshot);
  changed.seed = "different-seed";
  assert.ok(snapshots.inspectAssessmentAttemptSnapshot(changed)
    .some((issue) => issue.code === "snapshot-digest-mismatch"));
  assert.equal(snapshots.createAssessmentAttemptSnapshot({ ...input, createdAt: "yesterday" }).ok, false);
  const invalidDate = structuredClone(result.snapshot);
  invalidDate.createdAt = "2026-99-99T99:99:99.000Z";
  assert.ok(snapshots.inspectAssessmentAttemptSnapshot(invalidDate)
    .some((issue) => issue.code === "invalid-timestamp"));
});

test("pinned question helper refuses an invalid snapshot instead of returning mutable content", () => {
  const result = snapshots.createAssessmentAttemptSnapshot(input);
  const changed = structuredClone(result.snapshot);
  changed.items[0].question.choices[0].text = "tampered";
  assert.equal(snapshots.getPinnedAssessmentQuestion(changed, "q-1"), null);
  assert.equal(snapshots.getPinnedAssessmentQuestion(result.snapshot, "missing"), null);
});

test("builder rejects objective assignments not mapped by the pinned question", () => {
  const result = snapshots.createAssessmentAttemptSnapshot({
    ...input, selected: [{ question: question(), objectiveId: "unmapped-objective" }],
  });
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.code === "objective-mismatch"));
});

test("snapshot builder safely rejects malformed context and impossible UTC dates", () => {
  assert.equal(snapshots.createAssessmentAttemptSnapshot({ ...input, context: null }).ok, false);
  assert.equal(snapshots.createAssessmentAttemptSnapshot({
    ...input, createdAt: "2026-99-99T99:99:99.000Z",
  }).ok, false);
});

test("snapshot validator enforces objective mapping even after snapshot creation", () => {
  const result = snapshots.createAssessmentAttemptSnapshot(input);
  const changed = structuredClone(result.snapshot);
  changed.items[0].objectiveId = "not-mapped";
  assert.ok(snapshots.inspectAssessmentAttemptSnapshot(changed)
    .some((issue) => issue.code === "objective-mismatch"));
});

test("snapshot requires exact objective quotas and optional difficulty quotas", () => {
  assert.equal(snapshots.createAssessmentAttemptSnapshot({
    ...input, objectiveTargets: { "objective-a": 0, "objective-b": 1 },
  }).ok, false);
  assert.equal(snapshots.createAssessmentAttemptSnapshot({
    ...input, difficultyTargets: { advanced: 1 },
  }).ok, false);
  const result = snapshots.createAssessmentAttemptSnapshot({
    ...input, difficultyTargets: { developing: 1 },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(snapshots.inspectAssessmentAttemptSnapshot(result.snapshot), []);
});
