import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const api = await loadTypeScriptModule(new URL("../src/lib/ocr-confidence.ts", import.meta.url));

test("normalizes Tesseract percentages to the lesson metadata 0–1 scale", () => {
  assert.equal(api.normalizeOcrConfidence(0), 0);
  assert.equal(api.normalizeOcrConfidence(85), 0.85);
  assert.equal(api.normalizeOcrConfidence(99.99), 0.9999);
  assert.equal(api.normalizeOcrConfidence(100), 1);
});

test("rejects invalid Tesseract confidence values", () => {
  for (const value of [-0.1, 100.1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => api.normalizeOcrConfidence(value));
  }
});

test("formats normalized confidence for the reviewer interface", () => {
  assert.equal(api.formatOcrConfidence(0.85), "85%");
  assert.equal(api.formatOcrConfidence(0.999), "100%");
});

test("rejects unnormalized confidence in the display formatter", () => {
  assert.throws(() => api.formatOcrConfidence(85));
});
