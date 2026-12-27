import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const pipeline = await loadTypeScriptModule(new URL("../src/lib/textbook-diagram-extraction-pipeline.ts", import.meta.url));
const words = [
  { text: "Nucleus", x: 0.1, y: 0.1, width: 0.08, height: 0.02, confidence: 0.96, direction: "ltr" },
  { text: "contains", x: 0.2, y: 0.1, width: 0.08, height: 0.02, confidence: 0.96, direction: "ltr" },
  { text: "chromatin", x: 0.29, y: 0.1, width: 0.1, height: 0.02, confidence: 0.96, direction: "ltr" },
];
const input = {
  lessonId: "lesson-1", lessonBlockIds: ["block-1"], sourceId: "official-book",
  pageNumber: 12, pageWidth: 1000, pageHeight: 1400, pageImageAssetId: "asset:book12",
  ocrWords: words,
};
const proposal = {
  id: "nucleus", kind: "anatomical", title: "Nucleus",
  region: { x: 0.05, y: 0.05, width: 0.5, height: 0.5 },
  nodes: [
    { id: "nucleus", kind: "part", label: "Nucleus", ocrLineIndex: 0, evidenceQuote: "Nucleus",
      shape: [{ x: 0.1, y: 0.12 }, { x: 0.3, y: 0.12 }, { x: 0.3, y: 0.3 }, { x: 0.1, y: 0.3 }], confidence: 0.97 },
    { id: "chromatin", kind: "part", label: "chromatin", ocrLineIndex: 0, evidenceQuote: "chromatin",
      shape: [{ x: 0.32, y: 0.2 }, { x: 0.4, y: 0.2 }, { x: 0.4, y: 0.3 }, { x: 0.32, y: 0.3 }], confidence: 0.95 },
  ],
  relations: [{ id: "contains", fromNodeId: "nucleus", toNodeId: "chromatin", kind: "part-of",
    ocrLineIndex: 0, evidenceQuote: "contains", confidence: 0.95 }],
};
const provider = (result = proposal) => ({
  providerId: "test-vision-provider",
  async analyzePage(request) {
    assert.equal(request.groundingPolicy, "selected-official-page-only");
    assert.equal(request.pageImageAssetId, input.pageImageAssetId);
    return result;
  },
});

test("builds a source-grounded diagram teaching object from a vision proposal", async () => {
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider());
  assert.equal(result.status, "ready-for-teaching");
  assert.equal(result.diagram?.steps.at(-1)?.kind, "active-recall");
  assert.equal(result.diagram?.sourceId, input.sourceId);
  assert.equal(result.detectedRegion?.width, 0.5);
});

test("abstains when the vision provider cannot confidently interpret the figure", async () => {
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider({
    abstain: true, abstentionReason: "The labels are unclear.",
  }));
  assert.equal(result.status, "abstained");
  assert.equal(result.diagram, null);
});

test("blocks unsupported OCR labels instead of accepting model-invented names", async () => {
  const invalid = structuredClone(proposal);
  invalid.nodes[0].evidenceQuote = "mitochondria";
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(invalid));
  assert.equal(result.status, "needs-review");
  assert.ok(result.issues.some((item) => item.code === "node-ocr-evidence-mismatch"));
});

test("blocks low OCR confidence before invoking the vision provider", async () => {
  let called = false;
  const weak = { ...input, ocrWords: words.map((word) => ({ ...word, confidence: 0.2 })) };
  const result = await pipeline.extractOfficialTextbookDiagram(weak, {
    providerId: "test", async analyzePage() { called = true; return proposal; },
  });
  assert.equal(called, false);
  assert.equal(result.status, "needs-review");
});

test("blocks shapes outside the detected diagram region", async () => {
  const invalid = structuredClone(proposal);
  invalid.nodes[0].shape[0] = { x: 0.9, y: 0.9 };
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(invalid));
  assert.equal(result.status, "needs-review");
  assert.ok(result.issues.some((item) => item.code === "invalid-vision-node"));
});

test("blocks relationships that refer to nodes not present in the detected figure", async () => {
  const invalid = structuredClone(proposal);
  invalid.relations[0].toNodeId = "unknown";
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(invalid));
  assert.equal(result.status, "needs-review");
  assert.ok(result.issues.some((item) => item.code === "unknown-relation-node"));
});

test("rejects external URLs as page image identifiers", async () => {
  await assert.rejects(() => pipeline.extractOfficialTextbookDiagram({
    ...input, pageImageAssetId: "https://outside.example/image.png",
  }, provider()));
});

test("rejects low-confidence visual semantics even when OCR is strong", async () => {
  const invalid = structuredClone(proposal);
  invalid.nodes[0].confidence = 0.3;
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(invalid));
  assert.equal(result.status, "needs-review");
  assert.ok(result.issues.some((item) => item.code === "low-confidence-node"));
});
