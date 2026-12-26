import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const storage = await loadTypeScriptModule(new URL("../src/lib/notes/storage.ts", import.meta.url));

test("uses a safe grid and readable Arabic font default", () => {
  assert.deepEqual(storage.DEFAULT_NOTES_PREFERENCES, { view: "grid", fontFamily: "modern", fontSize: 16 });
});

test("normalizes supported view and font choices", () => {
  assert.deepEqual(storage.normalizeNotesPreferences({ view: "list", fontFamily: "book", fontSize: 19 }), {
    view: "list", fontFamily: "book", fontSize: 19,
  });
  assert.deepEqual(storage.normalizeNotesPreferences({ view: "unexpected", fontFamily: "unknown", fontSize: 19 }), {
    view: "grid", fontFamily: "modern", fontSize: 19,
  });
});

test("clamps font sizes and rejects non-finite values", () => {
  assert.equal(storage.normalizeNotesPreferences({ fontSize: -4 }).fontSize, 12);
  assert.equal(storage.normalizeNotesPreferences({ fontSize: 90 }).fontSize, 36);
  assert.equal(storage.normalizeNotesPreferences({ fontSize: Number.NaN }).fontSize, 16);
});

test("malformed persisted values fall back without throwing", () => {
  assert.deepEqual(storage.normalizeNotesPreferences(null), storage.DEFAULT_NOTES_PREFERENCES);
  assert.deepEqual(storage.normalizeNotesPreferences("bad-data"), storage.DEFAULT_NOTES_PREFERENCES);
});
