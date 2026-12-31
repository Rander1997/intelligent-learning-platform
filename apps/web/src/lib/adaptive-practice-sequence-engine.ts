/**
 * Deterministic source-grounded practice selector with transparent spaced review.
 * Selects existing approved assessment items only; it never authors questions.
 */
export type PracticeOutcome = "correct" | "partially-correct" | "incorrect" | "needs-review";
export type PracticeAttempt = {
  id: string; learnerId: string; itemId: string; occurredAt: string;
  outcome: PracticeOutcome; assistance: "none" | "hint" | "guided";
};
export type ApprovedPracticeItem = {
  id: string; lessonId: string; skillId: string; sourceBlockId: string;
  citationKeys: string[]; approved: boolean;
};
export type PracticeSequenceInput = {
  learnerId: string; lessonId: string; lessonStatus: "draft" | "needs-review" | "approved" | "published";
  now: string; items: ApprovedPracticeItem[]; attempts: PracticeAttempt[]; maxItems?: number;
};
export type PracticeSelection = {
  itemId: string; skillId: string; sourceBlockId: string; citationKeys: string[];
  priority: "recovery" | "overdue-review" | "new-learning";
  reasonCode: string; dueAt: string;
};
export type PracticeSequence = {
  schemaVersion: "adaptive-practice-sequence/1.0"; learnerId: string; lessonId: string;
  selected: PracticeSelection[]; excludedItemCount: number; issues: string[];
  /** Earliest future recovery or spaced-retrieval time when no item is due yet. */
  nextDueAt?: string;
  spacingPolicy: string;
};
const isText=(v:unknown):v is string=>typeof v==="string"&&v.trim().length>0;
const validDate=(v:string)=>isText(v)&&Number.isFinite(Date.parse(v));
const DAY=24*60*60*1000;
const intervals=[1,3,7,14,30];
// Short recovery cooldowns prevent frustrating immediate repetition after an error.
const incorrectRecoveryDelayMs=10*60*1000;
const assistedRecoveryDelayMs=30*60*1000;
function empty(input:PracticeSequenceInput,issue:string):PracticeSequence{
 return {schemaVersion:"adaptive-practice-sequence/1.0",learnerId:input?.learnerId??"",lessonId:input?.lessonId??"",selected:[],excludedItemCount:0,issues:[issue],spacingPolicy:"Recovery cooldown: 10 minutes after an unaided error, 30 minutes after assisted success. Unaided-correct intervals: 1, 3, 7, 14, then 30 days. Initial transparent heuristics, not a calibrated forgetting model."};
}
export function createAdaptivePracticeSequence(input:PracticeSequenceInput):PracticeSequence{
 if(!input||!isText(input.learnerId)||!isText(input.lessonId)||!validDate(input.now)||
   !["approved","published"].includes(input.lessonStatus)||!Array.isArray(input.items)||!Array.isArray(input.attempts))
   return empty(input,"بيانات الطالب أو الدرس أو الوقت غير صالحة، أو أن الدرس غير معتمد.");
 const max=input.maxItems??6;
 if(!Number.isInteger(max)||max<1||max>12)return empty(input,"عدد عناصر التدريب يجب أن يكون بين 1 و12.");
 const ids=input.items.map(x=>x?.id);
 if(input.items.some(x=>!x||!isText(x.id)||!isText(x.lessonId)||!isText(x.skillId)||!isText(x.sourceBlockId)||
   !Array.isArray(x.citationKeys)||x.citationKeys.length===0||x.citationKeys.some(k=>!isText(k)))||
   new Set(ids).size!==ids.length)return empty(input,"توجد عناصر تدريب مكررة أو بلا إحالات مصدرية.");
 const attemptIds=input.attempts.map(a=>a?.id);
 if(input.attempts.some(a=>!a||!isText(a.id)||!isText(a.learnerId)||a.learnerId!==input.learnerId||
   !isText(a.itemId)||!validDate(a.occurredAt)||Date.parse(a.occurredAt)>Date.parse(input.now)||!["correct","partially-correct","incorrect","needs-review"].includes(a.outcome)||
   !["none","hint","guided"].includes(a.assistance))||new Set(attemptIds).size!==attemptIds.length)
   return empty(input,"سجل المحاولات غير صالح أو يحتوي بيانات متعلم آخر.");
 const allowed=new Map(input.items.filter(i=>i.approved&&i.lessonId===input.lessonId).map(i=>[i.id,i]));
 const attemptsByItem=new Map<string,PracticeAttempt[]>();
 for(const a of input.attempts){if(!allowed.has(a.itemId))continue;const list=attemptsByItem.get(a.itemId)??[];list.push(a);attemptsByItem.set(a.itemId,list);}
 const now=Date.parse(input.now);
 const candidates:PracticeSelection[]=[];
 let excludedItemCount=0;
 let nextDueAtMs:number|undefined;
 const trackNextDue=(timestamp:number)=>{if(timestamp>now&&(nextDueAtMs===undefined||timestamp<nextDueAtMs))nextDueAtMs=timestamp;};
 for(const item of input.items){
  if(!item.approved||item.lessonId!==input.lessonId){excludedItemCount++;continue;}
  const history=(attemptsByItem.get(item.id)??[]).sort((a,b)=>Date.parse(a.occurredAt)-Date.parse(b.occurredAt)||a.id.localeCompare(b.id));
  const latest=history[history.length-1];
  if(!latest){
   candidates.push({itemId:item.id,skillId:item.skillId,sourceBlockId:item.sourceBlockId,citationKeys:item.citationKeys,
    priority:"new-learning",reasonCode:"not-yet-attempted",dueAt:input.now});continue;
  }
  if(latest.outcome==="needs-review"){excludedItemCount++;continue;}
  if(latest.outcome!=="correct"||latest.assistance!=="none"){
   const recoveryDelay=latest.assistance!=="none"?assistedRecoveryDelayMs:incorrectRecoveryDelayMs;
   const recoveryDue=Date.parse(latest.occurredAt)+recoveryDelay;
   // Give the learner time to process feedback before asking for another attempt.
   if(recoveryDue>now){trackNextDue(recoveryDue);continue;}
   candidates.push({itemId:item.id,skillId:item.skillId,sourceBlockId:item.sourceBlockId,citationKeys:item.citationKeys,
    priority:"recovery",reasonCode:latest.assistance!=="none"?"assisted-answer-needs-independent-recall":"recent-error-needs-retrieval",
    dueAt:new Date(recoveryDue).toISOString()});continue;
  }
  let streak=0;
  for(let i=history.length-1;i>=0;i--){
   const a=history[i];
   if(a.outcome==="correct"&&a.assistance==="none")streak++;
   else break;
  }
  const intervalDays=intervals[Math.min(Math.max(streak-1,0),intervals.length-1)];
  const due=Date.parse(latest.occurredAt)+intervalDays*DAY;
  if(due<=now){
   candidates.push({itemId:item.id,skillId:item.skillId,sourceBlockId:item.sourceBlockId,citationKeys:item.citationKeys,
    priority:"overdue-review",reasonCode:"spaced-retrieval-due",dueAt:new Date(due).toISOString()});
  }else{trackNextDue(due);}
 }
 const rank={recovery:0,"overdue-review":1,"new-learning":2};
 candidates.sort((a,b)=>rank[a.priority]-rank[b.priority]||Date.parse(a.dueAt)-Date.parse(b.dueAt)||a.itemId.localeCompare(b.itemId));
 // Greedy skill balancing: at each priority tier, prefer the skill least represented so far.
 const selected:PracticeSelection[]=[];
 const remaining=[...candidates];
 const skillCounts=new Map<string,number>();
 const sourceCounts=new Map<string,number>();
 while(remaining.length&&selected.length<max){
  const bestPriority=rank[remaining[0].priority];
  const tier=remaining.filter(x=>rank[x.priority]===bestPriority);
  // Keep skill coverage first, then diversify textbook evidence blocks where alternatives exist.
  tier.sort((a,b)=>(skillCounts.get(a.skillId)??0)-(skillCounts.get(b.skillId)??0)||
    (sourceCounts.get(a.sourceBlockId)??0)-(sourceCounts.get(b.sourceBlockId)??0)||
    Date.parse(a.dueAt)-Date.parse(b.dueAt)||a.itemId.localeCompare(b.itemId));
  const next=tier[0];
  selected.push(next);
  skillCounts.set(next.skillId,(skillCounts.get(next.skillId)??0)+1);
  sourceCounts.set(next.sourceBlockId,(sourceCounts.get(next.sourceBlockId)??0)+1);
  remaining.splice(remaining.findIndex(x=>x.itemId===next.itemId),1);
 }
 return {schemaVersion:"adaptive-practice-sequence/1.0",learnerId:input.learnerId,lessonId:input.lessonId,
  selected,excludedItemCount,
  ...(nextDueAtMs===undefined?{}:{nextDueAt:new Date(nextDueAtMs).toISOString()}),
  issues:selected.length?[]:["لا توجد أسئلة معتمدة ومناسبة لهذا الدرس في الوقت الحالي."],
  spacingPolicy:"Unaided-correct intervals: 1, 3, 7, 14, then 30 days. This is an initial transparent heuristic, not a calibrated forgetting model."};
}
/**
 * Recompute the complete deterministic plan instead of checking only item identity.
 * This also protects priority, due dates, cooldown reasons, exclusions and workload
 * metadata from being altered after planning.
 */
export function isAdaptivePracticeSequenceSafe(sequence:PracticeSequence,input:PracticeSequenceInput):boolean{
 if(!sequence||sequence.schemaVersion!=="adaptive-practice-sequence/1.0"||
  sequence.learnerId!==input?.learnerId||sequence.lessonId!==input?.lessonId||
  !Array.isArray(sequence.selected)||!Array.isArray(sequence.issues))return false;
 const expected=createAdaptivePracticeSequence(input);
 return JSON.stringify(sequence)===JSON.stringify(expected);
}
