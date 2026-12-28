import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const gate = await loadTypeScriptModule(new URL("../src/lib/lesson-teaching-flow.ts", import.meta.url));
const lesson = {
  schemaVersion: "universal-lesson/1.0",
  id: "lesson-1",
  status: "draft",
  curriculum: { subjectId: "science", subjectTitle: "Science", language: "ar", textbookIds: ["book-1"] },
  title: "درس تجريبي",
  learningObjectives: ["فهم المفهوم", "تطبيق المفهوم"],
  capabilities: ["explanation", "practice"],
  blocks: [
    { id: "explain-1", type: "explanation", body: "شرح من المصدر", citations: [{ sourceId: "book-1", sourceTitle: "الكتاب", pageNumber: 4 }] },
    { id: "example-1", type: "worked-example", prompt: "مثال", steps: ["الخطوة الأولى"], citations: [{ sourceId: "book-1", sourceTitle: "الكتاب", pageNumber: 5 }] },
    { id: "exercise-1", type: "exercise", prompt: "تدريب", answerKey: "الإجابة", citations: [{ sourceId: "book-1", sourceTitle: "الكتاب", pageNumber: 6 }] },
  ],
  review: { required: true },
};
const presentation = {
  schemaVersion: "lesson-presentation/1.0",
  lessonId: "lesson-1",
  scenes: [
    { id: "scene-1", title: "التمهيد", durationMs: 3000, transitionIn: { type: "cut", durationMs: 0 }, visuals: [] },
    { id: "scene-2", title: "الشرح", durationMs: 5000, transitionIn: { type: "fade", durationMs: 300 }, visuals: [{ id: "v1", type: "text", sourceBlockIds: ["explain-1"] }] },
    { id: "scene-3", title: "المثال", durationMs: 5000, transitionIn: { type: "cut", durationMs: 0 }, visuals: [{ id: "v2", type: "text", sourceBlockIds: ["example-1"] }] },
    { id: "scene-4", title: "التدريب", durationMs: 5000, transitionIn: { type: "cut", durationMs: 0 }, visuals: [{ id: "v3", type: "text", sourceBlockIds: ["exercise-1"] }] },
    { id: "scene-5", title: "الخلاصة", durationMs: 3000, transitionIn: { type: "cut", durationMs: 0 }, visuals: [{ id: "v4", type: "text", sourceBlockIds: ["explain-1"] }] },
  ],
};
const beat = (id, sceneId, kind, sourceBlockIds, objectiveIndexes) => ({ id, sceneId, kind, sourceBlockIds, objectiveIndexes });
const flow = {
  schemaVersion: "rander-teaching-flow/1.0",
  lessonId: "lesson-1",
  beats: [
    beat("b1", "scene-1", "orientation", ["explain-1"], [0]),
    beat("b2", "scene-2", "explanation", ["explain-1"], [0]),
    beat("b3", "scene-3", "worked-example", ["example-1"], [1]),
    beat("b4", "scene-4", "knowledge-check", ["exercise-1"], [1]),
    beat("b5", "scene-5", "recap", ["explain-1"], [0, 1]),
  ],
};

test("accepts a complete source-aligned teaching sequence without authorizing publication", () => {
  const report = gate.inspectLessonTeachingFlow(lesson, presentation, flow);
  assert.equal(report.readyForTeacherReview, true);
  assert.equal(report.publishable, false);
  assert.equal(report.sceneCoverage, 1);
  assert.equal(report.objectiveCoverage, 1);
  assert.deepEqual(report.issues, []);
});

test("blocks a visual whose evidence is outside the current teaching beat", () => {
  const changed = structuredClone(presentation);
  changed.scenes[1].visuals[0].sourceBlockIds = ["example-1"];
  const report = gate.inspectLessonTeachingFlow(lesson, changed, flow);
  assert.ok(report.issues.some((issue) => issue.code === "visual-source-outside-beat"));
});

test("blocks an uncovered learning objective", () => {
  const changed = structuredClone(flow);
  changed.beats = changed.beats.map((item) => ({ ...item, objectiveIndexes: [0] }));
  const report = gate.inspectLessonTeachingFlow(lesson, presentation, changed);
  assert.ok(report.issues.some((issue) => issue.code === "uncovered-objective"));
});

test("blocks an invented source block and an exercise scene without an exercise source", () => {
  const changed = structuredClone(flow);
  changed.beats[3].sourceBlockIds = ["invented"];
  const report = gate.inspectLessonTeachingFlow(lesson, presentation, changed);
  assert.ok(report.issues.some((issue) => issue.code === "unknown-source-block"));
  const noExercise = structuredClone(flow);
  noExercise.beats[3].sourceBlockIds = ["explain-1"];
  const second = gate.inspectLessonTeachingFlow(lesson, presentation, noExercise);
  assert.ok(second.issues.some((issue) => issue.code === "practice-beat-without-exercise-source"));
});

test("blocks duplicate scene assignments, duplicate sources and duplicate beat identifiers", () => {
  const changed = structuredClone(flow);
  changed.beats[1].id = changed.beats[0].id;
  changed.beats[1].sceneId = changed.beats[0].sceneId;
  changed.beats[1].sourceBlockIds = ["explain-1", "explain-1"];
  const report = gate.inspectLessonTeachingFlow(lesson, presentation, changed);
  assert.ok(report.issues.some((issue) => issue.code === "duplicate-beat-id"));
  assert.ok(report.issues.some((issue) => issue.code === "duplicate-scene-assignment"));
  assert.ok(report.issues.some((issue) => issue.code === "duplicate-source-block"));
});

test("requires explicit visual evidence and keeps recap last", () => {
  const changed = structuredClone(flow);
  changed.beats[2].kind = "visual-demonstration";
  changed.beats[2].sceneId = "scene-1";
  changed.beats[3].kind = "recap";
  changed.beats[4].kind = "explanation";
  const report = gate.inspectLessonTeachingFlow(lesson, presentation, changed);
  assert.ok(report.issues.some((issue) => issue.code === "visual-beat-without-visual"));
  assert.ok(report.issues.some((issue) => issue.code === "recap-not-last"));
});

test("returns a structured failure for malformed inputs and mismatched lesson identity", () => {
  assert.equal(gate.inspectLessonTeachingFlow(lesson, presentation, null).readyForTeacherReview, false);
  const changed = { ...presentation, lessonId: "another-lesson" };
  assert.ok(gate.inspectLessonTeachingFlow(lesson, changed, flow).issues.some((issue) => issue.code === "lesson-mismatch"));
});

test("warns when the teaching sequence omits a recap or a comprehension check", () => {
  const changed = structuredClone(flow);
  changed.beats = changed.beats.filter((item) => item.kind !== "recap" && item.kind !== "knowledge-check");
  changed.beats = changed.beats.slice(0, 3);
  const changedPresentation = { ...presentation, scenes: presentation.scenes.slice(0, 3) };
  const report = gate.inspectLessonTeachingFlow(lesson, changedPresentation, changed);
  assert.equal(report.readyForTeacherReview, true);
  assert.equal(report.warnings.length, 2);
});

test("blocks malformed visual evidence instead of silently skipping it", () => {
  const changed = structuredClone(presentation);
  changed.scenes[1].visuals[0] = { id: "v1", type: "text", sourceBlockIds: "explain-1" };
  const report = gate.inspectLessonTeachingFlow(lesson, changed, flow);
  assert.ok(report.issues.some((issue) => issue.code === "invalid-visual-evidence"));
  assert.equal(report.readyForTeacherReview, false);
});

test("blocks duplicate objective assignments within one teaching beat", () => {
  const changed = structuredClone(flow);
  changed.beats[1].objectiveIndexes = [0, 0];
  const report = gate.inspectLessonTeachingFlow(lesson, presentation, changed);
  assert.ok(report.issues.some((issue) => issue.code === "duplicate-objective-index"));
  assert.equal(report.readyForTeacherReview, false);
});

test("blocks duplicate visual identifiers within a scene", () => {
  const changed = structuredClone(presentation);
  changed.scenes[1].visuals.push({ ...changed.scenes[1].visuals[0] });
  const report = gate.inspectLessonTeachingFlow(lesson, changed, flow);
  assert.ok(report.issues.some((issue) => issue.code === "invalid-visual-evidence"));
});



test("unknown scene assignments do not inflate scene coverage", () => {
  const changed = structuredClone(flow);
  changed.beats[0].sceneId = "missing-scene";
  const report = gate.inspectLessonTeachingFlow(lesson, presentation, changed);
  assert.ok(report.issues.some((issue) => issue.code === "unknown-scene"));
  assert.equal(report.sceneCoverage, 4 / 5);
  assert.ok(report.sceneCoverage <= 1);
});
