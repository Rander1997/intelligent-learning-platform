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
  sourceOrder: number;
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
  missingGeometryCount: number;
  fallbackCount: number;
  failedCount: number;
  unknownConfidenceCount: number;
  priorityCounts: Record<PdfOcrWorkbenchRegionPriority, number>;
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


function uniqueRegionIds(ids: Array<string | null | undefined>): string[] {
  return [...new Set(ids.filter((id): id is string => Boolean(id)))];
}

/**
 * Returns an audit-safe timeline. Affected IDs are resolved against the
 * relationship, parent and reading-order state immediately before each event.
 * Rejected proposals are visible but never mutate that state.
 */
export function buildPdfOcrReviewAuditTimeline(
  rawSession: PdfOcrReviewSession,
): PdfOcrReviewAuditEntry[] {
  projectPdfOcrReviewSession(rawSession);
  const activeRelationships = new Map(
    rawSession.original.relationships.map((relationship) => [relationship.id, relationship]),
  );
  const parentByRegion = new Map(
    rawSession.original.regions.map((region) => [region.id, region.parentRegionId]),
  );
  const readingOrder = rawSession.original.regions.map((region) => region.id);

  return rawSession.events.map((event) => {
    const change = event.change;
    let regionIds: string[] = [];
    if (change.type === "review-region" || change.type === "replace-text" ||
        change.type === "set-kind" || change.type === "set-bbox") {
      regionIds = [change.regionId];
    } else if (change.type === "set-parent") {
      regionIds = uniqueRegionIds([
        change.regionId, parentByRegion.get(change.regionId), change.parentRegionId,
      ]);
    } else if (change.type === "add-relationship") {
      regionIds = [change.relationship.sourceRegionId, change.relationship.targetRegionId];
    } else if (change.type === "remove-relationship") {
      const relationship = activeRelationships.get(change.relationshipId);
      regionIds = relationship
        ? [relationship.sourceRegionId, relationship.targetRegionId]
        : [];
    } else if (change.type === "move-region") {
      const currentIndex = readingOrder.indexOf(change.regionId);
      const start = Math.min(currentIndex, change.targetIndex);
      const end = Math.max(currentIndex, change.targetIndex);
      regionIds = currentIndex < 0 ? [] : readingOrder.slice(start, end + 1);
    }

    if (event.decision === "accepted") {
      if (change.type === "set-parent") parentByRegion.set(change.regionId, change.parentRegionId);
      if (change.type === "add-relationship") {
        activeRelationships.set(change.relationship.id, {
          ...change.relationship,
          evidence: "teacher-reviewed",
          pageNumber: rawSession.original.pageNumber,
        });
      }
      if (change.type === "remove-relationship") activeRelationships.delete(change.relationshipId);
      if (change.type === "move-region") {
        const currentIndex = readingOrder.indexOf(change.regionId);
        if (currentIndex >= 0) {
          const [regionId] = readingOrder.splice(currentIndex, 1);
          readingOrder.splice(change.targetIndex, 0, regionId);
        }
      }
    }

    return {
      eventId: event.eventId,
      revision: event.revision,
      actorId: event.actorId,
      occurredAt: event.occurredAt,
      reason: event.reason,
      decision: event.decision,
      changeType: change.type,
      regionIds: uniqueRegionIds(regionIds),
    };
  }).sort((a, b) => a.revision - b.revision);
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
  const regions: PdfOcrWorkbenchRegion[] = projection.evidence.regions.map((region, index) => {
    const original = originalById.get(region.id);
    const disposition = reviewedById.get(region.id);
    const status: PdfOcrWorkbenchRegionStatus = disposition ?? "pending";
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
      sourceOrder: index,
      status,
      priority: priorityFor(region),
    };
  }).sort((a, b) =>
    (a.status === "pending" ? 0 : 1) - (b.status === "pending" ? 0 : 1) ||
    priorityRank[a.priority] - priorityRank[b.priority] ||
    a.sourceOrder - b.sourceOrder
  );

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
    missingGeometryCount: regions.filter((region) => region.bbox === null).length,
    fallbackCount: regions.filter((region) => region.parseStatus === "image_fallback").length,
    failedCount: regions.filter((region) => region.parseStatus === "failed").length,
    unknownConfidenceCount: regions.filter((region) =>
      region.confidence.text === null || region.confidence.layout === null || region.confidence.combined === null
    ).length,
    priorityCounts: {
      critical: regions.filter((region) => region.priority === "critical").length,
      high: regions.filter((region) => region.priority === "high").length,
      medium: regions.filter((region) => region.priority === "medium").length,
      standard: regions.filter((region) => region.priority === "standard").length,
    },
  };
}
