export type ApprovedCurriculumHint = {
  id: string;
  assessmentItemId: string;
  skillId: string;
  lessonId: string;
  sourceBlockId: string;
  citationKeys: string[];
  level: 1 | 2 | 3;
  hintText: string;
  contentScope: "official-curriculum" | "learner-upload";
  approvalStatus: "approved" | "published";
};
export type CurriculumHintLadderResult = {
  schemaVersion: "curriculum-hint-ladder/1.0";
  accepted: boolean;
  learnerId: string;
  assessmentItemId: string;
  revealedLevel: 0 | 1 | 2 | 3;
  hint: { id: string; level: 1 | 2 | 3; text: string; sourceBlockId: string; citationKeys: string[] } | null;
  remainingHints: number;
  status: "hint" | "complete" | "rejected";
  issues: string[];
};
const isText=(v:unknown):v is string=>typeof v==="string"&&v.trim().length>0;
const rejected=(learnerId:string,itemId:string,message:string):CurriculumHintLadderResult=>({
 schemaVersion:"curriculum-hint-ladder/1.0",accepted:false,learnerId,assessmentItemId:itemId,
 revealedLevel:0,hint:null,remainingHints:0,status:"rejected",issues:[message],
});

/**
 * Reveals one progressively stronger, pre-approved curriculum hint.
 * The engine never generates hints, accepts answer text, or exposes answer keys.
 */
export function revealNextCurriculumHint(input:{
 learnerId:string;assessmentItemId:string;skillId:string;lessonId:string;
 contentScope:"official-curriculum"|"learner-upload";sourceBlockId:string;
 citationKeys:string[];currentLevel:number;hints:ApprovedCurriculumHint[];
}):CurriculumHintLadderResult{
 const learnerId=isText(input?.learnerId)?input.learnerId:"";
 const itemId=isText(input?.assessmentItemId)?input.assessmentItemId:"";
 if(!input||!isText(learnerId)||!isText(itemId)||!isText(input.skillId)||!isText(input.lessonId)||
  !["official-curriculum","learner-upload"].includes(input.contentScope)||!isText(input.sourceBlockId)||
  !Array.isArray(input.citationKeys)||input.citationKeys.length===0||
  input.citationKeys.some(k=>!isText(k))||new Set(input.citationKeys).size!==input.citationKeys.length||
  !Number.isInteger(input.currentLevel)||input.currentLevel<0||input.currentLevel>3||
  !Array.isArray(input.hints)||input.hints.length>3)
  return rejected(learnerId,itemId,"بيانات التلميحات أو مصدر السؤال أو مستوى الكشف غير صالحة.");
 const hints=input.hints;
 if(hints.some(h=>!h||!isText(h.id)||h.assessmentItemId!==itemId||h.skillId!==input.skillId||
  h.lessonId!==input.lessonId||h.sourceBlockId!==input.sourceBlockId||
  h.contentScope!==input.contentScope||!["approved","published"].includes(h.approvalStatus)||
  ![1,2,3].includes(h.level)||!isText(h.hintText)||!Array.isArray(h.citationKeys)||
  h.citationKeys.length===0||h.citationKeys.some(k=>!input.citationKeys.includes(k))||
  new Set(h.citationKeys).size!==h.citationKeys.length)||
  new Set(hints.map(h=>h.id)).size!==hints.length||
  new Set(hints.map(h=>h.level)).size!==hints.length)
  return rejected(learnerId,itemId,"توجد تلميحات غير معتمدة أو لا تطابق مصدر السؤال وإحالاته.");
 const ordered=[...hints].sort((a,b)=>a.level-b.level);
 if(input.currentLevel>ordered.length)
  return rejected(learnerId,itemId,"لا يمكن تجاوز تلميحات لم تُكشف بعد.");
 if(ordered.some((h,index)=>h.level!==index+1))
  return rejected(learnerId,itemId,"سلم التلميحات غير مكتمل؛ يجب اعتماد المستويات بالتتابع.");
 if(input.currentLevel>=ordered.length)
  return {schemaVersion:"curriculum-hint-ladder/1.0",accepted:true,learnerId,assessmentItemId:itemId,
   revealedLevel:ordered.length as 0|1|2|3,hint:null,remainingHints:0,status:"complete",issues:[]};
 const next=ordered[input.currentLevel];
 return {schemaVersion:"curriculum-hint-ladder/1.0",accepted:true,learnerId,assessmentItemId:itemId,
  revealedLevel:next.level,hint:{id:next.id,level:next.level,text:next.hintText,
   sourceBlockId:next.sourceBlockId,citationKeys:[...next.citationKeys]},
  remainingHints:ordered.length-next.level,status:"hint",issues:[]};
}

/** Recomputes the next disclosure step to detect forged or stale hint output. */
export function isCurriculumHintLadderResultSafe(result:CurriculumHintLadderResult,input:Parameters<typeof revealNextCurriculumHint>[0]):boolean{
 if(!result||result.schemaVersion!=="curriculum-hint-ladder/1.0")return false;
 return JSON.stringify(result)===JSON.stringify(revealNextCurriculumHint(input));
}
