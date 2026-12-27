/**
 * Deterministic, review-only proposals for textbook curriculum structure.
 * Every candidate retains exact source-page and line evidence. Nothing is approved.
 */
export type StructurePage = {
  pageNumber: number; text: string;
  extractionMethod?: "native" | "ocr" | "manual" | "empty" | "failed" | "unknown";
  ocrConfidence?: number; reviewed?: boolean;
};
export type StructureKind = "part" | "unit" | "chapter" | "topic" | "lesson" | "section" | "exercise" | "review";
export type StructureEvidence = {
  pageNumber: number; lineNumber: number; exactText: string;
  extractionMethod: "native" | "ocr" | "manual" | "empty" | "failed" | "unknown"; ocrConfidence?: number;
};
export type StructureCandidate = {
  id: string; kind: StructureKind; title: string; normalizedTitle: string;
  order: number; startPage: number; endPage: number; parentId?: string;
  confidence: number; confidenceBand: "high" | "medium" | "low";
  evidence: StructureEvidence; confirmed: false; reviewReasons: string[];
};
export type StructureProposalIssue = {
  code: "duplicate-page" | "invalid-page" | "duplicate-heading" | "same-page-boundaries" |
    "low-ocr-confidence" | "unreviewed-page" | "invalid-page-metadata" | "no-structure-detected";
  pageNumber?: number; detail: string;
};
export type StructureProposal = {
  schemaVersion: "rander-curriculum-structure-proposal/1.0";
  status: "review-required"; sourcePageCount: number;
  candidates: StructureCandidate[]; issues: StructureProposalIssue[];
  summary: { parts: number; units: number; chapters: number; topics: number; lessons: number; sections: number; exercises: number; reviews: number; requiringReview: number };
  approval: { confirmed: false; publishable: false };
};
type Classified = { kind: StructureKind; title: string; confidence: number; reasons: string[] };
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const clean = (s: string) => s.normalize("NFKC").replace(/[\u200e\u200f\u202a-\u202e]/g, "").replace(/\s+/g, " ").trim();
const clamp = (n: number) => Math.max(0, Math.min(1, Math.round(n * 100) / 100));
const patterns: Array<{kind: StructureKind; regex: RegExp; confidence: number}> = [
 {kind:"part",regex:/^(?:part\s+(?:\d+|[ivxlcdm]+)|الجزء\s*(?:\S+)?)[\s:：.\-–]*(.*)$/i,confidence:.91},
 {kind:"unit",regex:/^(?:unit\s+(?:\d+|[ivxlcdm]+)|الوحدة\s*(?:\S+)?)[\s:：.\-–]*(.*)$/i,confidence:.96},
 {kind:"chapter",regex:/^(?:chapter\s+(?:\d+|[ivxlcdm]+)|الفصل\s*(?:\S+)?)[\s:：.\-–]*(.*)$/i,confidence:.94},
 {kind:"topic",regex:/^(?:topic\s+(?:\d+|[ivxlcdm]+)|الموضوع\s*(?:\S+)?)[\s:：.\-–]*(.*)$/i,confidence:.91},
 {kind:"lesson",regex:/^(?:lesson\s+(?:\d+|[ivxlcdm]+)|الدرس\s*(?:\S+)?)[\s:：.\-–]*(.*)$/i,confidence:.96},
 {kind:"exercise",regex:/^(?:exercise\s*\d*|activities|activity|تمارين|تمرين|نشاط|الأنشطة)[\s:：.\-–]*(.*)$/i,confidence:.90},
 {kind:"review",regex:/^(?:review|revision|مراجعة|المراجعة|اختبر نفسك|test yourself)[\s:：.\-–]*(.*)$/i,confidence:.90},
 {kind:"section",regex:/^(?:section\s+(?:\d+|[a-z])|القسم\s*\S+)[\s:：.\-–]*(.*)$/i,confidence:.84}
];
function classify(raw: string): Classified | null {
 const line=clean(raw).replace(/^#+\s*/,"");
 if(line.length<3||line.length>120)return null;
 for(const p of patterns){const m=line.match(p.regex);if(m)return {kind:p.kind,title:clean(m[1]||line)||line,confidence:p.confidence,reasons:[]};}
 const n=line.match(/^(\d{1,2}(?:\.\d{1,2}){0,3}|[٠-٩]{1,2}(?:\.[٠-٩]{1,2}){0,3})\s*[).:\-–]\s*(.{3,100})$/);
 if(n&&/^(?:lesson|unit|chapter|part|topic|الدرس|الوحدة|الفصل|الجزء|الموضوع)(?=\s|$)/i.test(n[2])){
  const k:StructureKind=/^(?:unit|الوحدة)/i.test(n[2])?"unit":/^(?:chapter|الفصل)/i.test(n[2])?"chapter":/^(?:part|الجزء)/i.test(n[2])?"part":/^(?:topic|الموضوع)/i.test(n[2])?"topic":"lesson";
  return {kind:k,title:clean(n[2]),confidence:.76,reasons:["numbered-heading-needs-context-review"]};
 }
 return null;
}
function makeId(page:number,line:number,kind:StructureKind,title:string):string{
 let h=2166136261;const value=[page,line,kind,clean(title).toLocaleLowerCase()].join("|");
 for(let i=0;i<value.length;i++){h^=value.charCodeAt(i);h=Math.imul(h,16777619);}
 return "structure-"+(h>>>0).toString(16).padStart(8,"0");
}
// This rank is a conservative nesting hint, not a claim about every publisher's layout.
const rank:Record<StructureKind,number>={part:1,unit:2,chapter:3,topic:4,lesson:5,section:6,exercise:7,review:7};
export function proposeCurriculumStructure(input:StructurePage[],options:{minimumOcrConfidence?:number;maximumCandidates?:number}={}):StructureProposal{
 const issues:StructureProposalIssue[]=[];const pageMap=new Map<number,StructurePage>();
 if(!Array.isArray(input)) input=[];
 const safeOptions=isRecord(options)?options:{};
 for(const rawPage of input){
  if(!isRecord(rawPage)||typeof rawPage.pageNumber!=="number"||!Number.isSafeInteger(rawPage.pageNumber)||rawPage.pageNumber<1||typeof rawPage.text!=="string"){
   issues.push({code:"invalid-page",...(isRecord(rawPage)&&typeof rawPage.pageNumber==="number"&&Number.isSafeInteger(rawPage.pageNumber)?{pageNumber:rawPage.pageNumber}:{}),detail:"سجل الصفحة غير صالح."});continue;
  }
  const p=rawPage as unknown as StructurePage;
  if(pageMap.has(p.pageNumber)){issues.push({code:"duplicate-page",pageNumber:p.pageNumber,detail:"تكرر رقم الصفحة؛ استُخدمت النسخة الأولى فقط."});continue;}
  pageMap.set(p.pageNumber,p);
 }
 const threshold=Number.isFinite(safeOptions.minimumOcrConfidence)
  ?Math.max(0,Math.min(1,safeOptions.minimumOcrConfidence as number)):.82;
 const limit=Number.isFinite(safeOptions.maximumCandidates)
  ?Math.max(1,Math.min(1000,Math.floor(safeOptions.maximumCandidates as number))):500;
 const candidates:StructureCandidate[]=[];const seen=new Set<string>();
 const pages=[...pageMap.values()].sort((a,b)=>a.pageNumber-b.pageNumber);
 for(const page of pages){
  const validMethods=["native","ocr","manual","empty","failed","unknown"];
  const invalidMetadata=(page.extractionMethod!==undefined&&!validMethods.includes(String(page.extractionMethod)))||
   (page.reviewed!==undefined&&typeof page.reviewed!=="boolean")||
   (page.ocrConfidence!==undefined&&(typeof page.ocrConfidence!=="number"||!Number.isFinite(page.ocrConfidence)||page.ocrConfidence<0||page.ocrConfidence>1));
  if(invalidMetadata)issues.push({code:"invalid-page-metadata",pageNumber:page.pageNumber,detail:"بيانات استخراج الصفحة أو مراجعتها أو ثقة OCR غير صالحة."});
  if(page.reviewed===false||page.reviewed!==undefined&&typeof page.reviewed!=="boolean")issues.push({code:"unreviewed-page",pageNumber:page.pageNumber,detail:"نص الصفحة لم يراجع مقابل صورة المصدر."});
  if(page.extractionMethod==="ocr"&&(typeof page.ocrConfidence!=="number"||!Number.isFinite(page.ocrConfidence)||page.ocrConfidence<threshold||page.ocrConfidence>1))
   issues.push({code:"low-ocr-confidence",pageNumber:page.pageNumber,detail:"ثقة OCR منخفضة أو غير متاحة؛ يلزم تصحيح النص."});
  page.text.split(/\r?\n/).forEach((raw,lineIndex)=>{
   const c=classify(raw);if(!c)return;const key=page.pageNumber+"|"+c.kind+"|"+clean(c.title).toLocaleLowerCase();
   if(seen.has(key)){issues.push({code:"duplicate-heading",pageNumber:page.pageNumber,detail:"تكرر العنوان: "+c.title});return;}seen.add(key);
   const method=page.extractionMethod??"unknown";const reasons=[...c.reasons];let confidence=c.confidence;
   if(method==="ocr"){confidence*=typeof page.ocrConfidence==="number"?clamp(page.ocrConfidence):.5;if(typeof page.ocrConfidence!=="number"||!Number.isFinite(page.ocrConfidence)||page.ocrConfidence<threshold||page.ocrConfidence>1)reasons.push("ocr-quality-below-threshold");}
   if(page.reviewed===false||page.reviewed!==undefined&&typeof page.reviewed!=="boolean"){confidence*=.8;reasons.push("source-page-not-reviewed");}
   confidence=clamp(confidence);
   candidates.push({id:makeId(page.pageNumber,lineIndex+1,c.kind,c.title),kind:c.kind,title:c.title,normalizedTitle:clean(c.title).toLocaleLowerCase(),
    order:candidates.length+1,startPage:page.pageNumber,endPage:page.pageNumber,confidence,
    confidenceBand:confidence>=.85?"high":confidence>=.65?"medium":"low",
    evidence:{pageNumber:page.pageNumber,lineNumber:lineIndex+1,exactText:raw,extractionMethod:method,...(typeof page.ocrConfidence==="number"?{ocrConfidence:page.ocrConfidence}:{})},
    confirmed:false,reviewReasons:reasons});
  });
 }
 const shown=candidates.slice(0,limit);
 if(candidates.length>limit)issues.push({code:"no-structure-detected",detail:"تجاوز عدد العناوين الحد الآمن؛ عُرضت أول "+limit+" اقتراحات فقط، وحُسبت حدودها باستخدام جميع العناوين المكتشفة."});
 const stack:StructureCandidate[]=[];
 for(let i=0;i<shown.length;i++){
  const current=shown[i],next=shown[i+1];
  const boundary=candidates.slice(i+1).find(item=>rank[item.kind]<=rank[current.kind]);
  current.endPage=boundary?Math.max(current.startPage,boundary.startPage-1):(pages[pages.length-1]?.pageNumber??current.startPage);
  while(stack.length&&rank[stack[stack.length-1].kind]>=rank[current.kind])stack.pop();
  if(stack.length&&rank[stack[stack.length-1].kind]<rank[current.kind])current.parentId=stack[stack.length-1].id;
  if(["part","unit","chapter","topic","lesson","section"].includes(current.kind))stack.push(current);
  if(next&&next.startPage===current.startPage){
   for(const item of [current,next]){item.reviewReasons.push("multiple-boundaries-on-same-page");item.confidence=clamp(item.confidence*.82);item.confidenceBand=item.confidence>=.85?"high":item.confidence>=.65?"medium":"low";}
   issues.push({code:"same-page-boundaries",pageNumber:current.startPage,detail:"توجد عناوين متعددة في الصفحة نفسها؛ لا يمكن تحديد حدود دقيقة بأرقام الصفحات وحدها."});
  }
 }
 if(!shown.length)issues.push({code:"no-structure-detected",detail:"لم تكتشف عناوين بنيوية؛ يلزم فهرس يدوي أو مراجعة بصرية."});
 const count=(k:StructureKind)=>shown.filter(x=>x.kind===k).length;
 return {schemaVersion:"rander-curriculum-structure-proposal/1.0",status:"review-required",sourcePageCount:pages.length,candidates:shown,issues,
  summary:{parts:count("part"),units:count("unit"),chapters:count("chapter"),topics:count("topic"),lessons:count("lesson"),sections:count("section"),exercises:count("exercise"),reviews:count("review"),requiringReview:shown.length},
  approval:{confirmed:false,publishable:false}};
}
