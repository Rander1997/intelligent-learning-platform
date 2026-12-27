import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const adapter = await loadTypeScriptModule(new URL("../src/lib/mathpix-pdf-evidence-adapter.ts", import.meta.url));

const page = (overrides = {}) => ({
  image_id: "pdf-123-4",
  page_confidence: { confidence: 0.84, text_confidence: 0.96, layout_confidence: 0.84 },
  page: 4,
  page_width: 1200,
  page_height: 1600,
  parse_status: "partial_fallback",
  fallback_count: 1,
  lines: [
    {
      id: "heading-1", type: "text", subtype: "section",
      text: "Chapter 1", text_display: "Chapter 1",
      parent_id: null,
      region: { top_left_x: 120, top_left_y: 80, width: 600, height: 70 },
      confidence: 0.9, text_confidence: 0.97, layout_confidence: 0.9,
      parse_status: "parsed",
    },
    {
      id: "table-1", type: "table", text: "", text_display: "\\includegraphics[width=\\textwidth]{https://cdn.mathpix.com/cropped/table-1.jpg}",
      region: { top_left_x: 80, top_left_y: 300, width: 1000, height: 500 },
      confidence: 0, text_confidence: null, layout_confidence: 0,
      parse_status: "image_fallback", fallback_reason: "invalid_structure",
    },
    {
      id: "caption-1", type: "caption", text: "Table 1",
      parent_id: "table-1",
      region: { top_left_x: 100, top_left_y: 820, width: 400, height: 40 },
      confidence: 0.8, text_confidence: 0.9, layout_confidence: 0.8,
    },
  ],
  ...overrides,
});

test("maps documented Mathpix page identity, hierarchy, confidence and normalized pixel geometry", () => {
  const result = adapter.adaptMathpixPdfLinesPage(page());
  assert.equal(result.provider, "mathpix-v3-pdf");
  assert.equal(result.pageNumber, 4);
  assert.equal(result.sourcePageRef, "pdf-123-4");
  assert.deepEqual(result.pageConfidence, { text: 0.96, layout: 0.84, combined: 0.84 });
  assert.equal(result.regions[0].parentRegionId, null);
  assert.deepEqual(result.regions[0].bbox, { x: 0.1, y: 0.05, width: 0.5, height: 0.04375 });
  assert.deepEqual(result.regions[0].confidence, { text: 0.97, layout: 0.9, combined: 0.9 });
});

test("preserves Mathpix image fallback reason and image reference without inventing table text", () => {
  const result = adapter.adaptMathpixPdfLinesPage(page());
  assert.equal(result.regions[1].parseStatus, "image_fallback");
  assert.equal(result.regions[1].fallbackReason, "invalid_structure");
  assert.equal(result.regions[1].sourceImageRef, "https://cdn.mathpix.com/cropped/table-1.jpg");
  assert.equal(result.regions[1].text, "");
  assert.ok(result.warnings.some((warning) => warning.includes("partial_fallback")));
});

test("maps native parent_id as hierarchy but does not invent semantic caption relationships", () => {
  const result = adapter.adaptMathpixPdfLinesPage(page());
  assert.equal(result.regions[2].parentRegionId, "table-1");
  assert.equal(result.relationships.length, 0);
});

test("retains text while dropping malformed pixel geometry", () => {
  const result = adapter.adaptMathpixPdfLinesPage(page({
    lines: [{
      id: "bad-box", type: "text", text: "Keep this text",
      region: { top_left_x: 1190, top_left_y: 1, width: 30, height: 10 },
    }],
  }));
  assert.equal(result.regions[0].text, "Keep this text");
  assert.equal(result.regions[0].bbox, null);
  assert.ok(result.warnings.some((warning) => warning.includes("invalid pixel geometry")));
});

test("rejects malformed page dimensions and excessive line payloads", () => {
  assert.throws(() => adapter.adaptMathpixPdfLinesPage(page({ page_width: 0 })), /Invalid Mathpix/);
  assert.throws(() => adapter.adaptMathpixPdfLinesPage(page({
    lines: Array.from({ length: 2001 }, (_, index) => ({ id: String(index), type: "text", text: "x" })),
  })), /region limit/);
});

test("does not manufacture missing confidence values", () => {
  const result = adapter.adaptMathpixPdfLinesPage(page({
    lines: [{ id: "unknown-score", type: "text", text: "Unknown", confidence: 0.8 }],
  }));
  assert.deepEqual(result.regions[0].confidence, { text: null, layout: null, combined: 0.8 });
});

test("keeps unknown native parse statuses unknown", () => {
  const result = adapter.adaptMathpixPdfLinesPage(page({
    lines: [{ id: "future", type: "text", text: "Future", parse_status: "new-status" }],
  }));
  assert.equal(result.regions[0].parseStatus, "unknown");
});

test("keeps malformed native confidence unknown and exposes a review warning", () => {
  const result = adapter.adaptMathpixPdfLinesPage(page({
    lines: [{
      id: "bad-score", type: "text", text: "Check this",
      confidence: 1.5, text_confidence: -0.2, layout_confidence: null,
    }],
  }));
  assert.deepEqual(result.regions[0].confidence, { text: null, layout: null, combined: null });
  assert.ok(result.warnings.some((warning) => warning.includes("invalid confidence")));
});

test("passes oversized native text to the bounded neutral validator for rejection", () => {
  const result = adapter.adaptMathpixPdfLinesPage(page({
    lines: [{ id: "too-long", type: "text", text: "x".repeat(100001) }],
  }));
  assert.equal(result.regions.length, 0);
  assert.equal(result.rejectedRegionCount, 1);
  assert.ok(result.warnings.some((warning) => warning.includes("oversized Mathpix line")));
});

test("maps documented Mathpix image_id and page_confidence fields without alias assumptions", () => {
  const result = adapter.adaptMathpixPdfLinesPage(page({
    image_id: "page-native-id",
    page_confidence: { confidence: 0.7, text_confidence: null, layout_confidence: 0.7 },
  }));
  assert.equal(result.sourcePageRef, "page-native-id");
  assert.deepEqual(result.pageConfidence, { text: null, layout: 0.7, combined: 0.7 });
});

test("retains null page confidence components and warns on malformed page confidence", () => {
  const result = adapter.adaptMathpixPdfLinesPage(page({
    page_confidence: { confidence: 1.2, text_confidence: null, layout_confidence: 0.5 },
  }));
  assert.deepEqual(result.pageConfidence, { text: null, layout: 0.5, combined: null });
  assert.ok(result.warnings.some((warning) => warning.includes("page-level OCR confidence")));
});

test("extracts Mathpix CDN image fallback references from documented LaTeX text_display", () => {
  const result = adapter.adaptMathpixPdfLinesPage(page());
  assert.match(result.regions[1].sourceImageRef, /^https:\/\/cdn\.mathpix\.com\//);
});
