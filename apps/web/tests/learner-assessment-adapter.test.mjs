import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const adapter = await loadTypeScriptModule(new URL("../src/lib/learner-assessment-adapter.ts", import.meta.url));
const lesson = {
  schemaVersion:"universal-lesson/1.0", id:"lesson-1", status:"draft",
  curriculum:{subjectId:"math",subjectTitle:"الرياضيات",language:"ar",textbookIds:["book-1"]},
  title:"الكسور",learningObjectives:["فهم الكسر"],capabilities:["explanation"],
  blocks:[{id:"block-1",type:"explanation",body:"مفهوم الكسر",citations:[{sourceId:"book-1",sourceTitle:"كتاب الطالب",pageNumber:4}]}],
  review:{required:false}
};
const feedback = overrides => ({
  schemaVersion:"assessment-feedback/1.0",attemptId:"attempt-1",verdict:"correct",assessmentMode:"answer-only",
  confidence:.95,summary:"إجابة صحيحة",nextStep:"تابع",reviewRequired:false,
  criteria:[{criterionId:"identify-fraction",expectedEvidence:"تحديد البسط والمقام",observedEvidence:"حدد الطالب كليهما",outcome:"met",sourceRefs:["block-1"],evidenceType:"concept"}],
  ...overrides
});
const context = {occurredAt:"2020-01-01T10:00:00.000Z",assistance:"none",mode:"retrieval",criterionSkillMap:{"identify-fraction":["fractions-basics"]}};

test("converts finalizable and traceable criterion evidence to skill attempts",()=>{
 const r=adapter.createLearnerEvidenceFromAssessment(feedback(),lesson,context);
 assert.equal(r.accepted,true); assert.equal(r.attempts.length,1);
 assert.equal(r.attempts[0].skillId,"fractions-basics"); assert.deepEqual(r.attempts[0].sourceBlockIds,["block-1"]);
});
test("rejects assessments that require review or lack evidence traceability",()=>{
 const r=adapter.createLearnerEvidenceFromAssessment(feedback({confidence:.4,reviewRequired:true,verdict:"needs-review"}),lesson,context);
 assert.equal(r.accepted,false); assert.equal(r.attempts.length,0);
 assert.equal(r.issues[0].code,"assessment-not-finalizable");
});
test("requires explicit teacher-reviewed criterion to skill mapping",()=>{
 const r=adapter.createLearnerEvidenceFromAssessment(feedback(),lesson,{...context,criterionSkillMap:{}});
 assert.equal(r.accepted,false); assert.equal(r.issues[0].code,"missing-skill-map");
});
test("requires direct lesson block evidence rather than only a book-level reference",()=>{
 const f=feedback({criteria:[{...feedback().criteria[0],sourceRefs:["book-1"]}]});
 const r=adapter.createLearnerEvidenceFromAssessment(f,lesson,context);
 assert.equal(r.accepted,false); assert.equal(r.issues[0].code,"missing-block-evidence");
});
test("does not accept future-dated assessment attempts",()=>{
 const r=adapter.createLearnerEvidenceFromAssessment(feedback(),lesson,{...context,occurredAt:"2999-01-01T00:00:00.000Z"});
 assert.equal(r.accepted,false); assert.equal(r.issues[0].code,"invalid-context");
});
test("uses an injected clock for deterministic boundary validation",()=>{
 const now="2026-12-29T12:00:00.000Z";
 const atBoundary=adapter.createLearnerEvidenceFromAssessment(feedback(),lesson,{...context,occurredAt:now,now});
 assert.equal(atBoundary.accepted,true);
 const afterBoundary=adapter.createLearnerEvidenceFromAssessment(feedback(),lesson,{...context,occurredAt:"2026-12-29T12:00:00.001Z",now});
 assert.equal(afterBoundary.accepted,false);
 assert.equal(afterBoundary.issues[0].code,"invalid-context");
 const invalidClock=adapter.createLearnerEvidenceFromAssessment(feedback(),lesson,{...context,now:"not-a-date"});
 assert.equal(invalidClock.accepted,false);
 assert.equal(invalidClock.issues[0].code,"invalid-context");
});
