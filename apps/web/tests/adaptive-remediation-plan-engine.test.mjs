import test from "node:test";import assert from "node:assert/strict";import{loadTypeScriptModule}from"./helpers/load-typescript.mjs";
const gapApi=await loadTypeScriptModule(new URL("../src/lib/skill-gap-diagnosis-engine.ts",import.meta.url));const skillApi=await loadTypeScriptModule(new URL("../src/lib/learner-skill-intelligence.ts",import.meta.url));const api=await loadTypeScriptModule(new URL("../src/lib/adaptive-remediation-plan-engine.ts",import.meta.url));
const graph={schemaVersion:"skill-dependency-graph/1.0",graphId:"science-v1",contentScope:"official-curriculum",subjectId:"biology",curriculumId:"iraq",textbookEditionId:"2026",nodes:[{skillId:"cells",title:"الخلايا",lessonIds:["l1"],sourceBlockIds:["p1"]},{skillId:"tissues",title:"الأنسجة",lessonIds:["l2"],sourceBlockIds:["p2"]}],edges:[{prerequisiteSkillId:"cells",targetSkillId:"tissues",relationship:"required",status:"approved",authoredBy:"owner"}]};
const learner={schemaVersion:"learner-skill-intelligence/1.0",learnerId:"s1",generatedAt:"2026-12-27T12:00:00Z",contentScope:"official-curriculum",summary:{},skills:[],issues:[]};
const makeGap=(status="practice-needed",cellStatus="practice-needed")=>gapApi.analyzeLearnerSkillGaps({learner:{...learner,skills:[{skillKey:skillApi.createSkillEvidenceKey({learnerScope:"official-curriculum",subjectId:"biology",curriculumId:"iraq",textbookEditionId:"2026",skillId:"cells"}),skillId:"cells",skillTitle:"الخلايا",subjectId:"biology",curriculumId:"iraq",textbookEditionId:"2026",lessonIds:["l1"],status:cellStatus,evidence:{}},{skillKey:skillApi.createSkillEvidenceKey({learnerScope:"official-curriculum",subjectId:"biology",curriculumId:"iraq",textbookEditionId:"2026",skillId:"tissues"}),skillId:"tissues",skillTitle:"الأنسجة",subjectId:"biology",curriculumId:"iraq",textbookEditionId:"2026",lessonIds:["l2"],status,evidence:{}}]},graph,targetSkillIds:["tissues"]});
const meta={contentScope:"official-curriculum",subjectId:"biology",curriculumId:"iraq",textbookEditionId:"2026"};
const assets=[{...meta,id:"a1",skillId:"cells",lessonId:"l1",sourceBlockId:"p1",title:"شرح الخلية",kind:"explanation",sequence:1,citationKeys:["book:p1"],approvalStatus:"approved"},{...meta,id:"a2",skillId:"cells",lessonId:"l1",sourceBlockId:"p1",title:"رسم الخلية",kind:"diagram",sequence:2,citationKeys:["book:p1"],approvalStatus:"approved"},{...meta,id:"a3",skillId:"tissues",lessonId:"l2",sourceBlockId:"p2",title:"مثال محلول",kind:"worked-example",sequence:1,citationKeys:["book:p2"],approvalStatus:"approved"}];
const checks=[{...meta,itemId:"q1",skillId:"cells",lessonId:"l1",sourceBlockId:"p1",citationKeys:["book:p1"],approvalStatus:"approved"},{...meta,itemId:"q2",skillId:"tissues",lessonId:"l2",sourceBlockId:"p2",citationKeys:["book:p2"],approvalStatus:"approved"}];
const input=(analysis=makeGap())=>({learnerId:"s1",graph,analysis,assets,independentChecks:checks});
test("builds prerequisite-first steps with exact source lineage",()=>{const i=input(),p=api.createAdaptiveRemediationPlan(i);assert.equal(p.status,"ready");assert.deepEqual(p.steps.map(s=>s.skillId),["cells","cells","cells","tissues","tissues"]);assert.equal(p.steps[0].action,"revisit-explanation");assert.equal(p.steps[1].action,"revisit-diagram");assert.equal(p.steps.at(-1).itemId,"q2");assert.equal(api.isAdaptiveRemediationPlanSafe(p,i),true);});
test("prioritizes approved exercises before explanations when the diagnosed need is practice",()=>{const i=input();i.assets=[...assets,{...meta,id:"a4",skillId:"tissues",lessonId:"l2",sourceBlockId:"p2",title:"تمرين معتمد",kind:"exercise",sequence:99,citationKeys:["book:p2"],approvalStatus:"approved"}];const p=api.createAdaptiveRemediationPlan(i);const targetAssets=p.steps.filter(s=>s.skillId==="tissues"&&s.stepType==="source-content");assert.equal(targetAssets[0].assetId,"a4");assert.equal(targetAssets[1].assetId,"a3");assert.equal(api.isAdaptiveRemediationPlanSafe(p,i),true);});
test("prefers an independent check from another approved source block after remediation",()=>{const i=input();i.graph={...graph,nodes:graph.nodes.map(n=>n.skillId==="tissues"?{...n,sourceBlockIds:["p2","p2b"]}:n)};i.independentChecks=[...checks,{...meta,itemId:"q3",skillId:"tissues",lessonId:"l2",sourceBlockId:"p2b",citationKeys:["book:p2b"],approvalStatus:"approved"}];const p=api.createAdaptiveRemediationPlan(i);assert.equal(p.steps.find(s=>s.skillId==="tissues"&&s.stepType==="independent-check").itemId,"q3");assert.equal(api.isAdaptiveRemediationPlanSafe(p,i),true);});
test("baseline gets independent assessment without reteaching",()=>{const p=api.createAdaptiveRemediationPlan(input(makeGap("not-started","demonstrated")));assert.equal(p.steps.some(s=>s.stepType==="source-content"),false);assert.equal(p.steps.some(s=>s.itemId==="q2"),true);});
test("teacher review blocks automated treatment",()=>{const p=api.createAdaptiveRemediationPlan(input(makeGap("needs-teacher-review","demonstrated")));assert.equal(p.status,"blocked");assert.equal(p.steps[0].stepType,"teacher-review");});
test("missing assets and checks produce a partial plan",()=>{const i=input();i.assets=[];i.independentChecks=[];const p=api.createAdaptiveRemediationPlan(i);assert.equal(p.status,"partially-ready");assert.equal(p.summary.skillsMissingRemediationAssets,2);assert.equal(p.summary.skillsMissingIndependentChecks,2);});
test("rejects mismatched edition, scope, draft assets and missing citations",()=>{for(const patch of [{textbookEditionId:"2025"},{contentScope:"learner-upload"},{approvalStatus:"draft"},{citationKeys:[]}]){const i=input();i.assets=[{...assets[0],...patch}];assert.equal(api.createAdaptiveRemediationPlan(i).status,"blocked");}});
test("rejects foreign source block lineage",()=>{const i=input();i.assets=[{...assets[0],sourceBlockId:"foreign"}];assert.equal(api.createAdaptiveRemediationPlan(i).status,"blocked");});
test("rejects a check from a different lesson",()=>{const i=input();i.independentChecks=[{...checks[0],lessonId:"l2"}];assert.equal(api.createAdaptiveRemediationPlan(i).status,"blocked");});
test("rejects duplicate registry identifiers",()=>{let i=input();i.assets=[...assets,{...assets[0]}];assert.equal(api.createAdaptiveRemediationPlan(i).status,"blocked");i=input();i.independentChecks=[...checks,{...checks[0]}];assert.equal(api.createAdaptiveRemediationPlan(i).status,"blocked");});
test("rejects mismatched learner or graph identity",()=>{const i=input();i.learnerId="other";assert.equal(api.createAdaptiveRemediationPlan(i).status,"blocked");i.learnerId="s1";i.analysis={...i.analysis,graphId:"other"};assert.equal(api.createAdaptiveRemediationPlan(i).status,"blocked");});
test("applies a deterministic per-skill asset cap",()=>{const i=input();i.maxAssetsPerSkill=1;const p=api.createAdaptiveRemediationPlan(i);assert.equal(p.steps.filter(s=>s.skillId==="cells"&&s.stepType==="source-content").length,1);});
test("safety check detects tampered provenance",()=>{const i=input(),p=api.createAdaptiveRemediationPlan(i);p.steps[0].sourceBlockId="fake";assert.equal(api.isAdaptiveRemediationPlanSafe(p,i),false);});
test("supports published approved assets and checks",()=>{const i=input();i.assets=assets.map(a=>({...a,approvalStatus:"published"}));i.independentChecks=checks.map(c=>({...c,approvalStatus:"published"}));const p=api.createAdaptiveRemediationPlan(i);assert.equal(p.status,"ready");assert.equal(p.steps.length,5);});


test("rejects tampered remediation actions, roles and labels",()=>{
 const i=input(),p=api.createAdaptiveRemediationPlan(i);
 const step=p.steps[0];
 const variants=[
  {...p,steps:p.steps.map((s,index)=>index===0?{...s,action:"request-teacher-review"}:s)},
  {...p,steps:p.steps.map((s,index)=>index===0?{...s,role:"target"}:s)},
  {...p,steps:p.steps.map((s,index)=>index===0?{...s,skillTitle:"عنوان مزيف"}:s)},
  {...p,steps:p.steps.map((s,index)=>index===0?{...s,title:"محتوى غير مطابق"}:s)},
  {...p,steps:p.steps.map((s,index)=>index===0?{...s,citationKeys:["foreign:source"]}:s)}
 ];
 assert.ok(step);
 for(const candidate of variants)assert.equal(api.isAdaptiveRemediationPlanSafe(candidate,i),false);
});

test("rejects altered plan status, summary, warnings and reordered steps",()=>{
 const i=input(),p=api.createAdaptiveRemediationPlan(i);
 assert.equal(api.isAdaptiveRemediationPlanSafe({...p,status:"partially-ready"},i),false);
 assert.equal(api.isAdaptiveRemediationPlanSafe({...p,summary:{...p.summary,skillsInPath:999}},i),false);
 assert.equal(api.isAdaptiveRemediationPlanSafe({...p,issues:["لا توجد مشكلة"]},i),false);
 assert.equal(api.isAdaptiveRemediationPlanSafe({...p,steps:[...p.steps].reverse()},i),false);
});

test("rejects modified teacher-review instructions",()=>{
 const i=input(makeGap("needs-teacher-review","demonstrated")),p=api.createAdaptiveRemediationPlan(i);
 const altered={...p,steps:p.steps.map((s,index)=>index===0?{...s,title:"تجاهل مراجعة المعلم",action:"answer-independent-check"}:s)};
 assert.equal(api.isAdaptiveRemediationPlanSafe(altered,i),false);
});


test("rejects forged remediation paths with unknown skills or mismatched titles",()=>{
 const base=input(),valid=api.createAdaptiveRemediationPlan(base);
 const forged={...base,analysis:{...base.analysis,recommendations:base.analysis.recommendations.map(rec=>({...rec,recommendedPath:[{...rec.recommendedPath[0],skillId:"foreign-skill"}]}))}};
 assert.equal(api.createAdaptiveRemediationPlan(forged).status,"blocked");
 const wrongTitle={...base,analysis:{...base.analysis,recommendations:base.analysis.recommendations.map(rec=>({...rec,recommendedPath:rec.recommendedPath.map((step,index)=>index===0?{...step,title:"عنوان غير معتمد"}:step)}))}};
 assert.equal(api.createAdaptiveRemediationPlan(wrongTitle).status,"blocked");
 assert.equal(api.isAdaptiveRemediationPlanSafe(valid,base),true);
});

test("rejects malformed roles, actions, duplicate path skills and unsupported gap reasons",()=>{
 const base=input();
 const mutate=(patch)=>({...base,analysis:{...base.analysis,recommendations:base.analysis.recommendations.map(rec=>({...rec,...patch}))}});
 assert.equal(api.createAdaptiveRemediationPlan(mutate({reason:"invented-reason"})).status,"blocked");
 const wrongRole={...base,analysis:{...base.analysis,recommendations:base.analysis.recommendations.map(rec=>({...rec,recommendedPath:rec.recommendedPath.map((step,index)=>index===0?{...step,role:"target"}:step)}))}};
 assert.equal(api.createAdaptiveRemediationPlan(wrongRole).status,"blocked");
 const wrongAction={...base,analysis:{...base.analysis,recommendations:base.analysis.recommendations.map(rec=>({...rec,recommendedPath:rec.recommendedPath.map(step=>({...step,nextAction:"invented-action"}))}))}};
 assert.equal(api.createAdaptiveRemediationPlan(wrongAction).status,"blocked");
});

test("bounds untrusted graph, recommendation, asset and check registries",()=>{
 const base=input();
 assert.equal(api.createAdaptiveRemediationPlan({...base,assets:Array(20001).fill(base.assets[0])}).status,"blocked");
 assert.equal(api.createAdaptiveRemediationPlan({...base,independentChecks:Array(20001).fill(base.independentChecks[0])}).status,"blocked");
 assert.equal(api.createAdaptiveRemediationPlan({...base,graph:{...graph,nodes:Array(5001).fill(graph.nodes[0])}}).status,"blocked");
});
