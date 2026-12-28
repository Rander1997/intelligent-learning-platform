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


test("assessment blueprint uses global matching to satisfy overlapping objective coverage", () => {
  const onlyA = question({ id: "only-a", stem: "Question for objective A", learningObjectiveIds: ["objective-a"] });
  const shared = question({ id: "shared", stem: "Question for both objectives", learningObjectiveIds: ["objective-a", "objective-b"] });
  const plan = bank.assembleAssessmentFromBlueprint([onlyA, shared], {
    id: "blueprint-1", title: "Balanced test", context: destination, questionCount: 2,
    objectiveTargets: { "objective-a": 1, "objective-b": 1 }, seed: "stable-seed",
  });
  assert.equal(plan.complete, true);
  assert.equal(plan.selectedCount, 2);
  assert.deepEqual(plan.selected.map((entry) => entry.objectiveId).sort(), ["objective-a", "objective-b"]);
});

test("assessment blueprint satisfies exact difficulty quotas", () => {
  const items = [
    question({ id: "intro", stem: "Intro question", difficulty: "introductory" }),
    question({ id: "advanced", stem: "Advanced question", difficulty: "advanced" }),
  ];
  const plan = bank.assembleAssessmentFromBlueprint(items, {
    id: "difficulty-blueprint", title: "Difficulty balance", context: destination, questionCount: 2,
    objectiveTargets: { "objective-verb-agreement": 2 },
    difficultyTargets: { introductory: 1, advanced: 1 }, seed: "difficulty-seed",
  });
  assert.equal(plan.complete, true, JSON.stringify(plan));
  assert.deepEqual(plan.selected.map((entry) => entry.question.difficulty).sort(), ["advanced", "introductory"]);
});

test("assessment assembly is deterministic for the same seed", () => {
  const items = Array.from({ length: 6 }, (_, index) =>
    question({ id: `q-${index}`, stem: `Question variant ${index}` }));
  const blueprint = {
    id: "seeded", title: "Seeded test", context: destination, questionCount: 3,
    objectiveTargets: { "objective-verb-agreement": 3 }, seed: "same-seed",
  };
  const first = bank.assembleAssessmentFromBlueprint(items, blueprint);
  const second = bank.assembleAssessmentFromBlueprint(items, blueprint);
  assert.deepEqual(first.selected.map((entry) => entry.question.id), second.selected.map((entry) => entry.question.id));
});

test("assessment assembly excludes unapproved, wrong-context, excluded and duplicate items", () => {
  const items = [
    question({ id: "approved", stem: "Approved unique" }),
    question({ id: "draft", lifecycle: "draft", stem: "Draft unique" }),
    question({ id: "other-edition", textbookEditionId: "edition-b", stem: "Other edition" }),
    question({ id: "excluded", stem: "Previously used" }),
    question({ id: "duplicate-copy", stem: "Approved unique" }),
  ];
  const plan = bank.assembleAssessmentFromBlueprint(items, {
    id: "filters", title: "Filtered test", context: destination, questionCount: 1,
    objectiveTargets: { "objective-verb-agreement": 1 }, excludedQuestionIds: ["excluded"], seed: "filter-seed",
  });
  assert.equal(plan.complete, true, JSON.stringify(plan));
  assert.equal(plan.selected[0].question.id, "approved");
  assert.equal(plan.rejected.unapprovedOrInvalid, 1);
  assert.equal(plan.rejected.contextMismatch, 1);
  assert.equal(plan.rejected.excluded, 1);
  assert.equal(plan.rejected.duplicateContent, 1);
});

test("assessment assembly never silently relaxes unmet blueprint quotas", () => {
  const plan = bank.assembleAssessmentFromBlueprint([question()], {
    id: "shortage", title: "Insufficient bank", context: destination, questionCount: 2,
    objectiveTargets: { "objective-verb-agreement": 1, "unavailable-objective": 1 }, seed: "shortage-seed",
  });
  assert.equal(plan.validBlueprint, true);
  assert.equal(plan.complete, false);
  assert.equal(plan.selectedCount, 1, JSON.stringify(plan));
  assert.equal(plan.missingCount, 1);
  assert.deepEqual(plan.shortages, [{ objectiveId: "unavailable-objective", requested: 1, selected: 0 }]);
});

test("assessment blueprint rejects inconsistent quota totals and invalid context", () => {
  const invalid = bank.assembleAssessmentFromBlueprint([], {
    id: "invalid", title: "Invalid", context: destination, questionCount: 2,
    objectiveTargets: { "objective-a": 1 }, seed: "invalid",
  });
  assert.equal(invalid.validBlueprint, false);
});

test("item analysis reports difficulty and discrimination signals without auto-deciding approval", () => {
  const observations = Array.from({ length: 40 }, (_, index) => ({
    learnerId: `learner-${index}`, isCorrect: index >= 20, totalScore: index >= 20 ? 10 : 0,
  }));
  const analysis = bank.analyzeQuestionResponses(observations);
  assert.equal(analysis.responseCount, 40);
  assert.equal(analysis.correctCount, 20);
  assert.equal(analysis.difficultyIndex, 0.5);
  assert.equal(analysis.discriminationIndex, 1);
  assert.ok((analysis.pointBiserial ?? 0) > 0.9);
  assert.deepEqual(analysis.warnings, []);
});

test("item analysis flags small samples and duplicate learners", () => {
  const analysis = bank.analyzeQuestionResponses([
    { learnerId: "learner-1", isCorrect: true, totalScore: 5 },
    { learnerId: "learner-1", isCorrect: false, totalScore: 1 },
  ]);
  assert.equal(analysis.responseCount, 1);
  assert.ok(analysis.warnings.includes("small-sample"));
  assert.ok(analysis.warnings.includes("duplicate-learner"));
});

test("numeric scoring requires a valid unit label when one is supplied", () => {
  const numeric = question({ interaction: "numeric", choices: undefined,
    scoring: { mode: "numeric", acceptedValues: [12], unit: "cm" } });
  assert.equal(bank.validateQuestionBankItem(numeric), true);
  assert.equal(bank.validateQuestionBankItem({ ...numeric, scoring: { ...numeric.scoring, unit: 12 } }), false);
  assert.equal(bank.validateQuestionBankItem({ ...numeric, scoring: { ...numeric.scoring, unit: "   " } }), false);
});
test("accepted-text case sensitivity must be an explicit boolean", () => {
  const value = question({ interaction: "short-text", choices: undefined,
    scoring: { mode: "accepted-text", acceptedAnswers: ["ATP"], caseSensitive: true } });
  assert.equal(bank.validateQuestionBankItem(value), true);
  assert.equal(bank.validateQuestionBankItem({ ...value, scoring: { ...value.scoring, caseSensitive: "yes" } }), false);
});


test("rejects duplicate skill, objective and source references in a bank item",()=>{
 const base=question();
 assert.equal(bank.validateQuestionBankItem({...base,skillIds:["skill-a","skill-a"]}),false);
 assert.equal(bank.validateQuestionBankItem({...base,learningObjectiveIds:["objective-verb-agreement","objective-verb-agreement"]}),false);
 assert.equal(bank.validateQuestionBankItem({...base,sourceRefs:["book#14","book#14"]}),false);
});

test("rejects semantically duplicate accepted answers, tags and numeric scoring values",()=>{
 const text=question({interaction:"short-text",choices:undefined,
  scoring:{mode:"accepted-text",acceptedAnswers:["الإجابة الصحيحة","  الإجابة   الصحيحة "]}});
 assert.equal(bank.validateQuestionBankItem(text),false);
 const duplicateTags=question({tags:["grammar"," Grammar "]});
 assert.equal(bank.validateQuestionBankItem(duplicateTags),false);
 const numeric=question({interaction:"numeric",choices:undefined,
  scoring:{mode:"numeric",acceptedValues:[2,2]}});
 assert.equal(bank.validateQuestionBankItem(numeric),false);
});


test("item analysis fails safely on malformed batches and normalizes learner identity",()=>{
 const invalid=bank.analyzeQuestionResponses(null);
 assert.equal(invalid.responseCount,0);
 assert.equal(invalid.difficultyIndex,null);
 assert.ok(invalid.warnings.includes("invalid-observations"));
 const duplicate=bank.analyzeQuestionResponses([
  {learnerId:"learner-1",isCorrect:true,totalScore:8},
  {learnerId:" learner-1 ",isCorrect:false,totalScore:2},
  {learnerId:"learner-2",isCorrect:false,totalScore:1},
  {learnerId:"",isCorrect:true,totalScore:5}
 ]);
 assert.equal(duplicate.responseCount,2);
 assert.ok(duplicate.warnings.includes("duplicate-learner"));
 assert.ok(duplicate.warnings.includes("invalid-observations"));
});


test("normalizes learner-facing bank text to ASCII digits without changing identifiers or numeric scoring", () => {
  const source = question({
    id: "question-٢",
    stem: "احسب ٣ + ٤",
    choices: [
      { id: "choice-١", text: "الإجابة ٧", feedback: "أحسنت في السؤال ٢" },
      { id: "choice-٢", text: "الإجابة ٨", feedback: "راجع المثال ٣" },
    ],
    sourceRefs: ["student-book:page:١٢"],
    scoring: { mode: "numeric", acceptedValues: [7], tolerance: 0, unit: "سم ٢" },
  });
  const display = bank.normalizeQuestionBankDisplayItem(source);
  assert.equal(display.stem, "احسب 3 + 4");
  assert.equal(display.choices[0].text, "الإجابة 7");
  assert.equal(display.choices[0].feedback, "أحسنت في السؤال 2");
  assert.equal(display.id, "question-٢");
  assert.equal(display.choices[0].id, "choice-١");
  assert.deepEqual(display.sourceRefs, ["student-book:page:١٢"]);
  assert.deepEqual(display.scoring.acceptedValues, [7]);
  assert.equal(display.scoring.unit, "سم 2");
  assert.equal(source.stem, "احسب ٣ + ٤");
});
