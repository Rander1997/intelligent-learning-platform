import test from "node:test";
import assert from "node:assert/strict";
import "fake-indexeddb/auto";
import { readFile } from "node:fs/promises";
import { loadTypeScriptModule, loadTypeScriptSource } from "./helpers/load-typescript.mjs";

const typography = await loadTypeScriptModule(new URL("../src/lib/notebook-typography.ts", import.meta.url));
let source = await readFile(new URL("../src/lib/notes/editor/storage.ts", import.meta.url), "utf8");
source = source.replace(
  'import { normalizeNotebookFontSize, normalizeNotebookLineHeight } from "../../notebook-typography";',
  `const DEFAULT_NOTEBOOK_TEXT_STYLE = { fontSize: 16, lineHeight: 1.55 };
const normalizeNotebookFontSize = ${typography.normalizeNotebookFontSize.toString()};
const normalizeNotebookLineHeight = ${typography.normalizeNotebookLineHeight.toString()};`,
);
const storage = await loadTypeScriptSource(source);

function document(subjectId, subjectName, text) {
  const page = { id: "page-" + subjectName, background: "plain", elements: [{
    id: "text-" + subjectName, type: "text", x: 0.1, y: 0.1, width: 0.4, height: 0.05,
    text, fontSize: 18, lineHeight: 1.4, fontWeight: 400, stylePreset: "body",
    color: "#17243b", align: "right", italic: false, underline: false, background: null,
  }] };
  return { schemaVersion: 1, subjectId, subjectName, updatedAt: 1, activePageId: page.id, pages: [page] };
}

test("concurrent saves for one notebook persist the newest requested snapshot", async () => {
  const subjectId = "save-queue-" + Math.random().toString(36).slice(2);
  const snapshots = [
    document(subjectId, "older", "نسخة قديمة"),
    document(subjectId, "middle", "نسخة وسطية"),
    document(subjectId, "newest", "أحدث نسخة"),
  ];

  const results = await Promise.all(snapshots.map((snapshot) => storage.saveDocument(snapshot)));
  assert.ok(results.every((result) => result === "indexeddb" || result === "localstorage"));

  const restored = await storage.loadDocument(subjectId);
  assert.equal(restored.subjectName, "newest");
  assert.equal(restored.pages[0].elements[0].text, "أحدث نسخة");
});

test("save queues are isolated between notebook subjects", async () => {
  const firstId = "save-isolation-a-" + Math.random().toString(36).slice(2);
  const secondId = "save-isolation-b-" + Math.random().toString(36).slice(2);
  await Promise.all([
    storage.saveDocument(document(firstId, "دفتر أ", "محتوى أ")),
    storage.saveDocument(document(secondId, "دفتر ب", "محتوى ب")),
  ]);
  const [first, second] = await Promise.all([
    storage.loadDocument(firstId),
    storage.loadDocument(secondId),
  ]);
  assert.equal(first.subjectName, "دفتر أ");
  assert.equal(second.subjectName, "دفتر ب");
});
