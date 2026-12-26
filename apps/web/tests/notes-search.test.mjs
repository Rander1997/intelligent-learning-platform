import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const search = await loadTypeScriptModule(new URL("../src/lib/notes/search.ts", import.meta.url));

test("normalizes Arabic alef variants and diacritics", () => {
  assert.equal(search.normalizeNotesSearch("الإِنْكِلِيزِيَّة"), "الانكليزيه");
  assert.equal(search.normalizeNotesSearch("آياتٌ"), "ايات");
});

test("removes tatweel, normalizes final yaa and collapses whitespace", () => {
  assert.equal(search.normalizeNotesSearch("  الرّياضيــات   "), "الرياضيات");
  assert.equal(search.normalizeNotesSearch("على"), "علي");
  assert.equal(search.normalizeNotesSearch("المدرسة"), "المدرسه");
});

test("keeps Latin terms searchable without case differences", () => {
  assert.equal(search.normalizeNotesSearch("  Physics  "), "physics");
});
