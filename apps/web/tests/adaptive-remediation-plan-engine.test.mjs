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

test("safety check rejects forged actions, teacher-review status and summaries",()=>{const i=input(),p=api.createAdaptiveRemediationPlan(i);assert.equal(api.isAdaptiveRemediationPlanSafe(p,i),true);const wrongAction={...p,steps:p.steps.map((s,n)=>n===0?{...s,action:"practice-approved-exercise"}:s)};assert.equal(api.isAdaptiveRemediationPlanSafe(wrongAction,i),false);assert.equal(api.isAdaptiveRemediationPlanSafe({...p,status:"blocked"},i),false);assert.equal(api.isAdaptiveRemediationPlanSafe({...p,summary:{...p.summary,teacherReviewsRequired:1}},i),false);});
test("safety check fails closed when inputs are absent",()=>{assert.equal(api.isAdaptiveRemediationPlanSafe(null,input()),false);assert.equal(api.isAdaptiveRemediationPlanSafe(api.createAdaptiveRemediationPlan(input()),null),false);});


test("fails closed for malformed or incomplete recommendation paths",()=>{
 for(const patch of [
  analysis=>({...analysis,summary:{}}),
  analysis=>({...analysis,recommendations:[{...analysis.recommendations[0],recommendedPath:[null]}]}),
  analysis=>({...analysis,recommendations:[{...analysis.recommendations[0],recommendedPath:[{...analysis.recommendations[0].recommendedPath[0],title:"مهارة مزيفة"}]}]}),
  analysis=>({...analysis,recommendations:[{...analysis.recommendations[0],recommendedPath:[...analysis.recommendations[0].recommendedPath,{...analysis.recommendations[0].recommendedPath.at(-1)}]}]}),
  analysis=>({...analysis,recommendations:[{...analysis.recommendations[0],recommendedPath:[...analysis.recommendations[0].recommendedPath.slice(0,-1),{...analysis.recommendations[0].recommendedPath.at(-1),sourceBlockIds:["foreign"]}]}]}),
 ]){
  const i=input();i.analysis=patch(i.analysis);
  assert.equal(api.createAdaptiveRemediationPlan(i).status,"blocked");
 }
});

test("requires unique citation keys and non-negative asset sequence values",()=>{
 for(const patch of [{citationKeys:["book:p1","book:p1"]},{sequence:-1}]){
  const i=input();i.assets=[{...assets[0],...patch}];
  assert.equal(api.createAdaptiveRemediationPlan(i).status,"blocked");
 }
 const i=input();i.independentChecks=[{...checks[0],citationKeys:["book:p1","book:p1"]}];
 assert.equal(api.createAdaptiveRemediationPlan(i).status,"blocked");
});

test("rejects recommendation paths that omit the target or change curriculum node lineage",()=>{
 const i=input(),rec=i.analysis.recommendations[0];
 i.analysis={...i.analysis,recommendations:[{...rec,recommendedPath:rec.recommendedPath.slice(0,-1)}]};
 assert.equal(api.createAdaptiveRemediationPlan(i).status,"blocked");
});


test("rejects a path node that is not an ancestor of the selected target",()=>{
 const i=input(), unrelated={skillId:"photosynthesis",title:"البناء الضوئي",lessonIds:["l3"],sourceBlockIds:["p3"]};
 i.graph={...graph,nodes:[...graph.nodes,unrelated]};
 const rec=i.analysis.recommendations[0];
 i.analysis={...i.analysis,recommendations:[{...rec,recommendedPath:[
  {...rec.recommendedPath[0]},
  {skillId:"photosynthesis",title:"البناء الضوئي",status:"practice-needed",role:"supporting-prerequisite",
   lessonIds:["l3"],sourceBlockIds:["p3"],nextAction:"practice-source-exercises"},
  {...rec.recommendedPath.at(-1)}
 ]}]};
 assert.equal(api.createAdaptiveRemediationPlan(i).status,"blocked");
});

test("rejects a real ancestor disguised with the wrong dependency role",()=>{
 const i=input(),rec=i.analysis.recommendations[0];
 i.analysis={...i.analysis,recommendations:[{...rec,recommendedPath:[
  {...rec.recommendedPath[0],role:"supporting-prerequisite"},
  {...rec.recommendedPath.at(-1)}
 ]}]};
 assert.equal(api.createAdaptiveRemediationPlan(i).status,"blocked");
});

test("accepts multi-branch prerequisite paths with non-adjacent ancestor steps",()=>{
 const i=input();
 const middle={skillId:"organelles",title:"العضيات",lessonIds:["l3"],sourceBlockIds:["p3"]};
 const side={skillId:"cell-membrane",title:"الغشاء الخلوي",lessonIds:["l4"],sourceBlockIds:["p4"]};
 i.graph={...graph,nodes:[...graph.nodes,middle,side],edges:[
  ...graph.edges,
  {prerequisiteSkillId:"organelles",targetSkillId:"cells",relationship:"required",status:"approved",authoredBy:"owner"},
  {prerequisiteSkillId:"cell-membrane",targetSkillId:"tissues",relationship:"supporting",status:"approved",authoredBy:"owner"}
 ]};
 const rec=i.analysis.recommendations[0];
 const organelle={skillId:"organelles",title:"العضيات",status:"practice-needed",role:"required-prerequisite",lessonIds:["l3"],sourceBlockIds:["p3"],nextAction:"practice-source-exercises"};
 const membrane={skillId:"cell-membrane",title:"الغشاء الخلوي",status:"emerging",role:"supporting-prerequisite",lessonIds:["l4"],sourceBlockIds:["p4"],nextAction:"take-independent-check"};
 i.analysis={...i.analysis,recommendations:[{...rec,recommendedPath:[
  {...rec.recommendedPath[0]},organelle,membrane,{...rec.recommendedPath.at(-1)}
 ]}]};
 i.assets=[...assets,
  {...meta,id:"a4",skillId:"organelles",lessonId:"l3",sourceBlockId:"p3",title:"شرح العضيات",kind:"explanation",sequence:1,citationKeys:["book:p3"],approvalStatus:"approved"},
  {...meta,id:"a5",skillId:"cell-membrane",lessonId:"l4",sourceBlockId:"p4",title:"شرح الغشاء",kind:"explanation",sequence:1,citationKeys:["book:p4"],approvalStatus:"approved"}
 ];
 i.independentChecks=[...checks,
  {...meta,itemId:"q3",skillId:"organelles",lessonId:"l3",sourceBlockId:"p3",citationKeys:["book:p3"],approvalStatus:"approved"},
  {...meta,itemId:"q4",skillId:"cell-membrane",lessonId:"l4",sourceBlockId:"p4",citationKeys:["book:p4"],approvalStatus:"approved"}
 ];
 const plan=api.createAdaptiveRemediationPlan(i);
 assert.notEqual(plan.status,"blocked");
 assert.equal(plan.steps.some(step=>step.skillId==="organelles"),true);
 assert.equal(plan.steps.some(step=>step.skillId==="cell-membrane"),true);
});


test("rejects target status contradictions between recommendation and path",()=>{
 const i=input(),rec=i.analysis.recommendations[0];
 i.analysis={...i.analysis,recommendations:[{...rec,targetStatus:"demonstrated"}]};
 assert.equal(api.createAdaptiveRemediationPlan(i).status,"blocked");
 const j=input(),target=j.analysis.recommendations[0];
 j.analysis={...j.analysis,recommendations:[{...target,recommendedPath:target.recommendedPath.map((step,index)=>
  index===target.recommendedPath.length-1?{...step,status:"emerging"}:step
 )}]};
 assert.equal(api.createAdaptiveRemediationPlan(j).status,"blocked");
});
