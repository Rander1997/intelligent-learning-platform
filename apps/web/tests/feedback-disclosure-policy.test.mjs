import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const api=await loadTypeScriptModule(new URL("../src/lib/feedback-disclosure-policy.ts",import.meta.url));
const policy={correctness:"after-submit",hints:"staged",answerKey:"after-attempt-limit",answerKeyAfterAttempts:3,explanation:"after-answer-key"};
const item={id:"q1",lessonId:"lesson-1",sourceBlockId:"exercise-1",citationKeys:["book:p12"],approved:true,policy};
const assets=[
 {id:"hint-1",itemId:"q1",lessonId:"lesson-1",sourceBlockId:"exercise-1",citationKeys:["book:p12"],kind:"hint",stage:1,approved:true},
 {id:"hint-2",itemId:"q1",lessonId:"lesson-1",sourceBlockId:"exercise-1",citationKeys:["book:p12"],kind:"hint",stage:2,approved:true},
 {id:"explain-1",itemId:"q1",lessonId:"lesson-1",sourceBlockId:"exercise-1",citationKeys:["book:p12"],kind:"explanation",approved:true},
 {id:"answer-1",itemId:"q1",lessonId:"lesson-1",sourceBlockId:"exercise-1",citationKeys:["book:p12"],kind:"answer-key",approved:true},
 {id:"correct-feedback",itemId:"q1",lessonId:"lesson-1",sourceBlockId:"exercise-1",citationKeys:["book:p12"],kind:"correctness",outcome:"correct",approved:true},
 {id:"foreign-hint",itemId:"q1",lessonId:"lesson-1",sourceBlockId:"other-block",citationKeys:["book:p99"],kind:"hint",stage:1,approved:true},
];
const base={learnerId:"student-1",lessonId:"lesson-1",now:"2026-12-27T12:00:00.000Z",items:[item],assets,attempts:[]};
const attempt=(id,overrides={})=>({id,learnerId:"student-1",itemId:"q1",lessonId:"lesson-1",submittedAt:"2026-12-27T10:00:00.000Z",outcome:"incorrect",assistance:"none",hintsUsed:0,...overrides});
const disclosure=p=>p.disclosures[0];
test("keeps all feedback hidden before submission",()=>{const d=disclosure(api.createFeedbackDisclosurePlan(base));assert.equal(d.state,"not-attempted");assert.equal(d.correctness,"hidden");assert.equal(d.nextHintAssetId,undefined);assert.equal(d.answerKeyAssetId,undefined);assert.equal(d.explanationAssetId,undefined);});
test("offers only the next staged hint after an incorrect attempt",()=>{const d=disclosure(api.createFeedbackDisclosurePlan({...base,attempts:[attempt("a1")]}));assert.equal(d.nextHintAssetId,"hint-1");assert.deepEqual(d.hintAssetIds,["hint-1"]);assert.equal(d.answerKeyState,"locked");});
test("advances hints according to the trusted used-hint count",()=>{const d=disclosure(api.createFeedbackDisclosurePlan({...base,attempts:[attempt("a1",{hintsUsed:1,assistance:"hint"})]}));assert.equal(d.nextHintAssetId,"hint-2");assert.deepEqual(d.hintAssetIds,["hint-1","hint-2"]);});
test("reveals correctness without prematurely revealing the answer key",()=>{const d=disclosure(api.createFeedbackDisclosurePlan({...base,attempts:[attempt("a1")]}));assert.equal(d.correctness,"show-incorrect");assert.equal(d.answerKeyAssetId,undefined);});
test("unlocks answer and explanation after the configured attempt threshold",()=>{const attempts=[attempt("a1"),attempt("a2",{submittedAt:"2026-12-27T10:01:00Z"}),attempt("a3",{submittedAt:"2026-12-27T10:02:00Z"})];const d=disclosure(api.createFeedbackDisclosurePlan({...base,attempts}));assert.equal(d.answerKeyAssetId,"answer-1");assert.equal(d.explanationAssetId,"explain-1");assert.equal(d.answerKeyState,"available");});
test("uses the latest attempt as the current state",()=>{const attempts=[attempt("a1",{outcome:"correct"}),attempt("a2",{submittedAt:"2026-12-27T10:01:00Z",outcome:"incorrect"})];const d=disclosure(api.createFeedbackDisclosurePlan({...base,attempts}));assert.equal(d.correctness,"show-incorrect");assert.equal(d.answerKeyAssetId,undefined);});
test("teacher-only answer release requires explicit review of the latest attempt",()=>{const p={...policy,answerKey:"after-teacher-review",explanation:"teacher-only"};const before=disclosure(api.createFeedbackDisclosurePlan({...base,items:[{...item,policy:p}],attempts:[attempt("a1")]}));assert.equal(before.answerKeyAssetId,undefined);const after=disclosure(api.createFeedbackDisclosurePlan({...base,items:[{...item,policy:p}],attempts:[attempt("a1",{teacherReviewed:true})]}));assert.equal(after.answerKeyAssetId,"answer-1");assert.equal(after.explanationAssetId,"explain-1");});
test("halts all automatic disclosure for ambiguous grading",()=>{const d=disclosure(api.createFeedbackDisclosurePlan({...base,attempts:[attempt("a1",{outcome:"needs-review",hintsUsed:2})]}));assert.equal(d.state,"awaiting-review");assert.equal(d.correctness,"await-teacher");assert.equal(d.nextHintAssetId,undefined);assert.equal(d.answerKeyAssetId,undefined);});
test("honors disabled hint policy",()=>{const d=disclosure(api.createFeedbackDisclosurePlan({...base,items:[{...item,policy:{...policy,hints:"disabled"}}],attempts:[attempt("a1")]}));assert.equal(d.nextHintAssetId,undefined);assert.deepEqual(d.hintAssetIds,[]);});
test("does not expose answer key merely because the learner answered correctly",()=>{const d=disclosure(api.createFeedbackDisclosurePlan({...base,attempts:[attempt("a1",{outcome:"correct"})]}));assert.equal(d.correctness,"show-correct");assert.equal(d.answerKeyAssetId,undefined);});
test("excludes assets with mismatched source lineage",()=>{const p=api.createFeedbackDisclosurePlan({...base,attempts:[attempt("a1")]});assert.equal(p.excludedAssetCount,1);assert.equal(disclosure(p).nextHintAssetId,"hint-1");});
test("rejects cross-learner, future, duplicate and unregistered attempts",()=>{for(const bad of [[attempt("a1",{learnerId:"student-2"})],[attempt("a1",{submittedAt:"2026-12-28T00:00:00Z"})],[attempt("a1"),attempt("a1")],[attempt("a1",{itemId:"foreign"})]]){const p=api.createFeedbackDisclosurePlan({...base,attempts:bad});assert.deepEqual(p.disclosures,[]);assert.ok(p.issues.length);}});
test("rejects invalid thresholds and duplicate asset IDs",()=>{const bad=api.createFeedbackDisclosurePlan({...base,items:[{...item,policy:{...policy,answerKeyAfterAttempts:0}}]});assert.ok(bad.issues.length);const duplicate=api.createFeedbackDisclosurePlan({...base,assets:[...assets,assets[0]]});assert.ok(duplicate.issues.length);});
test("requires approved items and exact lesson scope",()=>{const p=api.createFeedbackDisclosurePlan({...base,items:[{...item,approved:false}]});assert.equal(p.disclosures.length,0);});
test("safety verifier rejects tampered disclosure permissions",()=>{const p=api.createFeedbackDisclosurePlan({...base,attempts:[attempt("a1")]});assert.equal(api.isFeedbackDisclosurePlanSafe(p,{...base,attempts:[attempt("a1")]}),true);const changed=structuredClone(p);changed.disclosures[0].answerKeyAssetId="answer-1";assert.equal(api.isFeedbackDisclosurePlanSafe(changed,{...base,attempts:[attempt("a1")]}),false);});

test("selects a source-approved correctness message for the actual outcome",()=>{
 const d=disclosure(api.createFeedbackDisclosurePlan({...base,attempts:[attempt("a1",{outcome:"correct"})]}));
 assert.equal(d.correctnessAssetId,"correct-feedback");
});
test("rejects correctness assets without an explicit outcome",()=>{
 const broken={...assets[4],id:"bad-correctness",kind:"correctness",outcome:undefined};
 const p=api.createFeedbackDisclosurePlan({...base,assets:[...assets,broken]});
 assert.ok(p.issues.length);
});

test("preserves partially-correct as a distinct feedback state",()=>{
 const d=disclosure(api.createFeedbackDisclosurePlan({...base,attempts:[attempt("a1",{outcome:"partially-correct"})]}));
 assert.equal(d.correctness,"show-partial");
});

test("rejects gaps or duplicate stages in approved hint sequences",()=>{
 const gap={...assets[0],id:"hint-stage-2-only",stage:2};
 const p=api.createFeedbackDisclosurePlan({...base,assets:[gap]});
 assert.ok(p.issues.length);
 const duplicate={...assets[0],id:"hint-1-duplicate"};
 const q=api.createFeedbackDisclosurePlan({...base,assets:[...assets,duplicate]});
 assert.ok(q.issues.length);
});
test("rejects conflicting answer-key and explanation assets instead of choosing arbitrarily",()=>{
 const duplicate={...assets[3],id:"answer-2"};
 const p=api.createFeedbackDisclosurePlan({...base,assets:[...assets,duplicate]});
 assert.ok(p.issues.length);
});
