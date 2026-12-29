import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const model=await loadTypeScriptModule(new URL("../src/lib/learner-skill-model.ts",import.meta.url));
const scheduler=await loadTypeScriptModule(new URL("../src/lib/learner-review-scheduler.ts",import.meta.url));
const now=Date.parse("2026-12-29T12:00:00.000Z");
const attempt=(id,daysAgo,outcome="correct")=>({id,skillId:"skill-"+id,lessonId:"lesson-"+id,
 sourceBlockIds:["block-"+id],occurredAt:new Date(now-daysAgo*86400000).toISOString(),
 outcome,assistance:"none",mode:"practice"});
const assessment=(id,daysAgo,outcome="correct")=>model.assessLearnerSkill({
 schemaVersion:"rander-skill-evidence/1.0",learnerId:"student-1",skillId:"skill-"+id,
 attempts:[attempt(id,daysAgo,outcome)],
},{now});
test("prioritizes overdue weak skills and keeps source provenance",()=>{
 const weak=assessment("weak",8,"incorrect"),fresh=assessment("fresh",0);
 const q=scheduler.createLearnerReviewQueue({learnerId:"student-1",assessments:[fresh,weak],now,maxItems:10,sourceBlockIdsBySkill:{"skill-weak":["block-weak"]}});
 assert.equal(q.status,"ready");
 assert.equal(q.items[0].skillId,"skill-weak");
 assert.equal(q.items[0].timing,"overdue");
 assert.deepEqual(q.items[0].sourceBlockIds,["block-weak"]);
});
test("limits daily workload and reports deferred skills",()=>{
 const assessments=["a","b","c"].map(id=>assessment(id,3));
 const q=scheduler.createLearnerReviewQueue({learnerId:"student-1",assessments,now,maxItems:2});
 assert.equal(q.items.length,2);assert.equal(q.summary.eligibleSkills,3);assert.equal(q.summary.deferredSkills,1);
 assert.deepEqual(q.items.map(x=>x.position),[1,2]);
});
test("excludes skills already completed in the current study session",()=>{
 const assessments=["a","b"].map(id=>assessment(id,4));
 const q=scheduler.createLearnerReviewQueue({learnerId:"student-1",assessments,now,excludedSkillIds:["skill-a"]});
 assert.deepEqual(q.items.map(x=>x.skillId),["skill-b"]);
});
test("rejects cross-learner, duplicate and malformed assessment records",()=>{
 const valid=assessment("a",3);
 assert.equal(scheduler.createLearnerReviewQueue({learnerId:"student-2",assessments:[valid],now}).status,"rejected");
 assert.equal(scheduler.createLearnerReviewQueue({learnerId:"student-1",assessments:[valid,valid],now}).status,"rejected");
 assert.equal(scheduler.createLearnerReviewQueue({learnerId:"student-1",assessments:[{...valid,masteryEstimate:4}],now}).status,"rejected");
});
test("rejects invalid clocks and unsafe workload limits",()=>{
 const valid=assessment("a",3);
 assert.equal(scheduler.createLearnerReviewQueue({learnerId:"student-1",assessments:[valid],now:"bad-date"}).status,"rejected");
 assert.equal(scheduler.createLearnerReviewQueue({learnerId:"student-1",assessments:[valid],now,maxItems:1000}).status,"rejected");
});
test("detects a modified queue",()=>{
 const input={learnerId:"student-1",assessments:[assessment("a",3)],now};
 const q=scheduler.createLearnerReviewQueue(input);
 assert.equal(scheduler.isLearnerReviewQueueSafe(q,input),true);
 assert.equal(scheduler.isLearnerReviewQueueSafe({...q,items:[]},input),false);
});

test("uses only the supplied approved source map when building recommendation links",()=>{
 const input={learnerId:"student-1",assessments:[assessment("a",3)],now,sourceBlockIdsBySkill:{"skill-a":["approved-block-a","approved-block-b"]}};
 const q=scheduler.createLearnerReviewQueue(input);
 assert.deepEqual(q.items[0].sourceBlockIds,["approved-block-a","approved-block-b"]);
 assert.equal(scheduler.createLearnerReviewQueue({...input,sourceBlockIdsBySkill:{"skill-a":["duplicate","duplicate"]}}).status,"rejected");
});
