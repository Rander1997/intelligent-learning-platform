import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const policy = await loadTypeScriptModule(new URL("../src/lib/numeral-policy.ts", import.meta.url));

test("normalizes Arabic-Indic and Persian numerals to ASCII", () => {
  assert.equal(policy.toAsciiDigits("٠١٢٣٤٥٦٧٨٩"), "0123456789");
  assert.equal(policy.toAsciiDigits("۰۱۲۳۴۵۶۷۸۹"), "0123456789");
});

test("preserves surrounding Arabic, punctuation and existing ASCII digits", () => {
  assert.equal(policy.normalizeDisplayText("الصف ١٢، الدرس ۳ — Page 2"), "الصف 12، الدرس 3 — Page 2");
  assert.equal(policy.normalizeDisplayText("Rander 2026"), "Rander 2026");
});

test("detects forbidden numeral systems and safely handles non-string display values", () => {
  assert.equal(policy.containsNonAsciiDigits("الصف ٧"), true);
  assert.equal(policy.containsNonAsciiDigits("الصف 7"), false);
  assert.equal(policy.normalizeDisplayText(null), "");
});
