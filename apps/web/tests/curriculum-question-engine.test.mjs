import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Buffer } from "node:buffer";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/curriculum-question-engine.ts", import.meta.url), "utf8");
const output = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const url = "data:text/javascript;base64," + Buffer.from(output).toString("base64");
const engine = await import(url);

const citation = {
  sourceId: "iraq-english-student-2026",
  sourceTitle: "كتاب الطالب",
  pageNumber: 14,
  extractionMethod: "native",
  bookRole: "student",
  edition: "2026",
};
const ocrCitation = { ...citation, extractionMethod: "ocr", ocrConfidence: 0.55 };

test("creates vocabulary questions only from explicit term and meaning", () => {
  const [item] = engine.generateCurriculumQuestionCandidates([{
    id: "vocab-1", type: "vocabulary", term: "usually", meaning: "عادةً", citations: [citation],
  }]);
  assert.equal(item.prompt, "ما معنى المصطلح «usually» كما ورد في الكتاب؟");
  assert.equal(item.answerKey, "عادةً");
  assert.equal(item.reviewState, "review-required");
  assert.deepEqual(item.issues, []);
  assert.equal(item.citation.pageNumber, 14);
});

test("merges repeated block citations into one question with complete page provenance", () => {
  const secondPage = { ...citation, pageNumber: 15 };
  const [item] = engine.generateCurriculumQuestionCandidates([{
    id: "vocab-multipage", type: "vocabulary", term: "sometimes", meaning: "أحياناً",
    citations: [citation, secondPage],
  }]);
  assert.equal(item.reviewState, "review-required");
  assert.equal(item.citations.length, 2);
  assert.deepEqual(item.citations.map((entry) => entry.pageNumber), [14, 15]);
});

test("blocks questions without page/section provenance or with low OCR confidence", () => {
  const [missingPage] = engine.generateCurriculumQuestionCandidates([{
    id: "vocab-2", type: "vocabulary", term: "often", meaning: "غالباً",
    citations: [{ sourceId: "book", sourceTitle: "Book" }],
  }]);
  assert.equal(missingPage.reviewState, "blocked");
  assert.ok(missingPage.issues.includes("missing-page-or-section"));

  const [lowOcr] = engine.generateCurriculumQuestionCandidates([{
    id: "vocab-3", type: "vocabulary", term: "rarely", meaning: "نادراً", citations: [ocrCitation],
  }]);
  assert.equal(lowOcr.reviewState, "blocked");
  assert.ok(lowOcr.issues.includes("low-ocr-confidence"));
});

test("preserves question content but blocks records with missing citations", () => {
  const [item] = engine.generateCurriculumQuestionCandidates([{
    id: "vocab-no-source", type: "vocabulary", term: "always", meaning: "دائماً", citations: [],
  }]);
  assert.equal(item.answerKey, "دائماً");
  assert.equal(item.reviewState, "blocked");
  assert.ok(item.issues.includes("missing-source"));
  assert.ok(item.issues.includes("missing-page-or-section"));
});

test("does not generate answer keys from explanations or visual-only blocks", () => {
  const items = engine.generateCurriculumQuestionCandidates([
    { id: "exp", type: "explanation", body: "النص التعليمي", citations: [citation] },
    { id: "diagram", type: "diagram", description: "رسم توضيحي", citations: [citation] },
  ]);
  assert.deepEqual(items, []);
});

test("formula and worked-example candidates preserve exact source answers", () => {
  const [formula] = engine.generateCurriculumQuestionCandidates([{
    id: "formula-1", type: "formula", expression: "F = ma",
    variables: [{ symbol: "F", meaning: "القوة" }, { symbol: "m", meaning: "الكتلة" }],
    citations: [citation],
  }]);
  assert.equal(formula.answerKey, "F = ma");
  assert.equal(formula.kind, "short-answer");

  const [worked] = engine.generateCurriculumQuestionCandidates([{
    id: "worked-1", type: "worked-example", prompt: "٢س = ١٠، أوجد س",
    steps: ["س = ١٠ ÷ ٢"], answer: "س = ٥", citations: [citation],
  }]);
  assert.equal(worked.answerKey, "س = ٥");
  assert.match(worked.evidenceExcerpt, /١٠ ÷ ٢/);
});

test("table questions point to a specific row and column in the source table", () => {
  const items = engine.generateCurriculumQuestionCandidates([{
    id: "table-1", type: "table", columns: ["المادة", "الحالة", "اللون"],
    rows: [["الماء", "سائل", "عديم اللون"], ["الحديد", "صلب", "رمادي"]],
    citations: [citation],
  }]);
  assert.equal(items.length, 4);
  assert.equal(items[0].answerKey, "سائل");
  assert.match(items[0].prompt, /الماء/);
  assert.equal(items[0].kind, "table-lookup");
});

test("ambiguous duplicate table row labels are blocked", () => {
  const items = engine.generateCurriculumQuestionCandidates([{
    id: "table-ambiguous", type: "table", columns: ["العنصر", "القيمة"],
    rows: [["العنصر نفسه", "١"], ["العنصر نفسه", "٢"]], citations: [citation],
  }]);
  assert.equal(items.length, 2);
  assert.ok(items.every((item) => item.reviewState === "blocked"));
  assert.ok(items.every((item) => item.issues.includes("ambiguous-table")));
});

test("timeline order is copied exactly from the source block", () => {
  const [item] = engine.generateCurriculumQuestionCandidates([{
    id: "history-1", type: "timeline",
    events: [{ title: "الحدث الأول" }, { title: "الحدث الثاني" }, { title: "الحدث الثالث" }],
    citations: [citation],
  }]);
  assert.deepEqual(item.answerKey, ["الحدث الأول", "الحدث الثاني", "الحدث الثالث"]);
  assert.equal(item.kind, "ordering");
});

test("existing exercise without a key is held for review and never given a guessed answer", () => {
  const [item] = engine.generateCurriculumQuestionCandidates([{
    id: "exercise-1", type: "exercise", prompt: "اختر الإجابة الصحيحة",
    responseType: "choice", choices: ["أ", "ب"], citations: [citation],
  }]);
  assert.equal(item.answerKey, undefined);
  assert.equal(item.reviewState, "blocked");
  assert.ok(item.issues.includes("missing-answer-evidence"));
});

test("blocks choice questions when the explicit key is not one of the listed options", () => {
  const [item] = engine.generateCurriculumQuestionCandidates([{
    id: "exercise-bad-choice", type: "exercise", prompt: "اختر الإجابة الصحيحة",
    responseType: "choice", choices: ["أ", "ب"], answerKey: "ج", citations: [citation],
  }]);
  assert.equal(item.reviewState, "blocked");
  assert.ok(item.issues.includes("ambiguous-choice-set"));
});

test("source-analysis prompts without explicit answer keys are not auto-graded", () => {
  const [item] = engine.generateCurriculumQuestionCandidates([{
    id: "analysis-1", type: "source-analysis", sourceText: "نص المصدر",
    questions: ["ما الفكرة الرئيسة؟"], citations: [citation],
  }]);
  assert.equal(item.reviewState, "blocked");
  assert.equal(item.answerKey, undefined);
});

test("duplicate prompts are flagged rather than silently added as separate questions", () => {
  const items = engine.generateCurriculumQuestionCandidates([
    { id: "vocab-a", type: "vocabulary", term: "fast", meaning: "سريع", citations: [citation] },
    { id: "vocab-b", type: "vocabulary", term: "fast", meaning: "سريع", citations: [citation] },
  ]);
  assert.equal(items.length, 2);
  assert.ok(items[1].issues.includes("duplicate-question"));
  assert.equal(items[1].reviewState, "blocked");
});

test("candidate inspection rejects missing evidence and source provenance", () => {
  const issues = engine.inspectCurriculumQuestionCandidate({
    sourceBlockId: "x", prompt: "سؤال", evidenceExcerpt: "دليل",
    answerKey: "إجابة", citation: { sourceId: "book", sourceTitle: "كتاب" }, issues: [],
  });
  assert.ok(issues.includes("missing-page-or-section"));
});

test("candidate inspection independently rechecks OCR confidence and answer options", () => {
  const ocrIssues = engine.inspectCurriculumQuestionCandidate({
    sourceBlockId: "ocr-question", prompt: "سؤال", evidenceExcerpt: "دليل",
    answerKey: "أ", citation: ocrCitation, citations: [ocrCitation], issues: [],
  });
  assert.ok(ocrIssues.includes("low-ocr-confidence"));

  const choiceIssues = engine.inspectCurriculumQuestionCandidate({
    sourceBlockId: "bad-choice", kind: "choice", prompt: "اختر", evidenceExcerpt: "أ / ب",
    answerKey: "ج", choices: ["أ", "ب"], citation, citations: [citation], issues: [],
  });
  assert.ok(choiceIssues.includes("ambiguous-choice-set"));
});

test("candidate count and text length limits are enforced", () => {
  const items = engine.generateCurriculumQuestionCandidates([
    { id: "v1", type: "vocabulary", term: "one", meaning: "واحد", citations: [citation] },
    { id: "v2", type: "vocabulary", term: "two", meaning: "اثنان", citations: [citation] },
  ], { maximumCandidates: 1 });
  assert.equal(items.length, 1);

  const [large] = engine.generateCurriculumQuestionCandidates([{
    id: "v3", type: "vocabulary", term: "word", meaning: "meaning ".repeat(30), citations: [citation],
  }], { maximumTextLength: 100 });
  assert.ok(large.issues.includes("oversized-content"));
});


test("preserves every explicitly accepted textbook answer variant without inventing alternatives", () => {
  const [item] = engine.generateCurriculumQuestionCandidates([{
    id: "exercise-accepted-answers",
    type: "exercise",
    prompt: "ما معنى الكلمة؟",
    answerKey: "عادةً",
    acceptedAnswers: ["غالباً", "عادةً"],
    citations: [citation],
  }]);
  assert.deepEqual(item.answerKey, ["عادةً", "غالباً"]);
  assert.match(item.evidenceExcerpt, /غالباً/);
  assert.equal(item.reviewState, "review-required");
});


test("rejects OCR confidence values outside the normalized zero-to-one range", () => {
  const [item] = engine.generateCurriculumQuestionCandidates([{
    id: "vocab-invalid-ocr",
    type: "vocabulary",
    term: "always",
    meaning: "دائماً",
    citations: [{ ...citation, extractionMethod: "ocr", ocrConfidence: 1.4 }],
  }]);
  assert.equal(item.reviewState, "blocked");
  assert.ok(item.issues.includes("low-ocr-confidence"));
});


test("falls back to safe defaults when question engine limits are non-finite", () => {
  const blocks = Array.from({ length: 101 }, (_, index) => ({
    id: "bounded-vocab-" + index,
    type: "vocabulary",
    term: "term-" + index,
    meaning: "meaning-" + index,
    citations: [citation],
  }));
  const items = engine.generateCurriculumQuestionCandidates(blocks, {
    maximumCandidates: Number.NaN,
    maximumTextLength: Number.NaN,
    minimumOcrConfidence: Number.NaN,
  });
  assert.equal(items.length, 100);
});


test("fails safely on malformed block containers, options, and nested source arrays",()=>{
 assert.deepEqual(engine.generateCurriculumQuestionCandidates(null),[]);
 const safeFormula=engine.generateCurriculumQuestionCandidates([null,{}, {id:"bad",type:"formula",expression:"x",variables:[null],conditions:null,citations:[citation]}],null);
 assert.equal(safeFormula.length,1);
 assert.equal(safeFormula[0].answerKey,"x");
 const [timeline]=engine.generateCurriculumQuestionCandidates([{
  id:"timeline-null-events",type:"timeline",events:[null,{title:"حدث صحيح"}],citations:[citation]
 }]);
 assert.equal(timeline,undefined);
 const [exercise]=engine.generateCurriculumQuestionCandidates([{
  id:"exercise-null-choices",type:"exercise",prompt:"سؤال",responseType:"choice",choices:null,citations:[citation]
 }]);
 assert.equal(exercise.answerKey,undefined);
 assert.ok(exercise.issues.includes("missing-answer-evidence"));
});

test("independent inspection validates all accepted choice answers and citation uniqueness",()=>{
 const duplicateCitation={...citation};
 const base={
  id:"choice-array-answer",sourceBlockId:"exercise",kind:"choice",prompt:"اختر",answerKey:["أ","ب"],
  choices:["أ","ب","ج"],evidenceExcerpt:"أ ب ج",citation,citations:[citation,duplicateCitation],
  reviewState:"review-required",issues:[],generationRule:"existing-textbook-exercise"
 };
 const duplicateIssues=engine.inspectCurriculumQuestionCandidate(base);
 assert.ok(duplicateIssues.includes("missing-source"));
 const valid={...base,citations:[citation]};
 assert.deepEqual(engine.inspectCurriculumQuestionCandidate(valid),[]);
 const missingPrimary=engine.inspectCurriculumQuestionCandidate({...valid,citation:undefined});
 assert.ok(missingPrimary.includes("missing-source"));
});

test("independent inspection rejects unknown kinds, review states, and malformed issue arrays",()=>{
 const base={
  id:"bad-inspection",sourceBlockId:"v",kind:"invented",prompt:"سؤال",answerKey:"إجابة",
  evidenceExcerpt:"إجابة",citation,citations:[citation],reviewState:"approved",issues:null,generationRule:"rule"
 };
 const issues=engine.inspectCurriculumQuestionCandidate(base);
 assert.ok(issues.includes("missing-answer-evidence"));
});


test("normalizes Arabic diacritics when detecting duplicate question prompts",()=>{
 const items=engine.generateCurriculumQuestionCandidates([
  {id:"vocab/one",type:"vocabulary",term:"مُعَلِّم",meaning:"مدرس",citations:[citation]},
  {id:"vocab?one",type:"vocabulary",term:"معلم",meaning:"مدرس",citations:[citation]}
 ]);
 assert.equal(items.length,2);
 assert.notEqual(items[0].id,items[1].id);
 assert.ok(items[1].issues.includes("duplicate-question"));
 assert.equal(items[1].reviewState,"blocked");
});

test("normalizes table headers before deciding whether a lookup is ambiguous",()=>{
 const items=engine.generateCurriculumQuestionCandidates([{
  id:"table-normalized-headers",type:"table",columns:["العنصر","القِيمة","القيمة"],
  rows:[["الماء","سائل","سائل"]],citations:[citation]
 }]);
 assert.equal(items.length,2);
 assert.ok(items.every(item=>item.issues.includes("ambiguous-table")));
 assert.ok(items.every(item=>item.reviewState==="blocked"));
});


test("uses ASCII digits in generated learner text while preserving exact textbook evidence", () => {
  const [item] = engine.generateCurriculumQuestionCandidates([{
    id: "vocab-numeral-policy",
    type: "vocabulary",
    term: "الدرس ٢",
    meaning: "العدد ٣",
    citations: [citation],
  }]);
  assert.match(item.prompt, /الدرس 2/);
  assert.equal(item.answerKey, "العدد 3");
  assert.match(item.evidenceExcerpt, /الدرس ٢/);
  assert.match(item.evidenceExcerpt, /العدد ٣/);
  assert.equal(item.reviewState, "review-required");
});
