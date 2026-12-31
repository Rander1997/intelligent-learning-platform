import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const engine=await loadTypeScriptModule(new URL("../src/lib/curriculum-structure-proposal.ts",import.meta.url));
const source=[
 {pageNumber:1,extractionMethod:"native",reviewed:true,text:"فهرس الكتاب\nالوحدة الأولى: الكائنات الحية\nالدرس الأول: خصائص الحياة"},
 {pageNumber:2,extractionMethod:"native",reviewed:true,text:"الدرس الثاني: تصنيف الكائنات"},
 {pageNumber:3,extractionMethod:"native",reviewed:true,text:"Unit 2: Matter\nLesson 1: States of matter\nExercise 1"}
];
test("detects Arabic and English headings with exact page and line evidence",()=>{
 const r=engine.proposeCurriculumStructure(source);
 assert.deepEqual(r.candidates.map(x=>x.kind),["unit","lesson","lesson","unit","lesson","exercise"]);
 assert.equal(r.candidates[0].evidence.exactText,"الوحدة الأولى: الكائنات الحية");
 assert.equal(r.candidates[0].evidence.lineNumber,2);
});
test("all proposals remain unconfirmed and non-publishable",()=>{
 const r=engine.proposeCurriculumStructure(source);
 assert.ok(r.candidates.every(x=>x.confirmed===false));assert.deepEqual(r.approval,{confirmed:false,publishable:false});
});
test("IDs are deterministic for the same source location",()=>{
 assert.deepEqual(engine.proposeCurriculumStructure(source).candidates.map(x=>x.id),engine.proposeCurriculumStructure(source).candidates.map(x=>x.id));
});
test("assigns provisional parent links for nested lessons",()=>{
 const r=engine.proposeCurriculumStructure([{pageNumber:1,text:"الوحدة الأولى\nالدرس الأول"},{pageNumber:2,text:"الدرس الثاني"}]);
 assert.equal(r.candidates[1].parentId,r.candidates[0].id);assert.equal(r.candidates[2].parentId,r.candidates[0].id);
});
test("flags multiple boundaries on the same physical page",()=>{
 const r=engine.proposeCurriculumStructure([{pageNumber:1,text:"الوحدة الأولى\nالدرس الأول\nالدرس الثاني"}]);
 assert.ok(r.issues.some(x=>x.code==="same-page-boundaries"));
 assert.ok(r.candidates.every(x=>x.reviewReasons.includes("multiple-boundaries-on-same-page")));
});
test("weak OCR reduces confidence and remains a review issue",()=>{
 const r=engine.proposeCurriculumStructure([{pageNumber:1,extractionMethod:"ocr",ocrConfidence:.4,text:"الوحدة الأولى"}]);
 assert.ok(r.candidates[0].confidence<.5);assert.ok(r.issues.some(x=>x.code==="low-ocr-confidence"));
});
test("unreviewed source pages lower confidence",()=>{
 const r=engine.proposeCurriculumStructure([{pageNumber:1,reviewed:false,text:"الدرس الأول"}]);
 assert.ok(r.candidates[0].reviewReasons.includes("source-page-not-reviewed"));assert.ok(r.issues.some(x=>x.code==="unreviewed-page"));
});
test("does not classify arbitrary numbered questions as lesson headings",()=>{
 const r=engine.proposeCurriculumStructure([{pageNumber:1,text:"1. أجب عن الأسئلة الآتية\n2. اذكر ثلاثة أمثلة"}]);assert.equal(r.candidates.length,0);
});
test("rejects duplicate and invalid page records",()=>{
 const r=engine.proposeCurriculumStructure([{pageNumber:1,text:"الوحدة الأولى"},{pageNumber:1,text:"الدرس الأول"},{pageNumber:0,text:"الفصل الأول"}]);
 assert.equal(r.candidates.length,1);assert.ok(r.issues.some(x=>x.code==="duplicate-page"));assert.ok(r.issues.some(x=>x.code==="invalid-page"));
});
test("reports duplicate headings instead of duplicating nodes",()=>{
 const r=engine.proposeCurriculumStructure([{pageNumber:1,text:"الدرس الأول\nالدرس الأول"}]);
 assert.equal(r.candidates.length,1);assert.ok(r.issues.some(x=>x.code==="duplicate-heading"));
});
test("bounds candidate volume",()=>{
 const r=engine.proposeCurriculumStructure([{pageNumber:1,text:"الوحدة الأولى\nالدرس الأول\nالدرس الثاني"}],{maximumCandidates:2});
 assert.equal(r.candidates.length,2);assert.ok(r.issues.some(x=>x.detail.includes("الحد الآمن")));
});
test("returns explicit manual-review state when no headings are detected",()=>{
 const r=engine.proposeCurriculumStructure([{pageNumber:1,text:"فقرة عادية بلا عناوين."}]);
 assert.equal(r.candidates.length,0);assert.ok(r.issues.some(x=>x.code==="no-structure-detected"));
});

test("parent unit range extends through nested lessons until the next unit boundary",()=>{
 const r=engine.proposeCurriculumStructure([
  {pageNumber:1,text:"الوحدة الأولى\nالدرس الأول"},
  {pageNumber:2,text:"الدرس الثاني"},
  {pageNumber:3,text:"الوحدة الثانية\nالدرس الأول"}
 ]);
 assert.equal(r.candidates[0].endPage,2);
 assert.equal(r.candidates[1].endPage,1);
 assert.equal(r.candidates[2].endPage,2);
});

test("recognizes books organized as parts, chapters, and named topics",()=>{
 const r=engine.proposeCurriculumStructure([{pageNumber:1,text:"الجزء الأول: الأساسيات\nالفصل الأول: الخلايا\nالموضوع: تركيب الخلية\nالدرس الأول: أجزاء الخلية"}]);
 assert.deepEqual(r.candidates.map(x=>x.kind),["part","chapter","topic","lesson"]);
 assert.equal(r.candidates[1].parentId,r.candidates[0].id);
 assert.equal(r.candidates[2].parentId,r.candidates[1].id);
 assert.equal(r.candidates[3].parentId,r.candidates[2].id);
 assert.equal(r.summary.parts,1);
 assert.equal(r.summary.topics,1);
});

test("recognizes numbered Arabic chapter and topic labels",()=>{
 const r=engine.proposeCurriculumStructure([{pageNumber:1,text:"١. الفصل الأول\n٢. الموضوع الثاني"}]);
 assert.deepEqual(r.candidates.map(x=>x.kind),["chapter","topic"]);
});

test("merges a repeated lesson title on the following page into one two-page lesson",()=>{
 const r=engine.proposeCurriculumStructure([
  {pageNumber:1,text:"Unit 1: Our world\\nLesson 1: My family\\nFirst page content"},
  {pageNumber:2,text:"Lesson 1: My family\\nSecond page continuation"},
  {pageNumber:3,text:"Lesson 2: Our school\\nNext lesson content"}
 ]);
 const lessons=r.candidates.filter(x=>x.kind==="lesson");
 assert.deepEqual(lessons.map(x=>x.title),["My family","Our school"]);
 assert.equal(lessons[0].endPage,2);
 assert.equal(lessons[1].startPage,3);
});
test("accepts a layout-derived top-of-page heading hint without marking body sentences as titles",()=>{
 const r=engine.proposeCurriculumStructure([{pageNumber:1,text:"My family\\nThis is an ordinary sentence in the body.\\nAnother body sentence.",
  headingHints:[{lineNumber:1,kind:"lesson",title:"My family",confidence:.68}]}]);
 assert.equal(r.candidates.length,1);
 assert.equal(r.candidates[0].title,"My family");
 assert.ok(r.candidates[0].reviewReasons.includes("layout-based-title-candidate"));
 assert.equal(r.candidates[0].confidenceBand,"medium");
});
