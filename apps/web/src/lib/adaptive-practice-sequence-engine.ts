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
  spacingPolicy: string;
};
const isText=(v:unknown):v is string=>typeof v==="string"&&v.trim().length>0;
const validDate=(v:string)=>isText(v)&&Number.isFinite(Date.parse(v));
const DAY=24*60*60*1000;
const intervals=[1,3,7,14,30];
function empty(input:PracticeSequenceInput,issue:string):PracticeSequence{
 return {schemaVersion:"adaptive-practice-sequence/1.0",learnerId:input?.learnerId??"",lessonId:input?.lessonId??"",selected:[],excludedItemCount:0,issues:[issue],spacingPolicy:"Unaided-correct intervals: 1, 3, 7, 14, then 30 days. This is an initial transparent heuristic, not a calibrated forgetting model."};
}
export function createAdaptivePracticeSequence(input:PracticeSequenceInput):PracticeSequence{
 if(!input||!isText(input.learnerId)||!isText(input.lessonId)||!validDate(input.now)||
   !["approved","published"].includes(input.lessonStatus)||!Array.isArray(input.items)||!Array.isArray(input.attempts))
   return empty(input,"بيانات الطالب أو الدرس أو الوقت غير صالحة، أو أن الدرس غير معتمد.");
 const max=input.maxItems??6;
 if(!Number.isInteger(max)||max<1||max>12)return empty(input,"عدد عناصر التدريب يجب أن يكون بين 1 و12.");
 const ids=input.items.map(x=>x?.id);
 if(input.items.some(x=>!x||!isText(x.id)||!isText(x.lessonId)||!isText(x.skillId)||!isText(x.sourceBlockId)||
   !Array.isArray(x.citationKeys)||x.citationKeys.length===0||x.citationKeys.some(k=>!isText(k))||new Set(x.citationKeys).size!==x.citationKeys.length||typeof x.approved!=="boolean")||
   new Set(ids).size!==ids.length)return empty(input,"توجد عناصر تدريب مكررة أو بلا إحالات مصدرية.");
 const attemptIds=input.attempts.map(a=>a?.id);
 if(input.attempts.some(a=>!a||!isText(a.id)||!isText(a.learnerId)||a.learnerId!==input.learnerId||
   !isText(a.itemId)||!validDate(a.occurredAt)||Date.parse(a.occurredAt)>Date.parse(input.now)||!["correct","partially-correct","incorrect","needs-review"].includes(a.outcome)||
   !["none","hint","guided"].includes(a.assistance))||new Set(attemptIds).size!==attemptIds.length)
   return empty(input,"سجل المحاولات غير صالح أو يحتوي بيانات متعلم آخر.");
 const allowed=new Map(input.items.filter(i=>i.approved===true&&i.lessonId===input.lessonId).map(i=>[i.id,i]));
 const attemptsByItem=new Map<string,PracticeAttempt[]>();
 for(const a of input.attempts){if(!allowed.has(a.itemId))continue;const list=attemptsByItem.get(a.itemId)??[];list.push(a);attemptsByItem.set(a.itemId,list);}
 const now=Date.parse(input.now);
 const candidates:PracticeSelection[]=[];
 let excludedItemCount=0;
 for(const item of input.items){
  if(item.approved!==true||item.lessonId!==input.lessonId){excludedItemCount++;continue;}
  const history=(attemptsByItem.get(item.id)??[]).sort((a,b)=>Date.parse(a.occurredAt)-Date.parse(b.occurredAt)||a.id.localeCompare(b.id));
  const latest=history[history.length-1];
  if(!latest){
   candidates.push({itemId:item.id,skillId:item.skillId,sourceBlockId:item.sourceBlockId,citationKeys:item.citationKeys,
    priority:"new-learning",reasonCode:"not-yet-attempted",dueAt:input.now,citationKeys:[...item.citationKeys]});continue;
  }
  if(latest.outcome==="needs-review"){excludedItemCount++;continue;}
  if(latest.outcome!=="correct"||latest.assistance!=="none"){
   candidates.push({itemId:item.id,skillId:item.skillId,sourceBlockId:item.sourceBlockId,citationKeys:item.citationKeys,
    priority:"recovery",reasonCode:latest.assistance!=="none"?"assisted-answer-needs-independent-recall":"recent-error-needs-retrieval",
    dueAt:input.now,citationKeys:[...item.citationKeys]});continue;
  }
  // Multiple retries on the same day are not separate spaced-retrieval
  // successes. Count at most one successful retrieval per UTC calendar day,
  // while any intervening unsuccessful/assisted attempt still breaks the streak.
  let streak=0;
  const countedDays=new Set<string>();
  for(let i=history.length-1;i>=0;i--){
   const a=history[i];
   if(a.outcome!=="correct"||a.assistance!=="none")break;
   const day=new Date(Date.parse(a.occurredAt)).toISOString().slice(0,10);
   if(!countedDays.has(day)){countedDays.add(day);streak++;}
  }
  const intervalDays=intervals[Math.min(Math.max(streak-1,0),intervals.length-1)];
  const due=Date.parse(latest.occurredAt)+intervalDays*DAY;
  if(due<=now){
   candidates.push({itemId:item.id,skillId:item.skillId,sourceBlockId:item.sourceBlockId,citationKeys:item.citationKeys,
    priority:"overdue-review",reasonCode:"spaced-retrieval-due",dueAt:new Date(due).toISOString(),citationKeys:[...item.citationKeys]});
  }
 }
 const rank={recovery:0,"overdue-review":1,"new-learning":2};
 candidates.sort((a,b)=>rank[a.priority]-rank[b.priority]||Date.parse(a.dueAt)-Date.parse(b.dueAt)||a.itemId.localeCompare(b.itemId));
 // Greedy skill balancing: at each priority tier, prefer the skill least represented so far.
 const selected:PracticeSelection[]=[];
 const remaining=[...candidates];
 const skillCounts=new Map<string,number>();
 while(remaining.length&&selected.length<max){
  const bestPriority=rank[remaining[0].priority];
  const tier=remaining.filter(x=>rank[x.priority]===bestPriority);
  tier.sort((a,b)=>(skillCounts.get(a.skillId)??0)-(skillCounts.get(b.skillId)??0)||
    Date.parse(a.dueAt)-Date.parse(b.dueAt)||a.itemId.localeCompare(b.itemId));
  const next=tier[0];
  selected.push(next);
  skillCounts.set(next.skillId,(skillCounts.get(next.skillId)??0)+1);
  remaining.splice(remaining.findIndex(x=>x.itemId===next.itemId),1);
 }
 return {schemaVersion:"adaptive-practice-sequence/1.0",learnerId:input.learnerId,lessonId:input.lessonId,
  selected,excludedItemCount,issues:selected.length?[]:["لا توجد أسئلة معتمدة ومناسبة لهذا الدرس في الوقت الحالي."],
  spacingPolicy:"Unaided-correct intervals: 1, 3, 7, 14, then 30 days. This is an initial transparent heuristic, not a calibrated forgetting model."};
}
export function isAdaptivePracticeSequenceSafe(sequence:PracticeSequence,input:PracticeSequenceInput):boolean{
 if(!sequence||!input||sequence.schemaVersion!=="adaptive-practice-sequence/1.0"||
  !Array.isArray(sequence.selected)||!Array.isArray(sequence.issues))return false;
 // Recompute the deterministic plan from the authoritative inputs. Checking
 // only item membership would allow callers to forge priority, due dates,
 // ordering, or the reported exclusion count and thereby bypass review policy.
 const expected=createAdaptivePracticeSequence(input);
 if(sequence.learnerId!==expected.learnerId||sequence.lessonId!==expected.lessonId||
  sequence.excludedItemCount!==expected.excludedItemCount||sequence.spacingPolicy!==expected.spacingPolicy||
  JSON.stringify(sequence.issues)!==JSON.stringify(expected.issues)||
  sequence.selected.length!==expected.selected.length)return false;
 return sequence.selected.every((item,index)=>{
  const canonical=expected.selected[index];
  return Boolean(item&&canonical&&item.itemId===canonical.itemId&&item.skillId===canonical.skillId&&
   item.sourceBlockId===canonical.sourceBlockId&&item.priority===canonical.priority&&
   item.reasonCode===canonical.reasonCode&&item.dueAt===canonical.dueAt&&
   Array.isArray(item.citationKeys)&&JSON.stringify(item.citationKeys)===JSON.stringify(canonical.citationKeys));
 }); 
}
