import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const store = await loadTypeScriptModule(new URL("../src/lib/local-learner-store.ts", import.meta.url));

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

beforeEach(() => {
  globalThis.window = { localStorage: new MemoryStorage() };
});

function workspace(title = "دفتر الاختبار") {
  return {
    learnerId: store.getOrCreateLocalLearnerId(),
    notebooks: [{ id: "notebook-1", title, subject: "science", meta: "", date: "2026-12-26", pageCount: 3 }],
    folders: [],
    drawings: {},
    annotations: {},
    progress: {},
    activeNotebookId: "notebook-1",
    currentPage: 1,
  };
}

test("round-trips a valid learner workspace", () => {
  const draft = workspace();
  store.saveLocalLearnerWorkspace(draft);
  const loaded = store.loadLocalLearnerWorkspace([]);
  assert.equal(loaded.learnerId, draft.learnerId);
  assert.equal(loaded.notebooks[0].title, "دفتر الاختبار");
  assert.equal(loaded.activeNotebookId, "notebook-1");
});

test("rejects an invalid save without replacing the committed workspace", () => {
  const first = workspace("النسخة السليمة");
  store.saveLocalLearnerWorkspace(first);
  const invalid = { ...workspace("نسخة تالفة"), currentPage: 4 };
  assert.throws(() => store.saveLocalLearnerWorkspace(invalid), /لم تُحفظ مساحة الدراسة/);
  assert.equal(store.loadLocalLearnerWorkspace([]).notebooks[0].title, "النسخة السليمة");
});

test("preserves malformed raw workspace data for recovery", () => {
  const raw = "{broken-json";
  globalThis.window.localStorage.setItem("rander.learner-workspace.v1", raw);
  store.loadLocalLearnerWorkspace([]);
  assert.equal(store.getLocalWorkspaceRecovery(), raw);
});

test("restores a validated backup and preserves the displaced current snapshot", () => {
  store.saveLocalLearnerWorkspace(workspace("النسخة الأولى"));
  store.saveLocalLearnerWorkspace(workspace("النسخة الثانية"));
  store.restoreLocalWorkspaceBackup();
  assert.equal(store.loadLocalLearnerWorkspace([]).notebooks[0].title, "النسخة الأولى");
  assert.equal(JSON.parse(store.getLocalWorkspaceBackup()).notebooks[0].title, "النسخة الثانية");
});\n
test("persists optional note typography while keeping legacy annotations compatible", () => {
  const draft = workspace();
  draft.annotations = {
    "notebook-1:page:1": [
      { id: "legacy", type: "text", x: 10, y: 12, text: "نص قديم", fontSize: 16, color: "#26334d" },
      { id: "styled", type: "text", x: 20, y: 24, text: "عنوان", fontSize: 24, color: "#26334d", stylePreset: "heading", lineHeight: 1.4, fontWeight: 600 },
    ],
  };
  store.saveLocalLearnerWorkspace(draft);
  const loaded = store.loadLocalLearnerWorkspace([]);
  const annotations = loaded.annotations["notebook-1:page:1"];
  assert.equal(annotations.length, 2);
  assert.equal(annotations[0].fontSize, 16);
  assert.equal(annotations[1].stylePreset, "heading");
  assert.equal(annotations[1].lineHeight, 1.4);
  assert.equal(annotations[1].fontWeight, 600);
});
test("rejects unsafe typography metadata without replacing saved workspace", () => {
  const valid = workspace("سجل سليم");
  store.saveLocalLearnerWorkspace(valid);
  const invalid = workspace("سجل غير صالح");
  invalid.annotations = {
    "notebook-1:page:1": [
      { id: "bad", type: "text", x: 10, y: 10, text: "نص", fontSize: 16, color: "#000", lineHeight: 8 },
    ],
  };
  assert.throws(() => store.saveLocalLearnerWorkspace(invalid), /لم تُحفظ مساحة الدراسة/);
  assert.equal(store.loadLocalLearnerWorkspace([]).notebooks[0].title, "سجل سليم");
});
