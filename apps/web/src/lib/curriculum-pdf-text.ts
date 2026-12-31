export type LayoutLessonHint = {
  lineNumber: number;
  kind: "lesson";
  title: string;
  confidence: number;
};

/** Join PDF.js text items in a visual row without retaining broken spacing. */
export function normalizePdfTextLine(parts: readonly string[]): string {
  return parts
    .filter(Boolean)
    .join(" ")
    .replace(/\s+([،؛:.!?؟])/gu, "$1")
    .replace(/\s+/gu, " ")
    .trim();
}

export function countPdfLineWords(value: string): number {
  return value.match(/\S+/gu)?.length ?? 0;
}

/** Explicit publisher headings are handled by the structural classifier, not font heuristics. */
export function isExplicitCurriculumHeading(value: string): boolean {
  const line = value.normalize("NFKC").trim();
  return /^(?:unit|lesson|chapter|part|topic|section)\b|^(?:الوحدة|الدرس|الفصل|الجزء|الموضوع|القسم)(?:\s|$)/iu.test(line);
}

/** A conservative fallback for headings that lack a printed Unit/Lesson prefix. */
export function createLayoutBasedLessonHint(
  value: string,
  lineNumber: number,
  topRatio: number,
  fontSize: number,
  medianFontSize: number,
): LayoutLessonHint | null {
  const line = value.trim();
  const words = countPdfLineWords(line);
  const shortTitle = line.length >= 3 && line.length <= 100 && words > 0 && words <= 14 &&
    !/[.!?؟؛。]$/u.test(line);
  const positionedAsHeading = topRatio >= 0 && topRatio <= 0.4 &&
    Number.isFinite(fontSize) && Number.isFinite(medianFontSize) && medianFontSize > 0 &&
    fontSize >= medianFontSize * 1.12;
  if (!line || lineNumber < 1 || isExplicitCurriculumHeading(line) || !shortTitle || !positionedAsHeading) return null;
  return { lineNumber, kind: "lesson", title: line, confidence: 0.68 };
}
