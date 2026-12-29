import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const bridge = await loadTypeScriptModule(new URL("../src/lib/learner-evidence-assessment.ts", import.meta.url));
const now = "2026-12-29T12:00:00.000Z";
const ledger = events => ({schemaVersion:"rander-evidence-ledger/1.0",learnerId:"student-1",events});
const event = (id, date, overrides={}) => ({
 id, skillId:"fractions", lessonId:"lesson-1", sourceBlockIds:["block-a"],
 occurredAt:date, outcome:"correct", assistance:"none", mode:"retrieval", ...overrides
});
test("projects validated ledger events into skill assessments and course progress",()=>{
 const events=[
  event("a1","2026-11-01T10:00:00.000Z"),
  event("a2","2026-11-08T10:00:00.000Z"),
  event("a3","2026-11-15T10:00:00.000Z"),
  event("a4","2026-11-22T10:00:00.000Z"),
  event("a5","2026-11-28T10:00:00.000Z"),
  event("a6","2026-11-29T10:00:00.000Z",{mode:"transfer",sourceBlockIds:["block-b"]}),
 ];
 const r=bridge.assessLearnerEvidenceLedger(ledger(events),["fractions","algebra"],{now});
 assert.equal(r.accepted,true);
 assert.equal(r.assessments.length,2);
 assert.equal(r.assessments[0].level,"mastered");
 assert.equal(r.progress.totalSkills,2);
 assert.equal(r.progress.assessedSkills,2);
 assert.equal(r.progress.masteredSkills,1);
 assert.equal(r.progress.courseMasteryPercent,50);
 assert.equal(r.assessments[1].level,"not-started");
 assert.equal(r.recommendations.length,2);
 assert.equal(r.recommendations[0].skillId,"fractions");
 assert.equal(r.recommendations[0].action,"retrieval-review");
 assert.deepEqual(r.recommendations[0].sourceBlockIds,["block-a","block-b"]);
 assert.equal(r.recommendations[1].action,"start-learning");
});
test("rejects a corrupt or duplicate-event ledger before deriving any assessment",()=>{
 const duplicate=event("same","2026-11-01T10:00:00.000Z");
 const r=bridge.assessLearnerEvidenceLedger(ledger([duplicate,{...duplicate}]),["fractions"],{now});
 assert.equal(r.accepted,false);
 assert.equal(r.assessments.length,0);
 assert.equal(r.progress,null);
 assert.equal(r.issues[0].code,"invalid-ledger");
});
test("does not count events for skills outside the curriculum",()=>{
 const r=bridge.assessLearnerEvidenceLedger(ledger([event("outside","2026-11-01T10:00:00.000Z",{skillId:"unlisted"})]),["fractions"],{now});
 assert.equal(r.accepted,true);
 assert.equal(r.assessments[0].attemptCount,0);
 assert.ok(r.issues.some(issue=>issue.code==="unknown-event-skill"));
});
test("invalid clock fails closed",()=>{
 const r=bridge.assessLearnerEvidenceLedger(ledger([]),["fractions"],{now:"not-a-date"});
 assert.equal(r.accepted,false);
 assert.equal(r.progress,null);
 assert.equal(r.issues[0].code,"invalid-clock");
});

test("bounds untrusted ledger and curriculum input sizes",()=>{
 const oversized=bridge.assessLearnerEvidenceLedger(ledger(new Array(10001).fill({})),["fractions"],{now});
 assert.equal(oversized.accepted,false);
 assert.equal(oversized.issues[0].code,"invalid-ledger");
 const duplicateSkills=bridge.assessLearnerEvidenceLedger(ledger([]),["fractions","fractions"],{now});
 assert.equal(duplicateSkills.accepted,false);
 assert.equal(duplicateSkills.issues[0].code,"invalid-curriculum");
 const badCodes=bridge.assessLearnerEvidenceLedger(ledger([]),["fractions"],{now,approvedMisconceptionCodes:"not-an-array"});
 assert.equal(badCodes.accepted,false);
 assert.equal(badCodes.issues[0].code,"invalid-curriculum");
});
