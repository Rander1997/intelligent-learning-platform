import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const engine=await loadTypeScriptModule(new URL("../src/lib/adaptive-practice-sequence-engine.ts",import.meta.url));
const items=[
 {id:"q1",lessonId:"l1",skillId:"s1",sourceBlockId:"b1",citationKeys:["book:p1"],approved:true},
 {id:"q2",lessonId:"l1",skillId:"s1",sourceBlockId:"b2",citationKeys:["book:p2"],approved:true},
 {id:"q3",lessonId:"l1",skillId:"s2",sourceBlockId:"b3",citationKeys:["book:p3"],approved:true},
 {id:"q4",lessonId:"l1",skillId:"s3",sourceBlockId:"b4",citationKeys:["book:p4"],approved:true},
 {id:"foreign",lessonId:"l2",skillId:"s1",sourceBlockId:"b5",citationKeys:["book:p5"],approved:true},
 {id:"draft",lessonId:"l1",skillId:"s4",sourceBlockId:"b6",citationKeys:["book:p6"],approved:false},
];
const base={learnerId:"student-a",lessonId:"l1",lessonStatus:"approved",now:"2026-12-27T12:00:00Z",items,attempts:[]};
const attempt=(id,itemId,overrides={})=>({id,learnerId:"student-a",itemId,occurredAt:"2026-12-20T12:00:00Z",outcome:"correct",assistance:"none",...overrides});
test("selects only approved items from the selected lesson",()=>{const p=engine.createAdaptivePracticeSequence(base);assert.equal(p.selected.length,4);assert.ok(p.selected.every(x=>!["foreign","draft"].includes(x.itemId)));assert.equal(p.excludedItemCount,2);});
test("prioritizes failed and assisted items for retrieval",()=>{const p=engine.createAdaptivePracticeSequence({...base,attempts:[attempt("a1","q1",{outcome:"incorrect"}),attempt("a2","q2",{assistance:"hint"})]});assert.deepEqual(p.selected.slice(0,2).map(x=>x.priority),["recovery","recovery"]);});
test("does not resurface an item before its due date after independent success",()=>{const p=engine.createAdaptivePracticeSequence({...base,now:"2026-12-27T11:59:00Z",attempts:[attempt("a1","q1",{occurredAt:"2026-12-26T12:00:00Z"})]});assert.ok(!p.selected.some(x=>x.itemId==="q1"));});
test("resurfaces independently correct items when due",()=>{const p=engine.createAdaptivePracticeSequence({...base,attempts:[attempt("a1","q1",{occurredAt:"2026-12-20T12:00:00Z"})]});assert.ok(p.selected.some(x=>x.itemId==="q1"&&x.priority==="overdue-review"));});
test("keeps a newer result authoritative for each item",()=>{const p=engine.createAdaptivePracticeSequence({...base,attempts:[attempt("a1","q1"),attempt("a2","q1",{occurredAt:"2026-12-21T12:00:00Z",outcome:"incorrect"})]});assert.equal(p.selected.find(x=>x.itemId==="q1")?.priority,"recovery");});
test("does not mix evidence from different learners",()=>{const p=engine.createAdaptivePracticeSequence({...base,attempts:[attempt("a1","q1",{learnerId:"student-b"})]});assert.equal(p.selected.length,0);assert.ok(p.issues.length>0);});
test("balances skills within the same priority tier",()=>{const p=engine.createAdaptivePracticeSequence({...base,maxItems:3});assert.equal(new Set(p.selected.map(x=>x.skillId)).size,3);});
test("caps selection and rejects duplicate item definitions",()=>{const p=engine.createAdaptivePracticeSequence({...base,maxItems:2});assert.equal(p.selected.length,2);const d=engine.createAdaptivePracticeSequence({...base,items:[...items,items[0]]});assert.equal(d.selected.length,0);assert.ok(d.issues.length>0);});
test("sends ambiguous grading to exclusion rather than spaced success",()=>{const p=engine.createAdaptivePracticeSequence({...base,attempts:[attempt("a1","q1",{outcome:"needs-review"})]});assert.ok(!p.selected.some(x=>x.itemId==="q1"));});
test("validates that returned items still belong to the approved lesson",()=>{const p=engine.createAdaptivePracticeSequence(base);assert.equal(engine.isAdaptivePracticeSequenceSafe(p,base),true);const tampered={...p,selected:[{...p.selected[0],sourceBlockId:"outside"}]};assert.equal(engine.isAdaptivePracticeSequenceSafe(tampered,base),false);});

test("rejects attempts recorded in the future relative to the planning clock",()=>{
 const p=engine.createAdaptivePracticeSequence({...base,attempts:[attempt("a1","q1",{occurredAt:"2026-12-28T12:00:00Z"})]});
 assert.equal(p.selected.length,0);
 assert.ok(p.issues.length>0);
});

test("uses a stable attempt ID tie-break when item attempts share a timestamp",()=>{
 const sameTime=[
  attempt("z-last","q1",{occurredAt:"2026-12-26T12:00:00Z",outcome:"incorrect"}),
  attempt("a-first","q1",{occurredAt:"2026-12-26T12:00:00Z",outcome:"correct"})
 ];
 const p1=engine.createAdaptivePracticeSequence({...base,attempts:sameTime});
 const p2=engine.createAdaptivePracticeSequence({...base,attempts:[...sameTime].reverse()});
 assert.equal(p1.selected.find(x=>x.itemId==="q1")?.priority,"recovery");
 assert.deepEqual(p1.selected,p2.selected);
});


test("does not repeat an incorrect item immediately before the recovery cooldown expires",()=>{
 const p=engine.createAdaptivePracticeSequence({...base,now:"2026-12-27T12:05:00Z",attempts:[attempt("a1","q1",{occurredAt:"2026-12-27T12:00:00Z",outcome:"incorrect"})]});
 assert.ok(!p.selected.some(x=>x.itemId==="q1"));
});
test("makes an incorrect item eligible after the short recovery cooldown",()=>{
 const p=engine.createAdaptivePracticeSequence({...base,now:"2026-12-27T12:11:00Z",attempts:[attempt("a1","q1",{occurredAt:"2026-12-27T12:00:00Z",outcome:"incorrect"})]});
 assert.equal(p.selected.find(x=>x.itemId==="q1")?.priority,"recovery");
 assert.equal(p.selected.find(x=>x.itemId==="q1")?.dueAt,"2026-12-27T12:10:00.000Z");
});
test("uses a longer recovery cooldown after hint-assisted success",()=>{
 const p=engine.createAdaptivePracticeSequence({...base,now:"2026-12-27T12:20:00Z",attempts:[attempt("a1","q1",{occurredAt:"2026-12-27T12:00:00Z",assistance:"hint"})]});
 assert.ok(!p.selected.some(x=>x.itemId==="q1"));
});


test("diversifies source blocks after balancing skill coverage",()=>{
 const sameSkill=[
  {id:"same-a",lessonId:"l1",skillId:"s1",sourceBlockId:"b1",citationKeys:["book:p1"],approved:true},
  {id:"same-b",lessonId:"l1",skillId:"s1",sourceBlockId:"b1",citationKeys:["book:p1"],approved:true},
  {id:"same-c",lessonId:"l1",skillId:"s1",sourceBlockId:"b2",citationKeys:["book:p2"],approved:true},
  {id:"same-d",lessonId:"l1",skillId:"s1",sourceBlockId:"b3",citationKeys:["book:p3"],approved:true},
 ];
 const p=engine.createAdaptivePracticeSequence({...base,items:sameSkill,maxItems:3});
 assert.deepEqual(p.selected.map(x=>x.sourceBlockId),["b1","b2","b3"]);
 assert.equal(engine.isAdaptivePracticeSequenceSafe(p,{...base,items:sameSkill,maxItems:3}),true);
});

test("retains the only available source block when no diverse alternative exists",()=>{
 const only=[
  {id:"only-a",lessonId:"l1",skillId:"s1",sourceBlockId:"b1",citationKeys:["book:p1"],approved:true},
  {id:"only-b",lessonId:"l1",skillId:"s1",sourceBlockId:"b1",citationKeys:["book:p1"],approved:true},
 ];
 const p=engine.createAdaptivePracticeSequence({...base,items:only,maxItems:2});
 assert.deepEqual(p.selected.map(x=>x.sourceBlockId),["b1","b1"]);
});


test("rejects a tampered priority even when the selected item still belongs to the lesson",()=>{
 const p=engine.createAdaptivePracticeSequence(base);
 const tampered={...p,selected:p.selected.map((item,index)=>index===0?{...item,priority:"recovery"}:item)};
 assert.equal(engine.isAdaptivePracticeSequenceSafe(tampered,base),false);
});

test("rejects tampered due dates and recovery reasons",()=>{
 const attempts=[attempt("a1","q1",{outcome:"incorrect",occurredAt:"2026-12-27T11:00:00Z"})];
 const input={...base,attempts};
 const p=engine.createAdaptivePracticeSequence(input);
 const tampered={...p,selected:p.selected.map(item=>item.itemId==="q1"?{...item,dueAt:"2026-12-27T11:01:00.000Z",reasonCode:"spaced-retrieval-due"}:item)};
 assert.equal(engine.isAdaptivePracticeSequenceSafe(tampered,input),false);
});

test("rejects altered queue metadata and item order",()=>{
 const p=engine.createAdaptivePracticeSequence(base);
 assert.equal(engine.isAdaptivePracticeSequenceSafe({...p,excludedItemCount:99},base),false);
 assert.equal(engine.isAdaptivePracticeSequenceSafe({...p,selected:[...p.selected].reverse()},base),false);
 assert.equal(engine.isAdaptivePracticeSequenceSafe({...p,spacingPolicy:"unbounded"},base),false);
});
