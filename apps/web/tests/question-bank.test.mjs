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

test("normalizes typographic apostrophes, quotation marks and dashes without deleting punctuation", () => {
  assert.equal(bank.normalizeQuestionText("It’s a well—known rule."), bank.normalizeQuestionText("It's a well-known rule."));
  assert.notEqual(bank.normalizeQuestionText("Its a well known rule"), bank.normalizeQuestionText("It's a well-known rule."));
  assert.equal(bank.normalizeQuestionText("“Cell”"), bank.normalizeQuestionText('"Cell"'));
});

test("validates numeric items and rejects negative tolerance", () => {
  const numeric = question({ interaction: "numeric", choices: undefined,
    scoring: { mode: "numeric", acceptedValues: [12.5], tolerance: 0.01, unit: "cm" } });
  assert.equal(bank.validateQuestionBankItem(numeric), true);
  for (const tolerance of [-1, Number.POSITIVE_INFINITY, Number.NaN, 1_000_001]) {
    assert.equal(bank.validateQuestionBankItem({
      ...numeric, scoring: { ...numeric.scoring, tolerance },
    }), false);
  }
  assert.equal(bank.validateQuestionBankItem({
    ...numeric, scoring: { ...numeric.scoring, tolerance: 1_000_000 },
  }), true);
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
test("numeric question fingerprints preserve case-sensitive SI unit symbols", () => {
  const pascal = question({ interaction: "numeric", choices: undefined,
    scoring: { mode: "numeric", acceptedValues: [1], unit: "Pa" } });
  const picoampere = question({ interaction: "numeric", choices: undefined,
    scoring: { mode: "numeric", acceptedValues: [1], unit: "pA" } });
  assert.notEqual(bank.questionFingerprint(pascal), bank.questionFingerprint(picoampere));

  const equivalentSpacing = question({ interaction: "numeric", choices: undefined,
    scoring: { mode: "numeric", acceptedValues: [1], unit: "  Pa  " } });
  assert.equal(bank.questionFingerprint(pascal), bank.questionFingerprint(equivalentSpacing));
});

test("accepted-text case sensitivity must be an explicit boolean", () => {
  const value = question({ interaction: "short-text", choices: undefined,
    scoring: { mode: "accepted-text", acceptedAnswers: ["ATP"], caseSensitive: true } });
  assert.equal(bank.validateQuestionBankItem(value), true);
  assert.equal(bank.validateQuestionBankItem({ ...value, scoring: { ...value.scoring, caseSensitive: "yes" } }), false);
});

test("answer dispute reports bind to the exact approved question version", () => {
  const item = question();
  const report = {
    id: "report-1", learnerId: "learner-1", questionId: item.id, questionVersion: item.version,
    category: "valid-alternative", submittedAnswer: "He goes", evidenceRefs: ["student-book:page:12"],
    createdAt: "2026-12-29T10:00:00.000Z", status: "submitted",
  };
  assert.equal(bank.validateAnswerDisputeReport(report, item), true);
  assert.equal(bank.validateAnswerDisputeReport({ ...report, questionVersion: 2 }, item), false);
  assert.equal(bank.validateAnswerDisputeReport(report, question({ lifecycle: "needs-review" })), false);
  assert.equal(bank.validateAnswerDisputeReport({ ...report, createdAt: "not-a-date" }, item), false);
});

test("answer dispute clustering prioritizes distinct learners and never merges different answers or versions", () => {
  const item = question();
  const base = {
    questionId: item.id, questionVersion: item.version, category: "valid-alternative",
    evidenceRefs: [], createdAt: "2026-12-29T10:00:00.000Z", status: "submitted",
  };
  const reports = [
    { ...base, id: "r1", learnerId: "l1", submittedAnswer: "He goes." },
    { ...base, id: "r2", learnerId: "l1", submittedAnswer: "He goes." },
    { ...base, id: "r3", learnerId: "l2", submittedAnswer: "He goes." },
    { ...base, id: "r4", learnerId: "l3", submittedAnswer: "He go." },
    { ...base, id: "r5", learnerId: "l4", questionVersion: 2, submittedAnswer: "He goes." },
  ];
  const clusters = bank.clusterAnswerDisputeReports(reports, item);
  assert.equal(clusters.length, 2);
  assert.equal(clusters[0].normalizedAnswer, "he goes.");
  assert.equal(clusters[0].distinctLearnerCount, 2);
  assert.deepEqual(clusters[0].reportIds, ["r1", "r2", "r3"]);
});

test("answer dispute decisions require an open report and do not auto-approve scoring", () => {
  const open = { status: "submitted" };
  const closed = { status: "accepted" };
  assert.equal(bank.canResolveAnswerDispute(open, "needs-editorial-review"), true);
  assert.equal(bank.canResolveAnswerDispute(open, "accepted"), true);
  assert.equal(bank.canResolveAnswerDispute(closed, "rejected"), false);
});

test("item analysis reports a bounded Wilson interval for difficulty", () => {
  const balanced = Array.from({ length: 40 }, (_, index) => ({
    learnerId: `wilson-${index}`, isCorrect: index < 20, totalScore: index,
  }));
  const analysis = bank.analyzeQuestionResponses(balanced);
  assert.ok(analysis.difficultyConfidenceInterval);
  assert.ok(analysis.difficultyConfidenceInterval.lower > 0);
  assert.ok(analysis.difficultyConfidenceInterval.upper < 1);
  assert.ok(analysis.difficultyConfidenceInterval.lower < 0.5);
  assert.ok(analysis.difficultyConfidenceInterval.upper > 0.5);
  assert.equal(bank.analyzeQuestionResponses([]).difficultyConfidenceInterval, null);
});

test("item analysis flags weak discrimination only with a usable sample", () => {
  const weak = Array.from({ length: 40 }, (_, index) => ({
    learnerId: `weak-${index}`, isCorrect: index % 2 === 0, totalScore: Math.floor(index / 2),
  }));
  const analysis = bank.analyzeQuestionResponses(weak);
  assert.ok(analysis.warnings.includes("weak-discrimination"));
  const small = bank.analyzeQuestionResponses(weak.slice(0, 10));
  assert.ok(!small.warnings.includes("weak-discrimination"));
  assert.ok(small.warnings.includes("small-sample"));
});


test("bank coverage reports gaps only against explicit curriculum objectives and detects scoped duplicates", () => {
  const first = question({ id: "coverage-a", stem: "Same sourced question", learningObjectiveIds: ["objective-a"] });
  const duplicate = question({ id: "coverage-b", stem: "Same sourced question", learningObjectiveIds: ["objective-a"] });
  const wrongLesson = question({ id: "other-lesson", lessonId: "lesson-2", learningObjectiveIds: ["objective-b"] });
  const draft = question({ id: "draft-coverage", lifecycle: "draft", learningObjectiveIds: ["objective-b"] });
  const report = bank.analyzeQuestionBankCoverage(
    [first, duplicate, wrongLesson, draft, { id: "invalid" }],
    ["objective-a", "objective-b", "objective-b", ""],
    { ...destination, lessonId: "unit-1-lesson-1" },
  );
  assert.equal(report.approvedQuestionCount, 2);
  assert.equal(report.excludedQuestionCount, 3);
  assert.deepEqual(report.coveredObjectiveIds, ["objective-a"]);
  assert.deepEqual(report.uncoveredObjectiveIds, ["objective-b"]);
  assert.deepEqual(report.duplicateGroups.map((group) => group.questionIds), [["coverage-a", "coverage-b"]]);
});

test("bank coverage never merges questions across textbook editions or lesson scope", () => {
  const report = bank.analyzeQuestionBankCoverage(
    [question({ textbookEditionId: "edition-b" }), question({ lessonId: "another-lesson" })],
    ["objective-verb-agreement"],
    { ...destination, lessonId: "unit-1-lesson-1" },
  );
  assert.equal(report.approvedQuestionCount, 0);
  assert.equal(report.excludedQuestionCount, 2);
  assert.deepEqual(report.uncoveredObjectiveIds, ["objective-verb-agreement"]);
  assert.deepEqual(report.duplicateGroups, []);
});


test("choice design audit gives advisory warnings for common construction risks", () => {
  const value = question({
    stem: "Which statement is NOT correct?",
    choices: [
      { id: "a", text: "All of the above" },
      { id: "b", text: "Sometimes" },
      { id: "c", text: "A much longer distractor option that is unusually descriptive" },
    ],
  });
  const codes = bank.inspectChoiceQuestionDesign(value).map((warning) => warning.code);
  assert.ok(codes.includes("negative-stem"));
  assert.ok(codes.includes("all-or-none-option"));
  assert.ok(codes.includes("option-length-outlier"));
});

test("choice design audit never changes validity or flags non-choice items", () => {
  const value = question();
  assert.equal(bank.validateQuestionBankItem(value), true);
  assert.deepEqual(bank.inspectChoiceQuestionDesign(value), []);
  const manual = question({ interaction: "essay", choices: undefined, scoring: { mode: "manual" } });
  assert.deepEqual(bank.inspectChoiceQuestionDesign(manual), []);
  assert.equal(bank.validateQuestionBankItem(value), true);
});

test("choice design audit flags unusual option counts and absolute wording as advisory only", () => {
  const value = question({
    choices: [{ id: "a", text: "Always true" }, { id: "b", text: "Never true" }],
  });
  const warnings = bank.inspectChoiceQuestionDesign(value);
  assert.ok(warnings.some((warning) => warning.code === "option-count-outside-guidance"));
  assert.ok(warnings.some((warning) => warning.code === "absolute-option-wording"));
  assert.equal(bank.validateQuestionBankItem(value), true);
});


test("choice distractor analysis binds to the approved version, deduplicates learners and reports option distributions", () => {
  const item = question({ lifecycle: "approved" });
  const observations = Array.from({ length: 40 }, (_, index) => ({
    learnerId: `distractor-${index}`, questionId: item.id, questionVersion: item.version,
    selectedChoiceId: index < 20 ? "a" : "b", totalScore: index,
  }));
  observations.push({ ...observations[0], selectedChoiceId: "c" });
  observations.push({ ...observations[1], questionVersion: 2 });
  const report = bank.analyzeChoiceDistractors(item, observations);
  assert.equal(report.responseCount, 40);
  assert.equal(report.duplicateLearnerCount, 1);
  assert.equal(report.excludedResponseCount, 1);
  assert.equal(report.choices.find((choice) => choice.choiceId === "a").selectionCount, 20);
  assert.equal(report.choices.find((choice) => choice.choiceId === "b").selectionCount, 20);
  assert.ok(report.warnings.some((warning) => warning.code === "unused-distractor" && warning.choiceId === "c"));
});

test("choice distractor analysis flags a distractor disproportionately selected by higher scorers", () => {
  const item = question({ lifecycle: "approved" });
  const observations = Array.from({ length: 40 }, (_, index) => ({
    learnerId: `upper-distractor-${index}`, questionId: item.id, questionVersion: item.version,
    selectedChoiceId: index >= 30 ? "a" : index < 20 ? "b" : "c", totalScore: index,
  }));
  const report = bank.analyzeChoiceDistractors(item, observations);
  assert.ok(report.warnings.some((warning) =>
    warning.code === "distractor-attracts-high-performers" && warning.choiceId === "a"));
});

test("choice distractor analysis suppresses statistical warnings for small samples and non-approved or mismatched items", () => {
  const item = question({ lifecycle: "approved" });
  const small = bank.analyzeChoiceDistractors(item, [{
    learnerId: "one", questionId: item.id, questionVersion: item.version,
    selectedChoiceId: "a", totalScore: 1,
  }]);
  assert.ok(small.warnings.some((warning) => warning.code === "small-sample"));
  assert.ok(!small.warnings.some((warning) => warning.code === "unused-distractor"));
  const draft = bank.analyzeChoiceDistractors(question({ lifecycle: "draft" }), []);
  assert.equal(draft.questionId, "");
  const wrongVersion = bank.analyzeChoiceDistractors(item, [{
    learnerId: "wrong-version", questionId: item.id, questionVersion: 99,
    selectedChoiceId: "a", totalScore: 1,
  }]);
  assert.equal(wrongVersion.responseCount, 0);
  assert.equal(wrongVersion.excludedResponseCount, 1);
});
