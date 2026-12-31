import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const pdfText = await loadTypeScriptModule(new URL("../src/lib/curriculum-pdf-text.ts", import.meta.url));

test("normalizes text items and punctuation from PDF.js rows", () => {
  assert.equal(pdfText.normalizePdfTextLine(["  Unit 1 ", " :", " Matter  "]), "Unit 1: Matter");
  assert.equal(pdfText.normalizePdfTextLine(["هذا ", " نص ", " ، ", "مع فواصل"]), "هذا نص، مع فواصل");
});

test("counts words across Arabic and English text using real whitespace boundaries", () => {
  assert.equal(pdfText.countPdfLineWords("The first lesson عنوان الدرس"), 5);
  assert.equal(pdfText.countPdfLineWords("   "), 0);
});

test("recognizes explicit official lesson and unit headings in both languages", () => {
  assert.equal(pdfText.isExplicitCurriculumHeading("Lesson 2: My family"), true);
  assert.equal(pdfText.isExplicitCurriculumHeading("الوحدة الأولى: الكائنات الحية"), true);
  assert.equal(pdfText.isExplicitCurriculumHeading("This is an ordinary sentence."), false);
});

test("layout fallback never overrides explicit headings or ordinary body sentences", () => {
  assert.equal(pdfText.createLayoutBasedLessonHint("Lesson 2: My family", 2, 0.2, 18, 12), null);
  assert.equal(pdfText.createLayoutBasedLessonHint("This is an ordinary sentence.", 2, 0.2, 18, 12), null);
  assert.deepEqual(pdfText.createLayoutBasedLessonHint("My family", 1, 0.2, 18, 12), {
    lineNumber: 1, kind: "lesson", title: "My family", confidence: 0.68,
  });
  assert.equal(pdfText.createLayoutBasedLessonHint("My family", 1, 0.7, 18, 12), null);
});
