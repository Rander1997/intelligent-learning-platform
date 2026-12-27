import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const api = await loadTypeScriptModule(new URL("../src/lib/numeral-policy.ts", import.meta.url));

test("converts every Arabic-Indic digit to its ASCII equivalent", () => {
  assert.equal(api.toAsciiDigits("٠١٢٣٤٥٦٧٨٩"), "0123456789");
});

test("converts every Eastern Arabic/Persian digit to its ASCII equivalent", () => {
  assert.equal(api.toAsciiDigits("۰۱۲۳۴۵۶۷۸۹"), "0123456789");
});

test("normalizes mixed Arabic RTL and English text without changing surrounding content", () => {
  assert.equal(
    api.normalizeDisplayText("الصف ١٢، الدرس ۳ — Page ٤ / Unit 2"),
    "الصف 12، الدرس 3 — Page 4 / Unit 2",
  );
});

test("preserves already compliant ASCII digits and text without digits", () => {
  assert.equal(api.toAsciiDigits("Rander 2026 / الفصل الثاني"), "Rander 2026 / الفصل الثاني");
  assert.equal(api.toAsciiDigits("مرحبا بالعالم"), "مرحبا بالعالم");
});

test("detects forbidden numeral systems and accepts ASCII-only strings", () => {
  assert.equal(api.containsNonAsciiDigits("رقم ٧"), true);
  assert.equal(api.containsNonAsciiDigits("رقم ۷"), true);
  assert.equal(api.containsNonAsciiDigits("Number 7"), false);
});

test("display normalization safely handles non-string input", () => {
  assert.equal(api.normalizeDisplayText(null), "");
  assert.equal(api.normalizeDisplayText(123), "");
});

test("agent instructions permanently document ASCII-only digits", async () => {
  const { readFile } = await import("node:fs/promises");
  const { fileURLToPath } = await import("node:url");
  const root = new URL("../../../../", import.meta.url);
  const agents = await readFile(new URL("AGENTS.md", root), "utf8");
  const claude = await readFile(new URL("CLAUDE.md", root), "utf8");
  assert.match(agents, /0123456789/);
  assert.match(agents, /٠١٢٣٤٥٦٧٨٩/);
  assert.match(claude, /0123456789/);
  assert.match(claude, /٠١٢٣٤٥٦٧٨٩/);
});
