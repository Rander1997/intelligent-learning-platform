import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const engine = await loadTypeScriptModule(new URL("../src/lib/curriculum-question-engine.ts", import.meta.url));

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
    id: "worked-1", type: "worked-example", prompt: "\u0662س = \u0661\u0660، أوجد س",
    steps: ["س = \u0661\u0660 ÷ \u0662"], answer: "س = \u0665", citations: [citation],
  }]);
  assert.equal(worked.answerKey, "س = 5");
  assert.match(worked.evidenceExcerpt, /\u0661\u0660 ÷ \u0662/);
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
    rows: [["العنصر نفسه", "\u0661"], ["العنصر نفسه", "\u0662"]], citations: [citation],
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


test("normalizes generated question fields to ASCII while preserving source evidence verbatim", () => {
  const [item] = engine.generateCurriculumQuestionCandidates([{
    id: "arabic-numerals",
    type: "worked-example",
    prompt: "إذا كان \u0662س = \u0661\u0660، أوجد س",
    steps: ["س = \u0661\u0660 ÷ \u0662"],
    answer: "س = \u0665",
    citations: [citation],
  }]);
  assert.equal(item.prompt, "إذا كان 2س = 10، أوجد س");
  assert.equal(item.answerKey, "س = 5");
  assert.equal(item.evidenceExcerpt, "إذا كان \u0662س = \u0661\u0660، أوجد س\nس = \u0661\u0660 ÷ \u0662\nس = \u0665");
});

test("blocks OCR confidence outside the normalized zero-to-one range", () => {
  for (const confidence of [-0.1, 1.01, Number.NaN]) {
    const [item] = engine.generateCurriculumQuestionCandidates([{
      id: "invalid-ocr-" + String(confidence),
      type: "vocabulary",
      term: "always",
      meaning: "دائماً",
      citations: [{ ...citation, extractionMethod: "ocr", ocrConfidence: confidence }],
    }]);
    assert.equal(item.reviewState, "blocked");
    assert.ok(item.issues.includes("low-ocr-confidence"));
  }
});


test("fails safely on malformed top-level blocks and options", () => {
  assert.deepEqual(engine.generateCurriculumQuestionCandidates(null), []);
  assert.deepEqual(engine.generateCurriculumQuestionCandidates([null, {}], null), []);
  const [item] = engine.generateCurriculumQuestionCandidates([{
    id: "safe-defaults",
    type: "vocabulary",
    term: "book",
    meaning: "كتاب",
    citations: [citation],
  }], { maximumCandidates: Number.NaN, maximumTextLength: Number.NaN, minimumOcrConfidence: Number.NaN });
  assert.equal(item.reviewState, "review-required");
});


test("does not throw on malformed nested formula and timeline entries", () => {
  const items = engine.generateCurriculumQuestionCandidates([
    { id: "formula-malformed", type: "formula", expression: "F = ma",
      variables: [null, "bad"], conditions: "not-an-array", citations: [citation] },
    { id: "timeline-malformed", type: "timeline", events: [null, "bad", { title: "حدث صالح" }],
      citations: [citation] },
  ]);
  assert.equal(items.length, 1);
  assert.equal(items[0].generationRule, "formula-recall");
});

test("caps oversized block and citation collections without throwing", () => {
  const block = { id: "vocab-limit", type: "vocabulary", term: "term", meaning: "meaning",
    citations: new Array(101).fill(citation) };
  const items = engine.generateCurriculumQuestionCandidates(new Array(2001).fill(block), { maximumCandidates: 500 });
  assert.ok(items.length <= 500);
  assert.ok(items.length > 0);
});
