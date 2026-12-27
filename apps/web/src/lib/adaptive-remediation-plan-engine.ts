import { validateSkillDependencyGraph, type ApprovedSkillDependencyGraph } from "./skill-gap-diagnosis-engine";
import type { SkillEvidenceStatus } from "./learner-skill-intelligence";
export type RemediationAssetKind="explanation"|"worked-example"|"diagram"|"vocabulary"|"exercise";
export type ApprovedRemediationAsset={id:string;skillId:string;lessonId:string;sourceBlockId:string;title:string;kind:RemediationAssetKind;sequence:number;citationKeys:string[];contentScope:"official-curriculum"|"learner-upload";subjectId:string;curriculumId:string;textbookEditionId:string;approvalStatus:"approved"|"published"};
export type ApprovedIndependentCheck={itemId:string;skillId:string;lessonId:string;sourceBlockId:string;citationKeys:string[];contentScope:"official-curriculum"|"learner-upload";subjectId:string;curriculumId:string;textbookEditionId:string;approvalStatus:"approved"|"published"};
export type RemediationPlanInput={learnerId:string;graph:ApprovedSkillDependencyGraph;analysis:{schemaVersion:string;learnerId:string;graphId:string;contentScope:string;summary:{invalidGraph:boolean};recommendations:{targetSkillId:string;targetTitle:string;targetStatus:SkillEvidenceStatus;reason:string;diagnosisIsCausal:false;recommendedPath:{skillId:string;title:string;status:SkillEvidenceStatus|"not-started";role:"required-prerequisite"|"supporting-prerequisite"|"target";lessonIds:string[];sourceBlockIds:string[];nextAction:"study-source-lesson"|"practice-source-exercises"|"teacher-review"|"take-independent-check"}[]}[]};assets:ApprovedRemediationAsset[];independentChecks:ApprovedIndependentCheck[];maxAssetsPerSkill?:number};
export type RemediationStep={id:string;skillId:string;skillTitle:string;role:"required-prerequisite"|"supporting-prerequisite"|"target";stepType:"source-content"|"independent-check"|"teacher-review";action:"revisit-explanation"|"revisit-worked-example"|"revisit-diagram"|"revisit-vocabulary"|"practice-approved-exercise"|"answer-independent-check"|"request-teacher-review";assetId?:string;itemId?:string;lessonId?:string;sourceBlockId?:string;title:string;citationKeys:string[]};
export type AdaptiveRemediationPlan={schemaVersion:"adaptive-remediation-plan/1.0";learnerId:string;graphId:string;contentScope:"official-curriculum"|"learner-upload";status:"ready"|"partially-ready"|"blocked";steps:RemediationStep[];summary:{skillsInPath:number;sourceAssetsSelected:number;independentChecksSelected:number;teacherReviewsRequired:number;skillsMissingRemediationAssets:number;skillsMissingIndependentChecks:number};issues:string[]};
const textOk=(v:unknown):v is string=>typeof v==="string"&&v.trim().length>0;
const isRecord=(v:unknown):v is Record<string,unknown>=>typeof v==="object"&&v!==null&&!Array.isArray(v);
const uniqueTexts=(v:unknown):v is string[]=>Array.isArray(v)&&v.every(textOk)&&new Set(v).size===v.length;
const approved=(v:string)=>v==="approved"||v==="published";
const kinds:RemediationAssetKind[]=["explanation","worked-example","diagram","vocabulary","exercise"];
const actionFor=(k:RemediationAssetKind):RemediationStep["action"]=>({explanation:"revisit-explanation","worked-example":"revisit-worked-example",diagram:"revisit-diagram",vocabulary:"revisit-vocabulary",exercise:"practice-approved-exercise"} as const)[k];
const sameScope=(x:{contentScope:string;subjectId:string;curriculumId:string;textbookEditionId:string},g:ApprovedSkillDependencyGraph)=>x.contentScope===g.contentScope&&x.subjectId===g.subjectId&&x.curriculumId===g.curriculumId&&x.textbookEditionId===g.textbookEditionId;
const empty=(i:RemediationPlanInput,msg:string):AdaptiveRemediationPlan=>({schemaVersion:"adaptive-remediation-plan/1.0",learnerId:i?.learnerId??"",graphId:i?.graph?.graphId??"",contentScope:i?.graph?.contentScope==="learner-upload"?"learner-upload":"official-curriculum",status:"blocked",steps:[],summary:{skillsInPath:0,sourceAssetsSelected:0,independentChecksSelected:0,teacherReviewsRequired:0,skillsMissingRemediationAssets:0,skillsMissingIndependentChecks:0},issues:[msg]});
/** Selects reviewed assets only; never generates explanations, examples, diagrams, exercises or questions. */
export function createAdaptiveRemediationPlan(input:RemediationPlanInput):AdaptiveRemediationPlan{
 if(!input||!textOk(input.learnerId)||!input.graph||!input.analysis||input.analysis.schemaVersion!=="skill-gap-analysis/1.0"||input.analysis.learnerId!==input.learnerId||input.analysis.graphId!==input.graph.graphId||input.analysis.contentScope!==input.graph.contentScope||input.analysis.summary?.invalidGraph!==false||!Array.isArray(input.analysis.recommendations)||!Array.isArray(input.assets)||!Array.isArray(input.independentChecks))return empty(input,"تحليل الفجوات أو هوية الطالب أو نطاق المنهج غير متطابق.");
 if(!validateSkillDependencyGraph(input.graph).valid)return empty(input,"خريطة المهارات غير صالحة؛ أُوقفت الخطة العلاجية.");
 const max=input.maxAssetsPerSkill??4;if(!Number.isInteger(max)||max<1||max>12)return empty(input,"حد المواد العلاجية لكل مهارة يجب أن يكون بين 1 و12.");
 const nodes=new Map(input.graph.nodes.map(n=>[n.skillId,n]));
 const prerequisites=new Map<string, typeof input.graph.edges>();
 for(const edge of input.graph.edges){
  if(!prerequisites.has(edge.targetSkillId))prerequisites.set(edge.targetSkillId,[]);
  prerequisites.get(edge.targetSkillId)!.push(edge);
 }
 const expectedAncestorRoles=(targetId:string)=>{
  const roles=new Map<string,"required"|"supporting">();
  const visit=(currentId:string,inherited:"required"|"supporting"|null)=>{
   for(const edge of prerequisites.get(currentId)??[]){
    const prior=roles.get(edge.prerequisiteSkillId);
    const role=prior==="required"||inherited==="required"||(inherited===null&&edge.relationship==="required")?"required":"supporting";
    if(prior==="required"||prior===role)continue;
    roles.set(edge.prerequisiteSkillId,role);
    visit(edge.prerequisiteSkillId,role);
   }
  };
  visit(targetId,null);
  return roles;
 };
 const targetIds=input.analysis.recommendations.map(r=>isRecord(r)?r.targetSkillId:undefined);
 if(new Set(targetIds).size!==targetIds.length||input.analysis.recommendations.some(rec=>{
  if(!isRecord(rec)||!textOk(rec.targetSkillId)||!nodes.has(rec.targetSkillId)||
   !textOk(rec.targetTitle)||rec.targetTitle!==nodes.get(rec.targetSkillId)!.title||
   !["not-started","needs-teacher-review","practice-needed","emerging","demonstrated"].includes(String(rec.targetStatus))||
   !["prerequisite-not-demonstrated","target-skill-needs-practice","target-skill-emerging","teacher-review-required","baseline-assessment-needed"].includes(String(rec.reason))||
   rec.diagnosisIsCausal!==false||!Array.isArray(rec.recommendedPath)||rec.recommendedPath.length===0)return true;
  const path=rec.recommendedPath;
  if(path.some(entry=>!isRecord(entry)||!textOk(entry.skillId)||!nodes.has(entry.skillId)||
   !textOk(entry.title)||entry.title!==nodes.get(entry.skillId)!.title||
   !["not-started","needs-teacher-review","practice-needed","emerging","demonstrated"].includes(String(entry.status))||
   !["required-prerequisite","supporting-prerequisite","target"].includes(String(entry.role))||
   !["study-source-lesson","practice-source-exercises","teacher-review","take-independent-check"].includes(String(entry.nextAction))||
   !uniqueTexts(entry.lessonIds)||!uniqueTexts(entry.sourceBlockIds)))return true;
  const pathIds=path.map(entry=>(entry as Record<string,unknown>).skillId as string);
  if(new Set(pathIds).size!==pathIds.length||pathIds[pathIds.length-1]!==rec.targetSkillId||
   path.filter(entry=>(entry as Record<string,unknown>).role==="target").length!==1)return true;
  const ancestorRoles=expectedAncestorRoles(rec.targetSkillId);
  return path.some(entry=>{
   const e=entry as Record<string,unknown>,node=nodes.get(e.skillId as string)!;
   const expectedRole=e.skillId===rec.targetSkillId?"target":
    ancestorRoles.get(e.skillId as string)==="required"?"required-prerequisite":
    ancestorRoles.get(e.skillId as string)==="supporting"?"supporting-prerequisite":null;
   return JSON.stringify(e.lessonIds)!==JSON.stringify(node.lessonIds)||
    JSON.stringify(e.sourceBlockIds)!==JSON.stringify(node.sourceBlockIds)||
    e.role!==expectedRole||
    (e.skillId===rec.targetSkillId&&e.status!==rec.targetStatus)||
    (e.skillId===rec.targetSkillId&&e.title!==rec.targetTitle);
  });
 }))return empty(input,"توصيات التحليل تحتوي مسارات مشوهة أو مهارات أو مصادر لا تطابق خريطة المنهج.");
 const assetIds=input.assets.map(a=>a?.id),checkIds=input.independentChecks.map(c=>c?.itemId);
 if(input.assets.some(a=>!a||!textOk(a.id)||!textOk(a.skillId)||!textOk(a.lessonId)||!textOk(a.sourceBlockId)||!textOk(a.title)||!kinds.includes(a.kind)||!Number.isInteger(a.sequence)||!uniqueTexts(a.citationKeys)||!a.citationKeys.length||a.sequence<0||!sameScope(a,input.graph)||!approved(a.approvalStatus))||new Set(assetIds).size!==assetIds.length)return empty(input,"سجل المواد العلاجية يتضمن مادة غير معتمدة أو بلا مصدر أو بيانات مكررة.");
 if(input.independentChecks.some(c=>!c||!textOk(c.itemId)||!textOk(c.skillId)||!textOk(c.lessonId)||!textOk(c.sourceBlockId)||!uniqueTexts(c.citationKeys)||!c.citationKeys.length||!sameScope(c,input.graph)||!approved(c.approvalStatus))||new Set(checkIds).size!==checkIds.length)return empty(input,"سجل أسئلة التحقق يتضمن سؤالاً غير معتمد أو بلا مصدر أو معرّفاً مكرراً.");
 for(const a of input.assets){const n=nodes.get(a.skillId);if(!n||!n.lessonIds.includes(a.lessonId)||!n.sourceBlockIds.includes(a.sourceBlockId))return empty(input,"مادة علاجية لا تنتمي إلى درس ومصدر المهارة المعتمدين.");}
 for(const c of input.independentChecks){const n=nodes.get(c.skillId);if(!n||!n.lessonIds.includes(c.lessonId)||!n.sourceBlockIds.includes(c.sourceBlockId))return empty(input,"سؤال تحقق لا ينتمي إلى درس ومصدر المهارة المعتمدين.");}
 const steps:RemediationStep[]=[],issues:string[]=[];let sourceAssetsSelected=0,independentChecksSelected=0,teacherReviewsRequired=0,skillsMissingRemediationAssets=0,skillsMissingIndependentChecks=0,skillsInPath=0;
 for(const rec of input.analysis.recommendations)for(const entry of rec.recommendedPath){
  const node=nodes.get(entry.skillId)!;skillsInPath++;
  if(entry.nextAction==="teacher-review"||rec.reason==="teacher-review-required"){steps.push({id:"teacher-review:"+entry.skillId,skillId:entry.skillId,skillTitle:entry.title,role:entry.role,stepType:"teacher-review",action:"request-teacher-review",title:"مراجعة المعلم",citationKeys:[]});teacherReviewsRequired++;continue;}
  const checks=input.independentChecks.filter(c=>c.skillId===entry.skillId&&approved(c.approvalStatus)).sort((a,b)=>a.itemId.localeCompare(b.itemId));
  const baseline=entry.nextAction==="take-independent-check"&&rec.reason==="baseline-assessment-needed";
  if(!baseline){
   const eligible=input.assets.filter(a=>a.skillId===entry.skillId&&approved(a.approvalStatus)).sort((a,b)=>a.sequence-b.sequence||a.id.localeCompare(b.id)).slice(0,max);
   if(!eligible.length){skillsMissingRemediationAssets++;issues.push("لا توجد مادة علاجية معتمدة للمهارة: "+entry.skillId+".");}
   for(const a of eligible){steps.push({id:"asset:"+a.id,skillId:entry.skillId,skillTitle:entry.title,role:entry.role,stepType:"source-content",action:actionFor(a.kind),assetId:a.id,lessonId:a.lessonId,sourceBlockId:a.sourceBlockId,title:a.title,citationKeys:[...a.citationKeys]});sourceAssetsSelected++;}
  }
  if(checks.length){const c=checks[0];steps.push({id:"check:"+c.itemId,skillId:entry.skillId,skillTitle:entry.title,role:entry.role,stepType:"independent-check",action:"answer-independent-check",itemId:c.itemId,lessonId:c.lessonId,sourceBlockId:c.sourceBlockId,title:"تحقق مستقل من الإتقان",citationKeys:[...c.citationKeys]});independentChecksSelected++;}
  else{skillsMissingIndependentChecks++;issues.push("لا يوجد سؤال تحقق مستقل معتمد للمهارة: "+entry.skillId+".");}
 }
 const blocked=teacherReviewsRequired>0,missing=skillsMissingRemediationAssets>0||skillsMissingIndependentChecks>0;
 return{schemaVersion:"adaptive-remediation-plan/1.0",learnerId:input.learnerId,graphId:input.graph.graphId,contentScope:input.graph.contentScope,status:blocked?"blocked":missing?"partially-ready":"ready",steps,summary:{skillsInPath,sourceAssetsSelected,independentChecksSelected,teacherReviewsRequired,skillsMissingRemediationAssets,skillsMissingIndependentChecks},issues};
}
export function isAdaptiveRemediationPlanSafe(plan:AdaptiveRemediationPlan,input:RemediationPlanInput):boolean{
 if(!plan||!input||plan.schemaVersion!=="adaptive-remediation-plan/1.0"||!Array.isArray(plan.steps))return false;
 // Verify the entire decision, not just the assets: status, skill ordering,
 // action types, teacher-review gates, counters and omissions are policy too.
 const expected=createAdaptiveRemediationPlan(input);
 return plan.learnerId===expected.learnerId&&plan.graphId===expected.graphId&&
  plan.contentScope===expected.contentScope&&plan.status===expected.status&&
  JSON.stringify(plan.summary)===JSON.stringify(expected.summary)&&
  JSON.stringify(plan.issues)===JSON.stringify(expected.issues)&&
  JSON.stringify(plan.steps)===JSON.stringify(expected.steps);
}
