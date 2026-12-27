/**
 * Rander numeral policy:
 * All learner-facing and newly authored numeric text uses ASCII digits (0-9),
 * including Arabic-language and RTL content.
 *
 * Keep immutable source evidence untouched; normalize only presentation copies.
 */

const NON_ASCII_NUMERAL_MAP: Readonly<Record<string, string>> = Object.freeze({
  "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4",
  "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
  "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4",
  "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9",
});

/** Convert Arabic-Indic and Eastern Arabic/Persian digits to ASCII digits. */
export function toAsciiDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/gu, (digit) => NON_ASCII_NUMERAL_MAP[digit] ?? digit);
}

/** True when a string contains a digit outside the required ASCII digit set. */
export function containsNonAsciiDigits(value: string): boolean {
  return /[٠-٩۰-۹]/u.test(value);
}

/**
 * Normalize a learner-facing text value without changing punctuation,
 * whitespace, Arabic letters, Latin text, or bidirectional marks.
 */
export function normalizeDisplayText(value: unknown): string {
  return typeof value === "string" ? toAsciiDigits(value) : "";
}
