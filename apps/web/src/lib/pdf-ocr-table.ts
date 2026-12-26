import type { PdfOcrWordBox } from "./pdf-ocr-layout";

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
  warnings: string[];
};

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

/**
 * Finds only conservative table-shaped geometry candidates.
 * It does not infer headers, merged cells, semantic relationships or table truth.
 * Every result is explicitly provisional and requires visual review.
 */
export function detectPdfOcrTableCandidates(
  words: readonly PdfOcrWordBox[],
): PdfOcrTableCandidate[] {
  if (!Array.isArray(words) || words.length < 4) return [];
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
  const cellsByRow: Cell[][] = [];
  for (const row of rows) {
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
    cellsByRow.push(groups.map((items) => {
      const x = Math.min(...items.map(({ word }) => word.x));
      const y = Math.min(...items.map(({ word }) => word.y));
      const r = Math.max(...items.map(({ word }) => word.x + word.width));
      const b = Math.max(...items.map(({ word }) => word.y + word.height));
      const rtlCount = items.filter(({ word }) => word.direction === "rtl").length;
      const direction = rtlCount > items.length / 2 ? "rtl" : "ltr";
      const ordered = [...items].sort((a, b) =>
        direction === "rtl" ? b.word.x - a.word.x : a.word.x - b.word.x);
      const confidences = items.map(({ word }) => word.confidence)
        .filter((value): value is number => value !== null && Number.isFinite(value));
      return {
        entries: ordered, x, y, width: r - x, height: b - y, centerX: (x + r) / 2,
        text: ordered.map(({ word }) => word.text).join(" "),
        direction,
        confidence: confidences.length
          ? confidences.reduce((sum, value) => sum + value, 0) / confidences.length
          : null,
      };
    }));
  }

  // Require at least two rows with at least two distinct cell-like groups.
  const eligibleRows = cellsByRow.map((cells, index) => ({ cells, index }))
    .filter(({ cells }) => cells.length >= 2);
  if (eligibleRows.length < 2) return [];

  // Cluster cell centers into recurring columns. This is a layout hypothesis,
  // not proof that the source is a semantic table.
  const columnTolerance = Math.max(0.035, medianHeight * 3.2);
  const columns: Array<{ centerX: number; samples: Array<{ rowIndex: number; cell: Cell }> }> = [];
  for (const { cells, index: rowIndex } of eligibleRows) {
    for (const cell of cells) {
      let column = columns.find((candidate) => Math.abs(candidate.centerX - cell.centerX) <= columnTolerance);
      if (!column) {
        column = { centerX: cell.centerX, samples: [] };
        columns.push(column);
      }
      column.samples.push({ rowIndex, cell });
      column.centerX = column.samples.reduce((sum, sample) =>
        sum + sample.cell.centerX, 0) / column.samples.length;
    }
  }
  const recurring = columns.filter((column) =>
    new Set(column.samples.map((sample) => sample.rowIndex)).size >= 2);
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
    for (const [columnIndex, column] of orderedColumns.entries()) {
      const match = column.samples.find((sample) => sample.rowIndex === sourceRow);
      if (!match) continue;
      const cell = match.cell;
      cells.push({
        rowIndex, columnIndex, text: cell.text, x: cell.x, y: cell.y,
        width: cell.width, height: cell.height, direction: cell.direction,
        confidence: cell.confidence,
      });
    }
    // Do not silently treat unmatched fragments as cells in a detected grid.
    if (rowCells.length > orderedColumns.length + 1) return [];
  }
  const usedRows = new Set(cells.map((cell) => cell.rowIndex));
  const usedColumns = new Set(cells.map((cell) => cell.columnIndex));
  if (usedRows.size < 2 || usedColumns.size < 2) return [];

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
    warnings: [
      "Geometry-only table candidate; verify against the page image.",
      "Header roles, merged cells, empty cells and cross-page continuation are not inferred.",
    ],
  }];
}
