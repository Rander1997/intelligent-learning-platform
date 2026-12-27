import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const bridge = await loadTypeScriptModule(new URL("../src/lib/assessment-ledger-bridge.ts", import.meta.url));
const ledgerEngine = await loadTypeScriptModule(new URL("../src/lib/learning-progress-ledger.ts", import.meta.url));
const now = "2026-12-27T12:00:00.000Z";
const lesson = {
  schemaVersion: "universal-lesson/1.0", id: "lesson-1", status: "approved",
  curriculum: { subjectId: "science", subjectTitle: "العلوم", language: "ar", textbookIds: ["book-1"] },
  title: "الخلية", learningObjectives: ["تمييز أجزاء الخلية"], capabilities: ["explanation", "practice"],
  blocks: [
    { id: "explain-1", type: "explanation", body: "أجزاء الخلية", citations: [{ sourceId: "book-1", sourceTitle: "كتاب الطالب", pageNumber: 8 }] },
    { id: "exercise-1", type: "exercise", prompt: "حدد أجزاء الخلية", skillIds: ["cell-structure"], citations: [{ sourceId: "book-1", sourceTitle: "كتاب الطالب", pageNumber: 8 }] }
  ],
  review: { required: false }
};
const feedback = overrides => ({
  schemaVersion: "assessment-feedback/1.0", attemptId: "attempt-1", verdict: "correct",
  assessmentMode: "answer-only", confidence: .96, summary: "إجابة صحيحة", nextStep: "تابع",
  reviewRequired: false,
  criteria: [{
    criterionId: "identify-parts", expectedEvidence: "تحديد الأجزاء",
    observedEvidence: "حدد الطالب الأجزاء", outcome: "met", sourceRefs: ["exercise-1"],
    evidenceType: "concept"
  }],
  ...overrides
});
const context = {
  learnerId: "learner-1", lessonId: "lesson-1", contentScope: "official-curriculum",
  actorId: "learner-1", itemId: "question-1", activitySourceBlockId: "exercise-1",
  occurredAt: "2020-01-01T11:59:00.000Z", recordedAt: "2020-01-01T12:00:00.000Z",
  assistance: "none", learningMode: "retrieval", responseTimeMs: 4200, selfConfidence: .8
};
const emptyLedger = () => ledgerEngine.createLearningProgressLedger({
  learnerId: "learner-1", lessonId: "lesson-1", contentScope: "official-curriculum", now
});

test("appends only finalized assessment with exact lesson-block evidence", () => {
  const result = bridge.appendFinalizedAssessmentToLedger(feedback(), lesson, emptyLedger(), context);
  assert.equal(result.accepted, true);
  assert.equal(result.append.status, "appended");
  assert.deepEqual(result.sourceBlockIds, ["exercise-1"]);
  const projected = ledgerEngine.projectLearningProgressToAdaptiveAttempts(result.append.ledger, {
    learnerId: "learner-1", lessonId: "lesson-1", contentScope: "official-curriculum", now
  });
  assert.equal(projected.attempts.length, 1);
  assert.equal(projected.attempts[0].learningMode, "retrieval");
  assert.equal(projected.attempts[0].responseTimeMs, 4200);
});

test("requires a direct block reference for every criterion, not only a book citation", () => {
  const result = bridge.appendFinalizedAssessmentToLedger(
    feedback({ criteria: [{ ...feedback().criteria[0], sourceRefs: ["book-1"] }] }),
    lesson, emptyLedger(), context
  );
  assert.equal(result.accepted, false);
});

test("rejects uncertain or review-required assessment feedback", () => {
  const result = bridge.appendFinalizedAssessmentToLedger(
    feedback({ confidence: .4, reviewRequired: true, verdict: "needs-review" }),
    lesson, emptyLedger(), context
  );
  assert.equal(result.accepted, false);
});

test("rejects a ledger belonging to another learner or lesson", () => {
  const other = ledgerEngine.createLearningProgressLedger({
    learnerId: "learner-2", lessonId: "lesson-1", contentScope: "official-curriculum", now
  });
  assert.equal(bridge.appendFinalizedAssessmentToLedger(feedback(), lesson, other, context).accepted, false);
});

test("identical assessment retry is idempotent", () => {
  const first = bridge.appendFinalizedAssessmentToLedger(feedback(), lesson, emptyLedger(), context);
  assert.equal(first.accepted, true);
  const retry = bridge.appendFinalizedAssessmentToLedger(feedback(), lesson, first.append.ledger, context);
  assert.equal(retry.accepted, true);
  assert.equal(retry.append.status, "duplicate");
  assert.equal(retry.append.ledger.events.length, 1);
});

test("same attempt ID with changed evidence is rejected as a conflict", () => {
  const first = bridge.appendFinalizedAssessmentToLedger(feedback(), lesson, emptyLedger(), context);
  const changed = bridge.appendFinalizedAssessmentToLedger(
    feedback(), lesson, first.append.ledger, { ...context, itemId: "different-question" }
  );
  assert.equal(changed.accepted, false);
});

test("rejects progress evidence from an unapproved lesson", () => {
  const result = bridge.appendFinalizedAssessmentToLedger(
    feedback(), { ...lesson, status: "draft" }, emptyLedger(), context
  );
  assert.equal(result.accepted, false);
});

test("requires every criterion to reference the approved activity exercise block", () => {
  const result = bridge.appendFinalizedAssessmentToLedger(
    feedback({ criteria: [{ ...feedback().criteria[0], sourceRefs: ["explain-1"] }] }),
    lesson, emptyLedger(), context
  );
  assert.equal(result.accepted, false);
});

test("rejects an activity source that is not an exercise block in the lesson", () => {
  const result = bridge.appendFinalizedAssessmentToLedger(
    feedback(), lesson, emptyLedger(), { ...context, activitySourceBlockId: "explain-1" }
  );
  assert.equal(result.accepted, false);
});
