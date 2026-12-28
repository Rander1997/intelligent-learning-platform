import {
  normalizePdfOcrProviderPageEvidence,
  type PdfOcrProviderPageEvidence,
} from "./pdf-ocr-provider-evidence";

const MAX_PAGE_DIMENSION = 100_000;
const MAX_NATIVE_LINES = 2_000;
const MAX_NATIVE_TEXT_LENGTH = 100_000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const finitePositive = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const nullableScore = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1 ? value : null;
const nonEmpty = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

function normalizeRegion(region: unknown, pageWidth: number, pageHeight: number) {
  if (!isRecord(region)) return null;
  const x = region.top_left_x;
  const y = region.top_left_y;
  const width = region.width;
  const height = region.height;
  if (![x, y, width, height].every((value) =>
    typeof value === "number" && Number.isFinite(value)) ||
    (x as number) < 0 || (y as number) < 0 ||
    (width as number) <= 0 || (height as number) <= 0 ||
    (x as number) + (width as number) > pageWidth ||
    (y as number) + (height as number) > pageHeight) return null;
  return {
    x: (x as number) / pageWidth,
    y: (y as number) / pageHeight,
    width: (width as number) / pageWidth,
    height: (height as number) / pageHeight,
  };
}

function imageReference(textDisplay: unknown): string | null {
  if (typeof textDisplay !== "string") return null;
  const markdownImage = textDisplay.match(/!\[[^\]]*\]\(([^)]+)\)/);
  const latexImage = textDisplay.match(/includegraphics(?:\[[^\]]*\])?\{([^}]+)\}/);
  return (markdownImage?.[1] ?? latexImage?.[1])?.trim() || null;
}

/**
 * Maps one documented Mathpix v3/pdf lines.json page into Rander's neutral
 * evidence contract. It deliberately does not infer caption/footnote edges:
 * native parent_id is retained as hierarchy, while semantic edges stay empty.
 */
export function adaptMathpixPdfLinesPage(rawPage: unknown): PdfOcrProviderPageEvidence {
  if (!isRecord(rawPage) || !finitePositive(rawPage.page) ||
      !finitePositive(rawPage.page_width) || !finitePositive(rawPage.page_height) ||
      rawPage.page_width > MAX_PAGE_DIMENSION || rawPage.page_height > MAX_PAGE_DIMENSION ||
      !Array.isArray(rawPage.lines)) {
    throw new TypeError("Invalid Mathpix PDF lines.json page.");
  }
  if (rawPage.lines.length > MAX_NATIVE_LINES) {
    throw new RangeError("Mathpix page exceeds the supported region limit.");
  }

  const pageWidth = rawPage.page_width;
  const pageHeight = rawPage.page_height;
  const warnings: string[] = [];
  const nativePageConfidence = isRecord(rawPage.page_confidence) ? rawPage.page_confidence : null;
  if (nativePageConfidence && (
    (nativePageConfidence.confidence != null && nullableScore(nativePageConfidence.confidence) === null) ||
    (nativePageConfidence.text_confidence != null && nullableScore(nativePageConfidence.text_confidence) === null) ||
    (nativePageConfidence.layout_confidence != null && nullableScore(nativePageConfidence.layout_confidence) === null)
  )) {
    warnings.push("Mathpix page-level OCR confidence contains an invalid component; that component remains unknown.");
  }
  const regions = rawPage.lines.map((rawLine) => {
    if (!isRecord(rawLine)) {
      warnings.push("A malformed Mathpix line was passed to the neutral validator and will be rejected.");
      return rawLine;
    }
    const rawType = nonEmpty(rawLine.type);
    const subtype = nonEmpty(rawLine.subtype);
    const kind = rawType ? (subtype ? rawType + ":" + subtype : rawType) : "";
    const text = rawLine.text;
    if (typeof text === "string" && text.length > MAX_NATIVE_TEXT_LENGTH) {
      warnings.push("An oversized Mathpix line will be rejected by the neutral evidence validator.");
    }
    const bbox = normalizeRegion(rawLine.region, pageWidth, pageHeight);
    if (rawLine.region != null && bbox === null) {
      warnings.push("A Mathpix line has invalid pixel geometry; its text is retained without a normalized box.");
    }
    const parseStatus = rawLine.parse_status;
    const fallbackReason = nonEmpty(rawLine.fallback_reason);
    const sourceImageRef = parseStatus === "image_fallback" || parseStatus === "failed"
      ? imageReference(rawLine.text_display) : null;
    const confidence = {
      text: nullableScore(rawLine.text_confidence),
      layout: nullableScore(rawLine.layout_confidence),
      combined: nullableScore(rawLine.confidence),
    };
    if ((rawLine.text_confidence != null && confidence.text === null) ||
        (rawLine.layout_confidence != null && confidence.layout === null) ||
        (rawLine.confidence != null && confidence.combined === null)) {
      warnings.push("A Mathpix line contains an invalid confidence value; the affected component remains unknown.");
    }
    return {
      id: rawLine.id,
      kind,
      text: typeof text === "string" ? text : null,
      bbox,
      confidence,
      parseStatus: parseStatus === "parsed" || parseStatus === "unavailable" ||
        parseStatus === "failed" || parseStatus === "image_fallback" ? parseStatus : "unknown",
      fallbackReason,
      sourceImageRef,
      parentRegionId: rawLine.parent_id ?? null,
    };
  });

  if (rawPage.parse_status && rawPage.parse_status !== "parsed") {
    warnings.push("Mathpix page parse status: " + String(rawPage.parse_status));
  }
  if (typeof rawPage.fallback_count === "number" && rawPage.fallback_count > 0) {
    warnings.push("Mathpix reports " + rawPage.fallback_count + " page regions using image fallback.");
  }

  return normalizePdfOcrProviderPageEvidence({
    provider: "mathpix-v3-pdf",
    pageNumber: rawPage.page,
    sourcePageRef: nonEmpty(rawPage.image_id),
    pageConfidence: {
      text: nullableScore(nativePageConfidence?.text_confidence),
      layout: nullableScore(nativePageConfidence?.layout_confidence),
      combined: nullableScore(nativePageConfidence?.confidence),
    },
    regions,
    relationships: [],
    warnings,
  });
}
