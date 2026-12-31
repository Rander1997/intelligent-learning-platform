import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const policy = await loadTypeScriptModule(new URL("../src/lib/numeral-policy.ts", import.meta.url));

test("normalizes Arabic-Indic and Persian numerals to ASCII", () => {
  assert.equal(policy.toAsciiDigits("\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669"), "0123456789");
  assert.equal(policy.toAsciiDigits("\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9"), "0123456789");
});

test("preserves surrounding Arabic, punctuation and existing ASCII digits", () => {
  assert.equal(policy.normalizeDisplayText("الصف \u0661\u0662، الدرس \u06F3 — Page 2"), "الصف 12، الدرس 3 — Page 2");
  assert.equal(policy.normalizeDisplayText("Rander 2026"), "Rander 2026");
});

test("detects forbidden numeral systems and safely handles non-string display values", () => {
  assert.equal(policy.containsNonAsciiDigits("الصف \u0667"), true);
  assert.equal(policy.containsNonAsciiDigits("الصف 7"), false);
  assert.equal(policy.normalizeDisplayText(null), "");
});
