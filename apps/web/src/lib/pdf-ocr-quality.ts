export type OcrConfidenceBand = "high" | "review" | "low";

export type PdfOcrQuality = {
  confidence: number | null;
  band: OcrConfidenceBand;
  wordCount: number;
  warnings: string[];
};

/** Tesseract reports confidence on a 0..100 scale; the app stores 0..1 only. */
export function normalizeOcrConfidence(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) return null;
  return Math.round((value / 100) * 1000) / 1000;
}

export function assessPdfOcr(text: string, rawConfidence: unknown): PdfOcrQuality {
  const confidence = normalizeOcrConfidence(rawConfidence);
  const words = text.trim().match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}_-]*/gu) ?? [];
  const warnings: string[] = [];

  if (!text.trim()) warnings.push("لم يتعرف محرك OCR على نص في هذه الصفحة.");
  if (confidence === null) warnings.push("درجة ثقة OCR غير متاحة؛ لا يمكن اعتبار النص موثوقاً.");
  else if (confidence < 0.65) warnings.push("ثقة التعرف منخفضة؛ راجع صورة الصفحة وصحح النص قبل الدراسة.");
  else if (confidence < 0.85) warnings.push("ثقة التعرف متوسطة؛ راجع الأسماء والأرقام والرموز والمعادلات.");
  if (words.length < 8 && text.trim()) warnings.push("النص قصير جداً؛ قد تكون الصفحة رسماً أو جدولاً أو أن التعرف غير مكتمل.");

  const band: OcrConfidenceBand = !text.trim() || confidence === null || confidence < 0.65
    ? "low"
    : confidence < 0.85 || words.length < 8
      ? "review"
      : "high";

  return { confidence, band, wordCount: words.length, warnings };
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

/** A short selectable text layer may still be mostly scanned imagery. */
export function shouldAttemptOcr(text: string): boolean {
  const normalized = typeof text === "string" ? text.trim() : "";
  const words = normalized.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu) ?? [];
  return normalized.length < 90 || words.length < 10;
}

/** Never replace better native PDF text with a weaker OCR guess. */
export function preferRecognizedText(nativeText: string, recognizedText: string): boolean {
  const native = typeof nativeText === "string" ? nativeText.trim() : "";
  const recognized = typeof recognizedText === "string" ? recognizedText.trim() : "";
  if (!recognized) return false;
  if (!native) return true;
  const countWords = (value: string) => value.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu)?.length ?? 0;
  const nativeWords = countWords(native);
  const recognizedWords = countWords(recognized);
  return recognized.length >= Math.max(40, native.length * 1.25) &&
    recognizedWords >= Math.max(6, nativeWords + 3);
}
