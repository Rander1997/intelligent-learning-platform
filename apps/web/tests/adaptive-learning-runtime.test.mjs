import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const engine = await loadTypeScriptModule(new URL("../src/lib/adaptive-learning-runtime.ts", import.meta.url));
const lesson = {
  schemaVersion: "universal-lesson/1.0", id: "lesson-1", status: "approved",
  curriculum: { subjectId: "science", subjectTitle: "Science", language: "ar", textbookIds: ["book-1"] },
  title: "درس تجريبي", learningObjectives: ["فهم الفكرة"], capabilities: ["explanation", "practice"],
  review: { required: false },
  blocks: [
    { id: "explain", type: "explanation", title: "الفكرة", body: "شرح موثق", citations: [{ sourceId: "book-1", sourceTitle: "الكتاب", pageNumber: 10 }] },
    { id: "diagram", type: "diagram", title: "الرسم", description: "رسم موثق", citations: [{ sourceId: "book-1", sourceTitle: "الكتاب", pageNumber: 11 }] },
    { id: "exercise", type: "exercise", prompt: "سؤال من الكتاب", citations: [{ sourceId: "book-1", sourceTitle: "الكتاب", pageNumber: 12 }] },
  ],
};
const items = [
  { id: "q1", lessonId: "lesson-1", skillId: "skill-a", sourceBlockId: "exercise", citationKeys: ["book-1:p12"], approved: true },
  { id: "q2", lessonId: "lesson-1", skillId: "skill-b", sourceBlockId: "exercise", citationKeys: ["book-1:p12"], approved: true },
];
const base = { learnerId: "learner-1", now: "2026-12-27T12:00:00.000Z", lesson, contentScope: "official-curriculum", attempts: [], assessmentItems: items };
const attempt = (overrides = {}) => ({ id: "a1", learnerId: "learner-1", itemId: "q1", occurredAt: "2026-12-27T10:00:00.000Z", result: "incorrect", assistance: "none", sourceBlockIds: ["exercise"], ...overrides });

test("starts with an independent assessment selected only from the approved item bank", () => {
  const plan = engine.createAdaptiveLearningRuntime(base);
  assert.equal(plan.stepKind, "practice");
  assert.deepEqual(plan.selectedAssessmentItemIds, ["q1", "q2"]);
  assert.equal(plan.adaptivePlan.action, "independent-check");
});
test("uses the visual storyboard for an explicitly diagnosed representation difficulty", () => {
  const plan = engine.createAdaptiveLearningRuntime({ ...base, attempts: [attempt({ diagnosedError: "representation", sourceBlockIds: ["exercise", "diagram"] })] });
  assert.equal(plan.stepKind, "teach-source-scenes");
  assert.ok(plan.selectedScenes.some((scene) => scene.sourceBlockIds.includes("diagram")));
  assert.equal(plan.adaptivePlan.action, "visual-revisit");
});
test("does not infer a misconception from an unexplained wrong answer", () => {
  const plan = engine.createAdaptiveLearningRuntime({ ...base, attempts: [attempt()] });
  assert.equal(plan.adaptivePlan.action, "targeted-practice");
  assert.equal(plan.stepKind, "practice");
});
test("never counts a hint-assisted correct answer as independent mastery", () => {
  const plan = engine.createAdaptiveLearningRuntime({ ...base, attempts: [attempt({ result: "correct", assistance: "hint" })] });
  assert.equal(plan.adaptivePlan.masteryEstablished, false);
  assert.equal(plan.adaptivePlan.action, "independent-recheck");
});

test("schedules a spaced check instead of blocking when the only approved item is not due yet", () => {
  const singleItemBase = { ...base, assessmentItems: [items[0]] };
  const plan = engine.createAdaptiveLearningRuntime({
    ...singleItemBase,
    attempts: [attempt({ result: "correct", occurredAt: "2026-12-27T11:00:00.000Z" })],
  });
  assert.equal(plan.stepKind, "review-scheduled");
  assert.deepEqual(plan.selectedAssessmentItemIds, []);
  assert.equal(plan.practiceSequence?.nextDueAt, "2026-12-28T11:00:00.000Z");
  assert.deepEqual(plan.issues, []);
});
test("rejects an unapproved lesson before creating any learner step", () => {
  const plan = engine.createAdaptiveLearningRuntime({ ...base, lesson: { ...lesson, status: "draft" } });
  assert.equal(plan.stepKind, "teacher-review");
  assert.ok(plan.issues.length);
});
test("rejects an assessment item whose citation is not on its source exercise block", () => {
  const plan = engine.createAdaptiveLearningRuntime({ ...base, assessmentItems: [{ ...items[0], citationKeys: ["other-book:p99"] }] });
  assert.equal(plan.stepKind, "teacher-review");
});
test("rejects assessment items that point to non-exercise blocks", () => {
  const plan = engine.createAdaptiveLearningRuntime({ ...base, assessmentItems: [{ ...items[0], sourceBlockId: "diagram", citationKeys: ["book-1:p11"] }] });
  assert.equal(plan.stepKind, "teacher-review");
});
test("rejects cross-learner, future-dated, and unregistered question attempts", () => {
  for (const bad of [
    attempt({ learnerId: "learner-2" }),
    attempt({ occurredAt: "2026-12-28T10:00:00.000Z" }),
    attempt({ itemId: "outside-question" }),
  ]) {
    const plan = engine.createAdaptiveLearningRuntime({ ...base, attempts: [bad] });
    assert.equal(plan.stepKind, "teacher-review");
  }
});
test("rejects duplicate source blocks and missing citations", () => {
  const duplicate = { ...lesson, blocks: [...lesson.blocks, lesson.blocks[0]] };
  const missing = { ...lesson, blocks: lesson.blocks.map((block) => block.id === "diagram" ? { ...block, citations: [] } : block) };
  for (const invalidLesson of [duplicate, missing]) {
    const plan = engine.createAdaptiveLearningRuntime({ ...base, lesson: invalidLesson });
    assert.equal(plan.stepKind, "teacher-review");
  }
});
test("validates its own plan against the exact same input and detects tampering", () => {
  const plan = engine.createAdaptiveLearningRuntime(base);
  assert.equal(engine.isAdaptiveLearningRuntimePlanSafe(plan, base), true);
  assert.equal(engine.isAdaptiveLearningRuntimePlanSafe({ ...plan, selectedAssessmentItemIds: ["outside"] }, base), false);
});
test("keeps uploaded-PDF scope explicit and separate from official curriculum scope", () => {
  const plan = engine.createAdaptiveLearningRuntime({ ...base, contentScope: "learner-upload" });
  assert.equal(plan.contentScope, "learner-upload");
  assert.equal(plan.stepKind, "practice");
});

test("rejects malformed attempt payloads without throwing", () => {
  const malformed = { ...attempt(), sourceBlockIds: null };
  const plan = engine.createAdaptiveLearningRuntime({ ...base, attempts: [malformed] });
  assert.equal(plan.stepKind, "teacher-review");
  assert.ok(plan.issues.length);
});

test("keeps a mastered learner mastered when no item is due yet", () => {
  const attempts = [
    attempt({ id: "master-1", itemId: "q1", result: "correct", occurredAt: "2026-12-27T11:00:00.000Z" }),
    attempt({ id: "master-2", itemId: "q2", result: "correct", occurredAt: "2026-12-26T12:30:00.000Z" }),
  ];
  const plan = engine.createAdaptiveLearningRuntime({ ...base, attempts });
  assert.equal(plan.adaptivePlan.masteryEstablished, true);
  assert.equal(plan.stepKind, "mastered");
  assert.deepEqual(plan.selectedAssessmentItemIds, []);
});
test("classifies due spaced retrieval separately from new learning after mastery", () => {
  const attempts = [
    attempt({ id: "master-1", itemId: "q1", result: "correct", occurredAt: "2026-12-20T11:00:00.000Z" }),
    attempt({ id: "master-2", itemId: "q2", result: "correct", occurredAt: "2026-12-21T11:30:00.000Z" }),
  ];
  const plan = engine.createAdaptiveLearningRuntime({ ...base, attempts });
  assert.equal(plan.adaptivePlan.masteryEstablished, true);
  assert.equal(plan.stepKind, "review-due");
  assert.ok(plan.practiceSequence?.selected.every((item) => item.priority === "overdue-review"));
});
