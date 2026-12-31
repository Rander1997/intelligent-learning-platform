import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const recovery = await loadTypeScriptModule(new URL("../src/lib/scaffolded-error-recovery-engine.ts", import.meta.url));
const traceability = await loadTypeScriptModule(new URL("../src/lib/learner-diagnosis-source-traceability.ts", import.meta.url));
const factory = await loadTypeScriptModule(new URL("../src/lib/lesson-factory.ts", import.meta.url));

function lesson() {
  const source = {
    schemaVersion: "textbook-extraction/1.0", reviewStatus: "reviewed",
    source: { title: "Science Student Book", subject: "Science", grade: "Grade 7", bookRole: "student", edition: "2026" },
    extraction: { pages: [{ pageNumber: 12, text: "Photosynthesis is the process by which green plants make food.", extractionMethod: "native" }] },
  };
  return factory.convertGeneratedDraftToUniversalLesson(factory.buildLessonDraft(source), {
    subjectId: "science", language: "en", learningObjectives: ["Explain photosynthesis."],
  });
}

function diagnosis(sourceRef, overrides = {}) {
  return {
    schemaVersion: "learner-error-diagnosis/1.0", attemptId: "attempt-1",
    subjectId: "science", skillId: "photosynthesis", status: "confirmed",
    primaryCategory: "conceptual", explanation: "The learner confuses the source-defined process.",
    confidence: 0.96,
    evidence: [{ evidenceId: "step-1", observed: "Plants obtain food from soil.",
      expected: "Identify the process described in the selected lesson.", sourceRef }],
    alternatives: [],
    intervention: { kind: "clarifying-question", learningTarget: "Identify the process.",
      instruction: "Re-read the cited passage and explain it.", successSignal: "Explain independently.",
      maxHintLevel: 2, requireIndependentRetry: true },
    reviewRequired: false, ...overrides,
  };
}

test("creates a source-linked bounded recovery plan for confirmed diagnosis", () => {
  const activeLesson = lesson();
  const result = recovery.createScaffoldedRecoveryPlan(diagnosis(activeLesson.blocks[0].id), activeLesson);
  assert.equal(result.ok, true);
  assert.equal(result.plan.stage, "clarify");
  assert.deepEqual(result.plan.sourceRefs, [activeLesson.blocks[0].id]);
  assert.equal(result.plan.independentRetryRequired, true);
});

test("blocks plans when evidence points outside the selected lesson", () => {
  const result = recovery.createScaffoldedRecoveryPlan(diagnosis("other-edition:page:99"), lesson());
  assert.equal(result.ok, false);
  assert.equal(result.code, "untraceable-evidence");
});

test("low-confidence tentative diagnosis requiring review cannot start an automatic plan", () => {
  const activeLesson = lesson();
  const result = recovery.createScaffoldedRecoveryPlan(diagnosis(activeLesson.blocks[0].id,
    { status: "tentative", confidence: 0.7, reviewRequired: true }), activeLesson);
  assert.equal(result.ok, false);
});

test("a successful clarification advances tentative diagnosis to reflection", () => {
  const activeLesson = lesson();
  const tentative = diagnosis(activeLesson.blocks[0].id,
    { status: "tentative", confidence: 0.9, reviewRequired: false });
  const result = recovery.createScaffoldedRecoveryPlan(tentative, activeLesson);
  assert.equal(result.ok, true);
  assert.equal(result.plan.stage, "clarify");
  const advanced = recovery.advanceScaffoldedRecovery(result.plan, { type: "clarification-provided", resolved: true, learnerRestatement: "The process uses light to make food.", sourceRefs: [activeLesson.blocks[0].id] });
  assert.equal(advanced.ok, true);
  assert.equal(advanced.plan.stage, "reflect");
});

test("unlinked tentative evidence cannot proceed from clarification into treatment", () => {
  const activeLesson = lesson();
  const tentative = diagnosis(undefined,
    { status: "tentative", confidence: 0.9, reviewRequired: false });
  const result = recovery.createScaffoldedRecoveryPlan(tentative, activeLesson);
  assert.equal(result.ok, true);
  assert.equal(result.plan.stage, "clarify");
  const advanced = recovery.advanceScaffoldedRecovery(result.plan,
    { type: "clarification-provided", resolved: true, learnerRestatement: "Plants make food through the process in the passage.", sourceRefs: [activeLesson.blocks[0].id] });
  assert.equal(advanced.ok, true);
  assert.equal(advanced.plan.stage, "teacher-review");
});

test("assisted success never counts as independent recovery or reduces hints", () => {
  const activeLesson = lesson();
  const result = recovery.createScaffoldedRecoveryPlan(diagnosis(activeLesson.blocks[0].id), activeLesson);
  const clarified = recovery.advanceScaffoldedRecovery(result.plan, { type: "clarification-provided", resolved: true, learnerRestatement: "I confused the source of plant food.", sourceRefs: [activeLesson.blocks[0].id] });
  const hinted = recovery.advanceScaffoldedRecovery(clarified.plan, { type: "request-hint" });
  assert.equal(hinted.plan.hintLevel, 1);
  const assisted = recovery.advanceScaffoldedRecovery(hinted.plan, { type: "retry-result", correct: true, independent: false });
  assert.equal(assisted.plan.assistedSuccessCount, 1);
  assert.equal(assisted.plan.independentCorrectCount, 0);
  assert.equal(assisted.plan.hintLevel, 1);
  assert.equal(assisted.plan.stage, "independent-retry");
});

test("independent correct retry closes the loop for a spaced check, not mastery", () => {
  const activeLesson = lesson();
  const result = recovery.createScaffoldedRecoveryPlan(diagnosis(activeLesson.blocks[0].id), activeLesson);
  const clarified = recovery.advanceScaffoldedRecovery(result.plan, { type: "clarification-provided", resolved: true, learnerRestatement: "I now understand the cited process.", sourceRefs: [activeLesson.blocks[0].id] });
  const completed = recovery.advanceScaffoldedRecovery(clarified.plan, { type: "retry-result", correct: true, independent: true });
  assert.equal(completed.plan.stage, "ready-for-spaced-check");
  assert.equal(completed.plan.independentCorrectCount, 1);
  assert.match(completed.notices[0], /لا تعلن الإتقان/);
  assert.equal(recovery.advanceScaffoldedRecovery(completed.plan, { type: "request-hint" }).ok, false);
});

test("incorrect independent retry is tracked and escalates after the hint budget", () => {
  const activeLesson = lesson();
  let plan = recovery.createScaffoldedRecoveryPlan(diagnosis(activeLesson.blocks[0].id, { intervention: { kind: "clarifying-question", learningTarget: "Identify the process.", instruction: "Re-read the cited passage and explain it.", successSignal: "Explain independently.", maxHintLevel: 1, requireIndependentRetry: true } }), activeLesson).plan;
  plan = recovery.advanceScaffoldedRecovery(plan, { type: "clarification-provided", resolved: true, learnerRestatement: "I confused the process.", sourceRefs: [activeLesson.blocks[0].id] }).plan;
  plan = recovery.advanceScaffoldedRecovery(plan, { type: "retry-result", correct: false, independent: true }).plan;
  assert.equal(plan.independentIncorrectCount, 1);
  plan = recovery.advanceScaffoldedRecovery(plan, { type: "request-hint" }).plan;
  plan = recovery.advanceScaffoldedRecovery(plan, { type: "retry-result", correct: false, independent: true }).plan;
  assert.equal(plan.stage, "teacher-review");
});

test("rejects malformed events and tampered plans", () => {
  const activeLesson = lesson();
  const plan = recovery.createScaffoldedRecoveryPlan(diagnosis(activeLesson.blocks[0].id), activeLesson).plan;
  assert.equal(recovery.advanceScaffoldedRecovery({ ...plan, hintLevel: 99 }, { type: "request-hint" }).code, "invalid-plan");
  assert.equal(recovery.advanceScaffoldedRecovery(plan, { type: "retry-result", correct: "yes", independent: true }).code, "invalid-event");
  assert.equal(recovery.advanceScaffoldedRecovery(plan, { type: "clarification-provided", resolved: true, learnerRestatement: "", sourceRefs: [] }).code, "invalid-event");
});

test("does not permit an untraceable tentative diagnosis to become a recovery plan", () => {
  const tentative = diagnosis("wrong-source", { status: "tentative", confidence: 0.9 });
  const result = recovery.createScaffoldedRecoveryPlan(tentative, lesson());
  assert.equal(result.ok, false);
});

test("confirmed diagnoses require a source-linked learner restatement before hints or retries", () => {
  const activeLesson = lesson();
  const plan = recovery.createScaffoldedRecoveryPlan(diagnosis(activeLesson.blocks[0].id), activeLesson).plan;
  assert.equal(plan.stage, "clarify");
  assert.equal(recovery.advanceScaffoldedRecovery(plan, { type: "request-hint" }).ok, false);
  const noSource = recovery.advanceScaffoldedRecovery(plan, {
    type: "clarification-provided", resolved: true,
    learnerRestatement: "I think I understand now.", sourceRefs: ["foreign-source"],
  });
  assert.equal(noSource.plan.stage, "teacher-review");
});

test("question-only or missing clarification content cannot advance the recovery state", () => {
  const activeLesson = lesson();
  const plan = recovery.createScaffoldedRecoveryPlan(diagnosis(activeLesson.blocks[0].id), activeLesson).plan;
  const result = recovery.advanceScaffoldedRecovery(plan, {
    type: "clarification-provided", resolved: true, learnerRestatement: " ", sourceRefs: [activeLesson.blocks[0].id],
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, "invalid-event");
});
