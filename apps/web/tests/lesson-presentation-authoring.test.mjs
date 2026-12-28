import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const authoring = await loadTypeScriptModule(new URL("../src/lib/lesson-presentation-authoring.ts", import.meta.url));
const lesson = {
  schemaVersion: "universal-lesson/1.0", id: "lesson-1", status: "approved",
  curriculum: { subjectId: "science", subjectTitle: "Science", language: "ar", textbookIds: ["book-1"] },
  title: "درس تجريبي", learningObjectives: ["فهم الفكرة"], capabilities: ["explanation"],
  blocks: [{ id: "explain-1", type: "explanation", body: "نص من الكتاب",
    citations: [{ sourceId: "book-1", sourceTitle: "الكتاب", pageNumber: 12 }] }],
  review: { required: false, reviewedBy: "teacher", reviewedAt: "2026-01-01T00:00:00.000Z" },
};
const visual = (overrides = {}) => ({
  id: "title", type: "text", bounds: { x: 0.1, y: 0.1, width: 0.8, height: 0.2 },
  sourceBlockIds: ["explain-1"], altText: "عنوان", text: "عنوان الدرس", animations: [], ...overrides,
});
const scene = (overrides = {}) => ({
  id: "scene-1", title: "المشهد الأول", durationMs: 4000,
  transitionIn: { type: "cut", durationMs: 0 }, visuals: [visual()], ...overrides,
});
const presentation = () => ({ schemaVersion: "lesson-presentation/1.0", lessonId: lesson.id, scenes: [scene()] });

test("moves and resizes visual elements without allowing them outside the slide", () => {
  let value = presentation();
  let applied = authoring.applyPresentationEdit(lesson, value, { type: "move-visual", sceneId: "scene-1", visualId: "title", x: 0.9, y: -4 });
  assert.equal(applied.changed, true);
  value = applied.presentation;
  assert.equal(value.scenes[0].visuals[0].bounds.x, 0.2);
  assert.equal(value.scenes[0].visuals[0].bounds.y, 0);
  applied = authoring.applyPresentationEdit(lesson, value, { type: "resize-visual", sceneId: "scene-1", visualId: "title", width: 0.7, height: 0.5 });
  assert.equal(applied.changed, true);
  assert.equal(applied.presentation.scenes[0].visuals[0].bounds.width, 0.7);
  assert.equal(applied.presentation.scenes[0].visuals[0].bounds.x, 0.2);
});

test("rejects editing commands that introduce missing curriculum evidence", () => {
  const applied = authoring.applyPresentationEdit(lesson, presentation(), {
    type: "update-visual", sceneId: "scene-1", visualId: "title", patch: { sourceBlockIds: ["missing"] },
  });
  assert.equal(applied.changed, false);
  assert.ok(applied.issues.some((item) => item.code === "unknown-source-block"));
  assert.equal(applied.presentation.scenes[0].visuals[0].sourceBlockIds[0], "explain-1");
});

test("duplicates scenes with distinct scene and visual identifiers", () => {
  const applied = authoring.applyPresentationEdit(lesson, presentation(), {
    type: "duplicate-scene", sceneId: "scene-1", newSceneId: "scene-2",
  });
  assert.equal(applied.changed, true);
  assert.equal(applied.presentation.scenes.length, 2);
  assert.equal(applied.presentation.scenes[1].visuals[0].id, "title-scene-2-0");
});

test("prevents removing the final scene", () => {
  const applied = authoring.applyPresentationEdit(lesson, presentation(), { type: "remove-scene", sceneId: "scene-1" });
  assert.equal(applied.changed, false);
  assert.equal(applied.issues[0].code, "last-scene");
});

test("reorders scenes deterministically", () => {
  const initial = { ...presentation(), scenes: [scene(), scene({ id: "scene-2", title: "الثاني" })] };
  const applied = authoring.applyPresentationEdit(lesson, initial, { type: "reorder-scene", sceneId: "scene-2", targetIndex: 0 });
  assert.equal(applied.presentation.scenes[0].id, "scene-2");
});

test("trims out-of-range animations and narration when a scene is shortened", () => {
  const initial = presentation();
  initial.scenes[0].narration = [{ id: "cue-1", blockId: "explain-1", startMs: 3000, endMs: 3900 }];
  initial.scenes[0].visuals[0].animations = [{ id: "anim-1", property: "opacity", from: 0, to: 1, startMs: 3000, durationMs: 900, easing: "linear" }];
  const applied = authoring.applyPresentationEdit(lesson, initial, { type: "set-scene-duration", sceneId: "scene-1", durationMs: 2000 });
  assert.equal(applied.changed, true);
  assert.equal(applied.presentation.scenes[0].narration.length, 0);
  assert.equal(applied.presentation.scenes[0].visuals[0].animations.length, 0);
});

test("undo and redo preserve immutable presentation snapshots", () => {
  let history = authoring.createPresentationHistory(presentation());
  const committed = authoring.commitPresentationEdit(lesson, history, { type: "rename-scene", sceneId: "scene-1", title: "عنوان جديد" });
  history = committed.history;
  assert.equal(history.present.scenes[0].title, "عنوان جديد");
  history = authoring.undoPresentationEdit(history);
  assert.equal(history.present.scenes[0].title, "المشهد الأول");
  history = authoring.redoPresentationEdit(history);
  assert.equal(history.present.scenes[0].title, "عنوان جديد");
});

test("clears redo history after a new edit", () => {
  let history = authoring.createPresentationHistory(presentation());
  history = authoring.commitPresentationEdit(lesson, history, { type: "rename-scene", sceneId: "scene-1", title: "عنوان ب" }).history;
  history = authoring.undoPresentationEdit(history);
  history = authoring.commitPresentationEdit(lesson, history, { type: "rename-scene", sceneId: "scene-1", title: "عنوان ج" }).history;
  assert.equal(history.future.length, 0);
});

test("summarizes scene, visual, animation and narration counts", () => {
  const value = presentation();
  value.scenes[0].narration = [{ id: "cue-1", blockId: "explain-1", startMs: 0, endMs: 1000 }];
  const summary = authoring.getPresentationAuthoringSummary(value);
  assert.equal(summary.sceneCount, 1);
  assert.equal(summary.visualCount, 1);
  assert.equal(summary.narrationCueCount, 1);
  assert.equal(summary.durationMs, 4000);
});

test("rejects an edit targeting a different lesson", () => {
  const applied = authoring.applyPresentationEdit({ ...lesson, id: "other" }, presentation(), {
    type: "rename-scene", sceneId: "scene-1", title: "غير مسموح",
  });
  assert.equal(applied.changed, false);
  assert.equal(applied.issues[0].code, "lesson-mismatch");
});

test("remaps connector endpoints when duplicating a scene", () => {
  const initial = presentation();
  initial.scenes[0].visuals.push({
    id: "target", type: "shape", shape: "rectangle",
    bounds: { x: 0.2, y: 0.5, width: 0.2, height: 0.2 },
    sourceBlockIds: ["explain-1"], altText: "شكل",
  });
  initial.scenes[0].visuals.push({
    id: "link", type: "connector", fromElementId: "title", toElementId: "target",
    bounds: { x: 0, y: 0, width: 1, height: 1 }, sourceBlockIds: ["explain-1"], altText: "رابط",
  });
  const applied = authoring.applyPresentationEdit(lesson, initial, {
    type: "duplicate-scene", sceneId: "scene-1", newSceneId: "scene-copy",
  });
  assert.equal(applied.changed, true);
  const cloned = applied.presentation.scenes[1].visuals.find((item) => item.type === "connector");
  assert.equal(cloned.fromElementId, "title-scene-copy-0");
  assert.equal(cloned.toElementId, "target-scene-copy-1");
});

test("deletes connectors that depend on a removed visual", () => {
  const initial = presentation();
  initial.scenes[0].visuals.push({
    id: "target", type: "shape", shape: "rectangle",
    bounds: { x: 0.2, y: 0.5, width: 0.2, height: 0.2 },
    sourceBlockIds: ["explain-1"], altText: "شكل",
  });
  initial.scenes[0].visuals.push({
    id: "link", type: "connector", fromElementId: "title", toElementId: "target",
    bounds: { x: 0, y: 0, width: 1, height: 1 }, sourceBlockIds: ["explain-1"], altText: "رابط",
  });
  const applied = authoring.applyPresentationEdit(lesson, initial, {
    type: "remove-visual", sceneId: "scene-1", visualId: "title",
  });
  assert.equal(applied.changed, true);
  assert.equal(applied.presentation.scenes[0].visuals.some((item) => item.type === "connector"), false);
});

test("rejects animation tracks that extend beyond the scene duration", () => {
  const applied = authoring.applyPresentationEdit(lesson, presentation(), {
    type: "upsert-animation", sceneId: "scene-1", visualId: "title",
    animation: { id: "late", property: "opacity", from: 0, to: 1, startMs: 3900, durationMs: 500, easing: "linear" },
  });
  assert.equal(applied.changed, false);
});

test("bounds undo history and drops the oldest snapshots", () => {
  let history = authoring.createPresentationHistory(presentation(), 2);
  for (const title of ["الثاني", "الثالث", "الرابع"]) {
    history = authoring.commitPresentationEdit(lesson, history, {
      type: "rename-scene", sceneId: "scene-1", title,
    }).history;
  }
  assert.equal(history.past.length, 2);
  history = authoring.undoPresentationEdit(history);
  history = authoring.undoPresentationEdit(history);
  assert.equal(history.present.scenes[0].title, "الثاني");
});

test("rejects a transition that consumes more time than the preceding scene", () => {
  const initial = { ...presentation(), scenes: [scene({ durationMs: 300 }), scene({ id: "scene-2", title: "الثاني" })] };
  const applied = authoring.applyPresentationEdit(lesson, initial, {
    type: "set-transition", sceneId: "scene-2", transition: { type: "fade", durationMs: 900 },
  });
  assert.equal(applied.changed, false);
  assert.ok(applied.issues.some((item) => item.code === "transition-exceeds-timeline"));
});

test("rejects narration cues that are not linked to a lesson block", () => {
  const applied = authoring.applyPresentationEdit(lesson, presentation(), {
    type: "upsert-narration-cue", sceneId: "scene-1",
    cue: { id: "cue-bad", blockId: "outside-source", startMs: 0, endMs: 1000 },
  });
  assert.equal(applied.changed, false);
  assert.ok(applied.issues.some((item) => item.code === "invalid-narration-cue"));
});

test("estimates total playback duration after transition overlap", () => {
  const value = { ...presentation(), scenes: [
    scene({ durationMs: 4000 }),
    scene({ id: "scene-2", title: "الثاني", durationMs: 5000, transitionIn: { type: "fade", durationMs: 700 } }),
  ] };
  assert.equal(authoring.getPresentationAuthoringSummary(value).durationMs, 8300);
});

test("duplicates a visual without pushing it beyond the canvas", () => {
  const initial = presentation();
  initial.scenes[0].visuals[0].bounds = { x: 0.8, y: 0.8, width: 0.2, height: 0.2 };
  const applied = authoring.applyPresentationEdit(lesson, initial, {
    type: "duplicate-visual", sceneId: "scene-1", visualId: "title", newVisualId: "title-copy",
  });
  assert.equal(applied.changed, true);
  assert.equal(applied.presentation.scenes[0].visuals[1].bounds.x, 0.8);
  assert.equal(applied.presentation.scenes[0].visuals[1].bounds.y, 0.8);
});


test("authoring edits preserve and validate structured semantic formula trees",()=>{
 const formula=visual({id:"formula",type:"formula",expression:"x = 1/2",
  description:"إكس يساوي نصف",semantic:{type:"fraction",
   numerator:{type:"number",text:"1"},denominator:{type:"number",text:"2"}}});
 const initial={...presentation(),scenes:[scene({visuals:[formula]})]};
 const applied=authoring.applyPresentationEdit(lesson,initial,{
  type:"update-visual",sceneId:"scene-1",visualId:"formula",
  patch:{semantic:{type:"superscript",base:{type:"identifier",text:"x"},script:{type:"number",text:"2"}}}
 });
 assert.equal(applied.changed,true);
 assert.equal(applied.presentation.scenes[0].visuals[0].semantic.type,"superscript");
 const rejected=authoring.applyPresentationEdit(lesson,applied.presentation,{
  type:"update-visual",sceneId:"scene-1",visualId:"formula",
  patch:{semantic:{type:"raw-markup",text:"<math/>"}}
 });
 assert.equal(rejected.changed,false);
 assert.equal(rejected.presentation.scenes[0].visuals[0].semantic.type,"superscript");
});


test("duplicates geometry visuals and remaps their narration step targets",()=>{
 const diagram=visual({id:"diagram",type:"geometry",construction:{
  schemaVersion:"lesson-geometry/1.0",lessonId:lesson.id,stepCount:1,
  constructions:[{id:"A",type:"point",at:{x:0.2,y:0.2},sourceBlockIds:["explain-1"],visibleFromStep:0}],
 }});
 const initial={...presentation(),scenes:[scene({visuals:[diagram],narration:[
  {id:"step-cue",blockId:"explain-1",startMs:500,endMs:1500,
   geometryStep:{visualId:"diagram",stepIndex:0}},
 ]})]};
 const applied=authoring.applyPresentationEdit(lesson,initial,{
  type:"duplicate-scene",sceneId:"scene-1",newSceneId:"scene-copy",
 });
 assert.equal(applied.changed,true);
 const clone=applied.presentation.scenes[1];
 assert.equal(clone.visuals[0].id,"diagram-scene-copy-0");
 assert.equal(clone.narration[0].geometryStep.visualId,"diagram-scene-copy-0");
});

test("removing a geometry visual also removes narration cues that target it",()=>{
 const diagram=visual({id:"diagram",type:"geometry",construction:{
  schemaVersion:"lesson-geometry/1.0",lessonId:lesson.id,stepCount:1,
  constructions:[{id:"A",type:"point",at:{x:0.2,y:0.2},sourceBlockIds:["explain-1"],visibleFromStep:0}],
 }});
 const initial={...presentation(),scenes:[scene({visuals:[diagram],narration:[
  {id:"step-cue",blockId:"explain-1",startMs:500,endMs:1500,
   geometryStep:{visualId:"diagram",stepIndex:0}},
  {id:"plain-cue",blockId:"explain-1",startMs:1600,endMs:2000},
 ]})]};
 const applied=authoring.applyPresentationEdit(lesson,initial,{
  type:"remove-visual",sceneId:"scene-1",visualId:"diagram",
 });
 assert.equal(applied.changed,true);
 assert.deepEqual(applied.presentation.scenes[0].narration.map(cue=>cue.id),["plain-cue"]);
});

test("authoring summary counts narration cues bound to geometry steps",()=>{
 const value=presentation();
 value.scenes[0].narration=[
  {id:"plain",blockId:"explain-1",startMs:0,endMs:1000},
  {id:"step",blockId:"explain-1",startMs:1200,endMs:2000,geometryStep:{visualId:"diagram",stepIndex:0}},
 ];
 const summary=authoring.getPresentationAuthoringSummary(value);
 assert.equal(summary.narrationCueCount,2);
 assert.equal(summary.geometryStepCueCount,1);
});
