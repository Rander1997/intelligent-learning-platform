import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const api = await loadTypeScriptModule(new URL("../src/lib/pdf-ocr-quality.ts", import.meta.url));

test("normalizes Tesseract confidence from 0..100 to 0..1", () => {
  assert.equal(api.normalizeOcrConfidence(85), 0.85);
  assert.equal(api.normalizeOcrConfidence(100), 1);
  assert.equal(api.normalizeOcrConfidence(0), 0);
  assert.equal(api.normalizeOcrConfidence(-1), null);
  assert.equal(api.normalizeOcrConfidence(101), null);
  assert.equal(api.normalizeOcrConfidence(Number.NaN), null);
  assert.equal(api.normalizeOcrConfidence(undefined), null);
});

test("marks high-confidence text as provisional, not guaranteed", () => {
  const text = "هذه صفحة تعليمية تحتوي على كلمات متعددة ومعلومات واضحة يمكن مراجعتها قبل الاعتماد عليها.";
  const result = api.assessPdfOcr(text, 94);
  assert.equal(result.confidence, 0.94);
  assert.equal(result.band, "high");
  assert.equal(result.warnings.length, 0);
});

test("requires manual review for medium confidence or short extracts", () => {
  const text = "هذه صفحة تحتوي على عدد كاف من الكلمات لاختبار التعرف الضوئي بشكل أولي.";
  assert.equal(api.assessPdfOcr(text, 72).band, "review");
  assert.equal(api.assessPdfOcr("كلمات قليلة", 96).band, "review");
});

test("never treats empty text or missing confidence as reliable", () => {
  const empty = api.assessPdfOcr("", 99);
  assert.equal(empty.band, "low");
  assert.ok(empty.warnings.length > 0);
  const unknown = api.assessPdfOcr("نص مستخرج لكن درجة الثقة غير متاحة في نتيجة المحرك", undefined);
  assert.equal(unknown.confidence, null);
  assert.equal(unknown.band, "low");
});


test("normalizes OCR text while preserving Arabic, mixed direction and line breaks", () => {
  const input = "  السَّلَام\r\nEnglish 123\u0000\n";
  assert.equal(api.normalizeOcrText(input), "السَّلَام\nEnglish 123");
  assert.equal(api.normalizeOcrText(null), "");
  assert.equal(api.normalizeOcrText(42), "");
});


test("flags mathematical OCR as requiring symbol-level visual review even at high page confidence",()=>{
 const result=api.assessPdfOcr("F = ma and x^2 + 3x = 0",99);
 assert.equal(result.band,"high");
 assert.equal(result.formulaReviewRequired,true);
 assert.ok(result.formulaReviewReasons.some(reason=>reason.includes("دقة كل رمز")));
 assert.ok(result.warnings.some(warning=>warning.includes("مراجعة كل رمز")));
});

test("detects mathematical symbols in Arabic textbook OCR without trusting the page score",()=>{
 const result=api.assessPdfOcr("قانون السرعة: ع = ف ÷ ز",97);
 assert.equal(result.formulaReviewRequired,true);
 assert.ok(result.formulaReviewReasons.length>0);
});

test("does not flag ordinary prose as a formula review candidate",()=>{
 const result=api.assessPdfOcr("هذه فقرة تعليمية عادية تشرح موضوع الدرس وتعرض معلومات من الكتاب.",96);
 assert.equal(result.formulaReviewRequired,false);
 assert.deepEqual(result.formulaReviewReasons,[]);
});


test("detects slash fractions and algebraic operators as math-review candidates",()=>{
 assert.equal(api.assessPdfOcr("1/2 + a * b",98).formulaReviewRequired,true);
 assert.equal(api.assessPdfOcr("3 / 4",98).formulaReviewRequired,true);
});


test("keeps missing OCR confidence unknown during conservative aggregation", () => {
  assert.equal(api.minimumKnownOcrConfidence([0.99, null, 0.98]), null);
  assert.equal(api.minimumKnownOcrConfidence([0.99, undefined]), null);
  assert.equal(api.minimumKnownOcrConfidence([]), null);
  assert.equal(api.minimumKnownOcrConfidence([0.99, 0.42, 0.97]), 0.42);
});

test("detects short algebraic expressions even when they lack equals signs", () => {
  assert.equal(api.assessPdfOcr("a + b", 99).formulaReviewRequired, true);
  assert.equal(api.assessPdfOcr("x - 2", 99).formulaReviewRequired, true);
  assert.equal(api.assessPdfOcr("1 + 2", 99).formulaReviewRequired, true);
  assert.equal(api.assessPdfOcr("ع + ف", 99).formulaReviewRequired, true);
  assert.equal(api.assessPdfOcr("ordinary prose", 99).formulaReviewRequired, false);
});
