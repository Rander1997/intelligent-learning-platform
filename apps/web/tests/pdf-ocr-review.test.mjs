import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const review = await loadTypeScriptModule(new URL("../src/lib/pdf-ocr-review.ts", import.meta.url));

const evidence = {
  provider: "fixture-ocr",
  pageNumber: 2,
  regions: [
    { id: "heading", kind: "heading", text: "Unit l", confidence: { text: 0.7, layout: 0.9, combined: 0.7 } },
    { id: "figure", kind: "figure", text: null },
    { id: "caption", kind: "caption", text: "Fig 1", parentRegionId: "figure" },
  ],
  relationships: [],
};
const event = (overrides = {}) => ({
  eventId: "event-1",
  actorId: "teacher-1",
  occurredAt: "2026-12-27T10:00:00.000Z",
  reason: "Compared with the source page.",
  decision: "accepted",
  change: { type: "replace-text", regionId: "heading", value: "Unit 1" },
  ...overrides,
});
const session = () => review.createPdfOcrReviewSession(evidence, "review-1", "2026-12-27T09:00:00.000Z");
const reviewAllRegions = (input) => {
  let current = input;
  for (const region of current.original.regions) {
    current = review.appendPdfOcrReviewDecision(current, event({
      eventId: `review-region-${region.id}-${current.events.length + 1}`,
      change: { type: "review-region", regionId: region.id, disposition: "verified" },
    }));
  }
  return current;
};

test("retains the original OCR snapshot while projecting an accepted text correction", () => {
  const original = session();
  const updated = review.appendPdfOcrReviewDecision(original, event());
  const projection = review.projectPdfOcrReviewSession(updated);
  assert.equal(updated.original.regions[0].text, "Unit l");
  assert.equal(projection.evidence.regions[0].text, "Unit 1");
  assert.equal(projection.acceptedCount, 1);
  assert.equal(projection.revision, 1);
  assert.equal(projection.evidence.regions[0].confidence.text, 0.7);
});

test("rejected suggestions remain in the audit log but do not change evidence", () => {
  const updated = review.appendPdfOcrReviewDecision(session(), event({ decision: "rejected" }));
  const projection = review.projectPdfOcrReviewSession(updated);
  assert.equal(projection.evidence.regions[0].text, "Unit l");
  assert.equal(projection.rejectedCount, 1);
  assert.equal(projection.status, "review-required");
  assert.equal(projection.reviewConfirmed, false);
});

test("supports reviewed region type and parent corrections without changing original provenance", () => {
  let updated = review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "set-kind", regionId: "heading", value: "section-heading" },
  }));
  updated = review.appendPdfOcrReviewDecision(updated, event({
    eventId: "event-2",
    change: { type: "set-parent", regionId: "caption", parentRegionId: "heading" },
  }));
  const projection = review.projectPdfOcrReviewSession(updated);
  assert.equal(projection.evidence.regions[0].kind, "section-heading");
  assert.equal(projection.evidence.regions[2].parentRegionId, "heading");
  assert.equal(updated.original.regions[0].kind, "heading");
  assert.equal(updated.original.regions[2].parentRegionId, "figure");
});

test("allows teacher-reviewed semantic edges and marks their provenance distinctly", () => {
  const updated = review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "add-relationship", relationship: {
      id: "teacher-caption-link", kind: "caption-of",
      sourceRegionId: "caption", targetRegionId: "figure",
    } },
  }));
  const relation = review.projectPdfOcrReviewSession(updated).evidence.relationships[0];
  assert.equal(relation.evidence, "teacher-reviewed");
  assert.equal(relation.kind, "caption-of");
});

test("removes a relationship through an auditable accepted event", () => {
  const withLink = {
    ...session(),
    original: {
      ...session().original,
      relationships: [{
        id: "provider-link", kind: "caption-of",
        sourceRegionId: "caption", targetRegionId: "figure",
        evidence: "provider-explicit", pageNumber: 2,
      }],
    },
  };
  const updated = review.appendPdfOcrReviewDecision(withLink, event({
    change: { type: "remove-relationship", relationshipId: "provider-link" },
  }));
  assert.equal(review.projectPdfOcrReviewSession(updated).evidence.relationships.length, 0);
  assert.equal(withLink.original.relationships.length, 1);
});

test("rejects cross-page or missing parent targets", () => {
  assert.throws(() => review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "set-parent", regionId: "caption", parentRegionId: "missing" },
  })), /same page/);
});

test("rejects parent cycles", () => {
  assert.throws(() => review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "set-parent", regionId: "figure", parentRegionId: "caption" },
  })), /cycle/);
});

test("rejects malformed relationships and duplicate relationship IDs", () => {
  const first = review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "add-relationship", relationship: {
      id: "r1", kind: "caption-of", sourceRegionId: "caption", targetRegionId: "figure",
    } },
  }));
  assert.throws(() => review.appendPdfOcrReviewDecision(first, event({
    eventId: "event-2",
    change: { type: "add-relationship", relationship: {
      id: "r1", kind: "caption-of", sourceRegionId: "caption", targetRegionId: "figure",
    } },
  })), /invalid type/);
  assert.throws(() => review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "add-relationship", relationship: {
      id: "r2", kind: "caption-of", sourceRegionId: "caption", targetRegionId: "absent",
    } },
  })), /invalid type/);
});

test("rejects duplicate event IDs, skipped revisions and malformed audit metadata", () => {
  const first = review.appendPdfOcrReviewDecision(session(), event());
  assert.throws(() => review.appendPdfOcrReviewDecision(first, event()), /unique IDs/);
  assert.throws(() => review.projectPdfOcrReviewSession({
    ...first, events: [{ ...first.events[0], revision: 3 }],
  }), /contiguous/);
  assert.throws(() => review.appendPdfOcrReviewDecision(session(), event({ actorId: "" })), /unique IDs/);
});

test("bounds corrected text and rejects unsupported changes", () => {
  assert.throws(() => review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "replace-text", regionId: "heading", value: "x".repeat(100001) },
  })), /supported limit/);
  assert.throws(() => review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "inject-html", regionId: "heading", value: "<script/>" },
  })), /Unsupported/);
});

test("keeps original evidence immutable across successive accepted and rejected decisions", () => {
  const base = session();
  const accepted = review.appendPdfOcrReviewDecision(base, event());
  const rejected = review.appendPdfOcrReviewDecision(accepted, event({
    eventId: "event-2", decision: "rejected",
    change: { type: "replace-text", regionId: "heading", value: "Unit 2" },
  }));
  assert.equal(base.events.length, 0);
  assert.equal(accepted.events.length, 1);
  assert.equal(rejected.events.length, 2);
  assert.equal(review.projectPdfOcrReviewSession(rejected).evidence.regions[0].text, "Unit 1");
});

test("supports bounded normalized geometry corrections while retaining the source box", () => {
  const original = session();
  const updated = review.appendPdfOcrReviewDecision(original, event({
    change: { type: "set-bbox", regionId: "heading", bbox: { x: 0.12, y: 0.08, width: 0.5, height: 0.1 } },
  }));
  const projection = review.projectPdfOcrReviewSession(updated);
  assert.deepEqual(projection.evidence.regions[0].bbox, { x: 0.12, y: 0.08, width: 0.5, height: 0.1 });
  assert.equal(original.original.regions[0].bbox, null);
});

test("rejects corrected geometry outside the normalized page bounds", () => {
  assert.throws(() => review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "set-bbox", regionId: "heading", bbox: { x: 0.9, y: 0.1, width: 0.2, height: 0.2 } },
  })), /inside the page/);
});

test("requires an explicit accepted final confirmation before marking a page reviewed", () => {
  let updated = review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "replace-text", regionId: "heading", value: "Unit 1" },
  }));
  assert.equal(review.projectPdfOcrReviewSession(updated).status, "review-required");
  updated = reviewAllRegions(updated);
  updated = review.appendPdfOcrReviewDecision(updated, event({
    eventId: "confirm-1",
    change: { type: "confirm-review" },
  }));
  const projection = review.projectPdfOcrReviewSession(updated);
  assert.equal(projection.status, "reviewed-with-corrections");
  assert.equal(projection.reviewConfirmed, true);
  assert.equal(projection.revision, 5);
  assert.equal(projection.reviewedRegions.length, 3);
  assert.deepEqual(projection.pendingRegionIds, []);
});

test("supports explicit confirmation without corrections and prevents later mutation", () => {
  const prepared = reviewAllRegions(session());
  const confirmed = review.appendPdfOcrReviewDecision(prepared, event({
    change: { type: "confirm-review" },
  }));
  const projection = review.projectPdfOcrReviewSession(confirmed);
  assert.equal(projection.status, "reviewed-no-change");
  assert.equal(projection.reviewConfirmed, true);
  assert.throws(() => review.appendPdfOcrReviewDecision(confirmed, event({
    eventId: "after-confirm",
  })), /confirmation must be the final event/);
});

test("does not treat a rejected suggestion as a completed review", () => {
  const rejected = review.appendPdfOcrReviewDecision(session(), event({ decision: "rejected" }));
  assert.equal(review.projectPdfOcrReviewSession(rejected).reviewConfirmed, false);
  assert.equal(review.projectPdfOcrReviewSession(rejected).status, "review-required");
});

test("cannot confirm a page until every OCR region has an explicit review disposition", () => {
  let partial = review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "review-region", regionId: "heading", disposition: "verified" },
  }));
  assert.deepEqual(review.projectPdfOcrReviewSession(partial).pendingRegionIds, ["figure", "caption"]);
  assert.throws(() => review.appendPdfOcrReviewDecision(partial, event({
    eventId: "premature-confirm",
    change: { type: "confirm-review" },
  })), /Every OCR region/);
});

test("accepted edits invalidate the region's prior review disposition", () => {
  let current = review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "review-region", regionId: "heading", disposition: "verified" },
  }));
  current = review.appendPdfOcrReviewDecision(current, event({
    eventId: "change-after-review",
    change: { type: "replace-text", regionId: "heading", value: "Unit 1" },
  }));
  assert.deepEqual(review.projectPdfOcrReviewSession(current).pendingRegionIds, ["heading", "figure", "caption"]);
});

test("supports explicit exclusion as a reviewed region disposition", () => {
  const current = review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "review-region", regionId: "figure", disposition: "excluded" },
  }));
  const projection = review.projectPdfOcrReviewSession(current);
  assert.deepEqual(projection.reviewedRegions, [{ regionId: "figure", disposition: "excluded" }]);
  assert.deepEqual(projection.pendingRegionIds, ["heading", "caption"]);
});

test("hierarchy edits reopen the child and both affected parent regions", () => {
  let current = session();
  for (const regionId of ["heading", "figure", "caption"]) {
    current = review.appendPdfOcrReviewDecision(current, event({
      eventId: `verified-${regionId}`,
      change: { type: "review-region", regionId, disposition: "verified" },
    }));
  }
  current = review.appendPdfOcrReviewDecision(current, event({
    eventId: "reparent-caption",
    change: { type: "set-parent", regionId: "caption", parentRegionId: "heading" },
  }));
  assert.deepEqual(review.projectPdfOcrReviewSession(current).pendingRegionIds, ["heading", "caption"]);
});

test("blocks page confirmation when the provider adapter rejected source regions", () => {
  const raw = { ...evidence, regions: [...evidence.regions, { ...evidence.regions[0] }] };
  let current = review.createPdfOcrReviewSession(raw, "rejected-source-region", "2026-12-27T09:00:00.000Z");
  current = reviewAllRegions(current);
  assert.throws(() => review.appendPdfOcrReviewDecision(current, event({
    eventId: "confirm-rejected-source",
    change: { type: "confirm-review" },
  })), /rejected regions or relationships/);
});

test("rejects audit events that predate the session or move backwards in time", () => {
  assert.throws(() => review.appendPdfOcrReviewDecision(session(), event({
    eventId: "before-session",
    occurredAt: "2026-12-27T08:59:59.000Z",
  })), /chronological audit timestamps/);
  let current = review.appendPdfOcrReviewDecision(session(), event({
    eventId: "first",
    occurredAt: "2026-12-27T10:00:00.000Z",
  }));
  assert.throws(() => review.appendPdfOcrReviewDecision(current, event({
    eventId: "earlier-second",
    occurredAt: "2026-12-27T09:59:59.000Z",
  })), /chronological audit timestamps/);
});

test("preserves chronological order and rejects post-confirmation events", () => {
  let current = reviewAllRegions(session());
  current = review.appendPdfOcrReviewDecision(current, event({
    eventId: "confirmation",
    occurredAt: "2026-12-27T11:00:00.000Z",
    change: { type: "confirm-review" },
  }));
  assert.throws(() => review.appendPdfOcrReviewDecision(current, event({
    eventId: "after-confirmation",
    occurredAt: "2026-12-27T11:01:00.000Z",
  })), /final event/);
});

test("corrects page reading order and reopens every region whose relative order changed", () => {
  let current = reviewAllRegions(session());
  current = review.appendPdfOcrReviewDecision(current, event({
    eventId: "move-caption-first",
    change: { type: "move-region", regionId: "caption", targetIndex: 0 },
  }));
  const projection = review.projectPdfOcrReviewSession(current);
  assert.deepEqual(projection.evidence.regions.map((region) => region.id), ["caption", "heading", "figure"]);
  assert.deepEqual(projection.pendingRegionIds, ["caption", "heading", "figure"]);
});

test("rejects reading-order moves with missing regions or invalid target indices", () => {
  assert.throws(() => review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "move-region", regionId: "missing", targetIndex: 0 },
  })), /valid target index/);
  assert.throws(() => review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "move-region", regionId: "heading", targetIndex: 9 },
  })), /valid target index/);
  assert.throws(() => review.appendPdfOcrReviewDecision(session(), event({
    change: { type: "move-region", regionId: "heading", targetIndex: 0 },
  })), /valid target index/);
});


test("rejects sparse audit arrays instead of silently skipping missing revisions", () => {
  const reviewSession = session();
  reviewSession.events = new Array(1);
  assert.throws(() => review.projectPdfOcrReviewSession(reviewSession), /Invalid OCR review event/);
});

test("rejects audit ledgers beyond the bounded replay limit before processing events", () => {
  const reviewSession = session();
  reviewSession.events = new Array(20001).fill(null);
  assert.throws(() => review.projectPdfOcrReviewSession(reviewSession), /Invalid OCR review session/);
});

test("prevents appending beyond the bounded audit ledger limit", () => {
  const reviewSession = session();
  reviewSession.events = new Array(20000).fill(null).map((_, index) => ({
    eventId: `placeholder-${index}`,
    revision: index + 1,
    actorId: "teacher",
    occurredAt: "2026-12-27T10:00:00.000Z",
    reason: "placeholder",
    decision: "rejected",
    change: { type: "review-region", regionId: "heading", disposition: "verified" },
  }));
  assert.throws(() => review.appendPdfOcrReviewDecision(reviewSession, {
    eventId: "overflow",
    actorId: "teacher",
    occurredAt: "2026-12-27T10:00:01.000Z",
    reason: "Overflow check.",
    decision: "accepted",
    change: { type: "review-region", regionId: "region-1", disposition: "verified" },
  }), /event limit has been reached/);
});
