import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const api = await loadTypeScriptModule(new URL("../src/lib/assessment-result-release.ts", import.meta.url));
const now = "2026-12-26T12:00:00.000Z";
const makePolicy = (overrides = {}) => ({ schemaVersion:"rander-result-release/1.0",
  score:{mode:"immediate"}, questions:{mode:"immediate"}, studentResponses:{mode:"immediate"},
  correctness:{mode:"immediate"}, correctAnswers:{mode:"immediate"}, feedback:{mode:"immediate"}, ...overrides });
const payload = { attemptId:"attempt-1", attemptNumber:1, totalScore:8, totalPointsPossible:10,
  generalFeedback:"Review the rule.", items:[{questionId:"q1",questionText:"Choose.",studentResponse:"go",
  isCorrect:false,correctAnswer:"goes",feedback:"Use third person.",pointsAwarded:0,pointsPossible:1}] };
const context = (overrides={}) => ({attemptNumber:1,isFinalAttempt:true,submittedAt:now,now,...overrides});
test("immediate rules expose the configured result channels", () => {
 const result=api.projectStudentAssessmentResult(payload,makePolicy(),context());
 assert.deepEqual(result.score,{awarded:8,possible:10}); assert.equal(result.items[0].correctAnswer,"goes");
 assert.equal(result.generalFeedback,"Review the rule.");
});
test("never rules omit sensitive values from the returned object", () => {
 const p=makePolicy({score:{mode:"never"},questions:{mode:"never"},studentResponses:{mode:"never"},
 correctness:{mode:"never"},correctAnswers:{mode:"never"},feedback:{mode:"never"}});
 const result=api.projectStudentAssessmentResult(payload,p,context());
 assert.equal("score" in result,false); assert.deepEqual(result.items[0],{questionId:"q1"});
 assert.equal("generalFeedback" in result,false);
});
test("after-final-attempt rules hide answers before the final attempt", () => {
 const p=makePolicy({correctAnswers:{mode:"after-final-attempt"}});
 assert.equal("correctAnswer" in api.projectStudentAssessmentResult(payload,p,context({isFinalAttempt:false})).items[0],false);
 assert.equal(api.projectStudentAssessmentResult(payload,p,context()).items[0].correctAnswer,"goes");
});
test("scheduled visibility honors inclusive start and exclusive hide boundaries", () => {
 const p=makePolicy({feedback:{mode:"scheduled",availableAt:"2026-12-27T00:00:00.000Z",hideAt:"2026-12-28T00:00:00.000Z"}});
 assert.equal("feedback" in api.projectStudentAssessmentResult(payload,p,context()).items[0],false);
 const atStart=api.projectStudentAssessmentResult(payload,p,context({now:"2026-12-27T00:00:00.000Z"}));
 assert.equal(atStart.items[0].feedback,"Use third person.");
 const atEnd=api.projectStudentAssessmentResult(payload,p,context({now:"2026-12-28T00:00:00.000Z"}));
 assert.equal("feedback" in atEnd.items[0],false);
});
test("invalid schedules and malformed timestamps fail closed", () => {
 assert.equal(api.isAssessmentResultReleasePolicyValid(makePolicy({correctAnswers:{mode:"scheduled"}})),false);
 assert.equal(api.projectStudentAssessmentResult(payload,makePolicy({correctAnswers:{mode:"scheduled",availableAt:"tomorrow"}}),context()),null);
});
test("mismatched attempt context and malformed payloads fail closed", () => {
 assert.equal(api.projectStudentAssessmentResult(payload,makePolicy(),context({attemptNumber:2})),null);
 assert.equal(api.projectStudentAssessmentResult({...payload,items:[{questionId:"q1"}]},makePolicy(),context()),null);
});
test("disabled response and answer fields are not leaked", () => {
 const result=api.projectStudentAssessmentResult(payload,makePolicy({studentResponses:{mode:"never"},correctAnswers:{mode:"never"}}),context());
 assert.equal("studentResponse" in result.items[0],false); assert.equal("correctAnswer" in result.items[0],false);
 assert.equal(result.items[0].questionText,"Choose.");
});

test("supports partially-correct verdicts without collapsing them into incorrect", () => {
 const p=payload; const mixed={...p,items:[{...p.items[0],isCorrect:undefined,correctness:"partially-correct"}]};
 const result=api.projectStudentAssessmentResult(mixed,makePolicy(),context());
 assert.equal(result.items[0].correctness,"partially-correct");
});
test("keeps provisional grades from leaking totals, points, answers or feedback", () => {
 const provisional={...payload,items:[
  {...payload.items[0],isCorrect:undefined,correctness:"correct"},
  {...payload.items[0],questionId:"q2",correctness:"needs-review",isCorrect:undefined},
 ]};
 const result=api.projectStudentAssessmentResult(provisional,makePolicy(),context({isGradeFinal:false}));
 assert.equal("score" in result,false);
 assert.equal("points" in result.items[0],false);
 assert.equal("correctAnswer" in result.items[0],false);
 assert.equal("feedback" in result.items[0],false);
 assert.equal("correctness" in result.items[0],false);
 assert.equal(result.items[1].correctness,"pending-review");
 assert.equal(result.items[0].questionText,"Choose.");
 assert.equal(result.items[0].studentResponse,"go");
});
test("rejects contradictory legacy boolean and explicit correctness verdicts", () => {
 const mixed={...payload,items:[{...payload.items[0],isCorrect:true,correctness:"incorrect"}]};
 assert.equal(api.projectStudentAssessmentResult(mixed,makePolicy(),context()),null);
});

test("rejects an unresolved item marked as part of a finalized grade", () => {
 const unresolved={...payload,items:[{...payload.items[0],isCorrect:undefined,correctness:"needs-review"}]};
 assert.equal(api.projectStudentAssessmentResult(unresolved,makePolicy(),context({isGradeFinal:true})),null);
});
