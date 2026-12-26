import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const bank = await loadTypeScriptModule(new URL("../src/lib/question-bank.ts", import.meta.url));
const destination = { subjectId: "english", curriculumId: "iraq-2026", textbookEditionId: "edition-a", gradeId: "grade-6" };

function question(overrides = {}) {
  return {
    schemaVersion: "rander-question/1.0",
    id: "q-1", version: 1, lifecycle: "approved",
    subjectId: "english", curriculumId: "iraq-2026", textbookEditionId: "edition-a",
    gradeId: "grade-6", lessonId: "unit-1-lesson-1",
    interaction: "choice", stem: "Choose the correct verb.",
    choices: [
      { id: "a", text: "go" }, { id: "b", text: "goes" }, { id: "c", text: "going" },
    ],
    scoring: { mode: "exact-choice", correctChoiceId: "b" },
    skillIds: ["present-simple-third-person"],
    learningObjectiveIds: ["objective-verb-agreement"],
    difficulty: "developing", cognitiveDemand: "apply",
    sourceRefs: ["student-book:page:12"], tags: ["grammar"], estimatedTimeSeconds: 45,
    ...overrides,
  };
}

test("validates a fully aligned and source-backed choice question", () => {
  assert.equal(bank.validateQuestionBankItem(question()), true);
  assert.deepEqual(bank.inspectQuestionBankItem(question()), []);
});

test("rejects choices with duplicate normalized text and invalid answer keys", () => {
  assert.equal(bank.validateQuestionBankItem(question({ choices: [
    { id: "a", text: "Go" }, { id: "b", text: " go " },
  ] })), false);
  assert.equal(bank.validateQuestionBankItem(question({ scoring: { mode: "exact-choice", correctChoiceId: "missing" } })), false);
});

test("requires stable source references, skill mapping and learning objective", () => {
  const value = question({ sourceRefs: [], skillIds: [], learningObjectiveIds: [] });
  const codes = bank.inspectQuestionBankItem(value).map((issue) => issue.code);
  assert.ok(codes.includes("missing-source"));
  assert.ok(codes.includes("missing-skill"));
  assert.ok(codes.includes("missing-objective"));
});

test("validates numeric items and rejects negative tolerance", () => {
  const numeric = question({ interaction: "numeric", choices: undefined,
    scoring: { mode: "numeric", acceptedValues: [12.5], tolerance: 0.01, unit: "cm" } });
  assert.equal(bank.validateQuestionBankItem(numeric), true);
  assert.equal(bank.validateQuestionBankItem({ ...numeric, scoring: { ...numeric.scoring, tolerance: -1 } }), false);
});

test("non-machine-scored response types require manual scoring", () => {
  for (const interaction of ["essay", "drawing", "matching", "ordering"]) {
    assert.equal(bank.validateQuestionBankItem(question({
      interaction, choices: undefined, scoring: { mode: "manual" },
    })), true);
  }
});

test("fingerprint normalizes whitespace and Arabic diacritics but respects curriculum edition", () => {
  const first = question({ stem: "  مَرْحَباً   بالعالم " });
  const second = question({ stem: "مرحبا بالعالم" });
  assert.equal(bank.questionFingerprint(first), bank.questionFingerprint(second));
  assert.notEqual(bank.questionFingerprint(first), bank.questionFingerprint(question({
    stem: second.stem, textbookEditionId: "edition-b",
  })));
});

test("bulk transfer selects multiple approved items, blocks drafts and deduplicates", () => {
  const first = question();
  const second = question({ id: "q-2", stem: "Choose the correct verb." });
  const draft = question({ id: "q-draft", lifecycle: "draft", stem: "A draft question" });
  const result = bank.planQuestionBankTransfer([first, second, draft], [], ["q-1", "q-2", "q-draft", "missing", "q-1"], destination);
  assert.equal(result.selectedCount, 4);
  assert.equal(result.transferable.length, 1);
  assert.deepEqual(result.duplicateIds, ["q-2"]);
  assert.deepEqual(result.blockedUnapprovedIds, ["q-draft"]);
  assert.deepEqual(result.missingIds, ["missing"]);
});

test("bulk transfer prevents duplicates already present in the destination bank", () => {
  const result = bank.planQuestionBankTransfer([question()], [question({ id: "already-there" })], ["q-1"], destination);
  assert.deepEqual(result.duplicateIds, ["q-1"]);
  assert.equal(result.transferable.length, 0);
});

test("question ID audit reports duplicates", () => {
  assert.equal(bank.inspectQuestionBankIds([{ id: "a" }, { id: "a" }])[0].code, "duplicate-item-id");
});

test("bulk transfer fails closed across subject, curriculum, edition or grade boundaries", () => {
  for (const changed of [
    { subjectId: "science" },
    { curriculumId: "other-curriculum" },
    { textbookEditionId: "edition-b" },
    { gradeId: "grade-7" },
  ]) {
    const result = bank.planQuestionBankTransfer([question()], [], ["q-1"], { ...destination, ...changed });
    assert.deepEqual(result.contextMismatchIds, ["q-1"]);
    assert.equal(result.transferable.length, 0);
  }
});

test("empty destination banks still require explicit target context", () => {
  assert.throws(() => bank.planQuestionBankTransfer([question()], [], ["q-1"]));
});

test("approved question revisions preserve stable ID, increment version and return to review", () => {
  const previous = question();
  const next = question({ version: 2, lifecycle: "needs-review", stem: "Choose the correct present-tense verb." });
  assert.deepEqual(bank.inspectQuestionRevision(previous, next), []);
  assert.ok(bank.inspectQuestionRevision(previous, question({ version: 1, lifecycle: "needs-review" }))
    .some((issue) => issue.code === "version-not-incremented"));
  assert.ok(bank.inspectQuestionRevision(previous, question({ id: "new-id", version: 2, lifecycle: "needs-review" }))
    .some((issue) => issue.code === "id-changed"));
  assert.ok(bank.inspectQuestionRevision(previous, question({ version: 2, lifecycle: "approved" }))
    .some((issue) => issue.code === "revision-already-approved"));
});

test("question lifecycle only advances through explicit review and retirement states", () => {
  assert.equal(bank.canTransitionQuestionLifecycle("draft", "approved"), false);
  assert.equal(bank.canTransitionQuestionLifecycle("draft", "needs-review"), true);
  assert.equal(bank.canTransitionQuestionLifecycle("needs-review", "approved"), true);
  assert.equal(bank.canTransitionQuestionLifecycle("approved", "retired"), true);
  assert.equal(bank.canTransitionQuestionLifecycle("retired", "approved"), false);
});
