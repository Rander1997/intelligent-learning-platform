/**
 * Provider-neutral, source-preserving OCR page evidence.
 *
 * This module does not infer semantic relationships from proximity. It only
 * retains provider-declared hierarchy and explicit relationship edges.
 */
export type PdfOcrParseStatus = "parsed" | "unavailable" | "failed" | "image_fallback" | "unknown";
export type PdfOcrRegionConfidence = {
  text: number | null;
  layout: number | null;
  combined: number | null;
};
export type PdfOcrRegionEvidence = {
  id: string;
  kind: string;
  text: string | null;
  bbox: { x: number; y: number; width: number; height: number } | null;
  confidence: PdfOcrRegionConfidence;
  parseStatus: PdfOcrParseStatus;
  fallbackReason: string | null;
  sourceImageRef: string | null;
  parentRegionId: string | null;
  pageNumber: number;
};
export type PdfOcrRelationshipKind =
  | "caption-of" | "footnote-of" | "belongs-to-heading" | "contains" | "continues";
export type PdfOcrExplicitRelationship = {
  id: string;
  kind: PdfOcrRelationshipKind;
  sourceRegionId: string;
  targetRegionId: string;
  evidence: "provider-explicit" | "teacher-reviewed";
  pageNumber: number;
};
export type PdfOcrProviderPageEvidence = {
  schemaVersion: "rander-pdf-ocr-provider-evidence/1.0";
  provider: string;
  pageNumber: number;
  sourcePageRef: string | null;
  pageConfidence: PdfOcrRegionConfidence;
  status: "review-required";
  regions: PdfOcrRegionEvidence[];
  relationships: PdfOcrExplicitRelationship[];
  rejectedRegionCount: number;
  rejectedRelationshipCount: number;
  warnings: string[];
};

const MAX_REGIONS = 2000;
const MAX_RELATIONSHIPS = 5000;
const MAX_TEXT_LENGTH = 100_000;
const MAX_REASON_LENGTH = 300;
const RELATION_KINDS = new Set<PdfOcrRelationshipKind>([
  "caption-of", "footnote-of", "belongs-to-heading", "contains", "continues",
]);

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}
function boundedString(value: unknown, maximum: number): string | null {
  return typeof value === "string" && value.trim() && value.length <= maximum
    ? value.trim() : null;
}
function confidence(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1
    ? value : null;
}
function normalizedBbox(value: unknown): PdfOcrRegionEvidence["bbox"] {
  const box = record(value);
  if (!box) return null;
  const { x, y, width, height } = box;
  if (![x, y, width, height].every((part) => typeof part === "number" && Number.isFinite(part)) ||
      (x as number) < 0 || (y as number) < 0 ||
      (width as number) <= 0 || (height as number) <= 0 ||
      (x as number) + (width as number) > 1.001 ||
      (y as number) + (height as number) > 1.001) return null;
  return { x: x as number, y: y as number, width: width as number, height: height as number };
}

/**
 * Normalizes an adapter-produced page record. Expected fields are intentionally
 * provider-neutral; a provider adapter must map its native schema explicitly.
 */
export function normalizePdfOcrProviderPageEvidence(input: unknown): PdfOcrProviderPageEvidence {
  const page = record(input);
  const provider = boundedString(page?.provider, 80);
  const pageNumber = page?.pageNumber;
  if (!page || !provider || !Number.isSafeInteger(pageNumber) ||
      (pageNumber as number) < 1 || !Array.isArray(page.regions) ||
      (page.relationships !== undefined && !Array.isArray(page.relationships))) {
    throw new TypeError("Invalid OCR provider page evidence envelope.");
  }
  const rawRegions = page.regions as unknown[];
  const rawRelationships = (page.relationships ?? []) as unknown[];
  if (rawRegions.length > MAX_REGIONS) throw new RangeError("OCR provider page exceeds the region limit.");
  if (rawRelationships.length > MAX_RELATIONSHIPS) throw new RangeError("OCR provider page exceeds the relationship limit.");

  const warnings: string[] = Array.isArray(page.warnings)
    ? page.warnings.filter((warning): warning is string => typeof warning === "string" && warning.trim().length > 0 && warning.length <= 500).slice(0, 100)
    : [];
  const rawPageConfidence = record(page.pageConfidence);
  const pageConfidence = {
    text: confidence(rawPageConfidence?.text),
    layout: confidence(rawPageConfidence?.layout),
    combined: confidence(rawPageConfidence?.combined),
  };
  if ((rawPageConfidence?.text != null && pageConfidence.text === null) ||
      (rawPageConfidence?.layout != null && pageConfidence.layout === null) ||
      (rawPageConfidence?.combined != null && pageConfidence.combined === null)) {
    warnings.push("Page-level OCR confidence contains an invalid component; that component remains unknown.");
  }

  const regions: PdfOcrRegionEvidence[] = [];
  const ids = new Set<string>();
  let rejectedRegionCount = Number.isSafeInteger(page.rejectedRegionCount) && Number(page.rejectedRegionCount) >= 0
    ? Number(page.rejectedRegionCount) : 0;
  for (const raw of rawRegions) {
    const item = record(raw);
    const id = boundedString(item?.id, 128);
    const kind = boundedString(item?.kind, 64);
    if (!item || !id || !kind || ids.has(id)) {
      rejectedRegionCount += 1;
      warnings.push("A region with a missing, invalid or duplicate identifier/type was rejected.");
      continue;
    }
    const rawText = item.text;
    if (rawText !== null && rawText !== undefined &&
        (typeof rawText !== "string" || rawText.length > MAX_TEXT_LENGTH)) {
      rejectedRegionCount += 1;
      warnings.push("A region with invalid or oversized text was rejected.");
      continue;
    }
    ids.add(id);
    const rawConfidence = record(item.confidence);
    const rawStatus = item.parseStatus;
    const parseStatus: PdfOcrParseStatus = rawStatus === "parsed" || rawStatus === "unavailable" ||
      rawStatus === "failed" || rawStatus === "image_fallback" ? rawStatus : "unknown";
    const textConfidence = confidence(rawConfidence?.text);
    const layoutConfidence = confidence(rawConfidence?.layout);
    const combinedConfidence = confidence(rawConfidence?.combined);
    if ((rawConfidence?.text != null && textConfidence === null) ||
        (rawConfidence?.layout != null && layoutConfidence === null) ||
        (rawConfidence?.combined != null && combinedConfidence === null)) {
      warnings.push(`Region ${id} contains an invalid confidence value; that component remains unknown.`);
    }
    const rawBbox = item.bbox;
    const bbox = normalizedBbox(rawBbox);
    if (rawBbox != null && bbox === null) warnings.push(`Region ${id} has invalid geometry; source text and identity were retained without a normalized box.`);
    const fallbackReason = boundedString(item.fallbackReason, MAX_REASON_LENGTH);
    const sourceImageRef = boundedString(item.sourceImageRef, 2048);
    if (parseStatus === "image_fallback" && !sourceImageRef) {
      warnings.push(`Region ${id} is marked as an image fallback but has no source image reference.`);
    }
    regions.push({
      id, kind, text: typeof rawText === "string" ? rawText : null, bbox,
      confidence: { text: textConfidence, layout: layoutConfidence, combined: combinedConfidence },
      parseStatus, fallbackReason, sourceImageRef,
      parentRegionId: boundedString(item.parentRegionId, 128),
      pageNumber: pageNumber as number,
    });
  }

  const validIds = new Set(regions.map((region) => region.id));
  for (const region of regions) {
    if (region.parentRegionId && !validIds.has(region.parentRegionId)) {
      warnings.push(`Region ${region.id} references a missing parent; the unresolved parent link was cleared.`);
      region.parentRegionId = null;
    }
    if (region.parentRegionId === region.id) {
      warnings.push(`Region ${region.id} references itself as parent; the invalid parent link was cleared.`);
      region.parentRegionId = null;
    }
  }

  // Break any provider-declared parent cycle before downstream traversal.
  const regionById = new Map(regions.map((region) => [region.id, region]));
  for (const region of regions) {
    const ancestry = new Set<string>([region.id]);
    let parentId = region.parentRegionId;
    while (parentId) {
      if (ancestry.has(parentId)) {
        warnings.push(`Region hierarchy containing ${region.id} has a cycle; the closing parent link was cleared.`);
        region.parentRegionId = null;
        break;
      }
      ancestry.add(parentId);
      parentId = regionById.get(parentId)?.parentRegionId ?? null;
    }
  }

  const relationships: PdfOcrExplicitRelationship[] = [];
  const relationshipIds = new Set<string>();
  let rejectedRelationshipCount = Number.isSafeInteger(page.rejectedRelationshipCount) && Number(page.rejectedRelationshipCount) >= 0
    ? Number(page.rejectedRelationshipCount) : 0;
  rawRelationships.forEach((raw, index) => {
    const item = record(raw);
    const id = boundedString(item?.id, 128) ?? `provider-relation-${index + 1}`;
    const kind = item?.kind;
    const sourceRegionId = boundedString(item?.sourceRegionId, 128);
    const targetRegionId = boundedString(item?.targetRegionId, 128);
    if (!item || !id || relationshipIds.has(id) || !RELATION_KINDS.has(kind as PdfOcrRelationshipKind) ||
        !sourceRegionId || !targetRegionId || sourceRegionId === targetRegionId ||
        !validIds.has(sourceRegionId) || !validIds.has(targetRegionId)) {
      rejectedRelationshipCount += 1;
      warnings.push("An OCR relationship was rejected because its type or same-page endpoints were invalid.");
      return;
    }
    relationshipIds.add(id);
    relationships.push({
      id, kind: kind as PdfOcrRelationshipKind, sourceRegionId, targetRegionId,
      evidence: "provider-explicit", pageNumber: pageNumber as number,
    });
  });

  return {
    schemaVersion: "rander-pdf-ocr-provider-evidence/1.0",
    provider, pageNumber: pageNumber as number,
    sourcePageRef: boundedString(page.sourcePageRef, 2048), pageConfidence, status: "review-required",
    regions, relationships, rejectedRegionCount, rejectedRelationshipCount,
    warnings: [...new Set(warnings)],
  };
}
