import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const store = await loadTypeScriptModule(new URL("../../src/lib/local-learner-store.ts", import.meta.url));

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
});
