import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const progress = await loadTypeScriptModule(new URL("../src/lib/learner-progress-summary.ts", import.meta.url));
const assessment = (skillId, level, nextReviewAt="2020-01-01T00:00:00.000Z") => ({
 schemaVersion:"rander-skill-assessment/1.0",learnerId:"learner-1",skillId,level,
 masteryEstimate:.9,evidenceStrength:"strong",attemptCount:5,independentAttemptCount:5,
 delayedRetrievalCount:2,transferAttemptCount:1,assistedAttemptCount:0,
 lastAttemptAt:"2020-01-01T00:00:00.000Z",nextReviewAt,misconceptionSignals:[],reasons:[],warnings:[],issues:[]
});
test("calculates mastery against every curriculum skill, including not-started skills",()=>{
 const r=progress.summarizeLearnerProgress(["a","b","c","d"],[assessment("a","proficient"),assessment("b","mastered"),assessment("c","developing")],{now:"2026-12-27T12:00:00.000Z"});
 assert.equal(r.totalSkills,4); assert.equal(r.assessedSkills,3); assert.equal(r.unassessedSkills,1);
 assert.equal(r.courseMasteryPercent,50); assert.equal(r.proficientSkills,2);
});
test("keeps ambiguous duplicate assessments out of mastery instead of choosing one",()=>{
 const r=progress.summarizeLearnerProgress(["a"],[assessment("a","mastered"),assessment("a","emerging")]);
 assert.equal(r.courseMasteryPercent,0); assert.equal(r.unverifiedSkills,1);
 assert.ok(r.issues.some(x=>x.code==="duplicate-assessment"));
});
test("does not count skills missing from the curriculum as course mastery",()=>{
 const r=progress.summarizeLearnerProgress(["a"],[assessment("outside","mastered")]);
 assert.equal(r.courseMasteryPercent,0); assert.equal(r.assessedSkills,0);
 assert.ok(r.issues.some(x=>x.code==="unknown-assessment-skill"));
});
test("flags due reviews and handles empty courses without division by zero",()=>{
 const due=progress.summarizeLearnerProgress(["a"],[assessment("a","proficient")],{now:"2026-12-27T12:00:00.000Z"});
 assert.equal(due.dueForReview,1);
 const empty=progress.summarizeLearnerProgress([],[],{now:"2026-12-27T12:00:00.000Z"});
 assert.equal(empty.courseMasteryPercent,null);
});
test("deduplicates curriculum IDs and reports the source problem",()=>{
 const r=progress.summarizeLearnerProgress(["a","a"],[assessment("a","mastered")]);
 assert.equal(r.totalSkills,1); assert.equal(r.unverifiedSkills,1);
 assert.ok(r.issues.some(x=>x.code==="duplicate-curriculum-skill"));
});

test("invalid injected clock never falls back to wall-clock time for review due dates",()=>{
 const r=progress.summarizeLearnerProgress(["a"],[assessment("a","proficient")],{now:"not-a-date"});
 assert.equal(r.dueForReview,0);
 assert.equal(r.rows[0].reviewDue,false);
 assert.ok(r.issues.some(x=>x.code==="invalid-clock"));
});
