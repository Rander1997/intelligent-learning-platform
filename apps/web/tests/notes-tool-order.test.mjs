import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const { normalizeToolOrder } = await loadTypeScriptModule(new URL("../src/lib/notes/editor/tool-order.ts", import.meta.url));
const defaults = ["select", "lasso", "text", "pen", "eraser"];

test("restores a saved order while appending tools missing from older preferences", () => {
  assert.deepEqual(normalizeToolOrder(["pen", "select"], defaults), ["pen", "select", "lasso", "text", "eraser"]);
});

test("removes duplicate and unknown entries from corrupted preferences", () => {
  assert.deepEqual(normalizeToolOrder(["pen", "pen", "unknown", 7, "eraser", "select", "select"], defaults), ["pen", "eraser", "select", "lasso", "text"]);
});

test("falls back to the full default order for empty or non-array values", () => {
  assert.deepEqual(normalizeToolOrder([], defaults), defaults);
  assert.deepEqual(normalizeToolOrder(null, defaults), defaults);
  assert.deepEqual(normalizeToolOrder("pen", defaults), defaults);
});

test("does not mutate the caller's saved array or default order", () => {
  const saved = ["eraser", "pen", "eraser"];
  const originalDefaults = [...defaults];
  normalizeToolOrder(saved, defaults);
  assert.deepEqual(saved, ["eraser", "pen", "eraser"]);
  assert.deepEqual(defaults, originalDefaults);
});
