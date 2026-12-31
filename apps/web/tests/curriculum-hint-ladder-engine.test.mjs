import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const engine=await loadTypeScriptModule(new URL("../src/lib/curriculum-hint-ladder-engine.ts",import.meta.url));
const hint=(level)=>({id:"hint-"+level,assessmentItemId:"item-1",skillId:"skill-1",lessonId:"lesson-1",
 sourceBlockId:"exercise-1",citationKeys:["book-page-12"],level,hintText:"تلميح تدريجي من المصدر "+level,
 contentScope:"official-curriculum",approvalStatus:"approved"});
const input={learnerId:"student-1",assessmentItemId:"item-1",skillId:"skill-1",lessonId:"lesson-1",
 contentScope:"official-curriculum",sourceBlockId:"exercise-1",citationKeys:["book-page-12"],
 currentLevel:0,hints:[hint(1),hint(2),hint(3)]};
test("reveals one hint at a time in increasing scaffold strength",()=>{
 const first=engine.revealNextCurriculumHint(input);
 assert.equal(first.revealedLevel,1);assert.equal(first.remainingHints,2);
 const second=engine.revealNextCurriculumHint({...input,currentLevel:1});
 assert.equal(second.revealedLevel,2);assert.equal(second.remainingHints,1);
});
test("does not reveal hints outside the learner's current assessment item",()=>{
 const result=engine.revealNextCurriculumHint({...input,assessmentItemId:"other-item"});
 assert.equal(result.status,"rejected");
});
test("rejects unapproved or cross-source hints",()=>{
 assert.equal(engine.revealNextCurriculumHint({...input,hints:[{...hint(1),approvalStatus:"draft"},hint(2),hint(3)]}).status,"rejected");
 assert.equal(engine.revealNextCurriculumHint({...input,hints:[{...hint(1),sourceBlockId:"other"},hint(2),hint(3)]}).status,"rejected");
});
test("rejects skipped levels, duplicate levels and unsupported hint counts",()=>{
 assert.equal(engine.revealNextCurriculumHint({...input,hints:[hint(1),hint(3)]}).status,"rejected");
 assert.equal(engine.revealNextCurriculumHint({...input,hints:[hint(1),{...hint(2),id:"duplicate",level:1},hint(3)]}).status,"rejected");
 assert.equal(engine.revealNextCurriculumHint({...input,hints:[hint(1),hint(2),hint(3),{...hint(3),id:"hint-4"}]}).status,"rejected");
});
test("returns complete when all approved hints have been revealed",()=>{
 const result=engine.revealNextCurriculumHint({...input,currentLevel:3});
 assert.equal(result.status,"complete");assert.equal(result.hint,null);
});
test("detects tampering with a generated hint result",()=>{
 const result=engine.revealNextCurriculumHint(input);
 assert.equal(engine.isCurriculumHintLadderResultSafe(result,input),true);
 assert.equal(engine.isCurriculumHintLadderResultSafe({...result,hint:{...result.hint,text:"tampered"}},input),false);
});

test("rejects a forged progress counter that skips unrevealed hints",()=>{
 assert.equal(engine.revealNextCurriculumHint({...input,currentLevel:3,hints:[hint(1)]}).status,"rejected");
});
test("rejects duplicate hint levels even when identifiers differ",()=>{
 assert.equal(engine.revealNextCurriculumHint({...input,hints:[hint(1),{...hint(2),id:"other-2",level:1},hint(3)]}).status,"rejected");
});
