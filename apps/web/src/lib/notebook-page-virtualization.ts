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

/** Expands old notebooks without truncating a previously saved page or page count. */
export function normalizeNotebookPageCount(pageCount: number | undefined, highestStoredPage = 0, minimumPages = 100): number {
  const existing = Number.isSafeInteger(pageCount) ? Math.max(0, Math.floor(pageCount ?? 0)) : 0;
  const stored = Number.isSafeInteger(highestStoredPage) ? Math.max(0, Math.floor(highestStoredPage)) : 0;
  const minimum = Number.isSafeInteger(minimumPages) ? Math.max(1, Math.floor(minimumPages)) : 100;
  return Math.max(minimum, existing, stored);
}

/** Bounds the page-thumbnail DOM to a small window while keeping bookmarks accessible. */
export function getNotebookThumbnailPageNumbers(
  pageCount: number,
  currentPage: number,
  bookmarkedPages: number[] = [],
  bookmarksOnly = false,
  radius = 20,
): number[] {
  const safeCount = Number.isSafeInteger(pageCount) ? Math.max(1, pageCount) : 1;
  const safeCurrent = Number.isSafeInteger(currentPage) ? Math.min(safeCount, Math.max(1, currentPage)) : 1;
  const safeRadius = Number.isSafeInteger(radius) ? Math.max(1, Math.min(50, radius)) : 20;
  const windowSize = safeRadius * 2 + 1;
  if (bookmarksOnly) {
    const bookmarks = [...new Set(bookmarkedPages.filter((value) => Number.isSafeInteger(value) && value >= 1 && value <= safeCount))]
      .sort((a, b) => a - b);
    const currentBookmarkIndex = bookmarks.indexOf(safeCurrent);
    const start = Math.max(0, Math.min(currentBookmarkIndex >= 0 ? currentBookmarkIndex - safeRadius : 0, bookmarks.length - windowSize));
    return bookmarks.slice(start, start + windowSize);
  }
  const start = Math.max(1, Math.min(safeCurrent - safeRadius, safeCount - windowSize + 1));
  const end = Math.min(safeCount, start + windowSize - 1);
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}
