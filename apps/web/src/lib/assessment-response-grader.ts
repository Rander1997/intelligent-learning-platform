import type { AssessmentAttemptRuntime } from "./assessment-attempt-runtime";
import { inspectAssessmentAttemptRuntime } from "./assessment-attempt-runtime";
import type { AssessmentAttemptSnapshot } from "./assessment-attempt-snapshot";
import { inspectAssessmentAttemptSnapshot } from "./assessment-attempt-snapshot";
import type { QuestionBankItem } from "./question-bank";
import { normalizeQuestionText } from "./question-bank";

export type GradedQuestionOutcome = "correct" | "incorrect" | "unanswered" | "needs-review";
export type GradedQuestionResult = {
  questionId: string; questionVersion: number; order: number; sourceRefs: string[];
  outcome: GradedQuestionOutcome; pointsPossible: 1; pointsAwarded?: 0 | 1;
  reasonCode: "exact-match" | "not-matched" | "no-response" | "manual-assessment-required" |
    "invalid-response-format" | "unit-required" | "unit-mismatch";
};
export type AssessmentGrade = {
  schemaVersion: "rander-assessment-grade/1.0"; attemptId: string; submittedAt: string;
  status: "final" | "provisional"; pointsPossible: number; pointsAwarded?: number;
  provisionalScoredPoints: number; gradedCount: number; correctCount: number;
  incorrectCount: number; unansweredCount: number; needsReviewCount: number;
  items: GradedQuestionResult[]; issues: string[];
};
export type AssessmentGradeFailure = {
  ok: false; code: "invalid-runtime" | "invalid-snapshot" | "attempt-not-submitted";
  issues: string[];
};
export type AssessmentGradeResult = { ok: true; grade: AssessmentGrade } | AssessmentGradeFailure;

const record=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==="object"&&!Array.isArray(v));
const text=(v:unknown):v is string=>typeof v==="string";
function normalizeCaseSensitive(value:string):string{
  return value.normalize("NFKC").replace(/[\u0660-\u0669\u06F0-\u06F9]/g,d=>({
    "\u0660":"0","\u0661":"1","\u0662":"2","\u0663":"3","\u0664":"4","\u0665":"5","\u0666":"6","\u0667":"7","\u0668":"8","\u0669":"9",
    "\u06F0":"0","\u06F1":"1","\u06F2":"2","\u06F3":"3","\u06F4":"4","\u06F5":"5","\u06F6":"6","\u06F7":"7","\u06F8":"8","\u06F9":"9",
  }[d]??d)).replace(/[\u064B-\u065F\u0670\u0640]/g,"")
    .replace(/[\u200e\u200f\u202a-\u202e]/g,"").trim().replace(/\s+/g," ");
}
function numericValue(value:unknown):number|null{
  if(typeof value==="number")return Number.isFinite(value)?value:null;
  if(typeof value!=="string"||!value.trim())return null;
  const normalized=normalizeCaseSensitive(value).replace(/٫/g,".").replace(/−/g,"-");
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized))return null;
  const parsed=Number(normalized);return Number.isFinite(parsed)?parsed:null;
}
/** SI unit symbols are case-sensitive (for example, Pa and pA are not equivalent). */
function normalizeUnit(value:string):string{
 return value.normalize("NFKC").replace(/[\u200e\u200f\u202a-\u202e]/g,"").trim().replace(/\s+/g," ");
}
function scoreOne(question:QuestionBankItem,answer:unknown,order:number):GradedQuestionResult{
  const base={questionId:question.id,questionVersion:question.version,order,sourceRefs:[...question.sourceRefs],pointsPossible:1 as const};
  if(answer===undefined)return {...base,outcome:"unanswered",pointsAwarded:0,reasonCode:"no-response"};
  if(question.scoring.mode==="manual")return {...base,outcome:"needs-review",reasonCode:"manual-assessment-required"};
  if(question.scoring.mode==="exact-choice"){
    if(!text(answer))return {...base,outcome:"needs-review",reasonCode:"invalid-response-format"};
    if(!(question.choices??[]).some(choice=>choice.id===answer))return {...base,outcome:"incorrect",pointsAwarded:0,reasonCode:"not-matched"};
    const correct=answer===question.scoring.correctChoiceId;
    return {...base,outcome:correct?"correct":"incorrect",pointsAwarded:correct?1:0,reasonCode:correct?"exact-match":"not-matched"};
  }
  if(question.scoring.mode==="accepted-text"){
    if(!text(answer))return {...base,outcome:"needs-review",reasonCode:"invalid-response-format"};
    const normalize=question.scoring.caseSensitive?normalizeCaseSensitive:normalizeQuestionText;
    const normalized=normalize(answer);
    if(!normalized)return {...base,outcome:"needs-review",reasonCode:"invalid-response-format"};
    const correct=question.scoring.acceptedAnswers.some(candidate=>normalize(candidate)===normalized);
    return {...base,outcome:correct?"correct":"incorrect",pointsAwarded:correct?1:0,reasonCode:correct?"exact-match":"not-matched"};
  }
  if(question.scoring.mode==="numeric"){
    let rawValue:unknown=answer,unit:unknown;
    if(record(answer)){
      if(Object.keys(answer).some(key=>!["value","unit"].includes(key))||!("value" in answer))
        return {...base,outcome:"needs-review",reasonCode:"invalid-response-format"};
      rawValue=answer.value;unit=answer.unit;
    }
    const parsed=numericValue(rawValue);
    if(parsed===null)return {...base,outcome:"needs-review",reasonCode:"invalid-response-format"};
    if(question.scoring.unit){
      if(!text(unit)||!unit.trim())return {...base,outcome:"needs-review",reasonCode:"unit-required"};
      if(normalizeUnit(unit)!==normalizeUnit(question.scoring.unit))
        return {...base,outcome:"incorrect",pointsAwarded:0,reasonCode:"unit-mismatch"};
    }else if(unit!==undefined&&(!text(unit)||!unit.trim())){
      return {...base,outcome:"needs-review",reasonCode:"invalid-response-format"};
    }
    const tolerance=question.scoring.tolerance??0;
    const correct=question.scoring.acceptedValues.some(value=>Math.abs(parsed-value)<=tolerance);
    return {...base,outcome:correct?"correct":"incorrect",pointsAwarded:correct?1:0,reasonCode:correct?"exact-match":"not-matched"};
  }
  return {...base,outcome:"needs-review",reasonCode:"manual-assessment-required"};
}

/** Grades only a finalized immutable attempt. Never returns correct answers or feedback text. */
export function gradeSubmittedAssessmentAttempt(value:unknown):AssessmentGradeResult{
  const runtimeIssues=inspectAssessmentAttemptRuntime(value);
  if(runtimeIssues.length)return {ok:false,code:"invalid-runtime",issues:runtimeIssues.map(issue=>issue.message)};
  const runtime=value as AssessmentAttemptRuntime;
  const snapshotIssues=inspectAssessmentAttemptSnapshot(runtime.snapshot as unknown as AssessmentAttemptSnapshot);
  if(snapshotIssues.length)return {ok:false,code:"invalid-snapshot",issues:snapshotIssues.map(issue=>issue.message)};
  if(runtime.status!=="submitted"||!runtime.submittedAt)
    return {ok:false,code:"attempt-not-submitted",issues:["لا يمكن تصحيح المحاولة قبل تثبيت تسليمها النهائي."]};
  const snapshot=runtime.snapshot as unknown as AssessmentAttemptSnapshot;
  const items=snapshot.items.map(item=>scoreOne(item.question as QuestionBankItem,runtime.answers[item.questionId]?.value,item.order));
  const correctCount=items.filter(item=>item.outcome==="correct").length;
  const incorrectCount=items.filter(item=>item.outcome==="incorrect").length;
  const unansweredCount=items.filter(item=>item.outcome==="unanswered").length;
  const needsReviewCount=items.filter(item=>item.outcome==="needs-review").length;
  const gradedCount=correctCount+incorrectCount;
  const provisionalScoredPoints=items.reduce((sum,item)=>sum+(item.pointsAwarded??0),0);
  const final=needsReviewCount===0;
  return {ok:true,grade:{
    schemaVersion:"rander-assessment-grade/1.0",attemptId:runtime.attemptId,submittedAt:runtime.submittedAt,
    status:final?"final":"provisional",pointsPossible:items.length,
    ...(final?{pointsAwarded:provisionalScoredPoints}:{}),provisionalScoredPoints,gradedCount,
    correctCount,incorrectCount,unansweredCount,needsReviewCount,items,
    issues:final?[]:["توجد إجابات تتطلب تصحيحاً بشرياً؛ لا يُعتمد المجموع النهائي قبل اكتمال المراجعة."],
  }};
}
