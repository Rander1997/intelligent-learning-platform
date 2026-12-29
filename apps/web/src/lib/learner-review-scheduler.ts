import {
  recommendLearnerNextAction,
  type LearnerSkillAssessment,
  type LearnerRecommendation,
} from "./learner-skill-model";

export type LearnerReviewQueueItem = {
  position: number;
  skillId: string;
  action: LearnerRecommendation["action"];
  priority: number;
  dueAt: string | null;
  timing: "overdue" | "due-now" | "upcoming" | "not-scheduled";
  reason: string;
  sourceBlockIds: string[];
};
export type LearnerReviewQueue = {
  schemaVersion: "learner-review-queue/1.0";
  learnerId: string;
  generatedAt: string;
  status: "ready" | "empty" | "rejected";
  items: LearnerReviewQueueItem[];
  summary: { eligibleSkills: number; dueSkills: number; overdueSkills: number; upcomingSkills: number; deferredSkills: number };
  issues: string[];
};

const isText=(v:unknown):v is string=>typeof v==="string"&&v.trim().length>0;
const levels=["not-started","emerging","developing","proficient","mastered","needs-review"];
const actions=["start-learning","reteach","targeted-misconception-review","guided-practice","retrieval-review","transfer-check","maintain"];

/**
 * Creates a compact, explainable daily study queue from already-validated skill
 * assessments. It schedules work; it does not create or modify curriculum content.
 */
export function createLearnerReviewQueue(input:{
  learnerId:string; assessments:LearnerSkillAssessment[]; now:string|number;
  maxItems?:number; excludedSkillIds?:string[]; sourceBlockIdsBySkill?:Record<string,string[]>;
}):LearnerReviewQueue{
 const nowMs=typeof input?.now==="number"?input.now:Date.parse(input?.now);
 const nowIso=Number.isFinite(nowMs)?new Date(nowMs).toISOString():"";
 const empty=(issue:string):LearnerReviewQueue=>({schemaVersion:"learner-review-queue/1.0",
  learnerId:isText(input?.learnerId)?input.learnerId:"",generatedAt:nowIso,status:"rejected",items:[],
  summary:{eligibleSkills:0,dueSkills:0,overdueSkills:0,upcomingSkills:0,deferredSkills:0},issues:[issue]});
 if(!input||!isText(input.learnerId)||!Number.isFinite(nowMs)||!Array.isArray(input.assessments)||
   input.assessments.length>5000||!Number.isInteger(input.maxItems??10)||(input.maxItems??10)<1||(input.maxItems??10)>100||
   (input.excludedSkillIds!==undefined&&(!Array.isArray(input.excludedSkillIds)||!input.excludedSkillIds.every(isText)))||\n   (input.sourceBlockIdsBySkill!==undefined&&(!input.sourceBlockIdsBySkill||typeof input.sourceBlockIdsBySkill!=="object"||Array.isArray(input.sourceBlockIdsBySkill)||Object.values(input.sourceBlockIdsBySkill).some(ids=>!Array.isArray(ids)||!ids.every(isText)||new Set(ids).size!==ids.length))))
   return empty("بيانات قائمة المراجعة أو الوقت أو حدودها غير صالحة.");
 const seen=new Set<string>();
 for(const a of input.assessments){
  if(!a||a.schemaVersion!=="rander-skill-assessment/1.0"||a.learnerId!==input.learnerId||
    !isText(a.skillId)||seen.has(a.skillId)||!levels.includes(a.level)||!Number.isFinite(a.masteryEstimate)||
    a.masteryEstimate<0||a.masteryEstimate>1||!Array.isArray(a.issues)||!Array.isArray(a.misconceptionSignals)||
    (a.nextReviewAt!==null&&(!isText(a.nextReviewAt)||!Number.isFinite(Date.parse(a.nextReviewAt))))||
    (a.lastAttemptAt!==null&&(!isText(a.lastAttemptAt)||!Number.isFinite(Date.parse(a.lastAttemptAt)))))
    return empty("تقييم مهارة مكرر أو غير صالح؛ رُفض إنشاء قائمة المراجعة.");
  seen.add(a.skillId);
 }
 const excluded=new Set(input.excludedSkillIds??[]);
 const candidates=input.assessments.filter(a=>!excluded.has(a.skillId)).map(a=>{
  const approvedSources=input.sourceBlockIdsBySkill?.[a.skillId]??a.misconceptionSignals.flatMap(s=>s.sourceBlockIds);\n  const recommendation=recommendLearnerNextAction(a,approvedSources,{now:nowMs});
  if(!actions.includes(recommendation.action))return null;
  const dueMs=a.nextReviewAt===null?null:Date.parse(a.nextReviewAt);
  const timing=dueMs===null?"not-scheduled" as const:dueMs<nowMs?"overdue" as const:dueMs<=nowMs+86400000?"due-now" as const:"upcoming" as const;
  const urgency=timing==="overdue"?35:timing==="due-now"?20:timing==="upcoming"?0:-10;
  const weakness=a.level==="needs-review"?20:a.level==="emerging"?15:a.level==="developing"?8:0;
  const priority=Math.min(100,Math.max(0,recommendation.priority+urgency+weakness));
  const reason=timing==="overdue"?"تجاوز موعد المراجعة المحدد لهذه المهارة.":timing==="due-now"?"موعد المراجعة خلال اليوم الحالي.":timing==="upcoming"?"مراجعة قريبة؛ يمكن تقديمها إذا توفر وقت إضافي.":recommendation.reason;
  return {skillId:a.skillId,action:recommendation.action,priority,dueAt:a.nextReviewAt,timing,reason,
   sourceBlockIds:[...new Set(recommendation.sourceBlockIds)].sort()};
 }).filter((x):x is NonNullable<typeof x>=>x!==null)
 .sort((a,b)=>b.priority-a.priority||(a.dueAt??"9999").localeCompare(b.dueAt??"9999")||a.skillId.localeCompare(b.skillId));
 const limit=input.maxItems??10,selected=candidates.slice(0,limit);
 const items=selected.map((item,index)=>({...item,position:index+1}));
 const due=candidates.filter(x=>x.timing==="overdue"||x.timing==="due-now").length;
 return {schemaVersion:"learner-review-queue/1.0",learnerId:input.learnerId,generatedAt:nowIso,
  status:items.length?"ready":"empty",items,
  summary:{eligibleSkills:candidates.length,dueSkills:due,overdueSkills:candidates.filter(x=>x.timing==="overdue").length,
   upcomingSkills:candidates.filter(x=>x.timing==="upcoming").length,deferredSkills:Math.max(0,candidates.length-items.length)},issues:[]};
}

/** Recomputes the queue from current assessments to detect changed or edited plans. */
export function isLearnerReviewQueueSafe(queue:LearnerReviewQueue,input:Parameters<typeof createLearnerReviewQueue>[0]):boolean{
 if(!queue||queue.schemaVersion!=="learner-review-queue/1.0")return false;
 return JSON.stringify(queue)===JSON.stringify(createLearnerReviewQueue(input));
}
