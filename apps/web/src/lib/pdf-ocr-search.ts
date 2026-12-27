import type { PdfOcrWordBox } from "./pdf-ocr-layout";

function normalizeSearchToken(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[\u0640\u064b-\u065f\u0670\u06d6-\u06ed]/gu, "")
    .replace(/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu, "")
    .trim();
}

/** Returns every OCR word index participating in an exact contiguous phrase match. */
export function findPdfOcrPhraseWordIndexes(words: readonly Pick<PdfOcrWordBox, "text">[], query: string): Set<number> {
  const phrase = query.split(/\s+/u).map(normalizeSearchToken).filter(Boolean);
  if (!phrase.length || !words.length) return new Set();

  const normalizedWords = words.map((word) => normalizeSearchToken(word.text));
  const matches = new Set<number>();
  for (let start = 0; start <= normalizedWords.length - phrase.length; start += 1) {
    let matchesPhrase = true;
    for (let offset = 0; offset < phrase.length; offset += 1) {
      if (!normalizedWords[start + offset] || normalizedWords[start + offset] !== phrase[offset]) {
        matchesPhrase = false;
        break;
      }
    }
    if (matchesPhrase) {
      for (let offset = 0; offset < phrase.length; offset += 1) matches.add(start + offset);
    }
  }
  return matches;
}
