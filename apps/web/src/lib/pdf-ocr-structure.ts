import type { PdfOcrWordBox } from "./pdf-ocr-layout";

export type PdfOcrLine = {
  wordIndexes: number[];
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  direction: "rtl" | "ltr";
};

export type PdfOcrRegion = {
  kind: "heading" | "paragraph" | "short-line";
  lineIndexes: number[];
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  direction: "rtl" | "ltr";
  reviewSuggested: boolean;
};

export type PdfOcrPageStructure = {
  lines: PdfOcrLine[];
  regions: PdfOcrRegion[];
  medianLineHeight: number;
  mixedDirection: boolean;
};

/**
 * Conservative, geometry-only segmentation. It never changes OCR text or source
 * coordinates. The output is a navigation aid, not a claim of semantic truth.
 */
export function analyzePdfOcrPageStructure(words: readonly PdfOcrWordBox[]): PdfOcrPageStructure {
  if (!Array.isArray(words) || words.length === 0) {
    return { lines: [], regions: [], medianLineHeight: 0, mixedDirection: false };
  }

  const valid = words.map((word, index) => ({ word, index }))
    .filter(({ word }) => word && typeof word.text === "string" && word.text.trim() &&
      [word.x, word.y, word.width, word.height].every(Number.isFinite) &&
      word.x >= 0 && word.y >= 0 && word.width > 0 && word.height > 0 &&
      word.x + word.width <= 1.001 && word.y + word.height <= 1.001);
  if (!valid.length) return { lines: [], regions: [], medianLineHeight: 0, mixedDirection: false };

  const heights = valid.map(({ word }) => word.height).sort((a, b) => a - b);
  const medianLineHeight = heights[Math.floor(heights.length / 2)] ?? 0;
  const tolerance = Math.max(0.0035, medianLineHeight * 0.62);
  const clusters: Array<{ centerY: number; entries: typeof valid }> = [];

  for (const entry of [...valid].sort((a, b) =>
    (a.word.y + a.word.height / 2) - (b.word.y + b.word.height / 2))) {
    const centerY = entry.word.y + entry.word.height / 2;
    let best: (typeof clusters)[number] | undefined;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const cluster of clusters) {
      const distance = Math.abs(cluster.centerY - centerY);
      if (distance <= tolerance && distance < bestDistance) {
        best = cluster;
        bestDistance = distance;
      }
    }
    if (!best) clusters.push({ centerY, entries: [entry] });
    else {
      best.entries.push(entry);
      best.centerY = best.entries.reduce((sum, item) =>
        sum + item.word.y + item.word.height / 2, 0) / best.entries.length;
    }
  }

  const lines: PdfOcrLine[] = clusters.map((cluster) => {
    const rtlCount = cluster.entries.filter(({ word }) => word.direction === "rtl").length;
    const direction = rtlCount > cluster.entries.length / 2 ? "rtl" : "ltr";
    const ordered = [...cluster.entries].sort((a, b) =>
      direction === "rtl" ? b.word.x - a.word.x : a.word.x - b.word.x);
    const left = Math.min(...ordered.map(({ word }) => word.x));
    const top = Math.min(...ordered.map(({ word }) => word.y));
    const right = Math.max(...ordered.map(({ word }) => word.x + word.width));
    const bottom = Math.max(...ordered.map(({ word }) => word.y + word.height));
    return {
      wordIndexes: ordered.map(({ index }) => index),
      text: ordered.map(({ word }) => word.text).join(" "),
      x: left, y: top, width: right - left, height: bottom - top, direction,
    };
  }).sort((a, b) => a.y - b.y);

  const typicalHeight = medianLineHeight || lines.reduce((sum, line) => sum + line.height, 0) / lines.length;
  const regions: PdfOcrRegion[] = [];
  let current: number[] = [];
  const flush = () => {
    if (!current.length) return;
    const selected = current.map((index) => lines[index]);
    const left = Math.min(...selected.map((line) => line.x));
    const top = Math.min(...selected.map((line) => line.y));
    const right = Math.max(...selected.map((line) => line.x + line.width));
    const bottom = Math.max(...selected.map((line) => line.y + line.height));
    const text = selected.map((line) => line.text).join("\n");
    const wordCount = selected.reduce((sum, line) => sum + line.wordIndexes.length, 0);
    const averageHeight = selected.reduce((sum, line) => sum + line.height, 0) / selected.length;
    const isHeading = selected.length <= 2 && wordCount <= 18 && averageHeight >= typicalHeight * 1.28;
    regions.push({
      kind: isHeading ? "heading" : selected.length === 1 && wordCount <= 3 ? "short-line" : "paragraph",
      lineIndexes: [...current], text, x: left, y: top, width: right - left,
      height: bottom - top, direction: selected[0].direction,
      reviewSuggested: selected.some((line) => line.wordIndexes.length > 0 &&
        line.wordIndexes.some((wordIndex) => {
          const confidence = words[wordIndex]?.confidence;
          return confidence === null || confidence === undefined || confidence < 0.72;
        })),
    });
    current = [];
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const previous = current.length ? lines[current[current.length - 1]] : null;
    const gap = previous ? line.y - (previous.y + previous.height) : 0;
    const directionChanged = previous && previous.direction !== line.direction;
    const likelyNewHeading = line.height >= typicalHeight * 1.28 &&
      line.wordIndexes.length <= 18;
    if (previous && (gap > typicalHeight * 1.85 || directionChanged || likelyNewHeading)) flush();
    current.push(index);
  }
  flush();

  return {
    lines,
    regions,
    medianLineHeight: typicalHeight,
    mixedDirection: new Set(lines.map((line) => line.direction)).size > 1,
  };
}
