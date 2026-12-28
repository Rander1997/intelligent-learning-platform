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
