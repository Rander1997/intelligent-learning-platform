import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const engine = await loadTypeScriptModule(new URL("../src/lib/learner-guidance-runtime.ts", import.meta.url));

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
const items = [{ id: "q1", lessonId: "lesson-1", skillId: "skill-a", sourceBlockId: "exercise", citationKeys: ["book-1:p12"], approved: true }];
const input = {
  learnerId: "learner-1", now: "2026-12-29T12:00:00.000Z", lesson,
  contentScope: "official-curriculum", attempts: [], assessmentItems: items,
};
const assessment = (overrides = {}) => ({
  accepted: true, learnerId: "learner-1",
  assessments: [{ learnerId: "learner-1", skillId: "skill-a" }],
  recommendations: [{
    action: "reteach", skillId: "skill-a", priority: 100, reason: "راجع المصدر",
    sourceBlockIds: ["diagram", "explain"], dueAt: null,
  }],
  ...overrides,
});

test("connects a learner recommendation only to cited scenes in the current approved lesson", () => {
  const plan = engine.createLearnerGuidanceRuntime(assessment(), input, "skill-a");
  assert.equal(plan.accepted, true);
  assert.equal(plan.runtime.lessonId, "lesson-1");
  assert.ok(plan.sourceScenes.length > 0);
  assert.ok(plan.sourceScenes.every(scene => scene.sourceBlockIds.some(id => ["diagram", "explain"].includes(id))));
  assert.equal(engine.isLearnerGuidanceRuntimePlanSafe(plan, assessment(), input, "skill-a"), true);
});

test("rejects evidence belonging to another learner", () => {
  const plan = engine.createLearnerGuidanceRuntime(assessment({ learnerId: "learner-2" }), input, "skill-a");
  assert.equal(plan.accepted, false);
  assert.equal(plan.runtime, null);
});

test("rejects a stale recommendation that references a block outside the current lesson", () => {
  const stale = assessment({
    recommendations: [{ action: "reteach", skillId: "skill-a", priority: 100, reason: "راجع", sourceBlockIds: ["removed-block"], dueAt: null }],
  });
  const plan = engine.createLearnerGuidanceRuntime(stale, input, "skill-a");
  assert.equal(plan.accepted, false);
  assert.match(plan.issues[0], /كتلة مصدر غير موجودة/);
});

test("rejects ambiguous or missing skill recommendations", () => {
  const missing = assessment({ recommendations: [] });
  const duplicate = assessment({ recommendations: [assessment().recommendations[0], assessment().recommendations[0]] });
  assert.equal(engine.createLearnerGuidanceRuntime(missing, input, "skill-a").accepted, false);
  assert.equal(engine.createLearnerGuidanceRuntime(duplicate, input, "skill-a").accepted, false);
});

test("rejects an unapproved lesson even when the evidence recommendation is valid", () => {
  const plan = engine.createLearnerGuidanceRuntime(assessment(), {
    ...input, lesson: { ...lesson, status: "draft" },
  }, "skill-a");
  assert.equal(plan.accepted, false);
});

test("detects tampering with the selected source scenes", () => {
  const plan = engine.createLearnerGuidanceRuntime(assessment(), input, "skill-a");
  assert.equal(engine.isLearnerGuidanceRuntimePlanSafe({ ...plan, sourceScenes: [] }, assessment(), input, "skill-a"), false);
});
