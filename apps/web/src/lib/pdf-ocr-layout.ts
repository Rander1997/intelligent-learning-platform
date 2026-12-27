export type PdfOcrWordBox = {
  text: string; x: number; y: number; width: number; height: number;
  confidence: number | null; direction: "rtl" | "ltr";
};
const MAX_HOCR_LENGTH = 8_000_000;
const MAX_WORDS = 20_000;
function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, code: string) => { const n = Number(code); return Number.isInteger(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ""; })
    .replace(/&#x([\da-f]+);/gi, (_, code: string) => { const n = Number.parseInt(code, 16); return Number.isInteger(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : ""; })
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, " ");
}
function bboxFromTitle(title: string): [number, number, number, number] | null {
  const match = title.match(/(?:^|;)\s*bbox\s+(-?\d+)\s+(-?\d+)\s+(-?\d+)\s+(-?\d+)(?:\s*;|$)/i);
  if (!match) return null;
  const [x1, y1, x2, y2] = match.slice(1).map(Number);
  return [x1, y1, x2, y2].every(Number.isFinite) && x2 > x1 && y2 > y1 ? [x1, y1, x2, y2] : null;
}
function isArabic(value: string): boolean { return /[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]/u.test(value); }

/** Safely converts untrusted Tesseract hOCR into bounded, normalized word boxes. */
export function parsePdfOcrHocr(hocr: string, imageWidth: number, imageHeight: number): PdfOcrWordBox[] {
  if (typeof hocr !== "string" || !hocr || hocr.length > MAX_HOCR_LENGTH ||
      !Number.isFinite(imageWidth) || !Number.isFinite(imageHeight) || imageWidth <= 0 || imageHeight <= 0) return [];
  const words: Array<PdfOcrWordBox & { centerY: number }> = [];
  const pattern = /<span\b(?=[^>]*\bclass\s*=\s*["'][^"']*\bocrx_word\b[^"']*["'])([^>]*)>([\s\S]*?)<\/span\s*>/gi;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(hocr)) && words.length < MAX_WORDS) {
    const title = match[1].match(/\btitle\s*=\s*(["'])(.*?)\1/i)?.[2] ?? "";
    const bbox = bboxFromTitle(title);
    if (!bbox) continue;
    const text = decodeEntities(match[2].replace(/<[^>]*>/g, "")).replace(/[\u0000-\u001f\u007f]/g, "").trim();
    if (!text) continue;
    const [left, top, right, bottom] = bbox;
    const x1 = Math.max(0, Math.min(1, left / imageWidth));
    const y1 = Math.max(0, Math.min(1, top / imageHeight));
    const x2 = Math.max(0, Math.min(1, right / imageWidth));
    const y2 = Math.max(0, Math.min(1, bottom / imageHeight));
    if (x2 <= x1 || y2 <= y1) continue;
    const confidenceRaw = title.match(/\bx_wconf\s+(\d+(?:\.\d+)?)/i)?.[1];
    const confidence = confidenceRaw === undefined ? null : Math.max(0, Math.min(1, Number(confidenceRaw) / 100));
    words.push({ text, x: x1, y: y1, width: x2 - x1, height: y2 - y1,
      confidence: confidence !== null && Number.isFinite(confidence) ? confidence : null,
      direction: isArabic(text) ? "rtl" : "ltr", centerY: (y1 + y2) / 2 });
  }
  const lines: Array<{ centerY: number; words: typeof words }> = [];
  for (const word of words.sort((x, y) => x.centerY - y.centerY)) {
    let line = lines.find((candidate) => Math.abs(candidate.centerY - word.centerY) <= Math.max(0.008, word.height * 0.65));
    if (!line) { line = { centerY: word.centerY, words: [] }; lines.push(line); }
    line.words.push(word);
    line.centerY = line.words.reduce((sum, item) => sum + item.centerY, 0) / line.words.length;
  }
  const ordered: PdfOcrWordBox[] = [];
  for (const line of lines) {
    const rtlCount = line.words.filter((word) => word.direction === "rtl").length;
    line.words.sort((x, y) => rtlCount > line.words.length / 2 ? y.x - x.x : x.x - y.x);
    for (const word of line.words) {
      const { centerY: _centerY, ...box } = word;
      ordered.push(box);
    }
  }
  return ordered;
}
