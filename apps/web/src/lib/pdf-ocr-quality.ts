export type OcrConfidenceBand = "high" | "review" | "low";

export type PdfOcrQuality = {
  confidence: number | null;
  band: OcrConfidenceBand;
  wordCount: number;
  warnings: string[];
  /** Mathematical notation needs symbol-level verification even when prose OCR confidence is high. */
  formulaReviewRequired: boolean;
  formulaReviewReasons: string[];
};

/** Tesseract reports confidence on a 0..100 scale; the app stores 0..1 only. */
export function normalizeOcrConfidence(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) return null;
  return Math.round((value / 100) * 1000) / 1000;
}

/** Conservative aggregation: unknown evidence stays unknown; never average it away. */
export function minimumKnownOcrConfidence(values: readonly unknown[]): number | null {
  if (!values.length || !values.every((value) =>
    typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1)) return null;
  return Math.min(...values as number[]);
}

export function assessPdfOcr(text: string, rawConfidence: unknown): PdfOcrQuality {
  const confidence = normalizeOcrConfidence(rawConfidence);
  const words = text.trim().match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}_-]*/gu) ?? [];
  const warnings: string[] = [];
  const formulaReviewReasons: string[] = [];
  const formulaLike = /(?:[=<>≤≥≠±×÷√∑∫∞^_]|(?:\b[A-Za-z]\s*[=+*\/-]\s*[A-Za-z0-9])|(?:\d\s*\/\s*\d))/u.test(text);

  if (!text.trim()) warnings.push("لم يتعرف محرك OCR على نص في هذه الصفحة.");
  if (confidence === null) warnings.push("درجة ثقة OCR غير متاحة؛ لا يمكن اعتبار النص موثوقاً.");
  else if (confidence < 0.65) warnings.push("ثقة التعرف منخفضة؛ راجع صورة الصفحة وصحح النص قبل الدراسة.");
  else if (confidence < 0.85) warnings.push("ثقة التعرف متوسطة؛ راجع الأسماء والأرقام والرموز والمعادلات.");
  if (words.length < 8 && text.trim()) warnings.push("النص قصير جداً؛ قد تكون الصفحة رسماً أو جدولاً أو أن التعرف غير مكتمل.");
  if (formulaLike) {
    formulaReviewReasons.push("درجة ثقة OCR العامة لا تقيس دقة كل رمز أو موضعه داخل المعادلة.");
    if (confidence === null || confidence < 0.95) {
      formulaReviewReasons.push("تحتاج الرموز والأرقام والأسس والكسور إلى مطابقة مباشرة مع صورة الصفحة.");
    }
    warnings.push("اكتُشفت مؤشرات على صيغة رياضية؛ يجب مراجعة كل رمز وعلاقة رياضية بصرياً قبل اعتمادها.");
  }

  const band: OcrConfidenceBand = !text.trim() || confidence === null || confidence < 0.65
    ? "low"
    : confidence < 0.85 || words.length < 8
      ? "review"
      : "high";

  return { confidence, band, wordCount: words.length, warnings, formulaReviewRequired: formulaLike, formulaReviewReasons };
}


/** Normalize OCR text without flattening line breaks or removing Unicode direction marks. */
export function normalizeOcrText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .normalize("NFC")
    .trim();
}
