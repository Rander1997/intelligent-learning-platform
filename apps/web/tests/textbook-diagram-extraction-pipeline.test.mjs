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
  pageNumber: 12,
};
const resolvedPage = {
  authorized: true, sourceKind: "official-curriculum", sourceId: input.sourceId,
  pageNumber: input.pageNumber, pageWidth: 1000, pageHeight: 1400,
  pageImageAssetId: "asset:book12", ocrWords: words,
  lessonBlocks: [{ id: "block-1", title: "Nucleus", body: "The nucleus contains chromatin." }],
};
const resolver = (page = resolvedPage) => ({ async resolveOfficialPage() { return page; } });
const verifier = (result = { approvedNodeIds: ["nucleus", "chromatin"], approvedRelationIds: ["contains"], rejectedIds: [], uncertainIds: [] }) => ({
  verifierId: "independent-semantic-check", async verify(request) {
    assert.equal(request.sourceId, input.sourceId);
    assert.equal(request.pageNumber, input.pageNumber);
    return { ...result, approvedExplanationMappings: [...request.nodes.flatMap((node) => node.explanationBlockIds.map((id) => `node:${node.id}:${id}`)), ...request.relations.flatMap((relation) => relation.explanationBlockIds.map((id) => `relation:${relation.id}:${id}`))] };
  },
});
const proposal = {
  id: "nucleus", kind: "anatomical", title: "Nucleus",
  region: { x: 0.05, y: 0.05, width: 0.5, height: 0.5 },
  nodes: [
    { id: "nucleus", kind: "part", label: "Nucleus", ocrLineIndex: 0, evidenceQuote: "Nucleus",
      shape: [{ x: 0.1, y: 0.12 }, { x: 0.3, y: 0.12 }, { x: 0.3, y: 0.3 }, { x: 0.1, y: 0.3 }], confidence: 0.97, explanationBlockIds: ["block-1"] },
    { id: "chromatin", kind: "part", label: "chromatin", ocrLineIndex: 0, evidenceQuote: "chromatin",
      shape: [{ x: 0.32, y: 0.2 }, { x: 0.4, y: 0.2 }, { x: 0.4, y: 0.3 }, { x: 0.32, y: 0.3 }], confidence: 0.95, explanationBlockIds: ["block-1"] },
  ],
  relations: [{ id: "contains", fromNodeId: "nucleus", toNodeId: "chromatin", kind: "part-of",
    evidenceModality: "text", ocrLineIndex: 0, evidenceQuote: "contains", confidence: 0.95, explanationBlockIds: ["block-1"] }],
};
const provider = (result = proposal) => ({
  providerId: "test-vision-provider",
  async analyzePage(request) {
    assert.equal(request.groundingPolicy, "selected-official-page-only");
    assert.equal(request.pageImageAssetId, resolvedPage.pageImageAssetId);
    return result;
  },
});

test("builds a source-grounded diagram teaching object from a vision proposal", async () => {
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(), resolver(), verifier());
  assert.equal(result.status, "ready-for-teaching");
  assert.equal(result.diagram?.steps.at(-2)?.kind, "active-recall");
  assert.equal(result.diagram?.steps.at(-1)?.kind, "answer-review");
  assert.equal(result.diagram?.sourceId, input.sourceId);
  assert.equal(result.detectedRegion?.width, 0.5);
  assert.deepEqual(result.ocrQuality, { confidence: 0.96, band: "high", lineCount: 1, reviewLineCount: 0 });
});

test("abstains when the vision provider cannot confidently interpret the figure", async () => {
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider({
    abstain: true, abstentionReason: "The labels are unclear.",
  }), resolver(), verifier());
  assert.equal(result.status, "abstained");
  assert.equal(result.diagram, null);
});

test("blocks unsupported OCR labels instead of accepting model-invented names", async () => {
  const invalid = structuredClone(proposal);
  invalid.nodes[0].evidenceQuote = "mitochondria";
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(invalid), resolver(), verifier());
  assert.equal(result.status, "needs-review");
  assert.ok(result.issues.some((item) => item.code === "node-ocr-evidence-mismatch"));
});

test("blocks low OCR confidence before invoking the vision provider", async () => {
  let called = false;
  const weak = { ...input, ocrWords: words.map((word) => ({ ...word, confidence: 0.2 })) };
  const result = await pipeline.extractOfficialTextbookDiagram(weak, {
    providerId: "test", async analyzePage() { called = true; return proposal; },
  }, resolver({ ...resolvedPage, ocrWords: weak.ocrWords }), verifier());
  assert.equal(called, false);
  assert.equal(result.status, "needs-review");
});

test("blocks shapes outside the detected diagram region", async () => {
  const invalid = structuredClone(proposal);
  invalid.nodes[0].shape[0] = { x: 0.9, y: 0.9 };
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(invalid), resolver(), verifier());
  assert.equal(result.status, "needs-review");
  assert.ok(result.issues.some((item) => item.code === "invalid-vision-node"));
});

test("blocks relationships that refer to nodes not present in the detected figure", async () => {
  const invalid = structuredClone(proposal);
  invalid.relations[0].toNodeId = "unknown";
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(invalid), resolver(), verifier());
  assert.equal(result.status, "needs-review");
  assert.ok(result.issues.some((item) => item.code === "unknown-relation-node"));
});

test("rejects external URLs as page image identifiers", async () => {
  await assert.rejects(() => pipeline.extractOfficialTextbookDiagram(input, provider(), resolver({
    ...resolvedPage, pageImageAssetId: "https://outside.example/image.png",
  }), verifier()));
});

test("rejects low-confidence visual semantics even when OCR is strong", async () => {
  const invalid = structuredClone(proposal);
  invalid.nodes[0].confidence = 0.3;
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(invalid), resolver(), verifier());
  assert.equal(result.status, "needs-review");
  assert.ok(result.issues.some((item) => item.code === "low-confidence-node"));
});


test("rejects a personal PDF or an unauthorized curriculum page before calling vision", async () => {
  let called = false;
  await assert.rejects(() => pipeline.extractOfficialTextbookDiagram(input, {
    providerId: "test", async analyzePage() { called = true; return proposal; },
  }, resolver({ ...resolvedPage, authorized: false }), verifier()));
  await assert.rejects(() => pipeline.extractOfficialTextbookDiagram(input, {
    providerId: "test", async analyzePage() { called = true; return proposal; },
  }, resolver({ ...resolvedPage, sourceKind: "personal-upload" }), verifier()));
  assert.equal(called, false);
});

test("does not publish when the independent verifier cannot confirm every node and relation", async () => {
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(), resolver(),
    verifier({ approvedNodeIds: ["nucleus"], approvedRelationIds: [], rejectedIds: [], uncertainIds: ["chromatin"] }));
  assert.equal(result.status, "needs-review");
  assert.equal(result.diagram, null);
  assert.ok(result.issues.some((item) => item.code === "semantic-verification-incomplete"));
});

test("requires an independent semantic verifier and rejects malformed verification output", async () => {
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(), resolver(),
    verifier({ approvedNodeIds: ["nucleus", "chromatin"], approvedRelationIds: [], rejectedIds: [], uncertainIds: [] }));
  assert.equal(result.status, "needs-review");
  assert.equal(result.diagram, null);
});


test("rejects model-selected explanation blocks outside the chosen lesson", async () => {
  const invalid = structuredClone(proposal);
  invalid.nodes[0].explanationBlockIds = ["another-lesson-block"];
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(invalid), resolver(), verifier());
  assert.equal(result.status, "needs-review");
  assert.ok(result.issues.some((item) => item.code === "invalid-vision-node"));
});


test("accepts visual-only relationship evidence for a map route or circuit connection", async () => {
  const visual = structuredClone(proposal);
  visual.relations[0] = {
    id: "contains", fromNodeId: "nucleus", toNodeId: "chromatin", kind: "part-of",
    evidenceModality: "visual",
    evidenceRegion: { x: 0.18, y: 0.18, width: 0.12, height: 0.1 },
    confidence: 0.96, explanationBlockIds: ["block-1"],
  };
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(visual), resolver(), verifier());
  assert.equal(result.status, "ready-for-teaching");
  assert.equal(result.diagram?.marks.find((mark) => mark.kind === "connector")?.relationKind, "part-of");
});

test("rejects visual relationship evidence outside the detected diagram region", async () => {
  const visual = structuredClone(proposal);
  visual.relations[0] = {
    id: "contains", fromNodeId: "nucleus", toNodeId: "chromatin", kind: "part-of",
    evidenceModality: "visual",
    evidenceRegion: { x: 0.8, y: 0.8, width: 0.1, height: 0.1 },
    confidence: 0.96, explanationBlockIds: ["block-1"],
  };
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(visual), resolver(), verifier());
  assert.equal(result.status, "needs-review");
  assert.ok(result.issues.some((item) => item.code === "relation-evidence-mismatch"));
});


test("passes actual authorized lesson text to vision and semantic verification", async () => {
  let visionBlocks = [];
  let verifierBlocks = [];
  const vision = {
    providerId: "lesson-aware-vision",
    async analyzePage(request) { visionBlocks = request.lessonBlocks; return proposal; },
  };
  const semantic = {
    verifierId: "lesson-aware-verifier",
    async verify(request) {
      verifierBlocks = request.lessonBlocks;
      return {
        approvedNodeIds: ["nucleus", "chromatin"], approvedRelationIds: ["contains"],
        rejectedIds: [], uncertainIds: [],
        approvedExplanationMappings: [
          "node:nucleus:block-1", "node:chromatin:block-1", "relation:contains:block-1",
        ],
      };
    },
  };
  const result = await pipeline.extractOfficialTextbookDiagram(input, vision, resolver(), semantic);
  assert.equal(result.status, "ready-for-teaching");
  assert.equal(visionBlocks[0].body, "The nucleus contains chromatin.");
  assert.deepEqual(verifierBlocks, visionBlocks);
});

test("rejects a diagram when the verifier does not approve every part-to-explanation mapping", async () => {
  const semantic = {
    verifierId: "incomplete-mapping-verifier",
    async verify() {
      return {
        approvedNodeIds: ["nucleus", "chromatin"], approvedRelationIds: ["contains"],
        rejectedIds: [], uncertainIds: [],
        approvedExplanationMappings: ["node:nucleus:block-1"],
      };
    },
  };
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(), resolver(), semantic);
  assert.equal(result.status, "needs-review");
  assert.ok(result.issues.some((item) => item.code === "semantic-verification-incomplete"));
});

test("rejects mismatched or missing trusted lesson blocks before calling the vision provider", async () => {
  let called = false;
  const vision = { providerId: "test", async analyzePage() { called = true; return proposal; } };
  await assert.rejects(() => pipeline.extractOfficialTextbookDiagram(input, vision, resolver({
    ...resolvedPage, lessonBlocks: [{ id: "foreign-block", body: "Unrelated content." }],
  }), verifier()));
  assert.equal(called, false);
});


test("rejects duplicate or malformed verifier approvals instead of silently normalizing them", async () => {
  const duplicateVerifier = {
    verifierId: "duplicate-verifier",
    async verify() {
      return {
        approvedNodeIds: ["nucleus", "chromatin", "nucleus"],
        approvedRelationIds: ["contains"], rejectedIds: [], uncertainIds: [],
        approvedExplanationMappings: [
          "node:nucleus:block-1", "node:chromatin:block-1",
          "relation:contains:block-1", null,
        ],
      };
    },
  };
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(), resolver(), duplicateVerifier);
  assert.equal(result.status, "needs-review");
  assert.ok(result.issues.some((item) => item.code === "semantic-verification-incomplete"));
});


test("rejects collapsed diagram polygons with no drawable area", async () => {
  const invalid = structuredClone(proposal);
  invalid.nodes[0].shape = [{x:0.1,y:0.1},{x:0.2,y:0.2},{x:0.3,y:0.3}];
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(invalid), resolver(), verifier());
  assert.equal(result.status, "needs-review");
  assert.ok(result.issues.some((item) => item.code === "invalid-vision-node"));
});

test("rejects self-crossing diagram polygons instead of rendering ambiguous shapes", async () => {
  const invalid = structuredClone(proposal);
  invalid.nodes[0].shape = [
    {x:0.1,y:0.1},{x:0.3,y:0.3},{x:0.1,y:0.3},{x:0.3,y:0.1},
  ];
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(invalid), resolver(), verifier());
  assert.equal(result.status, "needs-review");
  assert.ok(result.issues.some((item) => item.code === "invalid-vision-node"));
});

test("rejects repeated polygon vertices that can collapse a diagram outline", async () => {
  const invalid = structuredClone(proposal);
  invalid.nodes[0].shape = [
    {x:0.1,y:0.1},{x:0.3,y:0.1},{x:0.3,y:0.1},{x:0.1,y:0.3},
  ];
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(invalid), resolver(), verifier());
  assert.equal(result.status, "needs-review");
  assert.ok(result.issues.some((item) => item.code === "invalid-vision-node"));
});


test("bounds the number of lesson blocks before resolving page assets", async () => {
  let resolverCalled = false;
  const oversized = { ...input, lessonBlockIds: Array.from({length:81},(_,index)=>`block-${index}`) };
  await assert.rejects(() => pipeline.extractOfficialTextbookDiagram(oversized, provider(), {
    async resolveOfficialPage() { resolverCalled = true; return resolvedPage; },
  }, verifier()));
  assert.equal(resolverCalled, false);
});

test("rejects implausible page dimensions before calling OCR or vision providers", async () => {
  let visionCalled = false;
  await assert.rejects(() => pipeline.extractOfficialTextbookDiagram(input, {
    providerId: "test", async analyzePage() { visionCalled = true; return proposal; },
  }, resolver({ ...resolvedPage, pageWidth: 100001 }), verifier()));
  assert.equal(visionCalled, false);
});


test("exposes OCR uncertainty to review UI without manufacturing a confidence score", async () => {
  const noScore = words.map((word) => {
    const { confidence, ...rest } = word;
    return rest;
  });
  const result = await pipeline.extractOfficialTextbookDiagram(input, provider(), resolver({
    ...resolvedPage, ocrWords: noScore,
  }), verifier());
  assert.equal(result.status, "needs-review");
  assert.equal(result.ocrQuality.confidence, null);
  assert.equal(result.ocrQuality.band, "unknown");
  assert.equal(result.ocrQuality.lineCount, 1);
  assert.equal(result.ocrQuality.reviewLineCount, 1);
});
