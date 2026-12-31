import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const snapshots = await loadTypeScriptModule(new URL("../src/lib/assessment-attempt-snapshot.ts", import.meta.url));
const attempts = await loadTypeScriptModule(new URL("../src/lib/assessment-attempt-runtime.ts", import.meta.url));
const bank = await loadTypeScriptModule(new URL("../src/lib/assessment-ledger-bridge.ts", import.meta.url));
const ledgerEngine = await loadTypeScriptModule(new URL("../src/lib/learning-progress-ledger.ts", import.meta.url));
const pipeline = await loadTypeScriptModule(new URL("../src/lib/learner-assessment-pipeline.ts", import.meta.url));

const at = "2026-12-30T10:00:00.000Z";
const submittedAt = "2026-12-30T10:03:00.000Z";
const recordedAt = "2026-12-30T10:04:00.000Z";
const context = { subjectId: "science", curriculumId: "iraq-national", textbookEditionId: "2026", gradeId: "grade-7" };
const lesson = {
  schemaVersion: "universal-lesson/1.0",
  id: "lesson-states",
  status: "approved",
  curriculum: {
    subjectId: "science", subjectTitle: "العلوم", curriculumId: "iraq-national", gradeId: "grade-7",
    language: "ar", textbookIds: ["student-book", "activity-book"],
  },
  title: "حالات المادة",
  learningObjectives: ["تمييز حالات المادة"],
  capabilities: ["explanation", "practice"],
  review: { required: false, reviewedBy: "teacher-1", reviewedAt: "2026-12-29T09:00:00.000Z" },
  blocks: [
    {
      id: "explain-states", type: "explanation", title: "حالات المادة",
      body: "توجد المادة في حالات متعددة تختلف بترتيب جسيماتها.",
      citations: [{ sourceId: "student-book", sourceTitle: "كتاب العلوم", pageNumber: 11, edition: "2026", bookRole: "student" }],
    },
    {
      id: "exercise-states", type: "exercise", prompt: "حدد الحالة ذات الشكل والحجم الثابتين.",
      responseType: "choice", choices: ["الصلبة", "الغازية"], skillIds: ["matter-states"],
      evidenceBlockIds: ["explain-states"], learningMode: "retrieval",
      citations: [{ sourceId: "activity-book", sourceTitle: "نشاط العلوم", pageNumber: 12, edition: "2026", bookRole: "activity" }],
    },
  ],
};
const question = overrides => ({
  schemaVersion: "rander-question/1.0",
  id: "question-solid-state", version: 1, lifecycle: "approved",
  ...context, lessonId: "lesson-states",
  interaction: "choice",
  stem: "أي حالة لها شكل وحجم ثابتان؟",
  choices: [{ id: "a", text: "الصلبة" }, { id: "b", text: "الغازية" }],
  scoring: { mode: "exact-choice", correctChoiceId: "a" },
  skillIds: ["matter-states"], learningObjectiveIds: ["states-objective"],
  difficulty: "developing", cognitiveDemand: "understand",
  sourceRefs: ["student-book:page:11", "activity-book:page:12"], tags: ["curriculum-generated"],
  ...overrides,
});
const approvedQuestion = question();
const links = [{ questionId: approvedQuestion.id, sourceBlockId: "exercise-states", skillId: "matter-states" }];
const blueprint = bank.buildApprovedAssessmentActivityBlueprint(lesson, [
  { question: approvedQuestion, sourceBlockId: "exercise-states", skillId: "matter-states" },
]);
assert.equal(blueprint.ok, true);

function submittedRuntime(answer = "a", q = approvedQuestion, attemptId = "attempt-states") {
  const built = snapshots.createAssessmentAttemptSnapshot({
    attemptId,
    blueprintId: "assessment-states",
    seed: "seed-1",
    createdAt: at,
    context,
    requestedCount: 1,
    objectiveTargets: { "states-objective": 1 },
    selected: [{ question: q, objectiveId: "states-objective" }],
  });
  assert.equal(built.ok, true);
  const started = attempts.createAssessmentAttemptRuntime({ snapshot: built.snapshot, startedAt: "2026-12-30T10:01:00.000Z" });
  assert.equal(started.ok, true);
  let runtime = started.runtime;
  const saved = attempts.saveAssessmentAttemptAnswer(runtime, {
    commandId: "save-" + attemptId, expectedRevision: 0,
    questionId: q.id, value: answer, savedAt: "2026-12-30T10:02:00.000Z",
  });
  assert.equal(saved.status, "applied");
  runtime = saved.runtime;
  const submitted = attempts.submitAssessmentAttempt(runtime, {
    commandId: "submit-" + attemptId, expectedRevision: runtime.revision, submittedAt,
  });
  assert.equal(submitted.status, "applied");
  return submitted.runtime;
}
function input(runtime, extras = {}) {
  return {
    learnerId: "learner-1",
    actorId: "learner-session-1",
    runtime,
    lesson,
    approvedQuestions: [approvedQuestion],
    questionLinks: links,
    contentScope: "official-curriculum",
    recordedAt,
    existingLedger: ledgerEngine.createLearningProgressLedger({
      learnerId: "learner-1", lessonId: lesson.id, contentScope: "official-curriculum", now: recordedAt,
    }),
    ...extras,
  };
}

test("connects pinned question grading to activity mapping, progress ledger and adaptive learning", () => {
  const result = pipeline.completeLearnerAssessmentPipeline(input(submittedRuntime()));
  assert.equal(result.status, "completed", JSON.stringify({ issues: result.issues, adaptiveIssues: result.adaptivePlan?.issues, adaptiveAction: result.adaptivePlan?.adaptivePlan?.action }));
  assert.equal(result.grade.status, "final");
  assert.equal(result.feedback.length, 1);
  assert.equal(result.ledger.events.length, 1);
  assert.deepEqual(result.ledger.events[0].payload.sourceBlockIds, ["exercise-states", "explain-states"]);
  assert.equal(result.ledger.events[0].payload.itemId, approvedQuestion.id);
  assert.equal(result.adaptivePlan.issues.length, 0);
  assert.notEqual(result.adaptivePlan.stepKind, "teacher-review");
});

test("retries the same finalized attempt without duplicating learner progress", () => {
  const first = pipeline.completeLearnerAssessmentPipeline(input(submittedRuntime()));
  assert.equal(first.status, "completed");
  const second = pipeline.completeLearnerAssessmentPipeline(input(submittedRuntime(), { existingLedger: first.ledger }));
  assert.equal(second.status, "completed");
  assert.equal(second.appendedCount, 0);
  assert.equal(second.duplicateCount, 1);
  assert.equal(second.ledger.events.length, 1);
});

test("does not record unanswered or manually scored answers as mastery evidence", () => {
  const q = question({ interaction: "essay", choices: undefined, scoring: { mode: "manual" } });
  const runtime = submittedRuntime("free response", q, "attempt-manual");
  const result = pipeline.completeLearnerAssessmentPipeline(input(runtime, {
    approvedQuestions: [q],
    questionLinks: [{ questionId: q.id, sourceBlockId: "exercise-states", skillId: "matter-states" }],
  }));
  assert.equal(result.status, "needs-review");
  assert.equal("ledger" in result, false);
});

test("rejects a stale pinned question version even when the mutable bank contains an approved newer copy", () => {
  const pinned = submittedRuntime();
  const newer = question({ version: 2, stem: "صياغة جديدة للسؤال" });
  const result = pipeline.completeLearnerAssessmentPipeline(input(pinned, { approvedQuestions: [newer] }));
  assert.equal(result.status, "teacher-review");
  assert.ok(result.issues.some(issue => issue.code === "pinned-question-version-mismatch"));
});

test("blocks an activity question mapped to a teaching block from another source or lesson", () => {
  const result = pipeline.completeLearnerAssessmentPipeline(input(submittedRuntime(), {
    questionLinks: [{ questionId: approvedQuestion.id, sourceBlockId: "missing-block", skillId: "matter-states" }],
  }));
  assert.equal(result.status, "teacher-review");
  assert.equal(result.issues[0].code, "activity-blueprint-invalid");
});

test("requires telemetry to stay inside the supported numeric range", () => {
  const result = pipeline.completeLearnerAssessmentPipeline(input(submittedRuntime(), {
    responseTimeMsByQuestion: { [approvedQuestion.id]: -1 },
  }));
  assert.equal(result.status, "needs-review");
  assert.equal(result.issues[0].code, "invalid-response-time");
});


test("rejects a question skill that is not mapped onto the linked activity exercise", () => {
  const result = pipeline.completeLearnerAssessmentPipeline(input(submittedRuntime(), {
    questionLinks: [{ questionId: approvedQuestion.id, sourceBlockId: "exercise-states", skillId: "unsupported-skill" }],
  }));
  assert.equal(result.status, "teacher-review");
  assert.ok(result.issues.some(issue => issue.code === "question-exercise-skill-map-invalid"));
});


test("requires the approved bank batch to match the exact pinned question set", () => {
  const extraQuestion = question({ id: "question-not-in-attempt", version: 1 });
  const extraLink = {
    questionId: extraQuestion.id,
    sourceBlockId: "exercise-states",
    skillId: "matter-states",
  };
  const withExtra = pipeline.completeLearnerAssessmentPipeline(input(submittedRuntime(), {
    approvedQuestions: [approvedQuestion, extraQuestion],
    questionLinks: [...links, extraLink],
  }));
  assert.equal(withExtra.status, "needs-review");
  assert.equal(withExtra.issues[0].code, "invalid-approved-question-batch");

  const missingPinned = pipeline.completeLearnerAssessmentPipeline(input(submittedRuntime(), {
    approvedQuestions: [],
    questionLinks: [],
  }));
  assert.equal(missingPinned.status, "needs-review");
  assert.equal(missingPinned.issues[0].code, "invalid-approved-question-batch");
});
