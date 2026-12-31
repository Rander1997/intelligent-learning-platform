import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Buffer } from "node:buffer";
import ts from "typescript";

async function moduleUrl(path, replacements = []) {
  let source = await readFile(new URL(path, import.meta.url), "utf8");
  for (const [from, to] of replacements) source = source.replaceAll(from, to);
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  return "data:text/javascript;base64," + Buffer.from(output).toString("base64");
}

const attemptsUrl = await moduleUrl("../src/lib/learning-attempts.ts");
const skillModelUrl = await moduleUrl("../src/lib/learner-skill-model.ts");
const progressUrl = await moduleUrl("../src/lib/learning-progress.ts", [
  ['from "./learning-attempts"', `from "${attemptsUrl}"`],
  ['from "./learner-skill-model"', `from "${skillModelUrl}"`],
]);
const progressModule = await import(progressUrl);

function attempt(id, skillId, submittedAt, overrides = {}) {
  return {
    schemaVersion: "learning-attempt/1.0",
    attemptId: id, learnerId: "learner-1", curriculumId: "iraq-national",
    textbookEditionId: "2026", lessonId: "lesson-1", exerciseId: "exercise-1",
    subjectId: "science", skillIds: [skillId],
    response: { kind: "choice", value: "B" },
    assistance: { hintLevel: 0, usedWorkedExample: false, revealedAnswer: false },
    assessment: {
      verdict: "correct", score: 1, confidence: 1, reviewRequired: false,
      criteria: [{ criterionId: "answer", outcome: "met", expected: "B", observed: "B", sourceRefs: ["book:page:4"] }],
    },
    submittedAt, sessionId: "session-1", ...overrides,
  };
}

test("student progress exposes long-term mastery only with explicit modes and source blocks", () => {
  const rows = [
    ["a1","2026-12-01T10:00:00.000Z","exercise-1","retrieval"],
    ["a2","2026-12-09T10:00:00.000Z","exercise-2","retrieval"],
    ["a3","2026-12-10T10:00:00.000Z","exercise-1","practice"],
    ["a4","2026-12-11T10:00:00.000Z","exercise-3","transfer"],
    ["a5","2026-12-12T10:00:00.000Z","exercise-1","practice"],
    ["a6","2026-12-13T10:00:00.000Z","exercise-2","practice"],
  ];
  const records = rows.map(([id,date,exerciseId,learningMode]) => attempt(id,"cell-structure",date,{
    exerciseId, learningMode, sourceBlockIds:["block-" + exerciseId],
  }));
  const result = progressModule.buildLearningProgressOverview(records,"2026-12-27T12:00:00.000Z");
  const skill = result.skills[0];
  assert.equal(skill.longTermMasteryStatus,"available");
  assert.equal(skill.longTermMastery.level,"mastered");
  assert.equal(skill.longTermMastery.delayedRetrievalCount,2);
  assert.equal(skill.longTermMastery.transferAttemptCount,1);
});
test("legacy local attempts remain valid but cannot be relabelled as retrieval or transfer", () => {
  const records = [
    attempt("a1","cell-structure","2026-12-20T10:00:00.000Z",{exerciseId:"q1"}),
    attempt("a2","cell-structure","2026-12-21T10:00:00.000Z",{exerciseId:"q2"}),
  ];
  const skill = progressModule.buildLearningProgressOverview(records,"2026-12-27T12:00:00.000Z").skills[0];
  assert.equal(skill.longTermMastery,null);
  assert.equal(skill.longTermMasteryStatus,"missing-learning-mode");
});
test("missing exact lesson source blocks keep long-term mastery unavailable", () => {
  const records = [
    attempt("a1","cell-structure","2026-12-20T10:00:00.000Z",{exerciseId:"q1",learningMode:"retrieval"}),
    attempt("a2","cell-structure","2026-12-21T10:00:00.000Z",{exerciseId:"q2",learningMode:"transfer"}),
  ];
  const skill = progressModule.buildLearningProgressOverview(records,"2026-12-27T12:00:00.000Z").skills[0];
  assert.equal(skill.longTermMastery,null);
  assert.equal(skill.longTermMasteryStatus,"missing-source-evidence");
});
test("overview does not award mastery for a single correct answer", () => {
  const result = progressModule.buildLearningProgressOverview([
    attempt("a1", "fractions-addition", "2026-12-20T10:00:00.000Z"),
  ], "2026-12-26T10:00:00.000Z");
  assert.equal(result.masteredSkills, 0);
  assert.equal(result.practicingSkills, 1);
  assert.equal(result.skills[0].progress.status, "provisional");
});
test("mastery requires repeated independent correct work across distinct days", () => {
  const result = progressModule.buildLearningProgressOverview([
    attempt("a1", "fractions-addition", "2026-12-20T10:00:00.000Z"),
    attempt("a2", "fractions-addition", "2026-12-21T10:00:00.000Z"),
    attempt("a3", "fractions-addition", "2026-12-21T11:00:00.000Z"),
  ], "2026-12-26T10:00:00.000Z");
  assert.equal(result.masteredSkills, 1);
  assert.equal(result.skills[0].progress.masteryEvidence.lastThreeIndependentAttemptsCorrect, true);
});
test("assisted success does not count as independent mastery evidence", () => {
  const result = progressModule.buildLearningProgressOverview([
    attempt("a1", "grammar-present-simple", "2026-12-20T10:00:00.000Z", {
      assistance: { hintLevel: 1, usedWorkedExample: false, revealedAnswer: false },
    }),
    attempt("a2", "grammar-present-simple", "2026-12-21T10:00:00.000Z", {
      assistance: { hintLevel: 1, usedWorkedExample: false, revealedAnswer: false },
    }),
    attempt("a3", "grammar-present-simple", "2026-12-22T10:00:00.000Z", {
      assistance: { hintLevel: 1, usedWorkedExample: false, revealedAnswer: false },
    }),
  ], "2026-12-26T10:00:00.000Z");
  assert.equal(result.masteredSkills, 0);
  assert.equal(result.independentAttempts, 0);
  assert.equal(result.skills[0].progress.assistedCorrect, 3);
});
test("unsupported and unassessed answers remain in review and never imply mastery", () => {
  const result = progressModule.buildLearningProgressOverview([
    attempt("a1", "chemical-reactions", "2026-12-25T10:00:00.000Z", {
      assessment: {
        verdict: "needs-review", score: 0, confidence: 0, reviewRequired: true,
        criteria: [{ criterionId: "answer", outcome: "not-assessed", expected: "Explain", observed: "diagram" }],
      },
      response: { kind: "drawing", value: "diagram" },
    }),
  ], "2026-12-26T10:00:00.000Z");
  assert.equal(result.skillsNeedingReview, 1);
  assert.equal(result.masteredSkills, 0);
  assert.equal(result.skills[0].longTermMastery, null);
  assert.equal(result.skills[0].longTermMasteryStatus, "pending-review");
});
test("unmapped skill placeholders are not displayed as real mastered skills", () => {
  const result = progressModule.buildLearningProgressOverview([
    attempt("a1", "unmapped:science", "2026-12-25T10:00:00.000Z"),
  ], "2026-12-26T10:00:00.000Z");
  assert.equal(result.skills.length, 0);
  assert.equal(result.totalAttempts, 1);
});
test("due reviews are sorted and invalid attempts are excluded", () => {
  const result = progressModule.buildLearningProgressOverview([
    attempt("a1", "biology-cells", "2026-12-24T10:00:00.000Z", {
      assessment: {
        verdict: "incorrect", score: 0, confidence: 1, reviewRequired: false,
        criteria: [{ criterionId: "answer", outcome: "not-met", expected: "B", observed: "A" }],
      },
    }),
    { invalid: true },
  ], "2026-12-26T10:00:00.000Z");
  assert.equal(result.totalAttempts, 1);
  assert.equal(result.dueReviews, 1);
  assert.equal(result.skills[0].reviewDue, true);
});
test("invalid clock values are rejected", () => {
  assert.throws(() => progressModule.buildLearningProgressOverview([], "not-a-date"));
});


test("identical skill IDs in different subjects never share mastery evidence", () => {
  const result = progressModule.buildLearningProgressOverview([
    attempt("bio-1", "classification", "2026-12-20T10:00:00.000Z", { subjectId: "biology" }),
    attempt("bio-2", "classification", "2026-12-21T10:00:00.000Z", { subjectId: "biology" }),
    attempt("bio-3", "classification", "2026-12-22T10:00:00.000Z", { subjectId: "biology" }),
    attempt("hist-1", "classification", "2026-12-22T11:00:00.000Z", { subjectId: "history" }),
  ], "2026-12-26T10:00:00.000Z");
  assert.equal(result.skills.length, 2);
  const biology = result.skills.find((skill) => skill.subjectId === "biology");
  const history = result.skills.find((skill) => skill.subjectId === "history");
  assert.equal(biology.progress.status, "mastered");
  assert.equal(history.progress.status, "provisional");
  assert.equal(history.progress.independentCorrect, 1);
});

test("identical skills in different curriculum editions remain separate", () => {
  const result = progressModule.buildLearningProgressOverview([
    attempt("old-1", "fractions", "2026-12-20T10:00:00.000Z", {
      subjectId: "mathematics", curriculumId: "curriculum-a", textbookEditionId: "edition-a",
    }),
    attempt("old-2", "fractions", "2026-12-21T10:00:00.000Z", {
      subjectId: "mathematics", curriculumId: "curriculum-a", textbookEditionId: "edition-a",
    }),
    attempt("old-3", "fractions", "2026-12-22T10:00:00.000Z", {
      subjectId: "mathematics", curriculumId: "curriculum-a", textbookEditionId: "edition-a",
    }),
    attempt("new-1", "fractions", "2026-12-22T11:00:00.000Z", {
      subjectId: "mathematics", curriculumId: "curriculum-b", textbookEditionId: "edition-b",
    }),
  ], "2026-12-26T10:00:00.000Z");
  assert.equal(result.skills.length, 2);
  const older = result.skills.find((skill) => skill.curriculumId === "curriculum-a");
  const newer = result.skills.find((skill) => skill.curriculumId === "curriculum-b");
  assert.equal(older.progress.status, "mastered");
  assert.equal(newer.progress.status, "provisional");
  assert.equal(newer.textbookEditionId, "edition-b");
});


test("unversioned attempts do not inherit mastery from a named curriculum edition", () => {
  const result = progressModule.buildLearningProgressOverview([
    attempt("v1", "fractions", "2026-12-20T10:00:00.000Z"),
    attempt("v2", "fractions", "2026-12-21T10:00:00.000Z"),
    attempt("v3", "fractions", "2026-12-22T10:00:00.000Z"),
    attempt("legacy-1", "fractions", "2026-12-22T11:00:00.000Z", {
      curriculumId: undefined, textbookEditionId: undefined,
    }),
  ], "2026-12-26T10:00:00.000Z");
  assert.equal(result.skills.length, 2);
  const versioned = result.skills.find((skill) => skill.curriculumId === "iraq-national");
  const unversioned = result.skills.find((skill) => skill.curriculumId === undefined);
  assert.equal(versioned.progress.status, "mastered");
  assert.equal(unversioned.progress.status, "provisional");
  assert.equal(unversioned.progress.independentCorrect, 1);
});


test("same skill IDs from different learners never share progress", () => {
  const result = progressModule.buildLearningProgressOverview([
    attempt("student-a1", "past-tense", "2026-12-20T10:00:00.000Z"),
    attempt("student-a2", "past-tense", "2026-12-21T10:00:00.000Z"),
    attempt("student-a3", "past-tense", "2026-12-22T10:00:00.000Z"),
    attempt("student-b1", "past-tense", "2026-12-22T11:00:00.000Z", {
      learnerId: "learner-2",
    }),
  ], "2026-12-26T10:00:00.000Z");
  assert.equal(result.skills.length, 2);
  assert.equal(result.skills.find((skill) => skill.progress.independentCorrect === 3).progress.status, "mastered");
  assert.equal(result.skills.find((skill) => skill.progress.independentCorrect === 1).progress.status, "provisional");
});
