import { validateSkillDependencyGraph, type ApprovedSkillDependencyGraph } from "./skill-gap-diagnosis-engine";
export type RemediationAssetKind="explanation"|"worked-example"|"diagram"|"vocabulary"|"exercise";
export type ApprovedRemediationAsset={id:string;skillId:string;lessonId:string;sourceBlockId:string;title:string;kind:RemediationAssetKind;sequence:number;citationKeys:string[];contentScope:"official-curriculum"|"learner-upload";subjectId:string;curriculumId:string;textbookEditionId:string;approvalStatus:"approved"|"published"};
export type ApprovedIndependentCheck={itemId:string;skillId:string;lessonId:string;sourceBlockId:string;citationKeys:string[];contentScope:"official-curriculum"|"learner-upload";subjectId:string;curriculumId:string;textbookEditionId:string;approvalStatus:"approved"|"published"};
export type RemediationPlanInput={learnerId:string;graph:ApprovedSkillDependencyGraph;analysis:{schemaVersion:string;learnerId:string;graphId:string;contentScope:string;summary:{invalidGraph:boolean};recommendations:{targetSkillId:string;reason:string;recommendedPath:{skillId:string;title:string;role:"required-prerequisite"|"supporting-prerequisite"|"target";nextAction:string}[]}[]};assets:ApprovedRemediationAsset[];independentChecks:ApprovedIndependentCheck[];maxAssetsPerSkill?:number};
export type RemediationStep={id:string;skillId:string;skillTitle:string;role:"required-prerequisite"|"supporting-prerequisite"|"target";stepType:"source-content"|"independent-check"|"teacher-review";action:"revisit-explanation"|"revisit-worked-example"|"revisit-diagram"|"revisit-vocabulary"|"practice-approved-exercise"|"answer-independent-check"|"request-teacher-review";assetId?:string;itemId?:string;lessonId?:string;sourceBlockId?:string;title:string;citationKeys:string[]};
export type AdaptiveRemediationPlan={schemaVersion:"adaptive-remediation-plan/1.0";learnerId:string;graphId:string;contentScope:"official-curriculum"|"learner-upload";status:"ready"|"partially-ready"|"blocked";steps:RemediationStep[];summary:{skillsInPath:number;sourceAssetsSelected:number;independentChecksSelected:number;teacherReviewsRequired:number;skillsMissingRemediationAssets:number;skillsMissingIndependentChecks:number};issues:string[]};
const textOk=(v:unknown):v is string=>typeof v==="string"&&v.trim().length>0;
const approved=(v:string)=>v==="approved"||v==="published";
const kinds:RemediationAssetKind[]=["explanation","worked-example","diagram","vocabulary","exercise"];
const actionFor=(k:RemediationAssetKind):RemediationStep["action"]=>({explanation:"revisit-explanation","worked-example":"revisit-worked-example",diagram:"revisit-diagram",vocabulary:"revisit-vocabulary",exercise:"practice-approved-exercise"} as const)[k];
const sameScope=(x:{contentScope:string;subjectId:string;curriculumId:string;textbookEditionId:string},g:ApprovedSkillDependencyGraph)=>x.contentScope===g.contentScope&&x.subjectId===g.subjectId&&x.curriculumId===g.curriculumId&&x.textbookEditionId===g.textbookEditionId;
const empty=(i:RemediationPlanInput,msg:string):AdaptiveRemediationPlan=>({schemaVersion:"adaptive-remediation-plan/1.0",learnerId:i?.learnerId??"",graphId:i?.graph?.graphId??"",contentScope:i?.graph?.contentScope==="learner-upload"?"learner-upload":"official-curriculum",status:"blocked",steps:[],summary:{skillsInPath:0,sourceAssetsSelected:0,independentChecksSelected:0,teacherReviewsRequired:0,skillsMissingRemediationAssets:0,skillsMissingIndependentChecks:0},issues:[msg]});
/** Selects reviewed assets only; never generates explanations, examples, diagrams, exercises or questions. */
export function createAdaptiveRemediationPlan(input:RemediationPlanInput):AdaptiveRemediationPlan{
 if(!input||!textOk(input.learnerId)||!input.graph||!input.analysis||input.analysis.schemaVersion!=="skill-gap-analysis/1.0"||input.analysis.learnerId!==input.learnerId||input.analysis.graphId!==input.graph.graphId||input.analysis.contentScope!==input.graph.contentScope||input.analysis.summary?.invalidGraph||!Array.isArray(input.analysis.recommendations)||!Array.isArray(input.assets)||!Array.isArray(input.independentChecks))return empty(input,"تحليل الفجوات أو هوية الطالب أو نطاق المنهج غير متطابق.");
 if(!validateSkillDependencyGraph(input.graph).valid)return empty(input,"خريطة المهارات غير صالحة؛ أُوقفت الخطة العلاجية.");
 const max=input.maxAssetsPerSkill??4;if(!Number.isInteger(max)||max<1||max>12)return empty(input,"حد المواد العلاجية لكل مهارة يجب أن يكون بين 1 و12.");
 const nodes=new Map(input.graph.nodes.map(n=>[n.skillId,n]));
 if(input.graph.nodes.length>5000||input.graph.edges.length>20000||input.analysis.recommendations.length>5000||input.assets.length>20000||input.independentChecks.length>20000)return empty(input,"تجاوزت مدخلات الخطة العلاجية الحدود الآمنة للمعالجة.");
 const targetIds=input.analysis.recommendations.map(r=>r?.targetSkillId);
 const validReasons=["prerequisite-not-demonstrated","target-skill-needs-practice","target-skill-emerging","teacher-review-required","baseline-assessment-needed"];
 const validActions=["study-source-lesson","practice-source-exercises","teacher-review","take-independent-check"];
 const validRoles=["required-prerequisite","supporting-prerequisite","target"];
 if(new Set(targetIds).size!==targetIds.length||input.analysis.recommendations.some(r=>{
  if(!r||!textOk(r.targetSkillId)||!nodes.has(r.targetSkillId)||!validReasons.includes(r.reason)||!Array.isArray(r.recommendedPath)||r.recommendedPath.length===0)return true;
  const pathIds=r.recommendedPath.map(e=>e?.skillId);
  if(new Set(pathIds).size!==pathIds.length||!pathIds.includes(r.targetSkillId))return true;
  return r.recommendedPath.some(e=>!e||!textOk(e.skillId)||!nodes.has(e.skillId)||e.title!==nodes.get(e.skillId)!.title||
   !validRoles.includes(e.role)||!validActions.includes(e.nextAction)||
   (e.skillId===r.targetSkillId?e.role!=="target":e.role==="target"));
 }))return empty(input,"توصيات التحليل تحتوي مسارات غير متطابقة مع خريطة المهارات أو بيانات غير صالحة.");
 const assetIds=input.assets.map(a=>a?.id),checkIds=input.independentChecks.map(c=>c?.itemId);
 if(input.assets.some(a=>!a||!textOk(a.id)||!textOk(a.skillId)||!textOk(a.lessonId)||!textOk(a.sourceBlockId)||!textOk(a.title)||!kinds.includes(a.kind)||!Number.isInteger(a.sequence)||!Array.isArray(a.citationKeys)||!a.citationKeys.length||a.citationKeys.some(k=>!textOk(k))||!sameScope(a,input.graph)||!approved(a.approvalStatus))||new Set(assetIds).size!==assetIds.length)return empty(input,"سجل المواد العلاجية يتضمن مادة غير معتمدة أو بلا مصدر أو بيانات مكررة.");
 if(input.independentChecks.some(c=>!c||!textOk(c.itemId)||!textOk(c.skillId)||!textOk(c.lessonId)||!textOk(c.sourceBlockId)||!Array.isArray(c.citationKeys)||!c.citationKeys.length||c.citationKeys.some(k=>!textOk(k))||!sameScope(c,input.graph)||!approved(c.approvalStatus))||new Set(checkIds).size!==checkIds.length)return empty(input,"سجل أسئلة التحقق يتضمن سؤالاً غير معتمد أو بلا مصدر أو معرّفاً مكرراً.");
 for(const a of input.assets){const n=nodes.get(a.skillId);if(!n||!n.lessonIds.includes(a.lessonId)||!n.sourceBlockIds.includes(a.sourceBlockId))return empty(input,"مادة علاجية لا تنتمي إلى درس ومصدر المهارة المعتمدين.");}
 for(const c of input.independentChecks){const n=nodes.get(c.skillId);if(!n||!n.lessonIds.includes(c.lessonId)||!n.sourceBlockIds.includes(c.sourceBlockId))return empty(input,"سؤال تحقق لا ينتمي إلى درس ومصدر المهارة المعتمدين.");}
 const steps:RemediationStep[]=[],issues:string[]=[];let sourceAssetsSelected=0,independentChecksSelected=0,teacherReviewsRequired=0,skillsMissingRemediationAssets=0,skillsMissingIndependentChecks=0,skillsInPath=0;
 const assetPreference=(nextAction:string,kind:RemediationAssetKind):number=>{
  const order:RemediationAssetKind[]=nextAction==="practice-source-exercises"
   ? ["exercise","worked-example","explanation","diagram","vocabulary"]
   : ["explanation","diagram","worked-example","vocabulary","exercise"];
  return order.indexOf(kind);
 };
 for(const rec of input.analysis.recommendations)for(const entry of rec.recommendedPath){
  const node=nodes.get(entry.skillId)!;skillsInPath++;
  if(entry.nextAction==="teacher-review"||rec.reason==="teacher-review-required"){steps.push({id:"teacher-review:"+entry.skillId,skillId:entry.skillId,skillTitle:entry.title,role:entry.role,stepType:"teacher-review",action:"request-teacher-review",title:"مراجعة المعلم",citationKeys:[]});teacherReviewsRequired++;continue;}
  const checks=input.independentChecks.filter(c=>c.skillId===entry.skillId&&approved(c.approvalStatus)).sort((a,b)=>a.itemId.localeCompare(b.itemId));
  const baseline=entry.nextAction==="take-independent-check"&&rec.reason==="baseline-assessment-needed";
  let teachingSourceBlockId:string|undefined;
  if(!baseline){
   const eligible=input.assets.filter(a=>a.skillId===entry.skillId&&approved(a.approvalStatus))
    .sort((a,b)=>assetPreference(entry.nextAction,a.kind)-assetPreference(entry.nextAction,b.kind)||a.sequence-b.sequence||a.id.localeCompare(b.id)).slice(0,max);
   if(!eligible.length){skillsMissingRemediationAssets++;issues.push("لا توجد مادة علاجية معتمدة للمهارة: "+entry.skillId+".");}
   teachingSourceBlockId=eligible[0]?.sourceBlockId;
   for(const a of eligible){steps.push({id:"asset:"+a.id,skillId:entry.skillId,skillTitle:entry.title,role:entry.role,stepType:"source-content",action:actionFor(a.kind),assetId:a.id,lessonId:a.lessonId,sourceBlockId:a.sourceBlockId,title:a.title,citationKeys:[...a.citationKeys]});sourceAssetsSelected++;}
  }
  if(checks.length){const c=checks.find(candidate=>candidate.sourceBlockId!==teachingSourceBlockId)??checks[0];steps.push({id:"check:"+c.itemId,skillId:entry.skillId,skillTitle:entry.title,role:entry.role,stepType:"independent-check",action:"answer-independent-check",itemId:c.itemId,lessonId:c.lessonId,sourceBlockId:c.sourceBlockId,title:"تحقق مستقل من الإتقان",citationKeys:[...c.citationKeys]});independentChecksSelected++;}
  else{skillsMissingIndependentChecks++;issues.push("لا يوجد سؤال تحقق مستقل معتمد للمهارة: "+entry.skillId+".");}
 }
 const blocked=teacherReviewsRequired>0,missing=skillsMissingRemediationAssets>0||skillsMissingIndependentChecks>0;
 return{schemaVersion:"adaptive-remediation-plan/1.0",learnerId:input.learnerId,graphId:input.graph.graphId,contentScope:input.graph.contentScope,status:blocked?"blocked":missing?"partially-ready":"ready",steps,summary:{skillsInPath,sourceAssetsSelected,independentChecksSelected,teacherReviewsRequired,skillsMissingRemediationAssets,skillsMissingIndependentChecks},issues};
}
/**
 * Rebuild the plan from its trusted inputs and compare every output field.
 * This prevents tampering with actions, roles, labels, order, status, counters,
 * missing-content warnings or provenance after the plan has been generated.
 */
export function isAdaptiveRemediationPlanSafe(plan:AdaptiveRemediationPlan,input:RemediationPlanInput):boolean{
 if(!plan||!input||plan.schemaVersion!=="adaptive-remediation-plan/1.0"||
  !Array.isArray(plan.steps)||!Array.isArray(plan.issues)||!input.graph)return false;
 const expected=createAdaptiveRemediationPlan(input);
 return JSON.stringify(plan)===JSON.stringify(expected);
}
