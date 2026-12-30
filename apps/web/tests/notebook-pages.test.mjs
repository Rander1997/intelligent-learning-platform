import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const pages = await loadTypeScriptModule(new URL("../src/lib/notebook-pages.ts", import.meta.url));

test("page duplication isolates nested mutable page data", () => {
  const original = { "book-a:page:1": [{ points: [1, 2] }] };
  const duplicated = pages.duplicateNotebookPage(original, "book-a", 1, 2);
  assert.notEqual(duplicated["book-a:page:2"], original["book-a:page:1"]);
  assert.notEqual(duplicated["book-a:page:2"][0], original["book-a:page:1"][0]);
  duplicated["book-a:page:2"][0].points.push(3);
  assert.deepEqual(original["book-a:page:1"][0].points, [1, 2]);
});

test("invalid page numbers never create or remap page records", () => {
  const original = { "book-a:page:1": [{ value: "keep" }], "book-a:page:2": [{ value: "also keep" }] };
  assert.equal(pages.duplicateNotebookPage(original, "book-a", 0, 3), original);
  assert.equal(pages.duplicateNotebookPage(original, "book-a", 1.5, 3), original);
  assert.equal(pages.deleteNotebookPage(original, "book-a", 0), original);
  assert.equal(pages.moveNotebookPage(original, "book-a", 2, 1.5, 2), original);
  assert.equal(pages.moveNotebookPage(original, "book-a", 2, 1, 3), original);
});

test("moving and deleting page titles preserve non-page metadata keys", () => {
  const titles = { "1": "First", "2": "Second", locale: "ar" };
  const moved = pages.movePageTitles(titles, 2, 1, 2);
  assert.deepEqual(moved, { "2": "First", "1": "Second", locale: "ar" });
  const deleted = pages.deletePageTitle(titles, 1);
  assert.deepEqual(deleted, { "1": "Second", locale: "ar" });
});

test("invalid title operations are no-ops", () => {
  const titles = { "1": "First", "2": "Second" };
  assert.equal(pages.movePageTitles(titles, 2, 1, 3), titles);
  assert.equal(pages.movePageTitles(titles, 2, 1.5, 2), titles);
  assert.equal(pages.deletePageTitle(titles, 0), titles);
});

test("page duplication never overwrites an existing target page", () => {
  const source = [{ value: "source" }];
  const target = [{ value: "target" }];
  const original = { "book-a:page:1": source, "book-a:page:2": target };
  const result = pages.duplicateNotebookPage(original, "book-a", 1, 2);
  assert.equal(result, original);
  assert.equal(result["book-a:page:2"], target);
  assert.equal(result["book-a:page:2"][0].value, "target");
});

test("deleting a page preserves malformed page-like metadata keys", () => {
  const original = {
    "book-a:page:1": [{ value: "remove" }],
    "book-a:page:invalid": [{ value: "keep" }],
    "book-a:page:0": [{ value: "keep-zero" }]
  };
  const result = pages.deleteNotebookPage(original, "book-a", 1);
  assert.deepEqual(result, {
    "book-a:page:invalid": [{ value: "keep" }],
    "book-a:page:0": [{ value: "keep-zero" }]
  });
});
test("non-canonical numeric-looking page keys are preserved as metadata", () => {
  const original = {
    "book-a:page:1": [{ value: "page" }],
    "book-a:page:1e2": [{ value: "exponent-key" }],
    "book-a:page:01": [{ value: "leading-zero-key" }]
  };
  const deleted = pages.deleteNotebookPage(original, "book-a", 1);
  assert.deepEqual(deleted, {
    "book-a:page:1e2": [{ value: "exponent-key" }],
    "book-a:page:01": [{ value: "leading-zero-key" }]
  });
});
