const FIXES: Record<string, string> = {
  "الى": "إلى", "اذا": "إذا", "لاكن": "لكن", "هاذا": "هذا", "هاذه": "هذه", "ذالك": "ذلك", "انشاءالله": "إن شاء الله",
  "انشالله": "إن شاء الله", "اللذي": "الذي", "اللتي": "التي", "لذالك": "لذلك",
  teh: "the", recieve: "receive", becuase: "because",
};
const LETTERS = /[\p{L}\p{M}]+/gu;
const learned = new Map<string, number>(
  ["المعادلة", "المسألة", "التعريف", "القانون", "النتيجة", "الملاحظة", "المثال", "السؤال", "الجواب", "الفصل", "الدرس", "المطلوب", "المعطيات", "البرهان", "الاستنتاج", "الرياضيات", "الفيزياء", "الكيمياء", "الأحياء"].map((word) => [word, 0]),
);

/** Learn words from the person's own notes; kept in memory only. */
export function learnWords(text: string): void {
  for (const word of text.match(LETTERS) ?? []) {
    if (word.length > 3 && learned.size < 5000) learned.set(word, (learned.get(word) ?? 0) + 1);
  }
}

/** Fix the word that was just finished with a space at the end of the text. */
export function autoCorrect(previous: string, next: string): string {
  if (next.length !== previous.length + 1 || !next.startsWith(previous) || !next.endsWith(" ")) return next;
  const match = next.match(/(^|\s)(\S+) $/);
  const fix = match ? FIXES[match[2]] : undefined;
  return match && fix && Object.hasOwn(FIXES, match[2]) ? `${next.slice(0, -match[2].length - 1)}${fix} ` : next;
}

export function suggestWords(text: string, limit = 3): string[] {
  const prefix = text.match(/[\p{L}\p{M}]{2,}$/u)?.[0];
  if (!prefix) return [];
  return [...learned]
    .filter(([word]) => word !== prefix && word.startsWith(prefix))
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([word]) => word);
}

export function completeWord(text: string, word: string): string {
  return `${text.replace(/[\p{L}\p{M}]+$/u, "")}${word} `;
}
