/**
 * Rander numeral policy.
 * Learner-facing and newly authored numeric text uses ASCII digits (0-9),
 * including Arabic-language and RTL content. Immutable source evidence is
 * never rewritten; normalize presentation copies only.
 */
const DIGITS: Readonly<Record<string, string>> = Object.freeze({
  "٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9",
  "۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9",
});

export function toAsciiDigits(value: string): string {
  return value.replace(/[٠-٩۰-۹]/gu, (digit) => DIGITS[digit] ?? digit);
}

export function containsNonAsciiDigits(value: string): boolean {
  return /[٠-٩۰-۹]/u.test(value);
}

export function normalizeDisplayText(value: unknown): string {
  return typeof value === "string" ? toAsciiDigits(value) : "";
}
