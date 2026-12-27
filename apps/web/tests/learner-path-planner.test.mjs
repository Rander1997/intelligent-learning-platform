import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const planner = await loadTypeScriptModule(new URL("../src/lib/learner-path-planner.ts", import.meta.url));
const assessment = (skillId, level) => ({
  schemaVersion:"rander-skill-assessment/1.0",learnerId:"learner-1",skillId,level,
  masteryEstimate:.9,evidenceStrength:"strong",attemptCount:5,independentAttemptCount:5,
  delayedRetrievalCount:2,transferAttemptCount:1,assistedAttemptCount:0,
  lastAttemptAt:"2020-01-01T00:00:00.000Z",nextReviewAt:"2020-02-01T00:00:00.000Z",
  misconceptionSignals:[],reasons:[],warnings:[],issues:[]
});
test("blocks advanced skills until prerequisites are proficient or mastered",()=>{
 const nodes=[{skillId:"fractions",prerequisiteSkillIds:[],sourceBlockIds:["b1"]},{skillId:"equations",prerequisiteSkillIds:["fractions"],sourceBlockIds:["b2"]}];
 const r=planner.buildLearnerSkillPath(nodes,[assessment("fractions","developing"),assessment("equations","not-started")]);
 assert.equal(r.entries.find(x=>x.skillId==="equations").status,"blocked");
 assert.deepEqual(r.entries.find(x=>x.skillId==="equations").unmetPrerequisiteSkillIds,["fractions"]);
});
test("unlocks a skill when its prerequisite is proficient",()=>{
 const nodes=[{skillId:"fractions",prerequisiteSkillIds:[],sourceBlockIds:["b1"]},{skillId:"equations",prerequisiteSkillIds:["fractions"],sourceBlockIds:["b2"]}];
 const r=planner.buildLearnerSkillPath(nodes,[assessment("fractions","proficient"),assessment("equations","not-started")]);
 assert.equal(r.entries.find(x=>x.skillId==="equations").status,"ready");
 assert.equal(r.recommendations.find(x=>x.skillId==="equations").action,"start-learning");
});
test("detects unknown prerequisites and cycles",()=>{
 const r=planner.buildLearnerSkillPath([{skillId:"a",prerequisiteSkillIds:["b"],sourceBlockIds:[]},{skillId:"b",prerequisiteSkillIds:["a"],sourceBlockIds:[]}],[]);
 assert.ok(r.issues.some(x=>x.code==="cyclic-prerequisites"));
 assert.ok(r.issues.some(x=>x.code==="unknown-prerequisite")===false);
});
test("blocks every skill participating in a prerequisite cycle even when assessments claim mastery",()=>{
 const nodes=[{skillId:"a",prerequisiteSkillIds:["b"],sourceBlockIds:["a1"]},{skillId:"b",prerequisiteSkillIds:["a"],sourceBlockIds:["b1"]}];
 const r=planner.buildLearnerSkillPath(nodes,[assessment("a","mastered"),assessment("b","mastered")]);
 assert.equal(r.recommendations.length,0);
 assert.ok(r.entries.every(x=>x.status==="blocked"));
});
test("blocks duplicate assessments instead of trusting the first one",()=>{
 const nodes=[{skillId:"a",prerequisiteSkillIds:[],sourceBlockIds:["a1"]}];
 const r=planner.buildLearnerSkillPath(nodes,[assessment("a","mastered"),assessment("a","emerging")]);
 assert.equal(r.entries[0].status,"blocked");
 assert.ok(r.issues.some(x=>x.code==="duplicate-assessment"));
});
test("rejects skills without curriculum source blocks",()=>{
 const r=planner.buildLearnerSkillPath([{skillId:"a",prerequisiteSkillIds:[],sourceBlockIds:[]}],[]);
 assert.equal(r.entries.length,0);
 assert.ok(r.issues.some(x=>x.code==="invalid-node"));
});
test("blocks a skill with an unknown prerequisite and reports its missing id",()=>{
 const r=planner.buildLearnerSkillPath([{skillId:"a",prerequisiteSkillIds:["missing"],sourceBlockIds:["a1"]}],[]);
 assert.equal(r.entries[0].status,"blocked");
 assert.deepEqual(r.entries[0].unmetPrerequisiteSkillIds,["missing"]);
});
test("returns no generated action for an unassessed skill but exposes it as ready",()=>{
 const r=planner.buildLearnerSkillPath([{skillId:"new-skill",prerequisiteSkillIds:[],sourceBlockIds:["lesson-block"]}],[]);
 assert.equal(r.entries[0].status,"ready"); assert.equal(r.recommendations.length,0);
});
test("orders available actions by priority",()=>{
 const nodes=[{skillId:"a",prerequisiteSkillIds:[],sourceBlockIds:["a1"]},{skillId:"b",prerequisiteSkillIds:[],sourceBlockIds:["b1"]}];
 const r=planner.buildLearnerSkillPath(nodes,[assessment("a","mastered"),assessment("b","emerging")],{now:"2026-12-27T12:00:00.000Z"});
 assert.equal(r.nextRecommendation.skillId,"b");
});
