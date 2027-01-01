/** Ignore Arabic marks, hamza forms and final letter variants, plus Latin case. */
export function normalizeForSearch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/\s+/g, " ")
    .trim();
}

type Page = { id: string; elements: readonly { id: string; type: string; text?: string }[] };

export function searchNotes(pages: readonly Page[], query: string, limit = 30) {
  const needle = normalizeForSearch(query);
  if (!needle) return [];
  return pages
    .flatMap((page, index) => page.elements
      .filter((element) => element.type === "text" && normalizeForSearch(element.text ?? "").includes(needle))
      .map((element) => ({ pageId: page.id, elementId: element.id, pageNumber: index + 1, text: element.text ?? "" })))
    .slice(0, limit);
}
