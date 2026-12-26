import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const api = await loadTypeScriptModule(new URL("../src/lib/pdf-page-study-analysis.ts", import.meta.url));

test("normalizes mixed Arabic and English PDF text without losing reading order", () => {
  assert.equal(api.normalizePdfPageText("  هذا\u00a0درس  \n\n\nEnglish text\u00ad "), "هذا درس\n\nEnglish text");
});

test("flags image-only or empty pages instead of pretending OCR succeeded", () => {
  const result = api.analyzePdfPageText(3, "   ");
  assert.equal(result.quality, "scanned-or-empty");
  assert.equal(result.keyPoints.length, 0);
  assert.match(result.warnings.join(" "), /صورة ممسوحة/);
});

test("creates extractive key points with exact page and source offsets", () => {
  const source = [
    "تُعد عملية البناء الضوئي من العمليات الحيوية المهمة للنباتات.",
    "تحدث هذه العملية غالباً في الأوراق الخضراء بوجود ضوء الشمس.",
    "يمتص الكلوروفيل الطاقة الضوئية ويساعد على تحويل الماء وثاني أكسيد الكربون إلى مواد غذائية.",
    "ينتج عن العملية الأكسجين الذي يطلق إلى البيئة المحيطة.",
  ].join("\n");
  const result = api.analyzePdfPageText(2, source);
  assert.equal(result.quality, "usable");
  assert.ok(result.keyPoints.length > 0);
  for (const point of result.keyPoints) {
    assert.equal(point.pageNumber, 2);
    assert.equal(source.slice(point.startOffset, point.endOffset), point.text);
  }
  assert.ok(result.reviewPrompts.every((prompt) => prompt.pageNumber === 2));
});

test("reports suspicious extraction characters and limits page text size", () => {
  const result = api.analyzePdfPageText(1, "هذه صفحة تحتوي على نص تعليمي طويل بما يكفي لاختبار الجودة مع رموز تالفة \uFFFD في منتصف النص.");
  assert.ok(result.warnings.some((warning) => warning.includes("رموز غير مقروءة")));
  assert.throws(() => api.analyzePdfPageText(0, "text"), /موجب/);
  assert.throws(() => api.analyzePdfPageText(1, "x".repeat(2_000_001)), /حد المعالجة/);
});
