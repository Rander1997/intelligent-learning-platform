import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const api = await loadTypeScriptModule(
  new URL("../src/lib/pdf-ocr-provider-evidence.ts", import.meta.url),
);

const page = (overrides = {}) => ({
  provider: "sample-ocr",
  pageNumber: 3,
  pageConfidence: { text: 0.97, layout: 0.91, combined: 0.91 },
  regions: [
    { id: "heading", kind: "heading", text: "Unit 1", confidence: { text: 0.99, layout: 0.92, combined: 0.92 } },
    { id: "figure", kind: "figure", text: null, parseStatus: "image_fallback", fallbackReason: "unsupported-structure", sourceImageRef: "page-3-crop-1", bbox: { x: 0.1, y: 0.2, width: 0.4, height: 0.3 } },
    { id: "caption", kind: "caption", text: "Figure 1", parentRegionId: "figure", confidence: { text: 0.98, layout: null, combined: null } },
  ],
  relationships: [
    { id: "caption-link", kind: "caption-of", sourceRegionId: "caption", targetRegionId: "figure" },
  ],
  ...overrides,
});

test("preserves page-level and region-level confidence independently", () => {
  const result = api.normalizePdfOcrProviderPageEvidence(page());
  assert.deepEqual(result.pageConfidence, { text: 0.97, layout: 0.91, combined: 0.91 });
  assert.deepEqual(result.regions[0].confidence, { text: 0.99, layout: 0.92, combined: 0.92 });
  assert.deepEqual(result.regions[2].confidence, { text: 0.98, layout: null, combined: null });
});

test("preserves image fallback metadata and requires a review state", () => {
  const result = api.normalizePdfOcrProviderPageEvidence(page());
  assert.equal(result.status, "review-required");
  assert.equal(result.regions[1].parseStatus, "image_fallback");
  assert.equal(result.regions[1].fallbackReason, "unsupported-structure");
  assert.equal(result.regions[1].sourceImageRef, "page-3-crop-1");
});

test("retains only explicit provider relationships and never infers them from geometry", () => {
  const result = api.normalizePdfOcrProviderPageEvidence(page({
    relationships: [
      { id: "same-link", kind: "caption-of", sourceRegionId: "caption", targetRegionId: "figure" },
      { id: "same-link", kind: "footnote-of", sourceRegionId: "caption", targetRegionId: "figure" },
      { kind: "footnote-of", sourceRegionId: "caption", targetRegionId: "missing" },
      { kind: "caption-of", sourceRegionId: "caption", targetRegionId: "caption" },
    ],
  }));
  assert.equal(result.relationships.length, 1);
  assert.equal(result.relationships[0].evidence, "provider-explicit");
  assert.equal(result.rejectedRelationshipCount, 3);
});

test("preserves provider-declared parent links and clears unresolved parents", () => {
  const result = api.normalizePdfOcrProviderPageEvidence(page({
    regions: [
      { id: "child", kind: "paragraph", text: "Text", parentRegionId: "missing" },
      { id: "self", kind: "paragraph", text: "Text", parentRegionId: "self" },
    ],
    relationships: [],
  }));
  assert.equal(result.regions[0].parentRegionId, null);
  assert.equal(result.regions[1].parentRegionId, null);
  assert.equal(result.warnings.length, 2);
});

test("keeps invalid confidence unknown and discards invalid geometry without losing text", () => {
  const result = api.normalizePdfOcrProviderPageEvidence(page({
    regions: [{
      id: "r1", kind: "table", text: "Original table text",
      confidence: { text: 1.4, layout: 0.8, combined: null },
      bbox: { x: 0.9, y: 0.1, width: 0.2, height: 0.2 },
    }],
    relationships: [],
  }));
  assert.equal(result.regions[0].confidence.text, null);
  assert.equal(result.regions[0].confidence.layout, 0.8);
  assert.equal(result.regions[0].bbox, null);
  assert.equal(result.regions[0].text, "Original table text");
  assert.ok(result.warnings.length >= 2);
});

test("rejects malformed and duplicate region identities", () => {
  const result = api.normalizePdfOcrProviderPageEvidence(page({
    regions: [
      { id: "same", kind: "text", text: "A" },
      { id: "same", kind: "figure", text: "B" },
      { id: "", kind: "text", text: "C" },
    ],
    relationships: [],
  }));
  assert.equal(result.regions.length, 1);
  assert.equal(result.rejectedRegionCount, 2);
});

test("rejects invalid page envelopes and oversized provider payloads", () => {
  assert.throws(() => api.normalizePdfOcrProviderPageEvidence({ provider: "x", pageNumber: 0, regions: [] }), /envelope/);
  assert.throws(() => api.normalizePdfOcrProviderPageEvidence(page({
    regions: Array.from({ length: 2001 }, (_, index) => ({ id: String(index), kind: "text" })),
  })), /region limit/);
  assert.throws(() => api.normalizePdfOcrProviderPageEvidence(page({
    relationships: Array.from({ length: 5001 }, () => ({})),
  })), /relationship limit/);
});

test("keeps unknown provider parse statuses explicit rather than assuming success", () => {
  const result = api.normalizePdfOcrProviderPageEvidence(page({
    regions: [{ id: "r", kind: "text", text: "hello", parseStatus: "some-future-status" }],
    relationships: [],
  }));
  assert.equal(result.regions[0].parseStatus, "unknown");
});


test("breaks cyclic provider-declared region parent chains before traversal", () => {
  const result = api.normalizePdfOcrProviderPageEvidence(page({
    regions: [
      { id: "a", kind: "section", parentRegionId: "b" },
      { id: "b", kind: "paragraph", parentRegionId: "a" },
    ],
    relationships: [],
  }));
  const byId = new Map(result.regions.map((region) => [region.id, region]));
  for (const region of result.regions) {
    const visited = new Set([region.id]);
    let parentId = region.parentRegionId;
    while (parentId) {
      assert.equal(visited.has(parentId), false);
      visited.add(parentId);
      parentId = byId.get(parentId)?.parentRegionId ?? null;
    }
  }
  assert.ok(result.warnings.some((warning) => warning.includes("cycle")));
});

test("retains missing page confidence as unknown and warns on invalid components", () => {
  const result = api.normalizePdfOcrProviderPageEvidence(page({
    pageConfidence: { text: null, layout: 1.5, combined: null },
  }));
  assert.deepEqual(result.pageConfidence, { text: null, layout: null, combined: null });
  assert.ok(result.warnings.some((warning) => warning.includes("Page-level OCR confidence")));
});
