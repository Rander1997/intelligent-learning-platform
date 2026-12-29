import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const snapshots=await loadTypeScriptModule(new URL("../src/lib/assessment-attempt-snapshot.ts",import.meta.url));
const runtimeApi=await loadTypeScriptModule(new URL("../src/lib/assessment-attempt-runtime.ts",import.meta.url));
const grader=await loadTypeScriptModule(new URL("../src/lib/assessment-response-grader.ts",import.meta.url));
const context={subjectId:"science",curriculumId:"iraq-2026",textbookEditionId:"edition-a",gradeId:"grade-7"};
const at="2026-12-26T10:00:00.000Z";
const baseQuestion=(overrides={})=>({schemaVersion:"rander-question/1.0",id:"q1",version:1,lifecycle:"approved",
 ...context,lessonId:"lesson-1",interaction:"choice",stem:"Choose the correct answer.",
 choices:[{id:"a",text:"A"},{id:"b",text:"B"}],scoring:{mode:"exact-choice",correctChoiceId:"b"},
 skillIds:["skill-1"],learningObjectiveIds:["objective-1"],difficulty:"developing",cognitiveDemand:"apply",
 sourceRefs:["student-book:page:12"],tags:[],...overrides});
function submitted(question,answer,{includeAnswer=true,attemptId="attempt-1"}={}){
 const built=snapshots.createAssessmentAttemptSnapshot({attemptId,blueprintId:"blueprint-1",seed:"seed-1",
  createdAt:at,context,requestedCount:1,objectiveTargets:{"objective-1":1},selected:[{question,objectiveId:"objective-1"}]});
 assert.equal(built.ok,true);
 const started=runtimeApi.createAssessmentAttemptRuntime({snapshot:built.snapshot,startedAt:"2026-12-26T10:01:00.000Z"});
 assert.equal(started.ok,true);let state=started.runtime;
 if(includeAnswer){const saved=runtimeApi.saveAssessmentAttemptAnswer(state,{commandId:"save-1",expectedRevision:0,
  questionId:question.id,value:answer,savedAt:"2026-12-26T10:02:00.000Z"});assert.equal(saved.status,"applied");state=saved.runtime;}
 const done=runtimeApi.submitAssessmentAttempt(state,{commandId:"submit-1",expectedRevision:state.revision,
  submittedAt:"2026-12-26T10:03:00.000Z"});assert.equal(done.status,"applied");return done.runtime;
}
test("grades exact-choice answers by pinned choice ID",()=>{
 const result=grader.gradeSubmittedAssessmentAttempt(submitted(baseQuestion(),"b"));
 assert.equal(result.ok,true);assert.equal(result.grade.items[0].outcome,"correct");assert.equal(result.grade.pointsAwarded,1);
});
test("marks a valid but incorrect choice without returning the correct option",()=>{
 const result=grader.gradeSubmittedAssessmentAttempt(submitted(baseQuestion(),"a"));
 assert.equal(result.grade.items[0].outcome,"incorrect");assert.equal(result.grade.items[0].pointsAwarded,0);
 assert.equal("correctAnswer" in result.grade.items[0],false);assert.equal(JSON.stringify(result).includes("correctChoiceId"),false);
});
test("does not score before the attempt is submitted",()=>{
 const built=snapshots.createAssessmentAttemptSnapshot({attemptId:"attempt-1",blueprintId:"b",seed:"s",createdAt:at,
  context,requestedCount:1,objectiveTargets:{"objective-1":1},selected:[{question:baseQuestion(),objectiveId:"objective-1"}]});
 const started=runtimeApi.createAssessmentAttemptRuntime({snapshot:built.snapshot,startedAt:"2026-12-26T10:01:00.000Z"}).runtime;
 const result=grader.gradeSubmittedAssessmentAttempt(started);assert.equal(result.ok,false);assert.equal(result.code,"attempt-not-submitted");
});
test("records unanswered items as zero without confusing them with manual review",()=>{
 const result=grader.gradeSubmittedAssessmentAttempt(submitted(baseQuestion(),undefined,{includeAnswer:false}));
 assert.equal(result.grade.items[0].outcome,"unanswered");assert.equal(result.grade.pointsAwarded,0);
});
test("normalizes Arabic-Indic digits for numeric responses",()=>{
 const q=baseQuestion({interaction:"numeric",choices:undefined,scoring:{mode:"numeric",acceptedValues:[12.5],tolerance:0}});
 const result=grader.gradeSubmittedAssessmentAttempt(submitted(q,"١٢٫٥"));assert.equal(result.grade.items[0].outcome,"correct");
});
test("honors numeric tolerance without silently widening it",()=>{
 const q=baseQuestion({interaction:"numeric",choices:undefined,scoring:{mode:"numeric",acceptedValues:[12.5],tolerance:0.1}});
 assert.equal(grader.gradeSubmittedAssessmentAttempt(submitted(q,12.59)).grade.items[0].outcome,"correct");
 assert.equal(grader.gradeSubmittedAssessmentAttempt(submitted(q,12.61)).grade.items[0].outcome,"incorrect");
});
test("requires units when the approved numeric key defines a unit",()=>{
 const q=baseQuestion({interaction:"numeric",choices:undefined,scoring:{mode:"numeric",acceptedValues:[12],unit:"cm"}});
 const result=grader.gradeSubmittedAssessmentAttempt(submitted(q,12));
 assert.equal(result.grade.items[0].outcome,"needs-review");assert.equal(result.grade.items[0].reasonCode,"unit-required");
});
test("does not convert mismatched units implicitly",()=>{
 const q=baseQuestion({interaction:"numeric",choices:undefined,scoring:{mode:"numeric",acceptedValues:[12],unit:"cm"}});
 const result=grader.gradeSubmittedAssessmentAttempt(submitted(q,{value:12,unit:"m"}));
 assert.equal(result.grade.items[0].outcome,"incorrect");assert.equal(result.grade.items[0].reasonCode,"unit-mismatch");
});
test("preserves case-sensitive scientific unit symbols",()=>{
 const q=baseQuestion({interaction:"numeric",choices:undefined,scoring:{mode:"numeric",acceptedValues:[12],unit:"Pa"}});
 assert.equal(grader.gradeSubmittedAssessmentAttempt(submitted(q,{value:12,unit:"Pa"})).grade.items[0].outcome,"correct");
 const result=grader.gradeSubmittedAssessmentAttempt(submitted(q,{value:12,unit:"pA"}));
 assert.equal(result.grade.items[0].outcome,"incorrect");
 assert.equal(result.grade.items[0].reasonCode,"unit-mismatch");
});
test("holds malformed numeric input for review instead of guessing",()=>{
 const q=baseQuestion({interaction:"numeric",choices:undefined,scoring:{mode:"numeric",acceptedValues:[12]}});
 assert.equal(grader.gradeSubmittedAssessmentAttempt(submitted(q,"12 cm")).grade.items[0].outcome,"needs-review");
});
test("matches accepted text after Unicode and whitespace normalization",()=>{
 const q=baseQuestion({interaction:"short-text",choices:undefined,scoring:{mode:"accepted-text",acceptedAnswers:["The cell"]}});
 assert.equal(grader.gradeSubmittedAssessmentAttempt(submitted(q,"  THE   CELL ")).grade.items[0].outcome,"correct");
});
test("respects case-sensitive text scoring",()=>{
 const q=baseQuestion({interaction:"short-text",choices:undefined,scoring:{mode:"accepted-text",acceptedAnswers:["ATP"],caseSensitive:true}});
 assert.equal(grader.gradeSubmittedAssessmentAttempt(submitted(q,"ATP")).grade.items[0].outcome,"correct");
 assert.equal(grader.gradeSubmittedAssessmentAttempt(submitted(q,"atp")).grade.items[0].outcome,"incorrect");
});
test("routes essay and drawing responses to human review",()=>{
 for(const interaction of ["essay","drawing","matching","ordering"]){
  const q=baseQuestion({interaction,choices:undefined,scoring:{mode:"manual"}});
  const result=grader.gradeSubmittedAssessmentAttempt(submitted(q,"learner work"));
  assert.equal(result.grade.items[0].outcome,"needs-review");assert.equal(result.grade.status,"provisional");
 }
});
test("keeps the whole assessment provisional while any item awaits manual review",()=>{
 const q1=baseQuestion({id:"q1"}),q2=baseQuestion({id:"q2",interaction:"essay",choices:undefined,scoring:{mode:"manual"}});
 const built=snapshots.createAssessmentAttemptSnapshot({attemptId:"attempt-mix",blueprintId:"b",seed:"s",createdAt:at,
  context,requestedCount:2,objectiveTargets:{"objective-1":2},selected:[{question:q1,objectiveId:"objective-1"},{question:q2,objectiveId:"objective-1"}]});
 let state=runtimeApi.createAssessmentAttemptRuntime({snapshot:built.snapshot,startedAt:"2026-12-26T10:01:00.000Z"}).runtime;
 for(const [i,qid,value] of [[1,"q1","b"],[2,"q2","handwritten response"]]){
  const saved=runtimeApi.saveAssessmentAttemptAnswer(state,{commandId:"m"+i,expectedRevision:state.revision,questionId:qid,value,savedAt:"2026-12-26T10:02:0"+i+".000Z"});state=saved.runtime;
 }
 const done=runtimeApi.submitAssessmentAttempt(state,{commandId:"submit",expectedRevision:state.revision,submittedAt:"2026-12-26T10:03:00.000Z"}).runtime;
 const result=grader.gradeSubmittedAssessmentAttempt(done);
 assert.equal(result.grade.status,"provisional");assert.equal("pointsAwarded" in result.grade,false);
 assert.equal(result.grade.provisionalScoredPoints,1);assert.equal(result.grade.needsReviewCount,1);
});
test("validates the immutable snapshot and rejects scoring-key tampering",()=>{
 const changed=structuredClone(submitted(baseQuestion(),"b"));changed.snapshot.items[0].question.scoring.correctChoiceId="a";
 const result=grader.gradeSubmittedAssessmentAttempt(changed);assert.equal(result.ok,false);assert.equal(result.code,"invalid-snapshot");
});
test("rejects a runtime whose final answer digest was changed",()=>{
 const changed=structuredClone(submitted(baseQuestion(),"b"));changed.answers.q1.value="a";
 const result=grader.gradeSubmittedAssessmentAttempt(changed);assert.equal(result.ok,false);assert.equal(result.code,"invalid-runtime");
});
test("preserves exact question version and source references",()=>{
 const result=grader.gradeSubmittedAssessmentAttempt(submitted(baseQuestion({version:4}),"b"));
 assert.equal(result.grade.items[0].questionVersion,4);assert.deepEqual(result.grade.items[0].sourceRefs,["student-book:page:12"]);
});
test("rejects a non-string payload for a choice item",()=>{
 const result=grader.gradeSubmittedAssessmentAttempt(submitted(baseQuestion(),{choiceId:"b"}));
 assert.equal(result.grade.items[0].outcome,"needs-review");
});
test("rejects extra fields in structured numeric responses",()=>{
 const q=baseQuestion({interaction:"numeric",choices:undefined,scoring:{mode:"numeric",acceptedValues:[3],unit:"kg"}});
 const result=grader.gradeSubmittedAssessmentAttempt(submitted(q,{value:3,unit:"kg",extra:"ignored"}));
 assert.equal(result.grade.items[0].outcome,"needs-review");
});
test("does not release a final total while an item is ungraded",()=>{
 const q=baseQuestion({interaction:"essay",choices:undefined,scoring:{mode:"manual"}});
 const result=grader.gradeSubmittedAssessmentAttempt(submitted(q,"long answer"));
 assert.equal(result.grade.status,"provisional");assert.equal(result.grade.pointsAwarded,undefined);
});
test("fails closed on a corrupted submitted runtime",()=>{
 const changed=structuredClone(submitted(baseQuestion(),"b"));changed.snapshot.items[0].question.id="changed";
 assert.equal(grader.gradeSubmittedAssessmentAttempt(changed).ok,false);
});
