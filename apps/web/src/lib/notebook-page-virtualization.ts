export type NotebookPageWindow = {
  pageCount: number;
  currentPage: number;
  start: number;
  end: number;
  pageNumbers: number[];
};

export function getVirtualizedNotebookPageWindow(
  pageCount: number,
  currentPage: number,
  overscan = 2,
): NotebookPageWindow {
  const safePageCount = Number.isFinite(pageCount) ? Math.max(1, Math.floor(pageCount)) : 1;
  const safeCurrentPage = Number.isFinite(currentPage)
    ? Math.min(safePageCount, Math.max(1, Math.floor(currentPage)))
    : 1;
  const safeOverscan = Number.isFinite(overscan) ? Math.max(0, Math.min(8, Math.floor(overscan))) : 2;
  const windowSize = safeOverscan * 2 + 1;
  const start = Math.max(1, Math.min(safeCurrentPage - safeOverscan, Math.max(1, safePageCount - windowSize + 1)));
  const end = Math.min(safePageCount, start + windowSize - 1);
  return {
    pageCount: safePageCount,
    currentPage: safeCurrentPage,
    start,
    end,
    pageNumbers: Array.from({ length: end - start + 1 }, (_, index) => start + index),
  };
}

export function getNotebookPageScrollOffset(pageNumber: number, pageHeight: number, pageGap = 24): number {
  const safePage = Number.isFinite(pageNumber) ? Math.max(1, Math.floor(pageNumber)) : 1;
  const safeHeight = Number.isFinite(pageHeight) ? Math.max(1, pageHeight) : 884;
  const safeGap = Number.isFinite(pageGap) ? Math.max(0, pageGap) : 24;
  return (safePage - 1) * (safeHeight + safeGap);
}

export function normalizeNotebookPageCount(pageCount: number | undefined, highestStoredPage = 0, minimumPages = 100, maximumPages = 500): number {
  const existing = Number.isFinite(pageCount) ? Math.max(0, Math.floor(pageCount ?? 0)) : 0;
  const stored = Number.isFinite(highestStoredPage) ? Math.max(0, Math.floor(highestStoredPage)) : 0;
  const minimum = Number.isFinite(minimumPages) ? Math.max(1, Math.floor(minimumPages)) : 100;
  const maximum = Number.isFinite(maximumPages) ? Math.max(minimum, Math.floor(maximumPages)) : 500;
  return Math.min(maximum, Math.max(minimum, existing, stored));
}
