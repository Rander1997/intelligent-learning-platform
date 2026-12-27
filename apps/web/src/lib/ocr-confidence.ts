/**
 * Tesseract.js reports confidence on a 0–100 scale.
 * Lesson source metadata stores normalized confidence on a 0–1 scale.
 */
export function normalizeOcrConfidence(value: number): number {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new Error("قيمة ثقة OCR يجب أن تكون بين 0 و100.");
  }
  return Math.round((value / 100) * 10000) / 10000;
}

/** Convert normalized source confidence into a human-readable percentage. */
export function formatOcrConfidence(value: number): string {
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error("قيمة ثقة OCR المخزنة يجب أن تكون بين 0 و1.");
  }
  return Math.round(value * 100) + "%";
}
