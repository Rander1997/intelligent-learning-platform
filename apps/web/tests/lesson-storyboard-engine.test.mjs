import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const engine = await loadTypeScriptModule(new URL("../src/lib/lesson-storyboard-engine.ts", import.meta.url));
const citation = { sourceId: "book-1", sourceTitle: "الكتاب", pageNumber: 12 };
const lesson = {
  schemaVersion: "universal-lesson/1.0",
  id: "lesson-1",
  status: "draft",
  curriculum: { subjectId: "science", subjectTitle: "العلوم", language: "ar", textbookIds: ["book-1"] },
  title: "الدرس الأول",
  learningObjectives: ["فهم المفهوم"],
  capabilities: ["explanation", "diagrams", "practice"],
  blocks: [
    { id: "intro", type: "explanation", title: "المفهوم", body: "نص الكتاب", citations: [citation] },
    { id: "figure", type: "diagram", title: "الرسم", description: "رسم الكتاب", citations: [citation] },
    { id: "example", type: "worked-example", prompt: "مثال الكتاب", steps: ["الخطوة الأولى"], citations: [citation] },
    { id: "exercise", type: "exercise", prompt: "تدريب الكتاب", citations: [citation] },
  ],
  review: { required: true },
};

test("creates a deterministic storyboard with one source-linked scene per authored block", () => {
  const plan = engine.createLessonStoryboardPlan(lesson);
  assert.equal(plan.lessonId, lesson.id);
  assert.equal(plan.sourceBlockCount, 4);
  assert.equal(plan.coveredBlockCount, 4);
  assert.deepEqual(plan.scenes.map((scene) => scene.kind), [
    "orientation", "concept-explanation", "diagram-exploration", "worked-example", "practice",
  ]);
  assert.ok(plan.scenes.every((scene) => scene.sourceBlockIds.length > 0));
  assert.equal(engine.isLessonStoryboardReady(plan), true);
});

test("keeps the original lesson block IDs and citation pages without inventing teaching content", () => {
  const plan = engine.createLessonStoryboardPlan(lesson);
  const sourceScenes = plan.scenes.filter((scene) => scene.sourceBlockIds[0] !== "intro" || scene.kind !== "orientation");
  assert.deepEqual(sourceScenes.map((scene) => scene.sourceBlockIds[0]), ["intro", "figure", "example", "exercise"]);
  assert.ok(plan.scenes.every((scene) => scene.citationKeys.includes("book-1:p12")));
  assert.equal(lesson.blocks[3].prompt, "تدريب الكتاب");
});

test("marks practice and source analysis as learner-action scenes", () => {
  const plan = engine.createLessonStoryboardPlan({
    ...lesson,
    blocks: [
      ...lesson.blocks,
      { id: "source", type: "source-analysis", sourceText: "مقتطف", questions: ["سؤال من المصدر"], citations: [citation] },
    ],
  });
  assert.equal(plan.scenes.find((scene) => scene.sourceBlockIds.includes("exercise")).requiresLearnerAction, true);
  assert.equal(plan.scenes.find((scene) => scene.sourceBlockIds.includes("source")).requiresLearnerAction, true);
});

test("rejects readiness when a source block has no citation", () => {
  const plan = engine.createLessonStoryboardPlan({
    ...lesson,
    blocks: [{ ...lesson.blocks[0], citations: [] }],
  });
  assert.ok(plan.issues.some((issue) => issue.code === "source-citation-missing"));
  assert.equal(engine.isLessonStoryboardReady(plan), false);
});

test("reports duplicate source IDs instead of silently duplicating scenes", () => {
  const plan = engine.createLessonStoryboardPlan({
    ...lesson,
    blocks: [lesson.blocks[0], { ...lesson.blocks[1], id: "intro" }],
  });
  assert.ok(plan.issues.some((issue) => issue.code === "duplicate-source-block"));
  assert.equal(engine.isLessonStoryboardReady(plan), false);
});

test("fails closed for an empty or malformed lesson", () => {
  const plan = engine.createLessonStoryboardPlan({ id: "broken", blocks: [] });
  assert.equal(plan.scenes.length, 0);
  assert.equal(engine.isLessonStoryboardReady(plan), false);
});

test("uses a subject-neutral mapping for language, experiment, map, timeline, media and custom blocks", () => {
  const blocks = [
    { id: "vocab", type: "vocabulary", term: "word", citations: [citation] },
    { id: "lab", type: "experiment", procedure: ["step"], citations: [citation] },
    { id: "map", type: "map", description: "map", citations: [citation] },
    { id: "time", type: "timeline", events: [{ title: "event" }], citations: [citation] },
    { id: "media", type: "media", mediaType: "image", assetRef: "asset:1", citations: [citation] },
    { id: "custom", type: "custom", renderer: "custom-view", payload: {}, citations: [citation] },
  ];
  const plan = engine.createLessonStoryboardPlan({ ...lesson, blocks });
  assert.deepEqual(plan.scenes.map((scene) => scene.kind), [
    "vocabulary", "experiment", "map-exploration", "timeline-exploration", "media-context", "authored-activity",
  ]);
  assert.equal(engine.isLessonStoryboardReady(plan), true);
});

test("rejects forged or internally inconsistent storyboard scene registries", () => {
  const valid = engine.createLessonStoryboardPlan(lesson);
  assert.equal(engine.isLessonStoryboardReady(valid), true);
  const duplicateScene = { ...valid, scenes: [...valid.scenes, valid.scenes[1]] };
  assert.equal(engine.isLessonStoryboardReady(duplicateScene), false);
  const foreignBlock = { ...valid, scenes: valid.scenes.map((scene, index) =>
    index === 1 ? { ...scene, id: "scene:invented", sourceBlockIds: ["invented"] } : scene) };
  assert.equal(engine.isLessonStoryboardReady(foreignBlock), false);
  const missingCitation = { ...valid, scenes: valid.scenes.map((scene, index) =>
    index === 1 ? { ...scene, citationKeys: [] } : scene) };
  assert.equal(engine.isLessonStoryboardReady(missingCitation), false);
});

test("fails closed for malformed storyboard objects instead of throwing", () => {
  assert.equal(engine.isLessonStoryboardReady(null), false);
  assert.equal(engine.isLessonStoryboardReady({ schemaVersion: "lesson-storyboard/1.0", lessonId: "x" }), false);
});

test("rejects forged pacing, learner-action flags, and transition order", () => {
  const valid = engine.createLessonStoryboardPlan(lesson);
  const badDuration = { ...valid, scenes: valid.scenes.map((scene, index) =>
    index === 1 ? { ...scene, suggestedDurationMs: 1 } : scene) };
  assert.equal(engine.isLessonStoryboardReady(badDuration), false);

  const missingAction = { ...valid, scenes: valid.scenes.map((scene) =>
    scene.kind === "practice" ? { ...scene, requiresLearnerAction: false } : scene) };
  assert.equal(engine.isLessonStoryboardReady(missingAction), false);

  const wrongTransition = { ...valid, scenes: valid.scenes.map((scene) =>
    scene.kind === "practice" ? { ...scene, transition: "direct" } : scene) };
  assert.equal(engine.isLessonStoryboardReady(wrongTransition), false);

  const displacedOrientation = { ...valid, scenes: [
    ...valid.scenes.slice(1), valid.scenes[0],
  ] };
  assert.equal(engine.isLessonStoryboardReady(displacedOrientation), false);
});

test("bounds storyboard registries and rejects oversized scene metadata", () => {
  const valid = engine.createLessonStoryboardPlan(lesson);
  assert.equal(engine.isLessonStoryboardReady({ ...valid, sourceBlockCount: 1001, coveredBlockCount: 1001 }), false);
  const oversizedTitle = { ...valid, scenes: valid.scenes.map((scene, index) =>
    index === 1 ? { ...scene, title: "x".repeat(301) } : scene) };
  assert.equal(engine.isLessonStoryboardReady(oversizedTitle), false);
});

