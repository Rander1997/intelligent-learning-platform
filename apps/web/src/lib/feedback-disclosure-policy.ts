/**
 * Assessment feedback disclosure policy. Returns permissions and approved asset IDs,
 * never answer text. A trusted server must authenticate learners and supply registries.
 */
export type FeedbackOutcome = "correct" | "partially-correct" | "incorrect" | "needs-review";
export type FeedbackAttempt = {
  id: string; learnerId: string; itemId: string; lessonId: string; submittedAt: string;
  outcome: FeedbackOutcome; assistance: "none" | "hint" | "guided"; hintsUsed: number;
  teacherReviewed?: boolean;
};
export type FeedbackPolicy = {
  correctness: "after-submit" | "teacher-only";
  hints: "staged" | "disabled";
  answerKey: "never" | "after-attempt-limit" | "after-teacher-review";
  answerKeyAfterAttempts?: number;
  explanation: "after-submit" | "after-answer-key" | "teacher-only";
};
export type ApprovedFeedbackAsset = {
  id: string; itemId: string; lessonId: string; sourceBlockId: string; citationKeys: string[];
  kind: "hint" | "explanation" | "answer-key" | "correctness"; stage?: number; outcome?: "correct" | "partially-correct" | "incorrect"; approved: boolean;
};
export type FeedbackAssessmentItem = {
  id: string; lessonId: string; sourceBlockId: string; citationKeys: string[];
  approved: boolean; policy: FeedbackPolicy;
};
export type FeedbackDisclosureInput = {
  learnerId: string; lessonId: string; now: string; items: FeedbackAssessmentItem[];
  assets: ApprovedFeedbackAsset[]; attempts: FeedbackAttempt[];
};
export type FeedbackDisclosure = {
  itemId: string; attemptId?: string; state: "not-attempted" | "awaiting-review" | "feedback-available";
  correctness: "hidden" | "show-correct" | "show-partial" | "show-incorrect" | "await-teacher";
  hintAssetIds: string[]; nextHintAssetId?: string; correctnessAssetId?: string; explanationAssetId?: string; answerKeyAssetId?: string;
  answerKeyState: "locked" | "available" | "not-provided" | "never"; reasons: string[];
};
export type FeedbackDisclosurePlan = {
  schemaVersion: "rander-feedback-disclosure/1.0"; learnerId: string; lessonId: string;
  disclosures: FeedbackDisclosure[]; excludedAssetCount: number; issues: string[];
};
const text=(v:unknown):v is string=>typeof v==="string"&&v.trim().length>0;
const date=(v:unknown):v is string=>text(v)&&Number.isFinite(Date.parse(v));
const fail=(learnerId:string,lessonId:string,issue:string):FeedbackDisclosurePlan=>({
  schemaVersion:"rander-feedback-disclosure/1.0",learnerId,lessonId,disclosures:[],excludedAssetCount:0,issues:[issue]
});
function validPolicy(p:FeedbackPolicy):boolean {
  return Boolean(p&&["after-submit","teacher-only"].includes(p.correctness)&&
    ["staged","disabled"].includes(p.hints)&&
    ["never","after-attempt-limit","after-teacher-review"].includes(p.answerKey)&&
    ["after-submit","after-answer-key","teacher-only"].includes(p.explanation)&&
    (p.answerKeyAfterAttempts===undefined ||
      (Number.isInteger(p.answerKeyAfterAttempts)&&p.answerKeyAfterAttempts>=1&&p.answerKeyAfterAttempts<=10))&&
    (p.answerKey!=="after-attempt-limit" ||
      typeof p.answerKeyAfterAttempts === "number" && Number.isInteger(p.answerKeyAfterAttempts)&&p.answerKeyAfterAttempts>=1&&p.answerKeyAfterAttempts<=10));
      (Number.isInteger(p.answerKeyAfterAttempts)&&p.answerKeyAfterAttempts>=1&&p.answerKeyAfterAttempts<=10)));
}
export function createFeedbackDisclosurePlan(input:FeedbackDisclosureInput):FeedbackDisclosurePlan {
  if(!input||!text(input.learnerId)||!text(input.lessonId)||!date(input.now)||
    !Array.isArray(input.items)||!Array.isArray(input.assets)||!Array.isArray(input.attempts))
    return fail(input?.learnerId??"",input?.lessonId??"","بيانات سياسة التغذية الراجعة غير مكتملة.");
  const itemIds=input.items.map(x=>x?.id);
  if(input.items.some(x=>!x||!text(x.id)||!text(x.lessonId)||!text(x.sourceBlockId)||
    !Array.isArray(x.citationKeys)||!x.citationKeys.length||x.citationKeys.some(k=>!text(k))||
    typeof x.approved!=="boolean"||!validPolicy(x.policy))||new Set(itemIds).size!==itemIds.length)
    return fail(input.learnerId,input.lessonId,"تعريف سؤال مكرر أو بلا مصدر أو بسياسة إفصاح غير صالحة.");
  const itemMap=new Map(input.items.filter(x=>x.approved&&x.lessonId===input.lessonId).map(x=>[x.id,x]));
  const assetIds=input.assets.map(x=>x?.id);
  if(input.assets.some(x=>!x||!text(x.id)||!text(x.itemId)||!text(x.lessonId)||!text(x.sourceBlockId)||
    !Array.isArray(x.citationKeys)||!x.citationKeys.length||x.citationKeys.some(k=>!text(k))||
    typeof x.approved!=="boolean"||!["hint","explanation","answer-key","correctness"].includes(x.kind)||
    (x.kind==="hint"&&(!Number.isInteger(x.stage)||(x.stage as number)<1||(x.stage as number)>5))||
    (x.kind!=="hint"&&x.stage!==undefined)||
    (x.kind==="correctness"&&!["correct","partially-correct","incorrect"].includes(x.outcome??""))||
    (x.kind!=="correctness"&&x.outcome!==undefined))||new Set(assetIds).size!==assetIds.length)
    return fail(input.learnerId,input.lessonId,"سجل أصول التغذية الراجعة يحتوي بيانات مكررة أو غير صالحة.");
  const attemptIds=input.attempts.map(x=>x?.id);
  if(input.attempts.some(a=>!a||!text(a.id)||!text(a.learnerId)||a.learnerId!==input.learnerId||
    !text(a.itemId)||!text(a.lessonId)||a.lessonId!==input.lessonId||!date(a.submittedAt)||
    Date.parse(a.submittedAt)>Date.parse(input.now)||
    !["correct","partially-correct","incorrect","needs-review"].includes(a.outcome)||
    !["none","hint","guided"].includes(a.assistance)||!Number.isInteger(a.hintsUsed)||a.hintsUsed<0||a.hintsUsed>5||
    (a.teacherReviewed!==undefined&&typeof a.teacherReviewed!=="boolean"))||
    new Set(attemptIds).size!==attemptIds.length)
    return fail(input.learnerId,input.lessonId,"سجل المحاولات غير صالح أو يتضمن متعلماً آخر أو وقتاً مستقبلياً.");
  for(const a of input.attempts) if(!itemMap.has(a.itemId))
    return fail(input.learnerId,input.lessonId,"توجد محاولة لسؤال غير معتمد أو خارج الدرس المحدد.");
  const assetsByItem=new Map<string,ApprovedFeedbackAsset[]>();
  let excludedAssetCount=0;
  for(const asset of input.assets){
    const item=itemMap.get(asset.itemId);
    if(!asset.approved||!item||asset.lessonId!==input.lessonId||
      asset.sourceBlockId!==item.sourceBlockId||asset.citationKeys.length!==item.citationKeys.length||
      asset.citationKeys.some((k,i)=>k!==item.citationKeys[i])){
      excludedAssetCount++;continue;
    }
    const list=assetsByItem.get(asset.itemId)??[];list.push(asset);assetsByItem.set(asset.itemId,list);
  }
  for(const [itemId,list] of assetsByItem){
    const hints=list.filter(a=>a.kind==="hint").map(a=>a.stage as number).sort((a,b)=>a-b);
    const explanations=list.filter(a=>a.kind==="explanation");
    const answers=list.filter(a=>a.kind==="answer-key");
    const correctness=list.filter(a=>a.kind==="correctness").map(a=>a.outcome);
    if(explanations.length>1||answers.length>1||new Set(correctness).size!==correctness.length||
      new Set(hints).size!==hints.length||hints.some((stage,index)=>stage!==index+1))
      return fail(input.learnerId,input.lessonId,"أصول التغذية الراجعة للسؤال "+itemId+" تحتوي مراحل مفقودة أو تعريفات متعارضة.");
  }
  const disclosures:FeedbackDisclosure[]=[];
  for(const item of input.items){
    if(!item.approved||item.lessonId!==input.lessonId)continue;
    const history=input.attempts.filter(a=>a.itemId===item.id)
      .sort((a,b)=>Date.parse(a.submittedAt)-Date.parse(b.submittedAt)||a.id.localeCompare(b.id));
    const latest=history[history.length-1],assets=assetsByItem.get(item.id)??[];
    const of=(kind:ApprovedFeedbackAsset["kind"])=>assets.filter(a=>a.kind===kind)
      .sort((a,b)=>(a.stage??0)-(b.stage??0)||a.id.localeCompare(b.id));
    const hints=of("hint"),explanations=of("explanation"),answers=of("answer-key"),correctnessAssets=of("correctness");
    if(!latest){
      disclosures.push({itemId:item.id,state:"not-attempted",correctness:"hidden",hintAssetIds:[],
        answerKeyState:item.policy.answerKey==="never"?"never":answers.length?"locked":"not-provided",
        reasons:["لا تُكشف الإجابة أو التغذية الراجعة قبل إرسال المحاولة."]});continue;
    }
    if(latest.outcome==="needs-review"){
      disclosures.push({itemId:item.id,attemptId:latest.id,state:"awaiting-review",correctness:"await-teacher",
        hintAssetIds:[],answerKeyState:"locked",reasons:["النتيجة غير محسومة؛ تم إيقاف الإفصاح الآلي حتى مراجعة المعلم."]});continue;
    }
    const correct=latest.outcome==="correct";
    const correctness=item.policy.correctness==="after-submit"?(latest.outcome==="correct"?"show-correct":latest.outcome==="partially-correct"?"show-partial":"show-incorrect"):"await-teacher";
    const eligibleHints=item.policy.hints==="staged"&&!correct?hints.filter(h=>(h.stage??0)<=latest.hintsUsed+1):[];
    const nextHint=eligibleHints.find(h=>(h.stage??0)>latest.hintsUsed);
    const answerAllowed=item.policy.answerKey==="after-attempt-limit"?
      history.length>=item.policy.answerKeyAfterAttempts!:
      item.policy.answerKey==="after-teacher-review"&&latest.teacherReviewed===true;
    const answer=answerAllowed?answers[0]:undefined;
    const explanationAllowed=item.policy.explanation==="after-submit"||
      (item.policy.explanation==="after-answer-key"&&Boolean(answer))||
      (item.policy.explanation==="teacher-only"&&latest.teacherReviewed===true);
    disclosures.push({itemId:item.id,attemptId:latest.id,state:"feedback-available",correctness,
      hintAssetIds:eligibleHints.map(h=>h.id),...(nextHint?{nextHintAssetId:nextHint.id}:{}),
      ...(item.policy.correctness==="after-submit"&&correctnessAssets.find(a=>a.outcome===latest.outcome)?
        {correctnessAssetId:correctnessAssets.find(a=>a.outcome===latest.outcome)!.id}:{}),
      ...(explanationAllowed&&explanations[0]?{explanationAssetId:explanations[0].id}:{}),
      ...(answer?{answerKeyAssetId:answer.id}:{}),
      answerKeyState:item.policy.answerKey==="never"?"never":!answers.length?"not-provided":answer?"available":"locked",
      reasons:[correctness==="await-teacher"?"تأكيد صحة الإجابة ينتظر مراجعة المعلم.":"نتيجة المحاولة قابلة للعرض وفق السياسة.",
        answer?"مفتاح الإجابة أصبح متاحاً وفق شرط الإفصاح.":"مفتاح الإجابة ما زال محجوباً أو غير معتمد."]});
  }
  return {schemaVersion:"rander-feedback-disclosure/1.0",learnerId:input.learnerId,lessonId:input.lessonId,
    disclosures,excludedAssetCount,issues:[]};
}
export function isFeedbackDisclosurePlanSafe(plan:FeedbackDisclosurePlan,input:FeedbackDisclosureInput):boolean {
  if(!plan||plan.schemaVersion!=="rander-feedback-disclosure/1.0")return false;
  return JSON.stringify(plan)===JSON.stringify(createFeedbackDisclosurePlan(input));
}
