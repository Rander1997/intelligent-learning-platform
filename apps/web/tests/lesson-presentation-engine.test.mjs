import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const engine = await loadTypeScriptModule(new URL("../src/lib/lesson-presentation-engine.ts", import.meta.url));
const lesson = {
  schemaVersion: "universal-lesson/1.0",
  id: "lesson-1",
  status: "approved",
  curriculum: { subjectId: "science", subjectTitle: "Science", language: "ar", textbookIds: ["book-1"] },
  title: "درس تجريبي",
  learningObjectives: ["فهم الفكرة"],
  capabilities: ["explanation", "diagrams"],
  blocks: [{ id: "explain-1", type: "explanation", body: "نص من الكتاب", citations: [{ sourceId: "book-1", sourceTitle: "الكتاب", pageNumber: 12 }] }],
  review: { required: false, reviewedBy: "teacher", reviewedAt: "2026-01-01T00:00:00.000Z" },
};
const baseVisual = (overrides = {}) => ({
  id: "title",
  type: "text",
  bounds: { x: 0.1, y: 0.1, width: 0.8, height: 0.2 },
  sourceBlockIds: ["explain-1"],
  altText: "عنوان توضيحي",
  text: "عنوان الدرس",
  animations: [],
  ...overrides,
});
const scene = (overrides = {}) => ({
  id: "scene-1",
  title: "المشهد الأول",
  durationMs: 4000,
  transitionIn: { type: "cut", durationMs: 0 },
  visuals: [baseVisual()],
  ...overrides,
});
const presentation = (scenes = [scene()], overrides = {}) => ({
  schemaVersion: "lesson-presentation/1.0",
  lessonId: lesson.id,
  scenes,
  ...overrides,
});

test("accepts a valid source-linked lesson presentation", () => {
  assert.equal(engine.validateLessonPresentation(lesson, presentation()), true);
  assert.deepEqual(engine.inspectLessonPresentation(lesson, presentation()), []);
});

test("rejects a presentation linked to a different lesson", () => {
  assert.ok(engine.inspectLessonPresentation(lesson, presentation([scene()], { lessonId: "other" }))
    .some((issue) => issue.code === "lesson-mismatch"));
});

test("rejects unknown lesson evidence references on visual elements", () => {
  const value = presentation([scene({ visuals: [baseVisual({ sourceBlockIds: ["invented-block"] })] })]);
  assert.ok(engine.inspectLessonPresentation(lesson, value).some((issue) => issue.code === "unknown-source-block"));
});

test("rejects duplicate scene and visual identifiers", () => {
  const value = presentation([scene(), scene({ visuals: [baseVisual(), baseVisual()] })]);
  const issues = engine.inspectLessonPresentation(lesson, value);
  assert.ok(issues.some((issue) => issue.code === "duplicate-scene-id"));
  assert.ok(issues.some((issue) => issue.code === "duplicate-visual-id"));
});

test("rejects visual geometry outside normalized canvas bounds", () => {
  const value = presentation([scene({ visuals: [baseVisual({ bounds: { x: 0.8, y: 0, width: 0.4, height: 0.2 } })] })]);
  assert.ok(engine.inspectLessonPresentation(lesson, value).some((issue) => issue.code === "invalid-scene"));
});

test("rejects unsupported arbitrary visual element types", () => {
  const value = presentation([scene({ visuals: [baseVisual({ type: "html", html: "<script/>" })] })]);
  assert.ok(engine.inspectLessonPresentation(lesson, value).some((issue) => issue.code === "invalid-scene"));
});

test("validates connector endpoints within the same scene", () => {
  const connector = baseVisual({ id: "arrow", type: "connector", fromElementId: "missing", toElementId: "title" });
  const value = presentation([scene({ visuals: [baseVisual(), connector] })]);
  assert.ok(engine.inspectLessonPresentation(lesson, value).some((issue) => issue.code === "dangling-connector"));
});

test("validates narration cues against lesson blocks and scene time", () => {
  const invalid = scene({ narration: [{ id: "cue", blockId: "not-a-block", startMs: 0, endMs: 9000 }] });
  const issues = engine.inspectLessonPresentation(lesson, presentation([invalid]));
  assert.ok(issues.some((issue) => issue.code === "invalid-narration-cue"));
});

test("rejects malformed narration containers without throwing", () => {
  const value = presentation([scene({ narration: "not-an-array" })]);
  assert.ok(engine.inspectLessonPresentation(lesson, value).some((issue) => issue.code === "invalid-narration-list"));
});

test("rejects animations that exceed their scene duration", () => {
  const visual = baseVisual({ animations: [{
    id: "fade", property: "opacity", from: 0, to: 1,
    startMs: 3500, durationMs: 1000, easing: "ease-out",
  }] });
  assert.ok(engine.inspectLessonPresentation(lesson, presentation([scene({ visuals: [visual] })]))
    .some((issue) => issue.code === "invalid-scene"));
});

test("compiles sequential scenes with deliberate transition overlap", () => {
  const scenes = [
    scene(),
    scene({ id: "scene-2", transitionIn: { type: "fade", durationMs: 500 } }),
    scene({ id: "scene-3", transitionIn: { type: "slide-left", durationMs: 1000 } }),
  ];
  const compiled = engine.compileLessonPresentation(lesson, presentation(scenes));
  assert.equal(compiled.issues.length, 0);
  assert.deepEqual(compiled.scenes.map((entry) => entry.startMs), [0, 3500, 6500]);
  assert.equal(compiled.durationMs, 10500);
});

test("reduced-motion playback removes transitions without changing scene content", () => {
  const scenes = [
    scene(),
    scene({ id: "scene-2", transitionIn: { type: "wipe", durationMs: 700 } }),
  ];
  const compiled = engine.compileLessonPresentation(lesson, presentation(scenes), { reducedMotion: true });
  assert.deepEqual(compiled.scenes.map((entry) => entry.startMs), [0, 4000]);
  assert.equal(compiled.durationMs, 8000);
});

test("rejects invalid transition scaling rather than producing a corrupt timeline", () => {
  const compiled = engine.compileLessonPresentation(lesson, presentation(), { transitionScale: 10 });
  assert.equal(compiled.durationMs, 0);
  assert.ok(compiled.issues.some((issue) => issue.code === "invalid-transition-scale"));
});

test("evaluates deterministic easing and visual animation state at a seek position", () => {
  const visual = baseVisual({ animations: [{
    id: "move", property: "x", from: 0.1, to: 0.9,
    startMs: 0, durationMs: 2000, easing: "linear",
  }, {
    id: "fade", property: "opacity", from: 0, to: 1,
    startMs: 1000, durationMs: 1000, easing: "linear",
  }] });
  const compiled = engine.compileLessonPresentation(lesson, presentation([scene({ visuals: [visual] })]));
  const state = engine.getPresentationPlaybackState(compiled, 1500);
  assert.equal(state.sceneId, "scene-1");
  assert.ok(Math.abs(state.visuals[0].x - 0.7) < 1e-12);
  assert.equal(state.visuals[0].opacity, 0.5);
});

test("sorts visual elements by layer for deterministic rendering", () => {
  const visuals = [
    baseVisual({ id: "top", layer: 10 }),
    baseVisual({ id: "bottom", layer: -1 }),
  ];
  const compiled = engine.compileLessonPresentation(lesson, presentation([scene({ visuals })]));
  assert.deepEqual(engine.getPresentationPlaybackState(compiled, 0).visuals.map((item) => item.elementId), ["bottom", "top"]);
});

test("returns no playback state for invalid time or invalid compilation", () => {
  const valid = engine.compileLessonPresentation(lesson, presentation());
  assert.equal(engine.getPresentationPlaybackState(valid, Number.NaN).sceneId, null);
  const invalid = engine.compileLessonPresentation(lesson, presentation([scene({ visuals: [] })], { lessonId: "wrong" }));
  assert.equal(engine.getPresentationPlaybackState(invalid, 100).visuals.length, 0);
});

test("supports static charts, tables, timelines, formulas, images and geometry primitives", () => {
  const visuals = [
    baseVisual({ id: "chart", type: "chart", chartType: "line", categories: ["1", "2"], series: [{ id: "s", label: "Series", values: [2, 4] }] }),
    baseVisual({ id: "table", type: "table", columns: ["أ", "ب"], rows: [["1", "2"]] }),
    baseVisual({ id: "timeline", type: "timeline", events: [{ label: "حدث", position: 0.5 }] }),
    baseVisual({ id: "formula", type: "formula", expression: "x + 1", description: "تعبير" }),
    baseVisual({ id: "image", type: "image", assetRef: "asset:book-1/page-12", fit: "contain" }),
    baseVisual({ id: "shape", type: "shape", shape: "polygon", points: [{ x: 0.1, y: 0.1 }, { x: 0.4, y: 0.1 }, { x: 0.2, y: 0.4 }] }),
  ];
  assert.equal(engine.validateLessonPresentation(lesson, presentation([scene({ visuals })])), true);
});

test("enforces scene and total duration safety limits", () => {
  const huge = scene({ durationMs: 11 * 60 * 1000 });
  assert.ok(engine.inspectLessonPresentation(lesson, presentation([huge])).some((issue) => issue.code === "invalid-scene"));
  const scenes = Array.from({ length: 25 }, (_, index) => scene({ id: "s-" + index, durationMs: 10 * 60 * 1000 }));
  assert.ok(engine.inspectLessonPresentation(lesson, presentation(scenes)).some((issue) => issue.code === "presentation-too-long"));
});

test("rejects malformed lesson evidence before dereferencing it", () => {
  assert.ok(engine.inspectLessonPresentation({ ...lesson, blocks: [null] }, presentation())
    .some((issue) => issue.code === "invalid-lesson"));
});

test("rejects transitions longer than the preceding scene", () => {
  const scenes = [
    scene({ durationMs: 300 }),
    scene({ id: "scene-2", transitionIn: { type: "fade", durationMs: 500 } }),
  ];
  assert.ok(engine.inspectLessonPresentation(lesson, presentation(scenes))
    .some((issue) => issue.code === "transition-exceeds-previous-scene"));
});

test("zero-duration animation tracks switch at their exact start time", () => {
  const visual = baseVisual({ animations: [{
    id: "instant", property: "opacity", from: 0, to: 1,
    startMs: 1000, durationMs: 0, easing: "step",
  }] });
  const compiled = engine.compileLessonPresentation(lesson, presentation([scene({ visuals: [visual] })]));
  assert.equal(engine.getPresentationPlaybackState(compiled, 999).visuals[0].opacity, 0);
  assert.equal(engine.getPresentationPlaybackState(compiled, 1000).visuals[0].opacity, 1);
});

test("rejects image URLs embedded directly in lesson asset references", () => {
  const value = presentation([scene({ visuals: [baseVisual({ type: "image", assetRef: "https://example.com/image.png" })] })]);
  assert.ok(engine.inspectLessonPresentation(lesson, value).some((issue) => issue.code === "invalid-scene"));
});

test("rejects executable color values in SVG visual primitives", () => {
  const value = presentation([scene({ visuals: [baseVisual({ type: "shape", shape: "rectangle", fill: "url(javascript:alert(1))" })] })]);
  assert.ok(engine.inspectLessonPresentation(lesson, value).some((issue) => issue.code === "invalid-scene"));
});

test("rejects overlapping animation tracks for the same property", () => {
  const visual = baseVisual({ animations: [
    { id: "a", property: "opacity", from: 0, to: 1, startMs: 0, durationMs: 2000, easing: "linear" },
    { id: "b", property: "opacity", from: 1, to: 0, startMs: 1000, durationMs: 1000, easing: "linear" },
  ] });
  assert.ok(engine.inspectLessonPresentation(lesson, presentation([scene({ visuals: [visual] })]))
    .some((issue) => issue.code === "invalid-scene"));
});

test("rejects pie charts with ambiguous multiple data series", () => {
  const chart = baseVisual({ type: "chart", chartType: "pie", categories: ["A", "B"],
    series: [{ id: "one", label: "One", values: [1, 2] }, { id: "two", label: "Two", values: [3, 4] }] });
  assert.ok(engine.inspectLessonPresentation(lesson, presentation([scene({ visuals: [chart] })]))
    .some((issue) => issue.code === "invalid-scene"));
});

test("rejects duplicate source block IDs in the lesson itself", () => {
  const duplicatedLesson = { ...lesson, blocks: [...lesson.blocks, lesson.blocks[0]] };
  assert.ok(engine.inspectLessonPresentation(duplicatedLesson, presentation())
    .some((issue) => issue.code === "duplicate-lesson-block-id"));
});

test("reduced motion settles element animation tracks without playing movement", () => {
  const visual = baseVisual({ animations: [{
    id: "move", property: "x", from: 0.1, to: 0.8,
    startMs: 0, durationMs: 3000, easing: "ease-in-out",
  }, {
    id: "reveal", property: "reveal", from: 0, to: 1,
    startMs: 0, durationMs: 1500, easing: "linear",
  }] });
  const compiled = engine.compileLessonPresentation(lesson, presentation([scene({ visuals: [visual] })]), { reducedMotion: true });
  const state = engine.getPresentationPlaybackState(compiled, 0).visuals[0];
  assert.equal(state.x, 0.8);
  assert.equal(state.reveal, 1);
});

test("enforces the required point count for triangle and line primitives", () => {
  const triangle = baseVisual({ type: "shape", shape: "triangle", points: [{ x: 0.1, y: 0.1 }, { x: 0.8, y: 0.1 }] });
  assert.ok(engine.inspectLessonPresentation(lesson, presentation([scene({ visuals: [triangle] })]))
    .some((issue) => issue.code === "invalid-scene"));
});

test("compilation fails closed for a missing lesson object", () => {
  const compiled = engine.compileLessonPresentation(null, presentation());
  assert.equal(compiled.durationMs, 0);
  assert.equal(compiled.scenes.length, 0);
  assert.ok(compiled.issues.some((issue) => issue.code === "invalid-lesson"));
});

test("progress animation drives staged drawing and reveals from zero to one", () => {
  const visual = baseVisual({ type: "chart", chartType: "line", categories: ["A", "B"],
    series: [{ id: "s", label: "Series", values: [2, 4] }],
    animations: [{ id: "draw", property: "progress", from: 0, to: 1, startMs: 0, durationMs: 2000, easing: "linear" }] });
  const compiled = engine.compileLessonPresentation(lesson, presentation([scene({ visuals: [visual] })]));
  assert.equal(engine.getPresentationPlaybackState(compiled, 0).visuals[0].progress, 0);
  assert.equal(engine.getPresentationPlaybackState(compiled, 1000).visuals[0].progress, 0.5);
  assert.equal(engine.getPresentationPlaybackState(compiled, 2000).visuals[0].progress, 1);
});

test("rejects progress animation values outside the normalized range", () => {
  const visual = baseVisual({ animations: [{
    id: "invalid-progress", property: "progress", from: 0, to: 1.2,
    startMs: 0, durationMs: 1000, easing: "linear",
  }] });
  assert.ok(engine.inspectLessonPresentation(lesson, presentation([scene({ visuals: [visual] })]))
    .some((issue) => issue.code === "invalid-scene"));
});

test("visual elements without a progress track remain fully revealed", () => {
  const visual = baseVisual();
  const compiled = engine.compileLessonPresentation(lesson, presentation([scene({ visuals: [visual] })]));
  assert.equal(engine.getPresentationPlaybackState(compiled, 0).visuals[0].progress, 1);
});

test("validates geometry constructions as a first-class source-linked visual", () => {
  const geometry = baseVisual({ type: "geometry", construction: {
    schemaVersion: "lesson-geometry/1.0", lessonId: lesson.id, stepCount: 2,
    constructions: [
      { id: "A", type: "point", at: { x: 0.2, y: 0.2 }, sourceBlockIds: ["explain-1"], visibleFromStep: 0 },
      { id: "B", type: "point", at: { x: 0.8, y: 0.2 }, sourceBlockIds: ["explain-1"], visibleFromStep: 0 },
      { id: "AB", type: "segment", from: "A", to: "B", sourceBlockIds: ["explain-1"], visibleFromStep: 1 },
    ],
  } });
  assert.equal(engine.validateLessonPresentation(lesson, presentation([scene({ visuals: [geometry] })])), true);
});

test("rejects geometry visuals whose construction is not grounded in lesson blocks", () => {
  const geometry = baseVisual({ type: "geometry", construction: {
    schemaVersion: "lesson-geometry/1.0", lessonId: lesson.id, stepCount: 1,
    constructions: [{ id: "A", type: "point", at: { x: 0.2, y: 0.2 }, sourceBlockIds: ["invented"], visibleFromStep: 0 }],
  } });
  assert.ok(engine.inspectLessonPresentation(lesson, presentation([scene({ visuals: [geometry] })]))
    .some((issue) => issue.code === "geometry-unknown-source-block"));
});

test("requires construction evidence to be included in the visual's own source links", () => {
  const extendedLesson = { ...lesson, blocks: [...lesson.blocks,
    { id: "explain-2", type: "explanation", body: "معلومة أخرى", citations: [{ sourceId: "book-1", sourceTitle: "الكتاب", pageNumber: 13 }] }] };
  const geometry = baseVisual({ type: "geometry", construction: {
    schemaVersion: "lesson-geometry/1.0", lessonId: lesson.id, stepCount: 1,
    constructions: [{ id: "A", type: "point", at: { x: 0.2, y: 0.2 }, sourceBlockIds: ["explain-2"], visibleFromStep: 0 }],
  } });
  assert.ok(engine.inspectLessonPresentation(extendedLesson, presentation([scene({ visuals: [geometry] })]))
    .some((issue) => issue.code === "geometry-unknown-source-block"));
});


test("rejects connector self-loops and connector-to-connector routing dependencies", () => {
  const self = baseVisual({ id: "self", type: "connector", fromElementId: "self", toElementId: "title" });
  const selfIssues = engine.inspectLessonPresentation(lesson, presentation([scene({ visuals: [baseVisual(), self] })]));
  assert.ok(selfIssues.some((issue) => issue.code === "invalid-connector-target"));

  const first = baseVisual({ id: "first-arrow", type: "connector", fromElementId: "title", toElementId: "target" });
  const second = baseVisual({ id: "second-arrow", type: "connector", fromElementId: "first-arrow", toElementId: "target" });
  const target = baseVisual({ id: "target" });
  const chainedIssues = engine.inspectLessonPresentation(lesson,
    presentation([scene({ visuals: [baseVisual(), target, first, second] })]));
  assert.ok(chainedIssues.some((issue) => issue.code === "invalid-connector-target"));
});

test("allows connectors between two distinct drawable elements", () => {
  const target = baseVisual({ id: "target" });
  const arrow = baseVisual({ id: "arrow", type: "connector", fromElementId: "title", toElementId: "target" });
  assert.equal(engine.validateLessonPresentation(lesson,
    presentation([scene({ visuals: [baseVisual(), target, arrow] })])), true);
});

test("bounds narration cue identifiers and transcript payloads", () => {
  const oversizedId = scene({ narration: [{ id: "x".repeat(201), blockId: "explain-1", startMs: 0, endMs: 1000 }] });
  assert.ok(engine.inspectLessonPresentation(lesson, presentation([oversizedId]))
    .some((issue) => issue.code === "invalid-narration-cue"));
  const oversizedText = scene({ narration: [{ id: "cue", blockId: "explain-1", startMs: 0, endMs: 1000, text: "x".repeat(10001) }] });
  assert.ok(engine.inspectLessonPresentation(lesson, presentation([oversizedText]))
    .some((issue) => issue.code === "invalid-narration-cue"));
});

test("handles malformed playback options and compiled playback records safely", () => {
  const valid = presentation();
  const withNullOptions = engine.compileLessonPresentation(lesson, valid, null);
  assert.equal(withNullOptions.issues.length, 0);
  assert.equal(withNullOptions.durationMs, 4000);

  const withMalformedOptions = engine.compileLessonPresentation(lesson, valid, {
    reducedMotion: "yes",
    transitionScale: Number.NaN,
  });
  assert.equal(withMalformedOptions.durationMs, 0);
  assert.ok(withMalformedOptions.issues.some((issue) => issue.code === "invalid-transition-scale"));

  assert.deepEqual(engine.getPresentationPlaybackState(null, 100), { sceneId: null, visuals: [] });
  assert.deepEqual(engine.getPresentationPlaybackState({ scenes: [], issues: [], durationMs: 0 }, 100),
    { sceneId: null, visuals: [] });
});



test("rejects overlapping narration cues on a single scene voice track",()=>{
 const value=presentation([scene({narration:[
  {id:"cue-a",blockId:"explain-1",startMs:0,endMs:1800,text:"المقدمة"},
  {id:"cue-b",blockId:"explain-1",startMs:1700,endMs:2500,text:"التكملة"}
 ]})]);
 assert.ok(engine.inspectLessonPresentation(lesson,value).some(issue=>issue.code==="overlapping-narration-cues"));
});

test("narration cue identifiers are unique across the complete presentation",()=>{
 const first=scene({narration:[{id:"same-cue",blockId:"explain-1",startMs:0,endMs:1000}]});
 const second=scene({id:"scene-2",narration:[{id:"same-cue",blockId:"explain-1",startMs:0,endMs:1000}]});
 assert.ok(engine.inspectLessonPresentation(lesson,presentation([first,second]))
  .some(issue=>issue.code==="duplicate-narration-id"));
});

test("narration cues follow lesson source order within each scene",()=>{
 const extendedLesson={...lesson,blocks:[
  ...lesson.blocks,
  {id:"explain-2",type:"explanation",body:"الجزء الثاني",citations:[{sourceId:"book-1",sourceTitle:"الكتاب",pageNumber:13}]}
 ]};
 const value=presentation([scene({narration:[
  {id:"later",blockId:"explain-2",startMs:0,endMs:1000},
  {id:"earlier",blockId:"explain-1",startMs:1200,endMs:2000}
 ]})]);
 assert.ok(engine.inspectLessonPresentation(extendedLesson,value).some(issue=>issue.code==="narration-source-order"));
});


test("returns synchronized narration cues and normalized progress at global playback time",()=>{
 const first=scene();
 const second=scene({id:"scene-2",narration:[
  {id:"cue-2",blockId:"explain-1",startMs:1000,endMs:3000,text:"شرح متزامن"}
 ]});
 const compiled=engine.compileLessonPresentation(lesson,presentation([first,second]));
 const active=engine.getActiveNarrationCues(compiled,5500);
 assert.equal(active.length,1);
 assert.equal(active[0].sceneId,"scene-2");
 assert.equal(active[0].cue.text,"شرح متزامن");
 assert.equal(active[0].localTimeMs,1500);
 assert.equal(active[0].progress,0.25);
 assert.deepEqual(engine.getActiveNarrationCues(compiled,7000),[]);
});

test("narration playback fails closed for invalid compiled timelines and timestamps",()=>{
 const compiled=engine.compileLessonPresentation(lesson,presentation());
 assert.deepEqual(engine.getActiveNarrationCues(null,0),[]);
 assert.deepEqual(engine.getActiveNarrationCues(compiled,Number.NaN),[]);
 assert.deepEqual(engine.getActiveNarrationCues(compiled,-1),[]);
 assert.deepEqual(engine.getActiveNarrationCues({...compiled,issues:[{code:"invalid"}]},1000),[]);
});


test("accepts bounded semantic MathML trees for fractions, powers, roots and grouping",()=>{
 const semantic={type:"row",children:[
  {type:"identifier",text:"x"},
  {type:"operator",text:"="},
  {type:"fraction",numerator:{type:"superscript",base:{type:"identifier",text:"a"},script:{type:"number",text:"2"}},
   denominator:{type:"square-root",radicand:{type:"number",text:"9"}}}
 ]};
 assert.equal(engine.isValidSemanticMath(semantic),true);
 const formula=baseVisual({id:"semantic-formula",type:"formula",expression:"x = a² / √9",
  description:"إكس يساوي مربع ألف على الجذر التربيعي لتسعة",semantic});
 assert.equal(engine.validateLessonPresentation(lesson,presentation([scene({visuals:[formula]})])),true);
});

test("rejects malformed and unsupported semantic MathML nodes",()=>{
 assert.equal(engine.isValidSemanticMath({type:"raw-mathml",markup:"<math><mi>x</mi></math>"}),false);
 assert.equal(engine.isValidSemanticMath({type:"identifier",text:""}),false);
 assert.equal(engine.isValidSemanticMath({type:"fraction",numerator:{type:"number",text:"1"}}),false);
 assert.equal(engine.isValidSemanticMath({type:"fenced",open:"<script>",close:")",children:[{type:"number",text:"1"}]}),false);
});

test("bounds semantic MathML depth, node count and cyclic references",()=>{
 let deep={type:"number",text:"1"};
 for(let index=0;index<14;index+=1) deep={type:"square-root",radicand:deep};
 assert.equal(engine.isValidSemanticMath(deep),false);
 const many={type:"row",children:Array.from({length:251},()=>({type:"number",text:"1"}))};
 assert.equal(engine.isValidSemanticMath(many),false);
 const cyclic={type:"row",children:[]};
 cyclic.children.push(cyclic);
 assert.equal(engine.isValidSemanticMath(cyclic),false);
});

test("rejects a presentation formula with an invalid semantic tree",()=>{
 const formula=baseVisual({id:"bad-semantic-formula",type:"formula",expression:"x + 1",
  description:"تعبير رياضي",semantic:{type:"fraction",numerator:{type:"number",text:"1"}}});
 assert.ok(engine.inspectLessonPresentation(lesson,presentation([scene({visuals:[formula]})]))
  .some(issue=>issue.code==="invalid-scene"));
});


test("rejects semantically mismatched fenced delimiters",()=>{
 assert.equal(engine.isValidSemanticMath({type:"fenced",open:"(",close:"]",
  children:[{type:"identifier",text:"x"}]}),false);
 assert.equal(engine.isValidSemanticMath({type:"fenced",open:"[",close:"]",
  children:[{type:"identifier",text:"x"}]}),true);
});


test("generates localized structural speech for semantic math without inventing variable meanings",()=>{
 const semantic={type:"row",children:[
  {type:"identifier",text:"x"},
  {type:"operator",text:"="},
  {type:"fraction",numerator:{type:"number",text:"1"},
   denominator:{type:"superscript",base:{type:"identifier",text:"x"},script:{type:"number",text:"2"}}}
 ]};
 assert.equal(engine.getSemanticMathAccessibleDescription(semantic,"ar"),
  "x، يساوي، كسر، البسط 1، المقام x أس 2");
 assert.equal(engine.getSemanticMathAccessibleDescription(semantic,"en"),
  "x, equals, fraction, numerator 1, denominator x to the power of 2");
 const segments=engine.getSemanticMathSpeechSegments(semantic,"ar");
 assert.ok(segments.some(item=>item.path==="root.2.denominator.script"&&item.spokenText==="2"));
 assert.equal(engine.getSemanticMathAccessibleDescription({type:"raw-markup"},"ar"),undefined);
});

test("keeps formula visuals tied to exact lesson evidence blocks",()=>{
 const formula=baseVisual({id:"source-formula",type:"formula",expression:"F = ma",
  description:"القوة تساوي الكتلة في التسارع",semantic:{type:"row",children:[
   {type:"identifier",text:"F"},{type:"operator",text:"="},{type:"identifier",text:"m"},
   {type:"operator",text:"×"},{type:"identifier",text:"a"}]}});
 const valid=presentation([scene({visuals:[formula]})]);
 assert.equal(engine.validateLessonPresentation(lesson,valid),true);
 formula.sourceBlockIds=["block-not-in-lesson"];
 assert.ok(engine.inspectLessonPresentation(lesson,presentation([scene({visuals:[formula]})]))
  .some(issue=>issue.code==="unknown-source-block"));
});


test("describes subscripts and indexed roots for scientific and chemistry notation",()=>{
 const chemical={type:"row",children:[
  {type:"subscript",base:{type:"identifier",text:"H"},script:{type:"number",text:"2"}},
  {type:"identifier",text:"O"}
 ]};
 assert.equal(engine.getSemanticMathAccessibleDescription(chemical,"ar"),"H مؤشر 2، O");
 const radical={type:"root",index:{type:"number",text:"3"},radicand:{type:"identifier",text:"x"}};
 assert.equal(engine.getSemanticMathAccessibleDescription(radical,"ar"),"الجذر من الرتبة 3 لـ x");
 assert.equal(engine.isValidSemanticMath(chemical),true);
});


test("binds geometry construction steps to source-matched narration cues",()=>{
 const geometry=baseVisual({id:"diagram",type:"geometry",construction:{
  schemaVersion:"lesson-geometry/1.0",lessonId:lesson.id,stepCount:3,
  constructions:[
   {id:"A",type:"point",at:{x:0.2,y:0.2},sourceBlockIds:["explain-1"],visibleFromStep:0},
   {id:"B",type:"point",at:{x:0.8,y:0.2},sourceBlockIds:["explain-1"],visibleFromStep:0},
   {id:"AB",type:"segment",from:"A",to:"B",sourceBlockIds:["explain-1"],visibleFromStep:1},
   {id:"C",type:"point",at:{x:0.5,y:0.8},sourceBlockIds:["explain-1"],visibleFromStep:2},
  ],
 }});
 const cues=[
  {id:"step-a",blockId:"explain-1",startMs:500,endMs:1200,text:"تحديد النقطتين",geometryStep:{visualId:"diagram",stepIndex:0}},
  {id:"step-b",blockId:"explain-1",startMs:1400,endMs:2200,text:"وصل النقطتين",geometryStep:{visualId:"diagram",stepIndex:1}},
  {id:"step-c",blockId:"explain-1",startMs:2500,endMs:3500,text:"إضافة النقطة الثالثة",geometryStep:{visualId:"diagram",stepIndex:2}},
 ];
 const value=scene({visuals:[geometry],narration:cues});
 assert.equal(engine.validateLessonPresentation(lesson,presentation([value])),true);
 assert.equal(engine.getGeometryStepAtTime(value,"diagram",499),undefined);
 assert.equal(engine.getGeometryStepAtTime(value,"diagram",500),0);
 assert.equal(engine.getGeometryStepAtTime(value,"diagram",1800),1);
 assert.equal(engine.getGeometryStepAtTime(value,"diagram",4000),2);
 assert.equal(engine.getGeometryStepAtTime(value,"other",1800),undefined);
 assert.equal(engine.getGeometryStepAtTime(value,"diagram",4001),undefined);
 const forged={...value,narration:[{...cues[0],geometryStep:{visualId:"diagram",stepIndex:99}}]};
 assert.equal(engine.getGeometryStepAtTime(forged,"diagram",1000),undefined);
});

test("rejects geometry narration cues with missing visuals, foreign evidence or out-of-range steps",()=>{
 const geometry=baseVisual({id:"diagram",type:"geometry",construction:{
  schemaVersion:"lesson-geometry/1.0",lessonId:lesson.id,stepCount:2,
  constructions:[{id:"A",type:"point",at:{x:0.2,y:0.2},sourceBlockIds:["explain-1"],visibleFromStep:0}],
 }});
 const cues=[
  {id:"missing",blockId:"explain-1",startMs:0,endMs:500,geometryStep:{visualId:"missing",stepIndex:0}},
  {id:"range",blockId:"explain-1",startMs:600,endMs:1000,geometryStep:{visualId:"diagram",stepIndex:2}},
  {id:"evidence",blockId:"explain-2",startMs:1100,endMs:1500,geometryStep:{visualId:"diagram",stepIndex:1}},
 ];
 const extendedLesson={...lesson,blocks:[...lesson.blocks,
  {id:"explain-2",type:"explanation",body:"مصدر آخر",citations:[{sourceId:"book-1",sourceTitle:"الكتاب",pageNumber:13}]}
 ]};
 const value=presentation([scene({visuals:[geometry],narration:cues})]);
 assert.ok(engine.inspectLessonPresentation(extendedLesson,value).some(issue=>issue.code==="invalid-narration-cue"));
});
