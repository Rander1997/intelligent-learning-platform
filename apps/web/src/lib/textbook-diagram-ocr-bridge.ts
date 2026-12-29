import { analyzePdfOcrPageStructure, type PdfOcrLine } from "./pdf-ocr-structure";
import type { PdfOcrWordBox } from "./pdf-ocr-layout";
import type { DiagramEvidence, DiagramSourcePage } from "./textbook-diagram-teaching-engine";

export type DiagramOcrPreparationInput = {
  sourceId: string;
  pageNumber: number;
  pageWidth: number;
  pageHeight: number;
  words: readonly PdfOcrWordBox[];
};
export type DiagramOcrLineEvidence = {
  index: number;
  text: string;
  region: { x: number; y: number; width: number; height: number };
  direction: "rtl" | "ltr";
  confidence: number | null;
  reviewSuggested: boolean;
};
export type PreparedDiagramOcrPage = {
  page: DiagramSourcePage;
  lines: DiagramOcrLineEvidence[];
  confidence: number | null;
  warnings: string[];
};

/**
 * Bridge the existing PDF OCR geometry into diagram analysis. OCR regions are
 * candidate label/evidence anchors only; they do not claim to identify shapes.
 */
export function prepareDiagramOcrPage(input: DiagramOcrPreparationInput): PreparedDiagramOcrPage {
  if (!input || typeof input.sourceId !== "string" || !input.sourceId.trim() ||
      !Number.isSafeInteger(input.pageNumber) || input.pageNumber < 1 ||
      !Number.isFinite(input.pageWidth) || input.pageWidth <= 0 ||
      !Number.isFinite(input.pageHeight) || input.pageHeight <= 0 ||
      !Array.isArray(input.words) || input.words.length > 20000) {
    throw new Error("بيانات صفحة OCR غير صالحة لتهيئة تحليل الرسم.");
  }
  const structure = analyzePdfOcrPageStructure(input.words);
  const lines: DiagramOcrLineEvidence[] = structure.lines.map((line: PdfOcrLine, index: number) => {
    const confidenceValues = line.wordIndexes
      .map((wordIndex) => input.words[wordIndex]?.confidence);
    // Missing or malformed confidence on even one word makes this line
    // unknown; averaging only the known words would overstate OCR reliability.
    const allWordConfidencesKnown = confidenceValues.length > 0 &&
      confidenceValues.every((value) => typeof value === "number" &&
        Number.isFinite(value) && value >= 0 && value <= 1);
    const confidence = allWordConfidencesKnown
      ? (confidenceValues as number[]).reduce((sum, value) => sum + value, 0) / confidenceValues.length
      : null;
    return {
      index, text: line.text,
      region: { x: line.x, y: line.y, width: line.width, height: line.height },
      direction: line.direction, confidence, reviewSuggested: confidence === null || confidence < 0.85,
    };
  });
  const confidence = lines.length > 0 && lines.every((line) => line.confidence !== null)
    ? Math.min(...lines.map((line) => line.confidence as number))
    : null;
  const warnings: string[] = [];
  if (!lines.length) warnings.push("لم يُستخرج أي سطر OCR؛ يجب تحليل صورة الصفحة بصرياً أو مراجعة جودة المسح.");
  if (confidence === null) warnings.push("ثقة OCR غير متاحة؛ لا تعتمد التسميات النصية دون مراجعة الصورة.");
  else if (confidence < 0.65) warnings.push("ثقة OCR منخفضة؛ أوقف استخراج التسميات الآلي واطلب مراجعة الصورة.");
  else if (confidence < 0.85) warnings.push("ثقة OCR متوسطة؛ راجع أسماء الأجزاء والرموز قبل اعتمادها.");
  if (structure.mixedDirection) warnings.push("تحتوي الصفحة على نص عربي وإنجليزي مختلط الاتجاه؛ راجع مواضع التسميات.");
  return {
    page: {
      sourceId: input.sourceId, pageNumber: input.pageNumber,
      width: input.pageWidth, height: input.pageHeight,
      text: lines.map((line) => line.text).join("\n"),
    },
    lines, confidence, warnings,
  };
}

/** Create page-local evidence only when the quoted label exists in the OCR line. */
export function createDiagramEvidenceFromOcrLine(
  page: DiagramSourcePage,
  line: DiagramOcrLineEvidence,
  quote: string,
): DiagramEvidence | null {
  if (!page || !line || typeof quote !== "string" || !quote.trim() ||
      !line.text.includes(quote) || !Number.isSafeInteger(page.pageNumber) ||
      !Number.isFinite(line.region.x) || !Number.isFinite(line.region.y) ||
      !Number.isFinite(line.region.width) || !Number.isFinite(line.region.height) ||
      line.region.x < 0 || line.region.y < 0 || line.region.width <= 0 || line.region.height <= 0 ||
      line.region.x + line.region.width > 1.001 || line.region.y + line.region.height > 1.001) return null;
  return {
    sourceId: page.sourceId, pageNumber: page.pageNumber, modality: "text", quote,
    region: { ...line.region },
  };
}
