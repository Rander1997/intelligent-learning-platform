import type { PdfOcrWordBox } from "./pdf-ocr-layout";
import { minimumKnownOcrConfidence } from "./pdf-ocr-quality";

export type PdfOcrTableCellCandidate = {
  rowIndex: number;
  columnIndex: number;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  direction: "rtl" | "ltr";
  confidence: number | null;
  sourceWordIndexes: number[];
};

export type PdfOcrTableCandidate = {
  kind: "provisional-table";
  rowCount: number;
  columnCount: number;
  direction: "rtl" | "ltr";
  cells: PdfOcrTableCellCandidate[];
  x: number;
  y: number;
  width: number;
  height: number;
  reviewRequired: true;
  /** Null when any cell contains missing or invalid OCR confidence. */
  confidence: number | null;
  confidenceUnknownCellCount: number;
  warnings: string[];
};

const MAX_TABLE_WORDS = 20000;

type Entry = { word: PdfOcrWordBox; index: number };
type Row = { centerY: number; entries: Entry[] };
type Cell = {
  entries: Entry[];
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  text: string;
  direction: "rtl" | "ltr";
  confidence: number | null;
};

type ColumnCluster = {
  centerX: number;
  samples: Array<{ rowIndex: number; cell: Cell }>;
};

/**
 * Finds conservative table-shaped OCR geometry.
 * Column membership is one-to-one per row; ambiguous or unmatched fragments
 * reject the candidate instead of being silently assigned to a nearby cell.
 * No header, merged-cell, semantic or cross-page inference is performed.
 */
export function detectPdfOcrTableCandidates(
  words: readonly PdfOcrWordBox[],
): PdfOcrTableCandidate[] {
  if (!Array.isArray(words) || words.length < 4) return [];
  if (words.length > MAX_TABLE_WORDS) throw new RangeError("OCR table input exceeds the supported word limit.");
  const entries: Entry[] = words.map((word, index) => ({ word, index })).filter(({ word }) =>
    word && typeof word.text === "string" && word.text.trim() &&
    [word.x, word.y, word.width, word.height].every(Number.isFinite) &&
    word.x >= 0 && word.y >= 0 && word.width > 0 && word.height > 0 &&
    word.x + word.width <= 1.001 && word.y + word.height <= 1.001);
  if (entries.length < 4) return [];

  const heights = entries.map(({ word }) => word.height).sort((a, b) => a - b);
  const medianHeight = heights[Math.floor(heights.length / 2)] ?? 0;
  const rowTolerance = Math.max(0.004, medianHeight * 0.7);
  const rows: Row[] = [];
  for (const entry of [...entries].sort((a, b) =>
    a.word.y + a.word.height / 2 - (b.word.y + b.word.height / 2))) {
    const centerY = entry.word.y + entry.word.height / 2;
    let row = rows.find((candidate) => Math.abs(candidate.centerY - centerY) <= rowTolerance);
    if (!row) {
      row = { centerY, entries: [] };
      rows.push(row);
    }
    row.entries.push(entry);
    row.centerY = row.entries.reduce((sum, item) =>
      sum + item.word.y + item.word.height / 2, 0) / row.entries.length;
  }

  const gapThreshold = Math.max(0.022, medianHeight * 2.4);
  const cellsByRow: Cell[][] = rows.map((row) => {
    const visual = [...row.entries].sort((a, b) => a.word.x - b.word.x);
    const groups: Entry[][] = [];
    let group: Entry[] = [];
    let right = 0;
    for (const entry of visual) {
      if (group.length && entry.word.x - right > gapThreshold) {
        groups.push(group);
        group = [];
      }
      group.push(entry);
      right = Math.max(right, entry.word.x + entry.word.width);
    }
    if (group.length) groups.push(group);
    return groups.map((items) => {
      const x = Math.min(...items.map(({ word }) => word.x));
      const y = Math.min(...items.map(({ word }) => word.y));
      const r = Math.max(...items.map(({ word }) => word.x + word.width));
      const b = Math.max(...items.map(({ word }) => word.y + word.height));
      const rtlCount = items.filter(({ word }) => word.direction === "rtl").length;
      const direction = rtlCount > items.length / 2 ? "rtl" : "ltr";
      const ordered = [...items].sort((a, b) =>
        direction === "rtl" ? b.word.x - a.word.x : a.word.x - b.word.x);
      const confidence = minimumKnownOcrConfidence(items.map(({ word }) => word.confidence));
      return {
        entries: ordered, x, y, width: r - x, height: b - y, centerX: (x + r) / 2,
        text: ordered.map(({ word }) => word.text).join(" "),
        direction, confidence,
      };
    });
  });

  const eligibleRows = cellsByRow.map((cells, index) => ({ cells, index }))
    .filter(({ cells }) => cells.length >= 2);
  if (eligibleRows.length < 2) return [];

  const columnTolerance = Math.max(0.035, medianHeight * 3.2);
  const clusters: ColumnCluster[] = [];
  const allCells = eligibleRows.flatMap(({ cells, index: rowIndex }) =>
    cells.map((cell) => ({ rowIndex, cell }))).sort((a, b) => a.cell.centerX - b.cell.centerX);

  // A cluster may contain at most one cell from any visual row. This prevents
  // two fragments in one row from collapsing into one logical column.
  for (const sample of allCells) {
    const options = clusters
      .map((cluster, index) => ({ cluster, index, distance: Math.abs(cluster.centerX - sample.cell.centerX) }))
      .filter(({ cluster, distance }) =>
        distance <= columnTolerance && !cluster.samples.some((item) => item.rowIndex === sample.rowIndex))
      .sort((a, b) => a.distance - b.distance);
    if (options.length > 1 && Math.abs(options[0].distance - options[1].distance) < 0.006) return [];
    const target = options[0]?.cluster;
    if (target) {
      target.samples.push(sample);
      target.centerX = target.samples.reduce((sum, item) => sum + item.cell.centerX, 0) / target.samples.length;
    } else {
      clusters.push({ centerX: sample.cell.centerX, samples: [sample] });
    }
  }

  const recurring = clusters.filter((cluster) =>
    new Set(cluster.samples.map((sample) => sample.rowIndex)).size >= 2);
  if (recurring.length < 2) return [];

  const rtlCount = entries.filter(({ word }) => word.direction === "rtl").length;
  const direction = rtlCount > entries.length / 2 ? "rtl" : "ltr";
  const orderedColumns = [...recurring].sort((a, b) =>
    direction === "rtl" ? b.centerX - a.centerX : a.centerX - b.centerX);
  const rowIndexes = [...new Set(eligibleRows.map(({ index }) => index))].sort((a, b) => a - b);
  const cells: PdfOcrTableCellCandidate[] = [];

  for (let rowIndex = 0; rowIndex < rowIndexes.length; rowIndex += 1) {
    const sourceRow = rowIndexes[rowIndex];
    const rowCells = cellsByRow[sourceRow];
    const assigned = new Set<number>();
    for (const cell of rowCells) {
      // Clustering already assigned this exact cell to a recurring column.
      // Looking for a column that does NOT yet contain the row inverted the
      // condition and rejected every valid table cell.
      const matches = orderedColumns
        .map((column, columnIndex) => ({
          columnIndex,
          containsCell: column.samples.some((sample) =>
            sample.rowIndex === sourceRow && sample.cell === cell),
        }))
        .filter((item) => item.containsCell);
      if (matches.length !== 1) return [];
      const columnIndex = matches[0].columnIndex;
      if (assigned.has(columnIndex)) return [];
      assigned.add(columnIndex);
      cells.push({
        rowIndex, columnIndex, text: cell.text, x: cell.x, y: cell.y,
        width: cell.width, height: cell.height, direction: cell.direction,
        confidence: cell.confidence,
        sourceWordIndexes: cell.entries.map((entry) => entry.index),
      });
    }
  }

  cells.sort((a, b) => a.rowIndex - b.rowIndex || a.columnIndex - b.columnIndex);
  const usedRows = new Set(cells.map((cell) => cell.rowIndex));
  const usedColumns = new Set(cells.map((cell) => cell.columnIndex));
  if (usedRows.size < 2 || usedColumns.size < 2) return [];

  const warnings = [
    "Geometry-only table candidate; verify against the original page image.",
    "Header roles, merged cells, empty cells, wrapped cells and cross-page continuation are not inferred.",
  ];
  const confidenceUnknownCellCount = cells.filter((cell) => cell.confidence === null).length;
  const confidence = minimumKnownOcrConfidence(cells.map((cell) => cell.confidence));
  if (confidenceUnknownCellCount) {
    warnings.push("OCR confidence is unknown for one or more cells; verify every affected cell against the page image.");
  }
  if (confidence !== null && confidence < 0.65) {
    warnings.push("The weakest OCR cell has low recognition confidence; compare the table with the page image.");
  }
  if (usedRows.size !== rows.length) {
    warnings.push("Some visual rows were excluded because they did not contain enough recurring cell groups.");
  }
  if (cells.some((cell) => cell.direction !== direction)) {
    warnings.push("The candidate contains mixed text directions; verify the order of bilingual cells.");
  }

  const left = Math.min(...cells.map((cell) => cell.x));
  const top = Math.min(...cells.map((cell) => cell.y));
  const right = Math.max(...cells.map((cell) => cell.x + cell.width));
  const bottom = Math.max(...cells.map((cell) => cell.y + cell.height));
  return [{
    kind: "provisional-table",
    rowCount: usedRows.size,
    columnCount: usedColumns.size,
    direction,
    cells,
    x: left, y: top, width: right - left, height: bottom - top,
    reviewRequired: true,
    confidence, confidenceUnknownCellCount,
    warnings,
  }];
}
