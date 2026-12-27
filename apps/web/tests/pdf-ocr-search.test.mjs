import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const search = await loadTypeScriptModule(new URL("../src/lib/pdf-ocr-search.ts", import.meta.url));

const words = (texts) => texts.map((text) => ({ text }));

test("highlights every word in an exact multi-word English phrase", () => {
  assert.deepEqual([...search.findPdfOcrPhraseWordIndexes(words(["The", "quick", "brown", "fox"]), "quick brown")], [1, 2]);
});

test("does not treat partial substrings as exact word matches", () => {
  assert.deepEqual([...search.findPdfOcrPhraseWordIndexes(words(["learning", "learn", "learner"]), "learn")], [1]);
});

test("normalizes Arabic diacritics and punctuation without losing phrase order", () => {
  assert.deepEqual([...search.findPdfOcrPhraseWordIndexes(words(["السَّلَامُ،", "عَلَيْكُمْ", "ورحمة"]), "السلام عليكم")], [0, 1]);
});

test("returns no matches for empty queries and does not match reordered words", () => {
  assert.equal(search.findPdfOcrPhraseWordIndexes(words(["one", "two"]), " ").size, 0);
  assert.equal(search.findPdfOcrPhraseWordIndexes(words(["two", "one"]), "one two").size, 0);
});
