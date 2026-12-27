import {
  projectPdfOcrReviewSession,
  type PdfOcrReviewSession,
} from "./pdf-ocr-review";
import type {
  PdfOcrParseStatus,
  PdfOcrRegionConfidence,
  PdfOcrRegionEvidence,
} from "./pdf-ocr-provider-evidence";

export type PdfOcrWorkbenchRegionPriority = "critical" | "high" | "medium" | "standard";
export type PdfOcrWorkbenchRegionStatus = "pending" | "verified" | "excluded";

export type PdfOcrWorkbenchRegion = {
  id: string;
  kind: string;
  originalText: string | null;
  currentText: string | null;
  textCorrected: boolean;
  bbox: PdfOcrRegionEvidence["bbox"];
  confidence: PdfOcrRegionConfidence;
  parseStatus: PdfOcrParseStatus;
  fallbackReason: string | null;
  sourceImageRef: string | null;
  parentRegionId: string | null;
  status: PdfOcrWorkbenchRegionStatus;
  priority: PdfOcrWorkbenchRegionPriority;
};

export type PdfOcrReviewAuditEntry = {
  eventId: string;
  revision: number;
  actorId: string;
  occurredAt: string;
  reason: string;
  decision: "accepted" | "rejected";
  changeType: string;
  regionIds: string[];
};

export type PdfOcrReviewWorkbenchModel = {
  schemaVersion: "rander-pdf-ocr-review-workbench/1.0";
  sessionId: string;
  provider: string;
  pageNumber: number;
  sourcePageRef: string | null;
  revision: number;
  pageConfidence: PdfOcrRegionConfidence;
  regions: PdfOcrWorkbenchRegion[];
  totalRegionCount: number;
  pendingCount: number;
  verifiedCount: number;
  excludedCount: number;
  unresolvedProviderRegionCount: number;
  unresolvedProviderRelationshipCount: number;
  reviewConfirmed: boolean;
  canConfirm: boolean;
  warnings: string[];
  auditTimeline: PdfOcrReviewAuditEntry[];
  rejectedRegionCount: number;
  rejectedRelationshipCount: number;
};

const priorityRank: Record<PdfOcrWorkbenchRegionPriority, number> = {
  critical: 0, high: 1, medium: 2, standard: 3,
};

function priorityFor(region: PdfOcrRegionEvidence): PdfOcrWorkbenchRegionPriority {
  if (region.parseStatus === "failed" || region.parseStatus === "image_fallback") return "critical";
  const score = region.confidence.combined;
  if (score === null || score < 0.65) return "high";
  if (region.bbox === null || score < 0.85) return "medium";
  return "standard";
}


function affectedRegionIds(change: PdfOcrReviewSession["events"][number]["change"]): string[] {
  if (change.type === "review-region" || change.type === "replace-text" ||
      change.type === "set-kind" || change.type === "set-parent" || change.type === "set-bbox") {
    return [change.regionId];
  }
  if (change.type === "add-relationship") {
    return [change.relationship.sourceRegionId, change.relationship.targetRegionId];
  }
  return [];
}

/** Returns an audit-safe timeline; rejected proposals remain visible and distinct. */
export function buildPdfOcrReviewAuditTimeline(
  rawSession: PdfOcrReviewSession,
): PdfOcrReviewAuditEntry[] {
  const projection = projectPdfOcrReviewSession(rawSession);
  return rawSession.events.map((event) => ({
    eventId: event.eventId,
    revision: event.revision,
    actorId: event.actorId,
    occurredAt: event.occurredAt,
    reason: event.reason,
    decision: event.decision,
    changeType: event.change.type,
    regionIds: affectedRegionIds(event.change),
  })).sort((a, b) => a.revision - b.revision);
}

/**
 * Produces a stable, UI-neutral teacher workbench view from the immutable
 * provider snapshot plus the deterministic review projection. Confidence is
 * used only to prioritize human attention; it never auto-accepts a region.
 */
export function buildPdfOcrReviewWorkbenchModel(
  rawSession: PdfOcrReviewSession,
): PdfOcrReviewWorkbenchModel {
  const projection = projectPdfOcrReviewSession(rawSession);
  const originalById = new Map(rawSession.original.regions.map((region) => [region.id, region]));
  const reviewedById = new Map(projection.reviewedRegions.map((region) => [region.regionId, region.disposition]));
  const regions = projection.evidence.regions.map((region, index) => {
    const original = originalById.get(region.id);
    const disposition = reviewedById.get(region.id);
    return {
      id: region.id,
      kind: region.kind,
      originalText: original?.text ?? null,
      currentText: region.text,
      textCorrected: (original?.text ?? null) !== region.text,
      bbox: region.bbox,
      confidence: region.confidence,
      parseStatus: region.parseStatus,
      fallbackReason: region.fallbackReason,
      sourceImageRef: region.sourceImageRef,
      parentRegionId: region.parentRegionId,
      status: disposition ?? "pending",
      priority: priorityFor(region),
      sourceOrder: index,
    };
  }).sort((a, b) =>
    (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1) ||
    priorityRank[a.priority] - priorityRank[b.priority] ||
    a.sourceOrder - b.sourceOrder
  ).map(({ sourceOrder: _sourceOrder, ...region }) => region);

  const pendingCount = regions.filter((region) => region.status === "pending").length;
  const verifiedCount = regions.filter((region) => region.status === "verified").length;
  const excludedCount = regions.filter((region) => region.status === "excluded").length;
  return {
    schemaVersion: "rander-pdf-ocr-review-workbench/1.0",
    sessionId: rawSession.sessionId,
    provider: projection.evidence.provider,
    pageNumber: projection.evidence.pageNumber,
    sourcePageRef: projection.evidence.sourcePageRef,
    revision: projection.revision,
    pageConfidence: projection.evidence.pageConfidence,
    regions,
    totalRegionCount: regions.length,
    pendingCount,
    verifiedCount,
    excludedCount,
    unresolvedProviderRegionCount: projection.evidence.rejectedRegionCount,
    unresolvedProviderRelationshipCount: projection.evidence.rejectedRelationshipCount,
    reviewConfirmed: projection.reviewConfirmed,
    canConfirm: !projection.reviewConfirmed && pendingCount === 0 &&
      projection.evidence.rejectedRegionCount === 0 &&
      projection.evidence.rejectedRelationshipCount === 0,
    warnings: [...projection.evidence.warnings],
    auditTimeline: buildPdfOcrReviewAuditTimeline(rawSession),
    rejectedRegionCount: projection.evidence.rejectedRegionCount,
    rejectedRelationshipCount: projection.evidence.rejectedRelationshipCount,
  };
}
