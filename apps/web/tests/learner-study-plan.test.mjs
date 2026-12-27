import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const api = await loadTypeScriptModule(new URL("../src/lib/learner-study-plan.ts", import.meta.url));
const now = new Date("2026-12-27T12:00:00.000Z");

function attempt(id, learnerId, curriculumId, skillId, submittedAt, verdict = "correct") {
  const correct = verdict === "correct";
  return {
    schemaVersion: "learning-attempt/1.0",
    attemptId: id, learnerId, curriculumId, textbookEditionId: "2026",
    lessonId: "lesson-" + skillId, exerciseId: "exercise-" + skillId,
    subjectId: "science", skillIds: [skillId],
    response: { kind: "choice", value: correct ? "B" : "A" },
    assistance: { hintLevel: 0, usedWorkedExample: false, revealedAnswer: false },
    assessment: {
      verdict, score: correct ? 1 : 0, confidence: 1, reviewRequired: false,
      criteria: [{
        criterionId: "answer", outcome: correct ? "met" : "not-met",
        expected: "B", observed: correct ? "B" : "A", sourceRefs: ["official-book:page:4"],
      }],
    },
    submittedAt, sessionId: "session-" + id,
  };
}

test("builds one learner plan from validated evidence and connects progress to next actions", () => {
  const attempts = [
    attempt("wrong-1", "learner-1", "iraq-national", "cell-division", "2026-12-26T12:00:00.000Z", "incorrect"),
    attempt("right-1", "learner-1", "iraq-national", "plant-cells", "2026-12-25T12:00:00.000Z"),
    attempt("other-learner", "learner-2", "iraq-national", "cell-division", "2026-12-26T12:00:00.000Z"),
  ];
  const plan = api.buildLearnerStudyPlan(attempts, {
    learnerId: "learner-1", curriculumId: "iraq-national", now,
    timeBudgetMinutes: 8,
  });
  assert.equal(plan.learnerId, "learner-1");
  assert.equal(plan.evidence.acceptedAttempts, 2);
  assert.equal(plan.evidence.ignoredOtherLearnerAttempts, 1);
  assert.equal(plan.evidence.ignoredOtherCurriculumAttempts, 0);
  assert.equal(plan.progress.totalAttempts, 2);
  assert.equal(plan.progress.skills.length, 2);
  assert.ok(plan.nextSteps.some((step) => step.skillId === "cell-division" && step.action === "revisit-source-lesson"));
  assert.ok(plan.nextSteps.some((step) => step.skillId === "plant-cells" && step.action === "independent-check"));
  assert.equal(plan.reviewSession.dueSkills, 2);
});

test("filters curriculum editions without misreporting valid out-of-scope evidence as invalid", () => {
  const plan = api.buildLearnerStudyPlan([
    attempt("inside", "learner-1", "iraq-national", "fractions", "2026-12-26T12:00:00.000Z"),
    attempt("outside", "learner-1", "other-curriculum", "fractions", "2026-12-26T12:00:00.000Z"),
    { invalid: true },
  ], { learnerId: "learner-1", curriculumId: "iraq-national", now });
  assert.equal(plan.evidence.acceptedAttempts, 1);
  assert.equal(plan.evidence.invalidAttempts, 1);
  assert.equal(plan.evidence.ignoredOtherCurriculumAttempts, 1);
  assert.equal(plan.progress.totalAttempts, 1);
});

test("never allows another learner's attempts to affect mastery or the review queue", () => {
  const attempts = [
    attempt("other-1", "learner-2", "iraq-national", "same-skill", "2026-12-20T10:00:00.000Z"),
    attempt("other-2", "learner-2", "iraq-national", "same-skill", "2026-12-21T10:00:00.000Z"),
    attempt("other-3", "learner-2", "iraq-national", "same-skill", "2026-12-22T10:00:00.000Z"),
  ];
  const plan = api.buildLearnerStudyPlan(attempts, { learnerId: "learner-1", now });
  assert.equal(plan.progress.totalAttempts, 0);
  assert.equal(plan.progress.masteredSkills, 0);
  assert.equal(plan.nextSteps.length, 0);
  assert.equal(plan.reviewSession.dueSkills, 0);
  assert.equal(plan.evidence.ignoredOtherLearnerAttempts, 3);
});

test("reports malformed evidence separately from ignored learner scope", () => {
  const plan = api.buildLearnerStudyPlan([
    { attemptId: "bad" },
    attempt("good", "learner-1", "iraq-national", "skill", "2026-12-26T12:00:00.000Z"),
  ], { learnerId: "learner-1", now });
  assert.equal(plan.evidence.invalidAttempts, 1);
  assert.equal(plan.evidence.acceptedAttempts, 1);
  assert.equal(plan.evidence.ignoredOtherLearnerAttempts, 0);
});

test("requires an explicit learner and rejects invalid plan clocks", () => {
  assert.throws(() => api.buildLearnerStudyPlan([], { learnerId: "" }));
  assert.throws(() => api.buildLearnerStudyPlan([], { learnerId: "learner-1", now: new Date("invalid") }));
});

test("supports cross-subject planning while retaining each subject's official source scope", () => {
  const first = attempt("english", "learner-1", "iraq-national", "vocabulary", "2026-12-26T12:00:00.000Z");
  first.subjectId = "english";
  first.lessonId = "english-unit-1";
  const second = attempt("biology", "learner-1", "iraq-national", "cell-structure", "2026-12-26T12:00:00.000Z");
  second.subjectId = "biology";
  second.lessonId = "biology-unit-1";
  const plan = api.buildLearnerStudyPlan([first, second], {
    learnerId: "learner-1", curriculumId: "iraq-national", now,
  });
  assert.equal(plan.progress.skills.length, 2);
  assert.deepEqual(new Set(plan.progress.skills.map((skill) => skill.subjectId)), new Set(["english", "biology"]));
  assert.equal(plan.reviewSession.subjectBreakdown.length, 2);
  assert.ok(plan.nextSteps.every((step) => step.curriculumId === "iraq-national"));
});


test("duplicate attempt IDs are excluded so repeated submissions cannot inflate mastery", () => {
  const duplicated = [
    attempt("same-id", "learner-1", "iraq-national", "fractions", "2026-12-20T10:00:00.000Z"),
    attempt("same-id", "learner-1", "iraq-national", "fractions", "2026-12-21T10:00:00.000Z"),
    attempt("same-id", "learner-1", "iraq-national", "fractions", "2026-12-22T10:00:00.000Z"),
  ];
  const plan = api.buildLearnerStudyPlan(duplicated, { learnerId: "learner-1", now });
  assert.equal(plan.evidence.acceptedAttempts, 0);
  assert.equal(plan.evidence.duplicateAttempts, 3);
  assert.equal(plan.progress.masteredSkills, 0);
  assert.equal(plan.progress.totalAttempts, 0);
});


test("integrates a curriculum-authored prerequisite path without inventing lesson identifiers", () => {
  const firstSkillKey = JSON.stringify(["learner-1", "science", "iraq-national", "2026", "fractions"]);
  const secondSkillKey = JSON.stringify(["learner-1", "science", "iraq-national", "2026", "equivalent-fractions"]);
  const plan = api.buildLearnerStudyPlan([
    attempt("fraction-attempt", "learner-1", "iraq-national", "fractions", "2026-12-26T12:00:00.000Z"),
  ], {
    learnerId: "learner-1", curriculumId: "iraq-national", now,
    curriculumPath: [
      {
        skillKey: firstSkillKey, skillId: "fractions", subjectId: "science",
        curriculumId: "iraq-national", textbookEditionId: "2026",
        lessonId: "official-fractions-lesson", title: "Fractions", order: 1,
        prerequisiteSkillKeys: [],
      },
      {
        skillKey: secondSkillKey, skillId: "equivalent-fractions", subjectId: "science",
        curriculumId: "iraq-national", textbookEditionId: "2026",
        lessonId: "official-equivalent-fractions-lesson", title: "Equivalent fractions", order: 2,
        prerequisiteSkillKeys: [firstSkillKey],
      },
    ],
  });
  assert.equal(plan.learningPath.status, "ready");
  assert.equal(plan.learningPath.nextLesson.lessonId, "official-fractions-lesson");
  assert.equal(plan.learningPath.items[1].status, "locked");
});
