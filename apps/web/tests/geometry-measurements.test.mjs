import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const geometry = await loadTypeScriptModule(new URL("../src/lib/geometry-measurements.ts", import.meta.url));

test("geometry explanations use ASCII step numbers in Arabic output", () => {
  const result = geometry.analyzePolygon([
    { x: 0, y: 0 },
    { x: 4, y: 0 },
    { x: 0, y: 3 },
  ]);
  assert.ok(result);
  assert.ok(result.steps.some(step => step.includes("الخطوة 1:")));
  assert.ok(result.steps.some(step => step.includes("الخطوة 10:")));
  assert.ok(result.steps.every(step => !/[\u0660-\u0669\u06F0-\u06F9]/u.test(step)));
  assert.ok(result.steps.some(step => step.includes("÷ 2")));
});
