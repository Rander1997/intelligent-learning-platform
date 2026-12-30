export type PageDataMap<T> = Record<string, T>;

export function notebookPageKey(notebookId: string, page: number): string {
  return `${notebookId}:page:${page}`;
}

function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** Copy all page-scoped data into a new page without sharing mutable references. */
export function duplicateNotebookPage<T>(
  map: PageDataMap<T>,
  notebookId: string,
  sourcePage: number,
  targetPage: number,
): PageDataMap<T> {
  if (!Number.isSafeInteger(sourcePage) || sourcePage < 1 || !Number.isSafeInteger(targetPage) || targetPage < 1) return map;
  const sourceKey = notebookPageKey(notebookId, sourcePage);
  const targetKey = notebookPageKey(notebookId, targetPage);
  const source = map[sourceKey];
  if (source === undefined || (targetKey !== sourceKey && Object.hasOwn(map, targetKey))) return map;
  return { ...map, [targetKey]: cloneValue(source) };
}

/** Delete one page and compact the remaining page keys while preserving other notebooks. */
export function deleteNotebookPage<T>(
  map: PageDataMap<T>,
  notebookId: string,
  deletedPage: number,
): PageDataMap<T> {
  if (!Number.isSafeInteger(deletedPage) || deletedPage < 1) return map;
  const prefix = `${notebookId}:page:`;
  const next: PageDataMap<T> = {};
  for (const [key, value] of Object.entries(map)) {
    if (!key.startsWith(prefix)) {
      next[key] = value;
      continue;
    }
    const pageText = key.slice(prefix.length);
    const page = Number(pageText);
    if (!/^[1-9]\\d*$/.test(pageText) || !Number.isSafeInteger(page)) { next[key] = value; continue; }
    if (page === deletedPage) continue;
    next[notebookPageKey(notebookId, page > deletedPage ? page - 1 : page)] = value;
  }
  return next;
}

/** Reorder a page and keep every page's drawings and annotations attached to it. */
export function moveNotebookPage<T>(
  map: PageDataMap<T>,
  notebookId: string,
  pageCount: number,
  from: number,
  to: number,
): PageDataMap<T> {
  if (!Number.isSafeInteger(pageCount) || pageCount < 1 || !Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 1 || to < 1 || from > pageCount || to > pageCount || from === to) return map;
  const prefix = `${notebookId}:page:`;
  const next: PageDataMap<T> = {};
  for (const [key, value] of Object.entries(map)) {
    if (!key.startsWith(prefix)) {
      next[key] = value;
      continue;
    }
    const pageText = key.slice(prefix.length);
    const page = Number(pageText);
    if (!/^[1-9]\\d*$/.test(pageText) || !Number.isSafeInteger(page) || page > pageCount) {
      next[key] = value;
      continue;
    }
    let target = page;
    if (page === from) target = to;
    else if (from < to && page > from && page <= to) target = page - 1;
    else if (from > to && page >= to && page < from) target = page + 1;
    next[notebookPageKey(notebookId, target)] = value;
  }
  return next;
}

export function movePageTitles(
  titles: Record<string, string> | undefined,
  pageCount: number,
  from: number,
  to: number,
): Record<string, string> | undefined {
  if (!titles || !Number.isSafeInteger(pageCount) || pageCount < 1 || !Number.isSafeInteger(from) || !Number.isSafeInteger(to) || from < 1 || to < 1 || from > pageCount || to > pageCount || from === to) return titles;
  const next: Record<string, string> = {};
  for (const [key, title] of Object.entries(titles)) {
    const page = Number(key);
    if (!/^[1-9]\\d*$/.test(key) || !Number.isSafeInteger(page)) { next[key] = title; continue; }
    let target = page;
    if (page === from) target = to;
    else if (from < to && page > from && page <= to) target = page - 1;
    else if (from > to && page >= to && page < from) target = page + 1;
    if (Number.isInteger(page) && page >= 1 && page <= pageCount) next[String(target)] = title;
    else next[key] = title;
  }
  return next;
}

export function deletePageTitle(
  titles: Record<string, string> | undefined,
  deletedPage: number,
): Record<string, string> | undefined {
  if (!titles || !Number.isSafeInteger(deletedPage) || deletedPage < 1) return titles;
  const next: Record<string, string> = {};
  for (const [key, title] of Object.entries(titles)) {
    const page = Number(key);
    if (!/^[1-9]\\d*$/.test(key) || !Number.isSafeInteger(page)) { next[key] = title; continue; }
    if (page === deletedPage) continue;
    next[String(page > deletedPage ? page - 1 : page)] = title;
  }
  return next;
}
