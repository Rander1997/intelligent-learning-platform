import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const engine = await loadTypeScriptModule(new URL("../src/lib/cumulative-curriculum-review-engine.ts", import.meta.url));
const items = [
  {id:"q1",lessonId:"l1",skillId:"fractions",sourceBlockId:"b1",subjectId:"math",curriculumId:"iraq",textbookEditionId:"2026",citationKeys:["book:p1"],approved:true},
  {id:"q2",lessonId:"l2",skillId:"fractions",sourceBlockId:"b2",subjectId:"math",curriculumId:"iraq",textbookEditionId:"2026",citationKeys:["book:p2"],approved:true},
  {id:"q3",lessonId:"l3",skillId:"algebra",sourceBlockId:"b3",subjectId:"math",curriculumId:"iraq",textbookEditionId:"2026",citationKeys:["book:p3"],approved:true},
  {id:"foreign",lessonId:"l1",skillId:"fractions",sourceBlockId:"b4",subjectId:"science",curriculumId:"other",textbookEditionId:"2025",citationKeys:["other:p1"],approved:true},
  {id:"draft",lessonId:"l1",skillId:"fractions",sourceBlockId:"b5",subjectId:"math",curriculumId:"iraq",textbookEditionId:"2026",citationKeys:["book:p5"],approved:false},
];
const base = {learnerId:"student-1",subjectId:"math",curriculumId:"iraq",textbookEditionId:"2026",
  eligibleLessonIds:["l1","l2"],now:"2026-12-29T12:00:00Z",items,attempts:[]};
const attempt = (id,itemId,overrides={}) => ({id,learnerId:"student-1",itemId,occurredAt:"2026-12-20T12:00:00Z",
  outcome:"correct",assistance:"none",...overrides});
test("reviews only previously studied, approved items from the exact textbook edition",()=>{
  const p=engine.createCumulativeCurriculumReview({...base,attempts:[attempt("a1","q1"),attempt("a2","q2"),attempt("a3","q3"),attempt("a4","foreign")]});
  assert.deepEqual(p.selected.map(x=>x.itemId),["q1","q2"]);
  assert.ok(p.selected.every(x=>["l1","l2"].includes(x.lessonId)));
  assert.equal(engine.isCumulativeCurriculumReviewSafe(p,base),true);
});
test("prioritizes error recovery after cooldown and does not repeat it too early",()=>{
  const attempts=[attempt("a1","q1",{outcome:"incorrect",occurredAt:"2026-12-29T11:55:00Z"}),attempt("a2","q2")];
  const early=engine.createCumulativeCurriculumReview({...base,now:"2026-12-29T12:04:00Z",attempts});
  assert.ok(!early.selected.some(x=>x.itemId==="q1"));
  const due=engine.createCumulativeCurriculumReview({...base,now:"2026-12-29T12:06:00Z",attempts});
  assert.equal(due.selected[0].itemId,"q1");
  assert.equal(due.selected[0].reasonCode,"error-retrieval");
});
test("assisted success requires later independent recall",()=>{
  const p=engine.createCumulativeCurriculumReview({...base,now:"2026-12-29T12:20:00Z",
    attempts:[attempt("a1","q1",{assistance:"hint",occurredAt:"2026-12-29T12:00:00Z"})]});
  assert.ok(!p.selected.some(x=>x.itemId==="q1"));
  const later=engine.createCumulativeCurriculumReview({...base,now:"2026-12-29T12:31:00Z",
    attempts:[attempt("a1","q1",{assistance:"hint",occurredAt:"2026-12-29T12:00:00Z"})]});
  assert.equal(later.selected[0].reasonCode,"assisted-independent-recall");
});
test("never invents a review for an unattempted item or unresolved grading",()=>{
  const p=engine.createCumulativeCurriculumReview({...base,attempts:[attempt("a1","q1",{outcome:"needs-review"})]});
  assert.ok(!p.selected.some(x=>x.itemId==="q1"));
});
test("balances skill and lesson coverage and rejects tampering",()=>{
  const p=engine.createCumulativeCurriculumReview({...base,eligibleLessonIds:["l1","l2"],
    attempts:[attempt("a1","q1"),attempt("a2","q2")]});
  assert.equal(p.selected.length,2);
  assert.equal(engine.isCumulativeCurriculumReviewSafe({...p,selected:[{...p.selected[0],sourceBlockId:"unapproved"}]},base),false);
});
test("rejects attempts from another learner and future-dated attempts",()=>{
  for (const bad of [attempt("a1","q1",{learnerId:"other"}),attempt("a2","q1",{occurredAt:"2026-12-30T00:00:00Z"})]) {
    const p=engine.createCumulativeCurriculumReview({...base,attempts:[bad]});
    assert.equal(p.selected.length,0); assert.ok(p.issues.length);
  }
});

test("flags a confident wrong answer for priority misconception review",()=>{
  const p=engine.createCumulativeCurriculumReview({...base,attempts:[
    attempt("a1","q1",{outcome:"incorrect",confidence:5,occurredAt:"2026-12-29T11:00:00Z"})
  ]});
  assert.equal(p.selected[0].reasonCode,"high-confidence-error");
  assert.equal(p.selected[0].priority,"recovery");
});
test("brings correct but low-confidence recall back after one day",()=>{
  const p=engine.createCumulativeCurriculumReview({...base,now:"2026-12-29T12:00:00Z",attempts:[
    attempt("a1","q1",{confidence:1,occurredAt:"2026-12-28T11:00:00Z"})
  ]});
  assert.equal(p.selected.find(x=>x.itemId==="q1")?.reasonCode,"low-confidence-recall");
});
test("rejects confidence values outside the supported scale",()=>{
  const p=engine.createCumulativeCurriculumReview({...base,attempts:[
    attempt("a1","q1",{confidence:6})
  ]});
  assert.equal(p.selected.length,0);
  assert.ok(p.issues.length);
});
test("safe-plan validation rejects tampered scheduling explanations",()=>{
  const p=engine.createCumulativeCurriculumReview({...base,attempts:[
    attempt("a1","q1",{outcome:"incorrect",occurredAt:"2026-12-29T11:00:00Z"})
  ]});
  assert.equal(engine.isCumulativeCurriculumReviewSafe({...p,selected:[{...p.selected[0],reasonCode:"invented"}]},base),false);
});
