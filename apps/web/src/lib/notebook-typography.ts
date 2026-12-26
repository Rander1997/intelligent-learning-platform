export type NotebookTextStyleId = "title" | "heading" | "body" | "caption";
export type NotebookTextStyle = {
  id: NotebookTextStyleId;
  label: string;
  fontSize: number;
  lineHeight: number;
  fontWeight: 400 | 600 | 700;
};

export const NOTEBOOK_TEXT_STYLES: readonly NotebookTextStyle[] = [
  { id: "title", label: "عنوان رئيسي", fontSize: 28, lineHeight: 1.3, fontWeight: 700 },
  { id: "heading", label: "عنوان فرعي", fontSize: 20, lineHeight: 1.4, fontWeight: 600 },
  { id: "body", label: "نص أساسي", fontSize: 16, lineHeight: 1.55, fontWeight: 400 },
  { id: "caption", label: "تعليق", fontSize: 12, lineHeight: 1.5, fontWeight: 400 },
] as const;

export const DEFAULT_NOTEBOOK_TEXT_STYLE = NOTEBOOK_TEXT_STYLES[2];
export const NOTEBOOK_FONT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 36] as const;
export const NOTEBOOK_LINE_HEIGHTS = [1.25, 1.4, 1.55, 1.7, 1.85, 2] as const;

export function getNotebookTextStyle(id: unknown): NotebookTextStyle {
  return NOTEBOOK_TEXT_STYLES.find((style) => style.id === id) ?? DEFAULT_NOTEBOOK_TEXT_STYLE;
}

export function normalizeNotebookFontSize(value: unknown, fallback = DEFAULT_NOTEBOOK_TEXT_STYLE.fontSize): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(72, Math.max(8, Math.round(value)));
}

export function normalizeNotebookLineHeight(value: unknown, fallback = DEFAULT_NOTEBOOK_TEXT_STYLE.lineHeight): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(2.5, Math.max(1, Math.round(value * 100) / 100));
}

export function getNotebookTextStylePatch(id: NotebookTextStyleId) {
  const style = getNotebookTextStyle(id);
  return {
    stylePreset: style.id,
    fontSize: style.fontSize,
    lineHeight: style.lineHeight,
    fontWeight: style.fontWeight,
  } as const;
}
