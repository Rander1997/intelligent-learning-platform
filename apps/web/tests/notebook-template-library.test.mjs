import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { indexedDB } from "fake-indexeddb";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

globalThis.indexedDB = indexedDB;
const pageStore = await loadTypeScriptModule(new URL("../src/lib/notebook-page-store.ts", import.meta.url));
const templates = await loadTypeScriptModule(new URL("../src/lib/notebook-templates.ts", import.meta.url));
const learnerStore = await loadTypeScriptModule(new URL("../src/lib/local-learner-store.ts", import.meta.url));
const virtualization = await loadTypeScriptModule(new URL("../src/lib/notebook-page-virtualization.ts", import.meta.url));
const drawingInput = await loadTypeScriptModule(new URL("../src/lib/drawing-input.ts", import.meta.url));

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

function deletePageDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase("rander.notebook.page-content.v1");
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Page database is blocked"));
  });
}

beforeEach(async () => {
  await deletePageDatabase();
  globalThis.window = { localStorage: new MemoryStorage() };
});

test("exposes all 16 templates in the four requested groups", () => {
  assert.equal(templates.NOTEBOOK_TEMPLATES.length, 16);
  assert.deepEqual(templates.NOTEBOOK_TEMPLATE_GROUPS.map((group) => [group.id, group.templates.length]), [
    ["Basic", 4], ["Study", 5], ["Planning", 4], ["Creative", 3],
  ]);
  assert.equal(new Set(templates.NOTEBOOK_TEMPLATES.map((item) => item.id)).size, 16);
});

test("resolves legacy template identifiers without changing saved notebook data", () => {
  assert.equal(templates.getNotebookTemplate("ruled").id, "lined");
  assert.equal(templates.getNotebookTemplate("english").id, "english-four-line");
  assert.equal(templates.getNotebookTemplate("lesson").id, "cornell");
  assert.equal(templates.getNotebookTemplate("unknown"), null);
});

test("migrates only non-empty legacy page content into IndexedDB", async () => {
  const migrated = await pageStore.migrateLegacyNotebookPageMaps({
    drawings: {
      "notebook-a:page:1": [{ id: "stroke-1" }],
      "notebook-a:page:2": [],
      malformed: [{ id: "ignored" }],
    },
    annotations: {
      "notebook-a:page:3": [{ id: "text-1" }],
    },
  });
  assert.equal(migrated, 2);
  const loaded = await pageStore.loadNotebookPageMaps();
  assert.deepEqual(loaded.drawings, { "notebook-a:page:1": [{ id: "stroke-1" }] });
  assert.deepEqual(loaded.annotations, { "notebook-a:page:3": [{ id: "text-1" }] });
});

test("does not overwrite an existing IndexedDB page during a repeated legacy migration", async () => {
  await pageStore.migrateLegacyNotebookPageMaps({
    drawings: { "notebook-a:page:1": [{ id: "newer-ink" }] },
    annotations: {},
  });
  const migrated = await pageStore.migrateLegacyNotebookPageMaps({
    drawings: { "notebook-a:page:1": [{ id: "older-legacy-ink" }] },
    annotations: {},
  });
  assert.equal(migrated, 0);
  const loaded = await pageStore.loadNotebookPageMaps();
  assert.deepEqual(loaded.drawings["notebook-a:page:1"], [{ id: "newer-ink" }]);
});

test("stores non-empty pages and deletes a page record when it becomes empty", async () => {
  await pageStore.saveNotebookPageMaps({
    drawings: { "notebook-b:page:1": [{ id: "stroke-1" }] },
    annotations: { "notebook-b:page:2": [{ id: "shape-1" }] },
  });
  let loaded = await pageStore.loadNotebookPageMaps();
  assert.deepEqual(Object.keys(loaded.drawings), ["notebook-b:page:1"]);
  assert.deepEqual(Object.keys(loaded.annotations), ["notebook-b:page:2"]);

  await pageStore.saveNotebookPageMaps({
    drawings: { "notebook-b:page:1": [] },
    annotations: { "notebook-b:page:2": [] },
  });
  loaded = await pageStore.loadNotebookPageMaps();
  assert.deepEqual(loaded, { drawings: {}, annotations: {} });
});

test("never creates storage records for untouched empty pages", async () => {
  await pageStore.saveNotebookPageMaps({
    drawings: { "notebook-c:page:1": [], "notebook-c:page:100": [] },
    annotations: {},
  });
  assert.deepEqual(await pageStore.loadNotebookPageMaps(), { drawings: {}, annotations: {} });
});

test("every template is accepted by the learner workspace schema with 100 initial pages", () => {
  for (const template of templates.NOTEBOOK_TEMPLATES) {
    const draft = {
      learnerId: learnerStore.getOrCreateLocalLearnerId(),
      notebooks: [{
        id: "template-check", title: template.name, subject: template.subject, meta: "Personal notebook",
        date: "2026-12-28", template: template.id, pageCount: 100,
      }],
      folders: [], drawings: {}, annotations: {}, progress: {},
      activeNotebookId: "template-check", currentPage: 1,
    };
    learnerStore.saveLocalLearnerWorkspace(draft, { preserveBackup: false });
    const loaded = learnerStore.loadLocalLearnerWorkspace([]);
    assert.equal(loaded.notebooks[0].template, template.id);
    assert.equal(loaded.notebooks[0].pageCount, 100);
  }
});

test("virtualizes a 100-page notebook with at most five page shells", () => {
  const first = virtualization.getVirtualizedNotebookPageWindow(100, 1);
  const middle = virtualization.getVirtualizedNotebookPageWindow(100, 50);
  const last = virtualization.getVirtualizedNotebookPageWindow(100, 100);
  assert.deepEqual(first.pageNumbers, [1, 2, 3, 4, 5]);
  assert.deepEqual(middle.pageNumbers, [48, 49, 50, 51, 52]);
  assert.deepEqual(last.pageNumbers, [96, 97, 98, 99, 100]);
  assert.ok(middle.pageNumbers.length <= 5);
});

test("clamps invalid page counts and current page numbers safely", () => {
  assert.deepEqual(virtualization.getVirtualizedNotebookPageWindow(0, 0).pageNumbers, [1]);
  assert.deepEqual(virtualization.getVirtualizedNotebookPageWindow(100, 1000).pageNumbers, [96, 97, 98, 99, 100]);
  assert.deepEqual(virtualization.getVirtualizedNotebookPageWindow(Number.NaN, Number.NaN).pageNumbers, [1]);
});

test("calculates continuous scroll offsets without rendering preceding pages", () => {
  assert.equal(virtualization.getNotebookPageScrollOffset(1, 884, 24), 0);
  assert.equal(virtualization.getNotebookPageScrollOffset(100, 884, 24), 99 * 908);
});

test("every template preserves writing on pages 1 and 100 across a fresh IndexedDB read", async () => {
  const drawings = {};
  const annotations = {};
  for (const template of templates.NOTEBOOK_TEMPLATES) {
    const notebookId = "template-" + template.id;
    drawings[notebookId + ":page:1"] = [{ id: template.id + "-first", points: [{ x: 10, y: 20 }] }];
    drawings[notebookId + ":page:100"] = [{ id: template.id + "-hundred", points: [{ x: 30, y: 40 }] }];
    annotations[notebookId + ":page:1"] = [{ id: template.id + "-note-first" }];
    annotations[notebookId + ":page:100"] = [{ id: template.id + "-note-hundred" }];
  }
  await pageStore.saveNotebookPageMaps({ drawings, annotations });

  // loadNotebookPageMaps opens a new database connection, mirroring a workspace reload.
  const reloaded = await pageStore.loadNotebookPageMaps();
  for (const template of templates.NOTEBOOK_TEMPLATES) {
    const notebookId = "template-" + template.id;
    assert.equal(reloaded.drawings[notebookId + ":page:1"][0].id, template.id + "-first");
    assert.equal(reloaded.drawings[notebookId + ":page:100"][0].id, template.id + "-hundred");
    assert.equal(reloaded.annotations[notebookId + ":page:1"][0].id, template.id + "-note-first");
    assert.equal(reloaded.annotations[notebookId + ":page:100"][0].id, template.id + "-note-hundred");
  }
});

test("writes only changed page records during autosave", async () => {
  const initial = {
    drawings: {
      "notebook-diff:page:1": [{ id: "stroke-one" }],
      "notebook-diff:page:100": [{ id: "stroke-hundred" }],
    },
    annotations: {},
  };
  assert.equal(await pageStore.saveNotebookPageMaps(initial), 2);
  assert.equal(await pageStore.saveNotebookPageMaps(initial), 0);
  const changed = {
    drawings: {
      ...initial.drawings,
      "notebook-diff:page:1": [{ id: "stroke-one", changed: true }],
    },
    annotations: {},
  };
  assert.equal(await pageStore.saveNotebookPageMaps(changed), 1);
  const reloaded = await pageStore.loadNotebookPageMaps();
  assert.equal(reloaded.drawings["notebook-diff:page:1"][0].changed, true);
  assert.equal(reloaded.drawings["notebook-diff:page:100"][0].id, "stroke-hundred");
});

test("accepts Apple Pencil pointer input while allowing finger scrolling", () => {
  assert.equal(drawingInput.shouldAcceptDrawingPointer("pen", true), true);
  assert.equal(drawingInput.shouldAcceptDrawingPointer("touch", true), false);
  assert.equal(drawingInput.shouldAcceptDrawingPointer("mouse", true), true);
});

test("a newer local fallback snapshot replaces an older IndexedDB page record", async () => {
  await pageStore.migrateLegacyNotebookPageMaps({
    drawings: { "notebook-recency:page:1": [{ id: "old-indexeddb" }] },
    annotations: {},
  });
  const migrated = await pageStore.migrateLegacyNotebookPageMaps({
    drawings: { "notebook-recency:page:1": [{ id: "new-local-fallback" }] },
    annotations: {},
  }, Date.now() + 10_000);
  assert.equal(migrated, 1);
  const reloaded = await pageStore.loadNotebookPageMaps();
  assert.equal(reloaded.drawings["notebook-recency:page:1"][0].id, "new-local-fallback");
});

test("normalizes existing notebooks to at least 100 pages without hiding stored pages", () => {
  assert.equal(virtualization.normalizeNotebookPageCount(1), 100);
  assert.equal(virtualization.normalizeNotebookPageCount(100), 100);
  assert.equal(virtualization.normalizeNotebookPageCount(240), 240);
  assert.equal(virtualization.normalizeNotebookPageCount(20, 120), 120);
  assert.equal(virtualization.normalizeNotebookPageCount(900, 900), 900);
  assert.equal(virtualization.normalizeNotebookPageCount(12000, 12000), 12000);
});


test("records local page changes in a compact sync outbox without making network requests", async () => {
  const maps = {
    drawings: { "sync-notebook:page:1": [{ id: "first" }], "sync-notebook:page:100": [{ id: "hundred" }] },
    annotations: {},
  };
  assert.equal(await pageStore.saveNotebookPageMaps(maps), 2);
  const pending = await pageStore.listPendingNotebookPageChanges();
  assert.equal(pending.length, 2);
  assert.ok(pending.every((change) => change.entityType === "notebook-page" && change.operation === "upsert"));
  assert.ok(pending.every((change) => change.revision === 1));
  assert.ok(pending.every((change) => change.payload?.drawings?.length === 1));
  assert.deepEqual(pending.map((change) => change.entityId).sort(), ["sync-notebook:page:1", "sync-notebook:page:100"]);
});

test("compacts queued page edits and protects newer edits from stale acknowledgements", async () => {
  const key = "sync-revision-notebook:page:1";
  await pageStore.saveNotebookPageMaps({ drawings: { [key]: [{ id: "revision-one" }] }, annotations: {} });
  const first = (await pageStore.listPendingNotebookPageChanges())[0];
  await pageStore.saveNotebookPageMaps({ drawings: { [key]: [{ id: "revision-two" }] }, annotations: {} });
  const second = (await pageStore.listPendingNotebookPageChanges())[0];
  assert.equal(second.revision, first.revision + 1);
  assert.equal(await pageStore.acknowledgeNotebookPageChanges([{ entityId: key, revision: first.revision }]), 0);
  assert.equal((await pageStore.listPendingNotebookPageChanges())[0].revision, second.revision);
  assert.equal(await pageStore.acknowledgeNotebookPageChanges([{ entityId: key, revision: second.revision }]), 1);
  assert.deepEqual(await pageStore.listPendingNotebookPageChanges(), []);
});

test("keeps a delete tombstone when a previously saved page becomes empty", async () => {
  const key = "sync-delete-notebook:page:7";
  await pageStore.saveNotebookPageMaps({ drawings: { [key]: [{ id: "ink" }] }, annotations: {} });
  await pageStore.saveNotebookPageMaps({ drawings: { [key]: [] }, annotations: {} });
  const pending = await pageStore.listPendingNotebookPageChanges();
  assert.equal(pending.length, 1);
  assert.equal(pending[0].entityId, key);
  assert.equal(pending[0].operation, "delete");
  assert.equal(pending[0].revision, 2);
  assert.deepEqual(await pageStore.loadNotebookPageMaps(), { drawings: {}, annotations: {} });
});


test("upgrades existing v1 IndexedDB page records without losing content", async () => {
  const request = indexedDB.open("rander.notebook.page-content.v1", 1);
  await new Promise((resolve, reject) => {
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore("pages", { keyPath: "key" });
      store.createIndex("notebookId", "notebookId", { unique: false });
    };
    request.onsuccess = () => {
      const db = request.result;
      const transaction = db.transaction("pages", "readwrite");
      transaction.objectStore("pages").put({
        key: "legacy-v1-notebook:page:100",
        notebookId: "legacy-v1-notebook",
        pageNumber: 100,
        drawings: [{ id: "kept-ink" }],
        annotations: [{ id: "kept-note" }],
        updatedAt: Date.now(),
      });
      transaction.oncomplete = () => { db.close(); resolve(); };
      transaction.onerror = () => reject(transaction.error);
    };
    request.onerror = () => reject(request.error);
  });
  const content = await pageStore.loadNotebookPageMaps();
  assert.equal(content.drawings["legacy-v1-notebook:page:100"][0].id, "kept-ink");
  assert.equal(content.annotations["legacy-v1-notebook:page:100"][0].id, "kept-note");
  const pending = await pageStore.listPendingNotebookPageChanges();
  assert.equal(pending.length, 1);
  assert.equal(pending[0].operation, "upsert");
  assert.equal(pending[0].baseRevision, 0);
  assert.ok(pending[0].originDeviceId);
});

test("accepts notebook metadata with a page count above the former 500-page limit", () => {
  const draft = {
    learnerId: learnerStore.getOrCreateLocalLearnerId(),
    notebooks: [{
      id: "large-notebook", title: "Large notebook", subject: "Math", meta: "Personal notebook",
      date: "2026-12-28", template: "grid", pageCount: 12000,
    }],
    folders: [], drawings: {}, annotations: {}, progress: {},
    activeNotebookId: "large-notebook", currentPage: 12000,
  };
  learnerStore.saveLocalLearnerWorkspace(draft, { preserveBackup: false });
  const loaded = learnerStore.loadLocalLearnerWorkspace([]);
  assert.equal(loaded.notebooks[0].pageCount, 12000);
  assert.equal(loaded.currentPage, 12000);
});


test("retains a lightweight synced tombstone so a recreated page advances its revision", async () => {
  const key = "sync-recreate-notebook:page:4";
  await pageStore.saveNotebookPageMaps({ drawings: { [key]: [{ id: "first-ink" }] }, annotations: {} });
  const first = (await pageStore.listPendingNotebookPageChanges())[0];
  await pageStore.acknowledgeNotebookPageChanges([{ entityId: key, revision: first.revision }]);
  await pageStore.saveNotebookPageMaps({ drawings: { [key]: [] }, annotations: {} });
  const deletion = (await pageStore.listPendingNotebookPageChanges())[0];
  assert.equal(deletion.operation, "delete");
  assert.equal(deletion.baseRevision, first.revision);
  await pageStore.acknowledgeNotebookPageChanges([{ entityId: key, revision: deletion.revision }]);
  assert.deepEqual(await pageStore.loadNotebookPageMaps(), { drawings: {}, annotations: {} });
  await pageStore.saveNotebookPageMaps({ drawings: { [key]: [{ id: "restored-ink" }] }, annotations: {} });
  const recreated = (await pageStore.listPendingNotebookPageChanges())[0];
  assert.equal(recreated.operation, "upsert");
  assert.equal(recreated.revision, deletion.revision + 1);
  assert.equal(recreated.baseRevision, deletion.revision);
});


test("keeps the page thumbnail navigator bounded for very large notebooks", () => {
  assert.equal(virtualization.getNotebookThumbnailPageNumbers(10000, 5000).length, 41);
  assert.equal(virtualization.getNotebookThumbnailPageNumbers(10000, 5000)[20], 5000);
  assert.deepEqual(virtualization.getNotebookThumbnailPageNumbers(10000, 9999).slice(0, 3), [9960, 9961, 9962]);
  assert.deepEqual(virtualization.getNotebookThumbnailPageNumbers(10000, 50, [9, 50, 9000, 9000], true), [9, 50, 9000]);
  const manyBookmarks = Array.from({ length: 1000 }, (_, index) => index + 1);
  const bookmarkWindow = virtualization.getNotebookThumbnailPageNumbers(10000, 900, manyBookmarks, true);
  assert.equal(bookmarkWindow.length, 41);
  assert.ok(bookmarkWindow.includes(900));
});
test("bookmarked thumbnail navigation honors the requested radius", () => {
  const bookmarks = Array.from({ length: 101 }, (_, index) => index + 1);
  const window = virtualization.getNotebookThumbnailPageNumbers(200, 51, bookmarks, true, 5);
  assert.equal(window.length, 11);
  assert.equal(window[5], 51);
  assert.deepEqual(
    virtualization.getNotebookThumbnailPageNumbers(200, 51, bookmarks, true, 1),
    [50, 51, 52]
  );
});
