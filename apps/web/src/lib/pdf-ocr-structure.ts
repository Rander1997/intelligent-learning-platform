import type { PdfOcrWordBox } from "./pdf-ocr-layout";

const MAX_STRUCTURE_WORDS = 20000;

export type PdfOcrLine = {
  wordIndexes: number[];
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  direction: "rtl" | "ltr";
  /** Logical reading-order column; 0 is read first. */
  columnIndex: number;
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
  /** Logical reading-order column; 0 is read first. */
  columnIndex: number;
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
  if (words.length > MAX_STRUCTURE_WORDS) {
    throw new RangeError("OCR page structure exceeds the supported word limit.");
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

  const lines: PdfOcrLine[] = [];
  const gutterSamples: Array<{ x: number; y: number }> = [];
  // Keep each baseline intact initially. A wide gap can be a normal word gap;
  // it becomes a column boundary only after the same gutter recurs on multiple
  // independent baselines.
  const columnGapThreshold = Math.max(0.035, medianLineHeight * 2.5);
  for (const cluster of clusters) {
    const rtlCount = cluster.entries.filter(({ word }) => word.direction === "rtl").length;
    const direction = rtlCount > cluster.entries.length / 2 ? "rtl" : "ltr";
    const visualOrder = [...cluster.entries].sort((a, b) => a.word.x - b.word.x);
    let segmentRight = 0;
    for (let index = 0; index < visualOrder.length; index += 1) {
      const entry = visualOrder[index];
      if (index > 0) {
        const gap = entry.word.x - segmentRight;
        if (gap > columnGapThreshold) {
          gutterSamples.push({
            x: (segmentRight + entry.word.x) / 2,
            y: entry.word.y + entry.word.height / 2,
          });
        }
      }
      segmentRight = Math.max(segmentRight, entry.word.x + entry.word.width);
    }
    const ordered = [...cluster.entries].sort((a, b) =>
      direction === "rtl" ? b.word.x - a.word.x : a.word.x - b.word.x);
    const left = Math.min(...ordered.map(({ word }) => word.x));
    const top = Math.min(...ordered.map(({ word }) => word.y));
    const right = Math.max(...ordered.map(({ word }) => word.x + word.width));
    const bottom = Math.max(...ordered.map(({ word }) => word.y + word.height));
    lines.push({
      wordIndexes: ordered.map(({ index }) => index),
      text: ordered.map(({ word }) => word.text).join(" "),
      x: left, y: top, width: right - left, height: bottom - top,
      direction, columnIndex: 0,
    });
  }
  // A single wide gap is not enough to declare columns: it may be a title,
  // indentation or a large word space. Require the same gutter on at least
  // two distinct baselines before assigning column lanes.
  const gutterTolerance = Math.max(0.018, medianLineHeight * 1.8);
  const gutterClusters: Array<{ x: number; xs: number[]; baselines: number[] }> = [];
  for (const sample of gutterSamples.sort((a, b) => a.x - b.x)) {
    let cluster = gutterClusters.find((candidate) => Math.abs(candidate.x - sample.x) <= gutterTolerance);
    if (!cluster) {
      cluster = { x: sample.x, xs: [], baselines: [] };
      gutterClusters.push(cluster);
    }
    if (!cluster.baselines.some((baseline) => Math.abs(baseline - sample.y) <= tolerance)) {
      cluster.baselines.push(sample.y);
    }
    cluster.xs.push(sample.x);
    cluster.x = cluster.xs.reduce((sum, value) => sum + value, 0) / cluster.xs.length;
  }
  const gutters = gutterClusters
    .filter((cluster) => cluster.baselines.length >= 2)
    .map((cluster) => cluster.x)
    .sort((a, b) => a - b);
  const rtlPage = valid.filter(({ word }) => word.direction === "rtl").length >
    valid.filter(({ word }) => word.direction === "ltr").length;

  if (gutters.length) {
    const splitLines: PdfOcrLine[] = [];
    for (const line of lines) {
      const visual: Array<{ word: PdfOcrWordBox; index: number }> = line.wordIndexes
        .map((index): { word: PdfOcrWordBox; index: number } => ({ word: words[index], index }))
        .sort((a, b) => a.word.x - b.word.x);
      const segments: Array<Array<{ word: PdfOcrWordBox; index: number }>> = [];
      let segment: Array<{ word: PdfOcrWordBox; index: number }> = [];
      let rightEdge = 0;
      for (const entry of visual) {
        const hasRecurringGutter = segment.length > 0 && gutters.some((gutter) =>
          gutter >= rightEdge - gutterTolerance && gutter <= entry.word.x + gutterTolerance);
        if (hasRecurringGutter) {
          segments.push(segment);
          segment = [];
        }
        segment.push(entry);
        rightEdge = Math.max(rightEdge, entry.word.x + entry.word.width);
      }
      if (segment.length) segments.push(segment);
      for (const entries of segments) {
        const ordered = [...entries].sort((a, b) =>
          line.direction === "rtl" ? b.word.x - a.word.x : a.word.x - b.word.x);
        const left = Math.min(...ordered.map(({ word }) => word.x));
        const top = Math.min(...ordered.map(({ word }) => word.y));
        const right = Math.max(...ordered.map(({ word }) => word.x + word.width));
        const bottom = Math.max(...ordered.map(({ word }) => word.y + word.height));
        splitLines.push({
          wordIndexes: ordered.map(({ index }) => index),
          text: ordered.map(({ word }) => word.text).join(" "),
          x: left, y: top, width: right - left, height: bottom - top,
          direction: line.direction, columnIndex: 0,
        });
      }
    }
    lines.splice(0, lines.length, ...splitLines);
  }

  for (const line of lines) {
    const center = line.x + line.width / 2;
    const visualColumn = gutters.filter((gutter) => center > gutter).length;
    line.columnIndex = rtlPage ? gutters.length - visualColumn : visualColumn;
  }
  // Column-major order prevents interleaving two columns row by row.
  lines.sort((a, b) => a.columnIndex - b.columnIndex || a.y - b.y ||
    (a.direction === "rtl" ? b.x - a.x : a.x - b.x));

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
      columnIndex: selected[0].columnIndex,
      reviewSuggested: selected.some((line) => line.wordIndexes.length > 0 &&
        line.wordIndexes.some((wordIndex) => {
          const confidence = words[wordIndex]?.confidence;
          return typeof confidence !== "number" || !Number.isFinite(confidence) ||
            confidence < 0 || confidence > 1 || confidence < 0.72;
        })),
    });
    current = [];
  };

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const previous = current.length ? lines[current[current.length - 1]] : null;
    const gap = previous ? line.y - (previous.y + previous.height) : 0;
    const directionChanged = previous && previous.direction !== line.direction;
    const columnChanged = previous && previous.columnIndex !== line.columnIndex;
    const horizontalOverlap = previous
      ? Math.max(0, Math.min(previous.x + previous.width, line.x + line.width) - Math.max(previous.x, line.x))
      : 0;
    const overlapRatio = previous
      ? horizontalOverlap / Math.max(0.0001, Math.min(previous.width, line.width))
      : 1;
    const likelySeparateColumn = Boolean(previous && overlapRatio < 0.12 &&
      Math.abs((previous.x + previous.width / 2) - (line.x + line.width / 2)) > typicalHeight * 3);
    const likelyNewHeading = line.height >= typicalHeight * 1.28 &&
      line.wordIndexes.length <= 18;
    if (previous && (columnChanged || gap > typicalHeight * 1.85 || directionChanged || likelyNewHeading || likelySeparateColumn)) flush();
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
