import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const merge = await loadTypeScriptModule(new URL("../src/lib/learner-cloud-sync-core.ts", import.meta.url));

function notebook(id, title, lastActivityAt) {
  return {
    id,
    title,
    subject: "science",
    meta: "الصف السادس",
    date: "2026-12-01",
    createdAt: "2026-12-01T08:00:00.000Z",
    lastActivityAt,
    pageCount: 20,
  };
}

function folder(id, title, createdAt) {
  return { id, title, color: "#6d86aa", createdAt };
}

function payload(overrides = {}) {
  return {
    notebooks: [],
    folders: [],
    progress: {},
    activeNotebookId: "",
    currentPage: 1,
    updatedAt: "2026-12-01T08:00:00.000Z",
    ...overrides,
  };
}

test("workspace merge retains notebooks and folders independently from both devices", () => {
  const local = payload({
    notebooks: [notebook("local-book", "دفتر الجهاز الأول", "2026-12-05T10:00:00.000Z")],
    folders: [folder("local-folder", "المجلد المحلي", "2026-12-01T08:00:00.000Z")],
    activeNotebookId: "local-book",
  });
  const remote = payload({
    notebooks: [notebook("remote-book", "دفتر الجهاز الثاني", "2026-12-06T10:00:00.000Z")],
    folders: [folder("remote-folder", "المجلد السحابي", "2026-12-02T08:00:00.000Z")],
    activeNotebookId: "remote-book",
    updatedAt: "2026-12-06T10:00:00.000Z",
  });

  const result = merge.mergeLearnerWorkspacePayload(local, remote);
  assert.deepEqual(result.payload.notebooks.map((item) => item.id).sort(), ["local-book", "remote-book"]);
  assert.deepEqual(result.payload.folders.map((item) => item.id).sort(), ["local-folder", "remote-folder"]);
  assert.equal(result.payload.activeNotebookId, "remote-book");
  assert.equal(result.conflicts, 0);
});

test("newer activity for the same notebook wins without removing other notebook records", () => {
  const local = payload({
    notebooks: [
      notebook("shared", "عنوان محلي أحدث", "2026-12-09T10:00:00.000Z"),
      notebook("local-only", "محلي فقط", "2026-12-03T10:00:00.000Z"),
    ],
  });
  const remote = payload({
    notebooks: [
      notebook("shared", "عنوان سحابي أقدم", "2026-12-08T10:00:00.000Z"),
      notebook("remote-only", "سحابي فقط", "2026-12-04T10:00:00.000Z"),
    ],
  });

  const result = merge.mergeLearnerWorkspacePayload(local, remote);
  assert.equal(result.payload.notebooks.find((item) => item.id === "shared").title, "عنوان محلي أحدث");
  assert.equal(result.payload.notebooks.some((item) => item.id === "local-only"), true);
  assert.equal(result.payload.notebooks.some((item) => item.id === "remote-only"), true);
});

test("same-timestamp divergent notebook edits are retained as a conflict", () => {
  const time = "2026-12-08T12:00:00.000Z";
  const local = payload({ notebooks: [notebook("same", "تعديل محلي", time)] });
  const remote = payload({ notebooks: [notebook("same", "تعديل سحابي", time)] });

  const result = merge.mergeLearnerWorkspacePayload(local, remote);
  assert.equal(result.conflicts, 1);
  assert.equal(result.payload.notebooks[0].title, "تعديل محلي");
});

test("progress is merged independently by its last-opened timestamp", () => {
  const local = payload({
    progress: {
      localBook: { lastPage: 7, visitedPages: [1, 2, 7], lastOpenedAt: "2026-12-09T12:00:00.000Z" },
      remoteBook: { lastPage: 2, visitedPages: [1, 2], lastOpenedAt: "2026-12-07T12:00:00.000Z" },
    },
  });
  const remote = payload({
    progress: {
      localBook: { lastPage: 3, visitedPages: [1, 3], lastOpenedAt: "2026-12-08T12:00:00.000Z" },
      remoteBook: { lastPage: 5, visitedPages: [1, 2, 5], lastOpenedAt: "2026-12-10T12:00:00.000Z" },
    },
  });

  const result = merge.mergeLearnerWorkspacePayload(local, remote);
  assert.equal(result.payload.progress.localBook.lastPage, 7);
  assert.equal(result.payload.progress.remoteBook.lastPage, 5);
});

test("identical repeated workspace merges do not manufacture newer update times", () => {
  const local = payload({
    notebooks: [notebook("book", "عنوان", "2026-12-05T10:00:00.000Z")],
    updatedAt: "2026-12-05T10:00:00.000Z",
  });
  const remote = payload({
    notebooks: [notebook("book", "عنوان", "2026-12-05T10:00:00.000Z")],
    updatedAt: "2026-12-04T10:00:00.000Z",
  });

  const first = merge.mergeLearnerWorkspacePayload(local, remote);
  const second = merge.mergeLearnerWorkspacePayload(local, first.payload);
  assert.equal(second.payload.updatedAt, first.payload.updatedAt);
  assert.equal(second.conflicts, 0);
});
