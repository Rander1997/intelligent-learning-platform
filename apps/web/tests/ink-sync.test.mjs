import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const { inkHash, inkRecordId, parseInkRecordId, planInkPage, stableInk } =
  await loadTypeScriptModule(new URL("../src/lib/ink-sync-core.ts", import.meta.url));

const a = { t: "ball", q: [[1, 2, 0.5]] };
const b = { t: "ball", q: [[3, 4, 0.5]] };
const base = (items, revision = 1) => ({ revision, hash: inkHash(items) });

test("key order from the database does not look like an edit", () => {
  assert.equal(stableInk({ a: 1, b: 2 }), stableInk({ b: 2, a: 1 }));
});

test("new ink is pushed and a new device pulls it", () => {
  assert.equal(planInkPage([a], undefined, undefined).action, "push");
  assert.equal(planInkPage([], { items: [a], revision: 1 }, undefined).action, "pull");
  assert.equal(planInkPage([], undefined, undefined).action, "none");
});

test("only the side that changed wins", () => {
  assert.equal(planInkPage([a, b], { items: [a], revision: 1 }, base([a])).action, "push");
  assert.equal(planInkPage([a], { items: [a, b], revision: 2 }, base([a])).action, "pull");
  assert.equal(planInkPage([], { items: [a], revision: 1 }, base([a])).action, "push", "erasing a page is an edit");
});

test("edits on both devices keep all ink", () => {
  const plan = planInkPage([a], { items: [b], revision: 2 }, base([]));
  assert.equal(plan.action, "merge");
  assert.deepEqual(plan.items, [a, b]);
});

test("record ids round trip and never look like library notebook pages", () => {
  assert.deepEqual(parseInkRecordId(inkRecordId("nb-note-1", 0)), { key: "nb-note-1", page: 0 });
  assert.equal(parseInkRecordId("note-1:page:2"), null);
  assert.doesNotMatch(inkRecordId("nb-x", 3), /:page:/);
});
