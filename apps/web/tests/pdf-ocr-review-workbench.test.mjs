import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const review = await loadTypeScriptModule(new URL("../src/lib/pdf-ocr-review.ts", import.meta.url));
const workbench = await loadTypeScriptModule(new URL("../src/lib/pdf-ocr-review-workbench.ts", import.meta.url));

const evidence = {
  provider: "mathpix-v3-pdf",
  pageNumber: 4,
  sourcePageRef: "official-page-4-image",
  pageConfidence: { text: 0.62, layout: 0.88, combined: 0.62 },
  regions: [
    { id: "heading", kind: "heading", text: "Unit 1", bbox: { x: 0.1, y: 0.1, width: 0.4, height: 0.08 }, confidence: { text: 0.98, layout: 0.97, combined: 0.97 }, parseStatus: "parsed" },
    { id: "paragraph", kind: "text", text: "Original OCR text", bbox: { x: 0.1, y: 0.25, width: 0.8, height: 0.2 }, confidence: { text: 0.52, layout: 0.9, combined: 0.52 }, parseStatus: "parsed" },
    { id: "table", kind: "table", text: null, bbox: null, confidence: { text: null, layout: 0, combined: 0 }, parseStatus: "image_fallback", fallbackReason: "invalid_structure", sourceImageRef: "table-crop-4" },
  ],
  relationships: [],
};
const makeSession = () => review.createPdfOcrReviewSession(evidence, "workbench-4", "2026-12-27T09:00:00.000Z");
const decide = (session, eventId, change) => review.appendPdfOcrReviewDecision(session, {
  eventId, actorId: "teacher-1", occurredAt: "2026-12-27T10:00:00.000Z",
  reason: "Reviewed the region against the original page image.",
  decision: "accepted", change,
});

test("builds a source-linked region workbench and prioritizes failed image fallbacks", () => {
  const model = workbench.buildPdfOcrReviewWorkbenchModel(makeSession());
  assert.equal(model.sourcePageRef, "official-page-4-image");
  assert.equal(model.pageNumber, 4);
  assert.equal(model.totalRegionCount, 3);
  assert.equal(model.pendingCount, 3);
  assert.equal(model.canConfirm, false);
  assert.deepEqual(model.regions.map((region) => region.id), ["table", "paragraph", "heading"]);
  assert.equal(model.regions[0].priority, "critical");
  assert.equal(model.regions[1].priority, "high");
  assert.equal(model.regions[2].priority, "standard");
});

test("shows original and corrected text side by side without mutating the OCR snapshot", () => {
  let session = makeSession();
  session = decide(session, "fix-paragraph", {
    type: "replace-text", regionId: "paragraph", value: "Corrected paragraph",
  });
  const model = workbench.buildPdfOcrReviewWorkbenchModel(session);
  const paragraph = model.regions.find((region) => region.id === "paragraph");
  assert.equal(paragraph.originalText, "Original OCR text");
  assert.equal(paragraph.currentText, "Corrected paragraph");
  assert.equal(paragraph.textCorrected, true);
  assert.equal(session.original.regions[1].text, "Original OCR text");
});

test("reports verified, excluded and pending counts and only enables confirmation when all regions are reviewed", () => {
  let session = makeSession();
  session = decide(session, "review-heading", {
    type: "review-region", regionId: "heading", disposition: "verified",
  });
  session = decide(session, "exclude-table", {
    type: "review-region", regionId: "table", disposition: "excluded",
  });
  let model = workbench.buildPdfOcrReviewWorkbenchModel(session);
  assert.equal(model.verifiedCount, 1);
  assert.equal(model.excludedCount, 1);
  assert.equal(model.pendingCount, 1);
  assert.equal(model.canConfirm, false);
  session = decide(session, "review-paragraph", {
    type: "review-region", regionId: "paragraph", disposition: "verified",
  });
  model = workbench.buildPdfOcrReviewWorkbenchModel(session);
  assert.equal(model.pendingCount, 0);
  assert.equal(model.canConfirm, true);
});

test("does not mistake a completed review for permission to confirm again", () => {
  let session = makeSession();
  for (const regionId of ["heading", "paragraph", "table"]) {
    session = decide(session, `review-${regionId}`, {
      type: "review-region", regionId, disposition: regionId === "table" ? "excluded" : "verified",
    });
  }
  session = decide(session, "confirm", { type: "confirm-review" });
  const model = workbench.buildPdfOcrReviewWorkbenchModel(session);
  assert.equal(model.reviewConfirmed, true);
  assert.equal(model.canConfirm, false);
  assert.equal(model.pendingCount, 0);
});

test("keeps confirmation disabled when OCR provider regions were rejected", () => {
  const raw = { ...evidence, regions: [...evidence.regions, { ...evidence.regions[0] }] };
  let session = review.createPdfOcrReviewSession(raw, "workbench-rejected", "2026-12-27T09:00:00.000Z");
  for (const region of session.original.regions) {
    session = decide(session, `review-${region.id}`, {
      type: "review-region", regionId: region.id, disposition: "verified",
    });
  }
  const model = workbench.buildPdfOcrReviewWorkbenchModel(session);
  assert.equal(model.pendingCount, 0);
  assert.equal(model.unresolvedProviderRegionCount, 1);
  assert.equal(model.canConfirm, false);
});

test("exposes accepted and rejected decisions in an ordered audit timeline", () => {
  let session = makeSession();
  session = review.appendPdfOcrReviewDecision(session, {
    eventId: "accepted-correction", actorId: "teacher-1",
    occurredAt: "2026-12-27T10:00:00.000Z",
    reason: "Compared against the scan.",
    decision: "accepted",
    change: { type: "replace-text", regionId: "paragraph", value: "Corrected paragraph" },
  });
  session = review.appendPdfOcrReviewDecision(session, {
    eventId: "rejected-kind", actorId: "teacher-2",
    occurredAt: "2026-12-27T10:05:00.000Z",
    reason: "The proposed type does not match the page.",
    decision: "rejected",
    change: { type: "set-kind", regionId: "paragraph", value: "heading" },
  });
  const model = workbench.buildPdfOcrReviewWorkbenchModel(session);
  assert.deepEqual(model.auditTimeline.map((entry) => entry.eventId), ["accepted-correction", "rejected-kind"]);
  assert.equal(model.auditTimeline[0].decision, "accepted");
  assert.equal(model.auditTimeline[0].regionIds[0], "paragraph");
  assert.equal(model.auditTimeline[1].decision, "rejected");
  assert.equal(model.auditTimeline[1].actorId, "teacher-2");
  assert.equal(model.auditTimeline[1].reason, "The proposed type does not match the page.");
});

test("exposes source reading order separately from confidence-prioritized review order", () => {
  let session = makeSession();
  session = decide(session, "move-caption", {
    type: "move-region", regionId: "paragraph", targetIndex: 2,
  });
  const model = workbench.buildPdfOcrReviewWorkbenchModel(session);
  const paragraph = model.regions.find((region) => region.id === "paragraph");
  const heading = model.regions.find((region) => region.id === "heading");
  assert.equal(heading.sourceOrder, 0);
  assert.equal(paragraph.sourceOrder, 2);
  assert.deepEqual(model.auditTimeline[0].regionIds, ["paragraph", "table"]);
});


test("reports geometry, fallback, unknown-confidence and priority triage counts", () => {
  const model = workbench.buildPdfOcrReviewWorkbenchModel(makeSession());
  assert.equal(model.missingGeometryCount, 1);
  assert.equal(model.fallbackCount, 1);
  assert.equal(model.failedCount, 0);
  assert.equal(model.unknownConfidenceCount, 1);
  assert.deepEqual(model.priorityCounts, { critical: 1, high: 1, medium: 0, standard: 1 });
});

test("audit timeline lists both endpoints when a relationship is removed", () => {
  const linkedEvidence = {
    ...evidence,
    relationships: [{
      id: "caption-link", kind: "caption-of",
      sourceRegionId: "paragraph", targetRegionId: "heading",
    }],
  };
  let session = review.createPdfOcrReviewSession(
    linkedEvidence, "workbench-remove-link", "2026-12-27T09:00:00.000Z",
  );
  session = decide(session, "remove-caption-link", {
    type: "remove-relationship", relationshipId: "caption-link",
  });
  const entry = workbench.buildPdfOcrReviewAuditTimeline(session)[0];
  assert.deepEqual(entry.regionIds, ["paragraph", "heading"]);
});

test("audit timeline records old and new parents and every region affected by reading-order moves", () => {
  let session = makeSession();
  session = decide(session, "set-paragraph-parent", {
    type: "set-parent", regionId: "paragraph", parentRegionId: "heading",
  });
  session = decide(session, "move-table-to-start", {
    type: "move-region", regionId: "table", targetIndex: 0,
  });
  const timeline = workbench.buildPdfOcrReviewAuditTimeline(session);
  assert.deepEqual(timeline[0].regionIds, ["paragraph", "heading"]);
  assert.deepEqual(timeline[1].regionIds, ["heading", "paragraph", "table"]);
});

test("rejected relationship and reading-order proposals do not mutate later audit context", () => {
  const linkedEvidence = {
    ...evidence,
    relationships: [{
      id: "caption-link", kind: "caption-of",
      sourceRegionId: "paragraph", targetRegionId: "heading",
    }],
  };
  let session = review.createPdfOcrReviewSession(
    linkedEvidence, "workbench-rejected-context", "2026-12-27T09:00:00.000Z",
  );
  session = review.appendPdfOcrReviewDecision(session, {
    eventId: "reject-remove-link", actorId: "teacher-1",
    occurredAt: "2026-12-27T10:00:00.000Z",
    reason: "Keep the provider relation pending further inspection.",
    decision: "rejected",
    change: { type: "remove-relationship", relationshipId: "caption-link" },
  });
  session = decide(session, "move-table-after-heading", {
    type: "move-region", regionId: "table", targetIndex: 0,
  });
  const timeline = workbench.buildPdfOcrReviewAuditTimeline(session);
  assert.deepEqual(timeline[0].regionIds, ["paragraph", "heading"]);
  assert.deepEqual(timeline[1].regionIds, ["heading", "paragraph", "table"]);
});
