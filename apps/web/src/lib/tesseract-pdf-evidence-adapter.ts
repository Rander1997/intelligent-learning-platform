import {
  normalizePdfOcrProviderPageEvidence,
  type PdfOcrProviderPageEvidence,
} from "./pdf-ocr-provider-evidence";

export type TesseractPdfPageRegionInput = {
  id: string;
  text: string;
  bbox: { x: number; y: number; width: number; height: number } | null;
  confidence: number | null;
};

export type TesseractPdfPageInput = {
  pageNumber: number;
  sourcePageRef: string;
  extractionMethod: "native" | "ocr" | "manual" | "empty";
  text: string;
  pageConfidence?: number | null;
  regions?: TesseractPdfPageRegionInput[];
};

function validConfidence(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1
    ? value : null;
}

/**
 * Converts local PDF.js/Tesseract extraction into the provider-neutral review
 * contract. Missing line confidence/layout evidence remains unknown; page
 * confidence is never copied into line records.
 */
export function createTesseractPdfPageEvidence(
  input: TesseractPdfPageInput,
): PdfOcrProviderPageEvidence {
  if (!Number.isSafeInteger(input.pageNumber) || input.pageNumber < 1 ||
      typeof input.sourcePageRef !== "string" || !input.sourcePageRef.trim() ||
      input.sourcePageRef.length > 512 || typeof input.text !== "string" ||
      !["native", "ocr", "manual", "empty"].includes(input.extractionMethod)) {
    throw new TypeError("Invalid local PDF extraction page metadata.");
  }

  const suppliedRegions = Array.isArray(input.regions) ? input.regions : [];
  const invalidPageConfidence = input.pageConfidence != null && validConfidence(input.pageConfidence) === null;
  const invalidLineConfidence = suppliedRegions.some((region) =>
    region.confidence != null && validConfidence(region.confidence) === null);
  const textLines = input.text.split(/\r?\n|\\r\\n|\\n/).map((text) => text.trim()).filter(Boolean);
  const regions = suppliedRegions.length
    ? suppliedRegions.map((region) => ({
        id: region.id,
        kind: "text",
        text: region.text,
        bbox: region.bbox,
        confidence: {
          text: validConfidence(region.confidence),
          layout: null,
          combined: null,
        },
        parseStatus: "parsed",
      }))
    : (textLines.length ? textLines : [""]).map((text, index) => ({
        id: `page-${input.pageNumber}-text-${index + 1}`,
        kind: "text",
        text,
        bbox: null,
        confidence: { text: null, layout: null, combined: null },
        parseStatus: input.extractionMethod === "empty" ? "unknown" : "parsed",
      }));

  return normalizePdfOcrProviderPageEvidence({
    schemaVersion: "rander-pdf-ocr-provider-evidence/1.0",
    provider: input.extractionMethod === "ocr" ? "tesseract.js-local" :
      input.extractionMethod === "native" ? "pdfjs-native-text" : `rander-${input.extractionMethod}-text`,
    pageNumber: input.pageNumber,
    sourcePageRef: input.sourcePageRef,
    pageConfidence: {
      text: validConfidence(input.pageConfidence),
      layout: null,
      combined: null,
    },
    status: "review-required",
    regions,
    relationships: [],
    rejectedRegionCount: 0,
    rejectedRelationshipCount: 0,
    warnings: [
      ...(invalidPageConfidence ? ["Page-level Tesseract confidence was invalid and remains unknown."] : []),
      ...(invalidLineConfidence ? ["One or more Tesseract line confidence values were invalid and remain unknown."] : []),
      ...(suppliedRegions.some((region) => region.bbox == null)
        ? ["بعض أسطر OCR لا تحتوي على حدود هندسية صالحة؛ راجع النص مقابل صورة الصفحة."]
        : []),
      "يجب مطابقة ملف PDF الأصلي والطبعة يدويًا قبل اعتماد مناطق OCR.",
    ],
  });
}
