import {
  normalizePdfOcrProviderPageEvidence,
  type PdfOcrExplicitRelationship,
  type PdfOcrProviderPageEvidence,
  type PdfOcrRelationshipKind,
} from "./pdf-ocr-provider-evidence";

export type PdfOcrReviewChange =
  | { type: "replace-text"; regionId: string; value: string }
  | { type: "set-kind"; regionId: string; value: string }
  | { type: "set-parent"; regionId: string; parentRegionId: string | null }
  | { type: "set-bbox"; regionId: string; bbox: { x: number; y: number; width: number; height: number } | null }
  | { type: "add-relationship"; relationship: Omit<PdfOcrExplicitRelationship, "evidence" | "pageNumber"> }
  | { type: "remove-relationship"; relationshipId: string }
  | { type: "review-region"; regionId: string; disposition: "verified" | "excluded" }
  | { type: "move-region"; regionId: string; targetIndex: number }
  | { type: "confirm-review" };

export type PdfOcrReviewEvent = {
  eventId: string;
  revision: number;
  actorId: string;
  occurredAt: string;
  reason: string;
  decision: "accepted" | "rejected";
  change: PdfOcrReviewChange;
};

export type PdfOcrReviewSession = {
  schemaVersion: "rander-pdf-ocr-review/1.0";
  sessionId: string;
  createdAt: string;
  original: PdfOcrProviderPageEvidence;
  events: PdfOcrReviewEvent[];
};

export type PdfOcrReviewProjection = {
  evidence: PdfOcrProviderPageEvidence;
  revision: number;
  acceptedCount: number;
  rejectedCount: number;
  reviewConfirmed: boolean;
  reviewedRegions: Array<{ regionId: string; disposition: "verified" | "excluded" }>;
  pendingRegionIds: string[];
  status: "review-required" | "reviewed-with-corrections" | "reviewed-no-change";
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const clean = (value: unknown, max = 256): string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max ? value.trim() : "";
const validDate = (value: unknown): value is string =>
  typeof value === "string" && Number.isFinite(Date.parse(value));
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const MAX_REVIEW_EVENTS = 20_000;
const relationshipKinds = new Set<PdfOcrRelationshipKind>([
  "caption-of", "footnote-of", "belongs-to-heading", "contains", "continues",
]);

function assertAcyclicParents(evidence: PdfOcrProviderPageEvidence): void {
  const byId = new Map(evidence.regions.map((region) => [region.id, region]));
  for (const region of evidence.regions) {
    const seen = new Set([region.id]);
    let parentId = region.parentRegionId;
    while (parentId) {
      if (seen.has(parentId)) throw new TypeError("The reviewed region hierarchy cannot contain a cycle.");
      seen.add(parentId);
      parentId = byId.get(parentId)?.parentRegionId ?? null;
    }
  }
}

function applyChange(
  evidence: PdfOcrProviderPageEvidence,
  event: PdfOcrReviewEvent,
): PdfOcrProviderPageEvidence {
  const next = clone(evidence);
  const change = event.change;
  if (!isRecord(change) || typeof change.type !== "string") {
    throw new TypeError("Invalid OCR review change.");
  }

  if (change.type === "replace-text" || change.type === "set-kind" || change.type === "set-parent" || change.type === "set-bbox") {
    const regionId = clean(change.regionId, 128);
    const region = next.regions.find((item) => item.id === regionId);
    if (!region) throw new TypeError("The reviewed region does not exist on this page.");
    if (change.type === "replace-text") {
      if (typeof change.value !== "string" || change.value.length > 100_000) {
        throw new TypeError("Corrected OCR text must be a string within the supported limit.");
      }
      region.text = change.value;
    } else if (change.type === "set-kind") {
      const kind = clean(change.value, 64);
      if (!kind) throw new TypeError("A corrected region kind is required.");
      region.kind = kind;
    } else if (change.type === "set-parent") {
      const parentId = change.parentRegionId === null ? null : clean(change.parentRegionId, 128);
      if (change.parentRegionId !== null && !parentId) throw new TypeError("The parent region identifier is invalid.");
      if (parentId && !next.regions.some((item) => item.id === parentId)) {
        throw new TypeError("A reviewed parent must exist on the same page.");
      }
      region.parentRegionId = parentId;
      assertAcyclicParents(next);
    } else {
      const box = change.bbox;
      if (box !== null && (!isRecord(box) ||
          ![box.x, box.y, box.width, box.height].every((value) => typeof value === "number" && Number.isFinite(value)) ||
          (box.x as number) < 0 || (box.y as number) < 0 ||
          (box.width as number) <= 0 || (box.height as number) <= 0 ||
          (box.x as number) + (box.width as number) > 1 ||
          (box.y as number) + (box.height as number) > 1)) {
        throw new TypeError("A corrected bounding box must be normalized and remain inside the page.");
      }
      region.bbox = box === null ? null : {
        x: box.x as number, y: box.y as number,
        width: box.width as number, height: box.height as number,
      };
    }
    return next;
  }

  if (change.type === "review-region") {
    const regionId = clean(change.regionId, 128);
    if (!regionId || !next.regions.some((region) => region.id === regionId) ||
        (change.disposition !== "verified" && change.disposition !== "excluded")) {
      throw new TypeError("A region review must reference an existing region and a valid disposition.");
    }
    return next;
  }

  if (change.type === "move-region") {
    const regionId = clean(change.regionId, 128);
    const currentIndex = next.regions.findIndex((region) => region.id === regionId);
    if (currentIndex < 0 || !Number.isSafeInteger(change.targetIndex) ||
        change.targetIndex < 0 || change.targetIndex >= next.regions.length ||
        change.targetIndex === currentIndex) {
      throw new TypeError("A reading-order correction must reference an existing region and a valid target index.");
    }
    const [region] = next.regions.splice(currentIndex, 1);
    next.regions.splice(change.targetIndex, 0, region);
    return next;
  }

  if (change.type === "confirm-review") return next;

  if (change.type === "add-relationship") {
    const relation = change.relationship;
    if (!isRecord(relation)) throw new TypeError("A reviewed relationship is required.");
    const id = clean(relation.id, 128);
    const kind = relation.kind;
    const sourceRegionId = clean(relation.sourceRegionId, 128);
    const targetRegionId = clean(relation.targetRegionId, 128);
    const ids = new Set(next.regions.map((region) => region.id));
    if (!id || !relationshipKinds.has(kind as PdfOcrRelationshipKind) ||
        !sourceRegionId || !targetRegionId || sourceRegionId === targetRegionId ||
        !ids.has(sourceRegionId) || !ids.has(targetRegionId) ||
        next.relationships.some((item) => item.id === id)) {
      throw new TypeError("The reviewed relationship has an invalid type, identifier or endpoint.");
    }
    next.relationships.push({
      id, kind: kind as PdfOcrRelationshipKind, sourceRegionId, targetRegionId,
      evidence: "teacher-reviewed", pageNumber: next.pageNumber,
    });
    return next;
  }

  if (change.type === "remove-relationship") {
    const id = clean(change.relationshipId, 128);
    const index = next.relationships.findIndex((item) => item.id === id);
    if (!id || index < 0) throw new TypeError("The relationship to remove does not exist.");
    next.relationships.splice(index, 1);
    return next;
  }

  throw new TypeError("Unsupported OCR review change type.");
}

/** Creates a review session while retaining a normalized, immutable OCR snapshot. */
export function createPdfOcrReviewSession(
  rawEvidence: unknown,
  sessionId: string,
  createdAt: string,
): PdfOcrReviewSession {
  const id = clean(sessionId, 128);
  if (!id || !validDate(createdAt)) throw new TypeError("Invalid OCR review session metadata.");
  const original = normalizePdfOcrProviderPageEvidence(rawEvidence);
  return {
    schemaVersion: "rander-pdf-ocr-review/1.0",
    sessionId: id,
    createdAt,
    original: clone(original),
    events: [],
  };
}

/** Replays the append-only decision log; rejected suggestions never alter evidence. */
export function projectPdfOcrReviewSession(session: PdfOcrReviewSession): PdfOcrReviewProjection {
  if (!isRecord(session) || session.schemaVersion !== "rander-pdf-ocr-review/1.0" ||
      !clean(session.sessionId, 128) || !validDate(session.createdAt) || !Array.isArray(session.events) ||
      session.events.length > MAX_REVIEW_EVENTS) {
    throw new TypeError("Invalid OCR review session.");
  }
  let evidence = clone(normalizePdfOcrProviderPageEvidence(session.original));
  const eventIds = new Set<string>();
  let acceptedCount = 0;
  let rejectedCount = 0;
  let acceptedChangeCount = 0;
  let reviewConfirmed = false;
  const reviewedRegions = new Map<string, "verified" | "excluded">();
  let previousEventTime = Date.parse(session.createdAt);
  for (let index = 0; index < session.events.length; index += 1) {
    const raw = session.events[index];
    if (reviewConfirmed) throw new TypeError("A review confirmation must be the final event in the session.");
    if (!isRecord(raw)) throw new TypeError("Invalid OCR review event.");
    const event = raw as unknown as PdfOcrReviewEvent;
    if (!clean(event.eventId, 128) || eventIds.has(event.eventId) ||
        event.revision !== index + 1 || !clean(event.actorId, 128) ||
        !validDate(event.occurredAt) || Date.parse(event.occurredAt) < previousEventTime ||
        !clean(event.reason, 1000) ||
        (event.decision !== "accepted" && event.decision !== "rejected")) {
      throw new TypeError("OCR review events must have unique IDs, contiguous revisions and chronological audit timestamps.");
    }
    previousEventTime = Date.parse(event.occurredAt);
    eventIds.add(event.eventId);
    if (event.change?.type === "confirm-review" && event.decision !== "accepted") {
      throw new TypeError("A review confirmation cannot be recorded as rejected.");
    }
    if (event.decision === "accepted") {
      if (event.change?.type === "confirm-review") {
        const pending = evidence.regions
          .filter((region) => !reviewedRegions.has(region.id))
          .map((region) => region.id);
        if (pending.length) {
          throw new TypeError("Every OCR region must be explicitly reviewed before page confirmation.");
        }
        if (evidence.rejectedRegionCount > 0 || evidence.rejectedRelationshipCount > 0) {
          throw new TypeError("Provider evidence contains rejected regions or relationships that must be resolved before page confirmation.");
        }
        reviewConfirmed = true;
      } else if (event.change?.type === "review-region") {
        evidence = applyChange(evidence, event);
        reviewedRegions.set(event.change.regionId, event.change.disposition);
      } else {
        const change = event.change;
        const removedRelationship = change.type === "remove-relationship"
          ? evidence.relationships.find((item) => item.id === change.relationshipId)
          : undefined;
        const previousParentId = change.type === "set-parent"
          ? evidence.regions.find((region) => region.id === change.regionId)?.parentRegionId ?? null
          : null;
        let reorderedRegionIds: string[] = [];
        if (change.type === "move-region") {
          const currentIndex = evidence.regions.findIndex((region) => region.id === change.regionId);
          const start = Math.min(currentIndex, change.targetIndex);
          const end = Math.max(currentIndex, change.targetIndex);
          reorderedRegionIds = evidence.regions.slice(start, end + 1).map((region) => region.id);
        }
        evidence = applyChange(evidence, event);
        if (change.type === "replace-text" || change.type === "set-kind" ||
            change.type === "set-bbox") {
          reviewedRegions.delete(change.regionId);
        } else if (change.type === "set-parent") {
          reviewedRegions.delete(change.regionId);
          if (previousParentId) reviewedRegions.delete(previousParentId);
          if (change.parentRegionId) reviewedRegions.delete(change.parentRegionId);
        } else if (change.type === "move-region") {
          reorderedRegionIds.forEach((regionId) => reviewedRegions.delete(regionId));
        } else if (change.type === "add-relationship") {
          reviewedRegions.delete(change.relationship.sourceRegionId);
          reviewedRegions.delete(change.relationship.targetRegionId);
        } else if (removedRelationship) {
          reviewedRegions.delete(removedRelationship.sourceRegionId);
          reviewedRegions.delete(removedRelationship.targetRegionId);
        }
        acceptedChangeCount += 1;
      }
      acceptedCount += 1;
    } else {
      // Validate the proposed edit even when rejected, but discard its projection.
      applyChange(evidence, event);
      rejectedCount += 1;
    }
  }
  return {
    evidence,
    revision: session.events.length,
    acceptedCount,
    rejectedCount,
    reviewConfirmed,
    reviewedRegions: [...reviewedRegions].map(([regionId, disposition]) => ({ regionId, disposition })),
    pendingRegionIds: evidence.regions.filter((region) => !reviewedRegions.has(region.id)).map((region) => region.id),
    status: reviewConfirmed ? (acceptedChangeCount ? "reviewed-with-corrections" : "reviewed-no-change") : "review-required",
  };
}

/** Appends one immutable review decision and returns a new session value. */
export function appendPdfOcrReviewDecision(
  session: PdfOcrReviewSession,
  input: Omit<PdfOcrReviewEvent, "revision">,
): PdfOcrReviewSession {
  if (Array.isArray(session?.events) && session.events.length >= MAX_REVIEW_EVENTS) {
    throw new RangeError("The OCR review event limit has been reached; export and archive this session before continuing.");
  }
  const current = projectPdfOcrReviewSession(session);
  const event = { ...clone(input), revision: current.revision + 1 } as PdfOcrReviewEvent;
  const next: PdfOcrReviewSession = {
    ...clone(session),
    events: [...clone(session.events), event],
  };
  projectPdfOcrReviewSession(next);
  return next;
}
