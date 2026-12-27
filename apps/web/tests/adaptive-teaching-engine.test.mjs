import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const engine=await loadTypeScriptModule(new URL("../src/lib/adaptive-teaching-engine.ts",import.meta.url));
const sourceBlocks=[
 {id:"explain",kind:"explanation",citationKeys:["book:p12"]},
 {id:"diagram",kind:"diagram",citationKeys:["book:p13"]},
 {id:"example",kind:"worked-example",citationKeys:["book:p14"]},
 {id:"exercise",kind:"exercise",citationKeys:["book:p15"],assessmentItemIds:["q1","q2"]},
];
const base={lessonId:"lesson-1",lessonStatus:"approved",officialCurriculum:true,sourceBlocks,attempts:[]};
const attempt=(overrides={})=>({id:"a1",itemId:"q1",occurredAt:"2026-12-27T08:00:00Z",result:"correct",assistance:"none",sourceBlockIds:["exercise"],...overrides});
test("rejects invalid explicit learning-mode metadata",()=>{
 const badMode=engine.createAdaptiveTeachingPlan({...base,attempts:[attempt({learningMode:"guess"})]});
 const badTime=engine.createAdaptiveTeachingPlan({...base,attempts:[attempt({responseTimeMs:-5})]});
 const badConfidence=engine.createAdaptiveTeachingPlan({...base,attempts:[attempt({selfConfidence:1.2})]});
 assert.equal(badMode.action,"teacher-review");
 assert.equal(badTime.action,"teacher-review");
 assert.equal(badConfidence.action,"teacher-review");
});
test("starts with a source-linked independent check",()=>{const p=engine.createAdaptiveTeachingPlan(base);assert.equal(p.action,"independent-check");assert.deepEqual(p.sourceBlockIds,["exercise"]);});
test("hint-assisted success is not mastery",()=>{const p=engine.createAdaptiveTeachingPlan({...base,attempts:[attempt({assistance:"hint"})]});assert.equal(p.action,"independent-recheck");assert.equal(p.masteryEstablished,false);assert.equal(p.assistedSuccessCount,1);});
test("requires repeated independent success",()=>{const p=engine.createAdaptiveTeachingPlan({...base,attempts:[attempt(),attempt({id:"a2",itemId:"q2",occurredAt:"2026-12-27T08:05:00Z"})]});assert.equal(p.action,"mastered");assert.equal(engine.isAdaptiveTeachingPlanSafe(p,sourceBlocks.map(b=>b.id)),true);});
test("explicit representation diagnosis selects visual revisit",()=>{const p=engine.createAdaptiveTeachingPlan({...base,attempts:[attempt({result:"incorrect",diagnosedError:"representation",sourceBlockIds:["diagram"]})]});assert.equal(p.action,"visual-revisit");assert.deepEqual(p.sourceBlockIds,["diagram"]);});
test("unknown error is not mislabeled as a misconception",()=>{const p=engine.createAdaptiveTeachingPlan({...base,attempts:[attempt({result:"incorrect"})]});assert.equal(p.action,"targeted-practice");assert.equal(p.reasonCode,"error-without-reliable-diagnosis");});
test("unapproved lesson fails closed",()=>{const p=engine.createAdaptiveTeachingPlan({...base,lessonStatus:"draft"});assert.equal(p.action,"teacher-review");assert.equal(p.requiresTeacherReview,true);});
test("rejects attempts pointing outside this lesson",()=>{const p=engine.createAdaptiveTeachingPlan({...base,attempts:[attempt({sourceBlockIds:["external"]})]});assert.equal(p.action,"teacher-review");});
test("rejects uncited blocks and duplicate attempt IDs",()=>{const p=engine.createAdaptiveTeachingPlan({...base,sourceBlocks:[{id:"x",kind:"exercise",citationKeys:[]}]});assert.equal(p.action,"teacher-review");const d=engine.createAdaptiveTeachingPlan({...base,attempts:[attempt(),attempt({itemId:"q2",occurredAt:"2026-12-27T08:05:00Z"})]});assert.equal(d.action,"teacher-review");});
test("assisted and incorrect attempts do not count as independent successes",()=>{const p=engine.createAdaptiveTeachingPlan({...base,attempts:[attempt({result:"incorrect"}),attempt({id:"a2",itemId:"q2",assistance:"guided",occurredAt:"2026-12-27T08:05:00Z"})]});assert.equal(p.independentSuccessCount,0);assert.equal(p.assistedSuccessCount,1);assert.notEqual(p.action,"mastered");});

test("repeating the same item does not create multiple mastery evidence points",()=>{
 const repeated=attempt({id:"a2",occurredAt:"2026-12-27T08:05:00Z"});
 const p=engine.createAdaptiveTeachingPlan({...base,attempts:[attempt(),repeated]});
 assert.equal(p.independentSuccessCount,1);
 assert.notEqual(p.action,"mastered");
});

test("rejects an attempt for an assessment item not authored in this lesson",()=>{
 const p=engine.createAdaptiveTeachingPlan({...base,attempts:[attempt({itemId:"external-question"})]});
 assert.equal(p.action,"teacher-review");
});
test("a later failure supersedes an earlier success on the same item",()=>{
 const p=engine.createAdaptiveTeachingPlan({...base,attempts:[
  attempt(),
  attempt({id:"a2",occurredAt:"2026-12-27T08:05:00Z",result:"incorrect"}),
  attempt({id:"a3",itemId:"q2",occurredAt:"2026-12-27T08:06:00Z"})
 ]});
 assert.equal(p.independentSuccessCount,1);
 assert.notEqual(p.action,"mastered");
});

test("a later resolved result clears an older needs-review state for the same item",()=>{
 const p=engine.createAdaptiveTeachingPlan({...base,attempts:[
  attempt({result:"needs-review"}),
  attempt({id:"a2",occurredAt:"2026-12-27T08:05:00Z",result:"correct"})
 ]});
 assert.equal(p.requiresTeacherReview,false);
 assert.equal(p.action,"independent-check");
 assert.equal(p.independentSuccessCount,1);
});

test("same-time evidence resolves deterministically regardless of input array order",()=>{
 const first=attempt({id:"a-first",occurredAt:"2026-12-27T08:00:00Z",result:"correct",itemId:"q1"});
 const last=attempt({id:"z-last",occurredAt:"2026-12-27T08:00:00Z",result:"incorrect",itemId:"q1"});
 const p1=engine.createAdaptiveTeachingPlan({...base,attempts:[first,last]});
 const p2=engine.createAdaptiveTeachingPlan({...base,attempts:[last,first]});
 assert.equal(p1.action,p2.action);
 assert.equal(p1.independentSuccessCount,p2.independentSuccessCount);
 assert.deepEqual(p1,p2);
});


test("requires each attempt to cite its own authored exercise block",()=>{
 const p=engine.createAdaptiveTeachingPlan({...base,attempts:[attempt({sourceBlockIds:["explain"]})]});
 assert.equal(p.action,"teacher-review");
 assert.equal(p.requiresTeacherReview,true);
});

test("rejects duplicate source evidence within one attempt",()=>{
 const p=engine.createAdaptiveTeachingPlan({...base,attempts:[attempt({sourceBlockIds:["exercise","exercise"]})]});
 assert.equal(p.action,"teacher-review");
});

test("plan safety rejects duplicate evidence and inconsistent review flags",()=>{
 const plan=engine.createAdaptiveTeachingPlan({...base,attempts:[attempt()]});
 assert.equal(engine.isAdaptiveTeachingPlanSafe({...plan,evidenceAttemptIds:["a1","a1"]},sourceBlocks.map(b=>b.id)),false);
 assert.equal(engine.isAdaptiveTeachingPlanSafe({...plan,requiresTeacherReview:true},sourceBlocks.map(b=>b.id)),false);
 assert.equal(engine.isAdaptiveTeachingPlanSafe({...plan,issues:["warning"]},sourceBlocks.map(b=>b.id)),false);
});


test("rejects duplicate source citations and unknown source block kinds",()=>{
 const duplicate=engine.createAdaptiveTeachingPlan({...base,sourceBlocks:[
  {...sourceBlocks[0],citationKeys:["book:p12","book:p12"]},...sourceBlocks.slice(1)
 ]});
 const unknown=engine.createAdaptiveTeachingPlan({...base,sourceBlocks:[
  {...sourceBlocks[0],kind:"generated-content"},...sourceBlocks.slice(1)
 ]});
 assert.equal(duplicate.action,"teacher-review");
 assert.equal(unknown.action,"teacher-review");
 assert.equal(duplicate.masteryEstablished,false);
});
