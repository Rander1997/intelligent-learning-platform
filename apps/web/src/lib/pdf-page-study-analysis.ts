export type PdfPageTextQuality = "usable" | "limited" | "scanned-or-empty";

export type PdfPageEvidence = {
  pageNumber: number;
  text: string;
  startOffset: number;
  endOffset: number;
};

export type PdfPageStudyAnalysis = {
  pageNumber: number;
  text: string;
  quality: PdfPageTextQuality;
  characterCount: number;
  wordCount: number;
  keyPoints: PdfPageEvidence[];
  reviewPrompts: PdfPageEvidence[];
  warnings: string[];
};

const STOP_WORDS = new Set([
  "من", "في", "على", "إلى", "الى", "عن", "أن", "إن", "هو", "هي", "هذا", "هذه", "ذلك", "تلك",
  "مع", "ما", "ماذا", "كيف", "كان", "كانت", "يكون", "تكون", "قد", "كل", "ثم", "أو", "و", "ف",
  "the", "and", "for", "with", "from", "that", "this", "are", "was", "were", "is", "of", "to", "in", "on", "a", "an",
]);

function wordsOf(text: string): string[] {
  return text.toLocaleLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}_-]*/gu) ?? [];
}

function sentenceRanges(text: string): Array<{ text: string; startOffset: number; endOffset: number }> {
  const ranges: Array<{ text: string; startOffset: number; endOffset: number }> = [];
  const pattern = /[^.!?؟؛\n]+(?:[.!?؟؛]+|\n|$)/gu;
  for (const match of text.matchAll(pattern)) {
    const raw = match[0];
    const leading = raw.length - raw.trimStart().length;
    const sentence = raw.trim();
    const startOffset = (match.index ?? 0) + leading;
    if (sentence.length >= 24) ranges.push({ text: sentence, startOffset, endOffset: startOffset + sentence.length });
  }
  return ranges;
}

/** Normalize PDF.js text without discarding source order or inventing line breaks. */
export function normalizePdfPageText(value: string): string {
  return value
    .replace(/\u00ad/g, "")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .replace(/[\t\u00a0 ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Produces a conservative, extractive study preview from embedded PDF text.
 * It never claims to be an AI explanation and every item retains exact page offsets.
 */
export function analyzePdfPageText(pageNumber: number, rawText: string): PdfPageStudyAnalysis {
  if (!Number.isSafeInteger(pageNumber) || pageNumber < 1) {
    throw new Error("رقم صفحة PDF يجب أن يكون عدداً صحيحاً موجباً.");
  }
  if (typeof rawText !== "string" || rawText.length > 2_000_000) {
    throw new Error("نص الصفحة غير صالح أو يتجاوز حد المعالجة الآمن.");
  }

  const text = normalizePdfPageText(rawText);
  const words = wordsOf(text);
  const replacementCount = (text.match(/\uFFFD/g) ?? []).length;
  const replacementRatio = text.length ? replacementCount / text.length : 0;
  const sentences = sentenceRanges(text);
  const warnings: string[] = [];

  if (!text) warnings.push("لم يُستخرج نص قابل للبحث من هذه الصفحة؛ قد تكون الصفحة صورة ممسوحة ضوئياً.");
  if (text.length > 0 && text.length < 120) warnings.push("النص المستخرج قصير؛ قد تكون الصفحة رسماً أو جدولاً أو أن استخراج النص غير مكتمل.");
  if (replacementRatio > 0.01) warnings.push("توجد رموز غير مقروءة في النص المستخرج؛ راجع صورة الصفحة قبل الاعتماد عليه.");
  if (text && sentences.length === 0) warnings.push("لم يمكن تقسيم النص إلى جمل موثوقة؛ لم تُنشأ نقاط مراجعة آلية.");

  const quality: PdfPageTextQuality = !text || text.length < 35
    ? "scanned-or-empty"
    : text.length < 120 || replacementRatio > 0.01 || sentences.length === 0
      ? "limited"
      : "usable";

  const frequency = new Map<string, number>();
  for (const word of words) {
    if (word.length > 2 && !STOP_WORDS.has(word)) frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }

  const ranked = sentences.map((sentence, index) => {
    const tokens = wordsOf(sentence.text);
    const lexical = tokens.reduce((sum, token) => sum + (frequency.get(token) ?? 0), 0);
    const density = lexical / Math.max(tokens.length, 1);
    const lengthPenalty = tokens.length < 5 ? 0.25 : tokens.length > 42 ? 0.55 : 1;
    return { ...sentence, index, score: density * lengthPenalty };
  });

  const selected = ranked
    .filter((item) => item.text.length <= 420)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, 4)
    .sort((a, b) => a.index - b.index);

  const keyPoints = selected.map(({ text: point, startOffset, endOffset }) => ({
    pageNumber, text: point, startOffset, endOffset,
  }));

  // Prompts are deliberately not presented as generated exam questions: they are
  // transparent study cues until a grounded language model and answer validator exist.
  const reviewPrompts = keyPoints.slice(0, 3).map((point) => ({
    ...point,
    text: `اشرح الفكرة الواردة هنا بكلماتك: «${point.text}»`,
  }));

  return {
    pageNumber,
    text,
    quality,
    characterCount: text.length,
    wordCount: words.length,
    keyPoints,
    reviewPrompts,
    warnings,
  };
}
