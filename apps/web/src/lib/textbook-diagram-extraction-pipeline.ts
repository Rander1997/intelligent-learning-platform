import {
  compileTextbookDiagramTeaching,
  type DiagramKind,
  type DiagramPoint,
  type DiagramRegion,
  type DiagramSourcePage,
  type TextbookDiagramDocument,
  type TextbookDiagramNode,
  type TextbookDiagramRelation,
  type DiagramIssue,
  type CompiledDiagramTeaching,
} from "./textbook-diagram-teaching-engine";
import {
  prepareDiagramOcrPage,
  createDiagramEvidenceFromOcrLine,
  type DiagramOcrLineEvidence,
} from "./textbook-diagram-ocr-bridge";

export type OfficialDiagramPageInput = {
  lessonId: string;
  lessonBlockIds: string[];
  sourceId: string;
  pageNumber: number;
};

export type TrustedLessonExplanationBlock = { id: string; title?: string; body: string };

export type ResolvedOfficialDiagramPage = {
  authorized: true;
  sourceKind: "official-curriculum";
  sourceId: string;
  pageNumber: number;
  pageWidth: number;
  pageHeight: number;
  /** Opaque ID from the trusted official curriculum asset resolver; never a URL. */
  pageImageAssetId: string;
  ocrWords: Parameters<typeof prepareDiagramOcrPage>[0]["words"];
  /** Trusted lesson content resolved server-side, in the exact order supplied by lessonBlockIds. */
  lessonBlocks: TrustedLessonExplanationBlock[];
};

export type OfficialCurriculumDiagramPageResolver = {
  /** Must enforce server-side lesson/source/page permissions and exclude personal uploads. */
  resolveOfficialPage(input: OfficialDiagramPageInput): Promise<ResolvedOfficialDiagramPage | null>;
};

export type DiagramSemanticVerificationRequest = {
  pageImageAssetId: string;
  sourceId: string;
  pageNumber: number;
  pageText: string;
  lessonBlocks: readonly TrustedLessonExplanationBlock[];
  diagramRegion: DiagramRegion;
  nodes: Array<{ id: string; label: string; quote: string; evidenceRegion: DiagramRegion; confidence: number; explanationBlockIds: string[] }>;
  relations: Array<{ id: string; fromNodeId: string; toNodeId: string; kind: string;
    evidenceModality: "text" | "visual"; quote?: string; evidenceRegion: DiagramRegion;
    confidence: number; explanationBlockIds: string[] }>;
};
export type DiagramSemanticVerifier = {
  verifierId: string;
  /** Independent semantic check: confirm each claim is actually depicted and supported by this page. */
  verify(request: DiagramSemanticVerificationRequest): Promise<unknown>;
};

export type DiagramVisionRequest = {
  pageImageAssetId: string;
  sourceId: string;
  pageNumber: number;
  pageWidth: number;
  pageHeight: number;
  lessonId: string;
  ocrLines: readonly DiagramOcrLineEvidence[];
  /** Actual authorized lesson text; the vision model may map to these IDs but must not author explanations. */
  lessonBlocks: readonly TrustedLessonExplanationBlock[];
  /** Explicitly prohibit external facts, labels, examples and reference imagery. */
  groundingPolicy: "selected-official-page-only";
};

export type DiagramVisionNodeProposal = {
  id: string;
  kind: TextbookDiagramNode["kind"];
  label: string;
  ocrLineIndex: number;
  evidenceQuote: string;
  /** Full-page normalized polygon detected from the actual page image. */
  shape: DiagramPoint[];
  confidence: number;
  explanationBlockIds: string[];
};

export type DiagramVisionRelationProposal = {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  kind: TextbookDiagramRelation["kind"];
  evidenceModality: "text" | "visual";
  ocrLineIndex?: number;
  evidenceQuote?: string;
  evidenceRegion?: DiagramRegion;
  confidence: number;
  explanationBlockIds: string[];
};

export type DiagramVisionProposal = {
  id: string;
  kind: DiagramKind;
  title: string;
  region: DiagramRegion;
  nodes: DiagramVisionNodeProposal[];
  relations: DiagramVisionRelationProposal[];
  abstain?: boolean;
  abstentionReason?: string;
};

export type DiagramVisionProvider = {
  providerId: string;
  analyzePage(request: DiagramVisionRequest): Promise<unknown>;
};

export type DiagramExtractionResult = {
  status: "ready-for-teaching" | "needs-review" | "abstained";
  diagram: CompiledDiagramTeaching | null;
  sourcePage: DiagramSourcePage;
  detectedRegion: DiagramRegion | null;
  warnings: string[];
  issues: DiagramIssue[];
  providerId: string;
  verifierId: string;
};

const MAX_ASSET_ID = 200;
const MAX_LESSON_BLOCKS = 80;
const MAX_PAGE_DIMENSION = 100000;
const MAX_NODES = 160;
const MAX_RELATIONS = 320;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= 500;
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const inUnit = (value: unknown): value is number => finite(value) && value >= 0 && value <= 1;
const validRegion = (value: unknown): value is DiagramRegion =>
  isRecord(value) && inUnit(value.x) && inUnit(value.y) && finite(value.width) &&
  finite(value.height) && value.width > 0 && value.height > 0 &&
  value.x + value.width <= 1.000001 && value.y + value.height <= 1.000001;
const cross = (a: DiagramPoint, b: DiagramPoint, c: DiagramPoint): number =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const onSegment = (a: DiagramPoint, b: DiagramPoint, p: DiagramPoint): boolean =>
  Math.abs(cross(a, b, p)) < 1e-9 &&
  p.x >= Math.min(a.x, b.x) - 1e-9 && p.x <= Math.max(a.x, b.x) + 1e-9 &&
  p.y >= Math.min(a.y, b.y) - 1e-9 && p.y <= Math.max(a.y, b.y) + 1e-9;
const segmentsIntersect = (a: DiagramPoint, b: DiagramPoint, c: DiagramPoint, d: DiagramPoint): boolean => {
  const abC = cross(a, b, c), abD = cross(a, b, d);
  const cdA = cross(c, d, a), cdB = cross(c, d, b);
  if (((abC > 1e-9 && abD < -1e-9) || (abC < -1e-9 && abD > 1e-9)) &&
      ((cdA > 1e-9 && cdB < -1e-9) || (cdA < -1e-9 && cdB > 1e-9))) return true;
  return (Math.abs(abC) < 1e-9 && onSegment(a, b, c)) ||
    (Math.abs(abD) < 1e-9 && onSegment(a, b, d)) ||
    (Math.abs(cdA) < 1e-9 && onSegment(c, d, a)) ||
    (Math.abs(cdB) < 1e-9 && onSegment(c, d, b));
};
/** Accept simple polygons only; reject collapsed, repeated-point and self-crossing shapes. */
const validShape = (value: unknown): value is DiagramPoint[] => {
  if (!Array.isArray(value) || value.length < 3 || value.length > 80 ||
      !value.every((point) => isRecord(point) && inUnit(point.x) && inUnit(point.y))) return false;
  const points = value as DiagramPoint[];
  if (new Set(points.map((point) => `${point.x},${point.y}`)).size !== points.length) return false;
  let twiceArea = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index], next = points[(index + 1) % points.length];
    twiceArea += current.x * next.y - next.x * current.y;
    if (Math.hypot(next.x - current.x, next.y - current.y) < 1e-6) return false;
  }
  if (Math.abs(twiceArea) < 1e-6) return false;
  for (let first = 0; first < points.length; first += 1) {
    const a = points[first], b = points[(first + 1) % points.length];
    for (let second = first + 1; second < points.length; second += 1) {
      if (second === first || second === (first + 1) % points.length ||
          (second + 1) % points.length === first) continue;
      if (segmentsIntersect(a, b, points[second], points[(second + 1) % points.length])) return false;
    }
  }
  return true;
};
const insideRegion = (shape: DiagramPoint[], region: DiagramRegion): boolean =>
  shape.every((point) => point.x >= region.x - 0.002 && point.y >= region.y - 0.002 &&
    point.x <= region.x + region.width + 0.002 && point.y <= region.y + region.height + 0.002);
const issue = (code: string, message: string, itemId?: string): DiagramIssue =>
  ({ code, message, ...(itemId ? { itemId } : {}) });
const assetIdIsOpaque = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= MAX_ASSET_ID &&
  /^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(value);

function parseProposal(raw: unknown, input: OfficialDiagramPageInput,
  page: DiagramSourcePage, pageWidth: number, pageHeight: number, lines: DiagramOcrLineEvidence[]) {
  const issues: DiagramIssue[] = [];
  if (!isRecord(raw) || raw.abstain === true) {
    return { proposal: null, issues, abstained: true,
      reason: isRecord(raw) && isText(raw.abstentionReason) ? raw.abstentionReason : "امتنع محرك الرؤية عن تفسير الرسم بثقة كافية." };
  }
  if (!isText(raw.id) || !isText(raw.title) ||
      !["anatomical", "geographical-map", "electrical-circuit", "chemical-structure",
        "physical-model", "process", "graph", "geometry", "general"].includes(String(raw.kind)) ||
      !validRegion(raw.region) || !Array.isArray(raw.nodes) || !raw.nodes.length ||
      raw.nodes.length > MAX_NODES || !Array.isArray(raw.relations) || raw.relations.length > MAX_RELATIONS) {
    return { proposal: null, issues: [issue("invalid-vision-proposal", "مخرجات الرؤية لا تطابق عقد تحليل الرسم.")],
      abstained: false, reason: "" };
  }
  const nodes: TextbookDiagramNode[] = [];
  const nodeIds = new Set<string>();
  for (const item of raw.nodes) {
    if (!isRecord(item) || !isText(item.id) || nodeIds.has(item.id) ||
        !["part", "landmark", "symbol", "stage", "label"].includes(String(item.kind)) ||
        !isText(item.label) || !Number.isSafeInteger(item.ocrLineIndex) ||
        !isText(item.evidenceQuote) || !validShape(item.shape) ||
        !Array.isArray(item.explanationBlockIds) || !item.explanationBlockIds.length ||
        item.explanationBlockIds.some((id) => !isText(id) || !input.lessonBlockIds.includes(id)) ||
        new Set(item.explanationBlockIds).size !== item.explanationBlockIds.length ||
        !finite(item.confidence) || item.confidence < 0 || item.confidence > 1 ||
        !insideRegion(item.shape, raw.region as DiagramRegion)) {
      issues.push(issue("invalid-vision-node", "تعذر التحقق من شكل أو دليل أحد أجزاء الرسم.", isRecord(item) && isText(item.id) ? item.id : undefined));
      continue;
    }
    const line = lines[item.ocrLineIndex as number];
    const evidence = line && createDiagramEvidenceFromOcrLine(page, line, item.evidenceQuote);
    if (!evidence || !item.evidenceQuote.includes(item.label)) {
      issues.push(issue("node-ocr-evidence-mismatch", "تسمية الجزء لا تطابق نص OCR حرفياً في الصفحة المحددة.", item.id));
      continue;
    }
    nodeIds.add(item.id);
    nodes.push({
      id: item.id, kind: item.kind as TextbookDiagramNode["kind"], label: item.label,
      confidence: item.confidence, shape: item.shape as DiagramPoint[], evidence: [evidence],
      explanationBlockIds: item.explanationBlockIds as string[],
    });
  }
  const relations: TextbookDiagramRelation[] = [];
  const relationIds = new Set<string>();
  for (const item of raw.relations) {
    if (!isRecord(item) || !isText(item.id) || relationIds.has(item.id) ||
        !isText(item.fromNodeId) || !isText(item.toNodeId) || item.fromNodeId === item.toNodeId ||
        !["part-of", "located-at", "connects-to", "flows-to", "sequence", "compares"].includes(String(item.kind)) ||
        !["text", "visual"].includes(String(item.evidenceModality)) ||
        !Array.isArray(item.explanationBlockIds) || !item.explanationBlockIds.length ||
        item.explanationBlockIds.some((id) => !isText(id) || !input.lessonBlockIds.includes(id)) ||
        new Set(item.explanationBlockIds).size !== item.explanationBlockIds.length ||
        !finite(item.confidence) || item.confidence < 0 || item.confidence > 1) {
      issues.push(issue("invalid-vision-relation", "تعذر التحقق من إحدى علاقات الرسم.", isRecord(item) && isText(item.id) ? item.id : undefined));
      continue;
    }
    let evidence: ReturnType<typeof createDiagramEvidenceFromOcrLine> = null;
    if (item.evidenceModality === "text") {
      const line = Number.isSafeInteger(item.ocrLineIndex) ? lines[item.ocrLineIndex as number] : undefined;
      if (line && isText(item.evidenceQuote)) evidence = createDiagramEvidenceFromOcrLine(page, line, item.evidenceQuote);
    } else if (validRegion(item.evidenceRegion)) {
      const r = item.evidenceRegion;
      const corners = [{ x: r.x, y: r.y }, { x: r.x + r.width, y: r.y },
        { x: r.x + r.width, y: r.y + r.height }, { x: r.x, y: r.y + r.height }];
      if (insideRegion(corners, raw.region as DiagramRegion)) {
        evidence = { sourceId: page.sourceId, pageNumber: page.pageNumber, modality: "visual", region: r };
      }
    }
    if (!evidence) {
      issues.push(issue("relation-evidence-mismatch", "دليل العلاقة النصي أو البصري لا يطابق منطقة الرسم المحددة.", item.id));
      continue;
    }
    relationIds.add(item.id);
    relations.push({
      id: item.id, fromNodeId: item.fromNodeId, toNodeId: item.toNodeId,
      kind: item.kind as TextbookDiagramRelation["kind"], confidence: item.confidence, evidence: [evidence],
      explanationBlockIds: item.explanationBlockIds as string[],
    });
  }
  if (nodes.length !== raw.nodes.length || relations.length !== raw.relations.length) {
    return { proposal: null, issues, abstained: false, reason: "" };
  }
  const document: TextbookDiagramDocument = {
    schemaVersion: "textbook-diagram/1.0", id: raw.id, lessonId: input.lessonId,
    kind: raw.kind as DiagramKind, title: raw.title, sourceId: input.sourceId,
    pageNumber: input.pageNumber, pageWidth, pageHeight,
    nodes, relations,
  };
  return { proposal: { document, region: raw.region as DiagramRegion }, issues, abstained: false, reason: "" };
}

/**
 * Source-to-teaching orchestration. The injected vision provider is deliberately
 * separate from domain validation so no vendor or invented model is implied.
 * A provider proposal is never trusted until OCR, page geometry, provenance,
 * confidence and the deterministic teaching compiler all accept it.
 */
export async function extractOfficialTextbookDiagram(
  input: OfficialDiagramPageInput,
  provider: DiagramVisionProvider,
  resolver: OfficialCurriculumDiagramPageResolver,
  verifier: DiagramSemanticVerifier,
): Promise<DiagramExtractionResult> {
  if (!input || !isText(input.lessonId) || !Array.isArray(input.lessonBlockIds) ||
      !input.lessonBlockIds.length || input.lessonBlockIds.length > MAX_LESSON_BLOCKS ||
      input.lessonBlockIds.some((id) => !isText(id)) ||
      new Set(input.lessonBlockIds).size !== input.lessonBlockIds.length ||
      !isText(input.sourceId) || !Number.isSafeInteger(input.pageNumber) || input.pageNumber < 1 ||
      !provider || !isText(provider.providerId) || typeof provider.analyzePage !== "function" ||
      !resolver || typeof resolver.resolveOfficialPage !== "function" ||
      !verifier || !isText(verifier.verifierId) || typeof verifier.verify !== "function") {
    throw new Error("مدخلات استخراج رسم المنهج أو موفر الرؤية غير صالحة.");
  }
  const resolved = await resolver.resolveOfficialPage(input);
  if (!resolved || resolved.authorized !== true || resolved.sourceKind !== "official-curriculum" ||
      resolved.sourceId !== input.sourceId || resolved.pageNumber !== input.pageNumber ||
      !finite(resolved.pageWidth) || resolved.pageWidth <= 0 || resolved.pageWidth > MAX_PAGE_DIMENSION ||
      !finite(resolved.pageHeight) || resolved.pageHeight <= 0 || resolved.pageHeight > MAX_PAGE_DIMENSION ||
      !assetIdIsOpaque(resolved.pageImageAssetId) || !Array.isArray(resolved.ocrWords) ||
      !Array.isArray(resolved.lessonBlocks) || resolved.lessonBlocks.length !== input.lessonBlockIds.length ||
      resolved.lessonBlocks.some((block, index) => !isRecord(block) || block.id !== input.lessonBlockIds[index] ||
        (block.title !== undefined && !isText(block.title)) || typeof block.body !== "string" || !block.body.trim() || block.body.length > 12000) ||
      new Set(resolved.lessonBlocks.map((block) => isRecord(block) ? block.id : "")).size !== input.lessonBlockIds.length) {
    throw new Error("لا يمكن تحليل صفحة لا تنتمي إلى مصدر رسمي مصرح به لهذا الدرس.");
  }
  const prepared = prepareDiagramOcrPage({
    sourceId: resolved.sourceId, pageNumber: resolved.pageNumber,
    pageWidth: resolved.pageWidth, pageHeight: resolved.pageHeight, words: resolved.ocrWords,
  });
  const warnings = [...prepared.warnings];
  const emptyResult = (status: DiagramExtractionResult["status"], issues: DiagramIssue[] = [], region: DiagramRegion | null = null): DiagramExtractionResult => ({
    status, diagram: null, sourcePage: prepared.page, detectedRegion: region,
    warnings, issues, providerId: provider.providerId, verifierId: verifier.verifierId,
  });
  if (!prepared.lines.length || prepared.confidence === null || prepared.confidence < 0.65) {
    warnings.push("أُوقف التحليل الآلي قبل تفسير التسميات بسبب غياب نص OCR موثوق؛ يلزم فحص الصفحة يدوياً.");
    return emptyResult("needs-review");
  }
  const raw = await provider.analyzePage({
    pageImageAssetId: resolved.pageImageAssetId, sourceId: input.sourceId,
    pageNumber: input.pageNumber, pageWidth: resolved.pageWidth, pageHeight: resolved.pageHeight,
    lessonId: input.lessonId, ocrLines: prepared.lines, lessonBlocks: resolved.lessonBlocks,
    groundingPolicy: "selected-official-page-only",
  });
  const parsed = parseProposal(raw, input, prepared.page, resolved.pageWidth, resolved.pageHeight, prepared.lines);
  if (parsed.abstained) {
    warnings.push(parsed.reason);
    return emptyResult("abstained");
  }
  if (!parsed.proposal || parsed.issues.length) {
    warnings.push("اقتراح الرؤية لم يجتز فحوص البنية أو أدلة الصفحة؛ لم يتم إنشاء درس منه.");
    return emptyResult("needs-review", parsed.issues);
  }
  const document = parsed.proposal.document;
  const verification = await verifier.verify({
    pageImageAssetId: resolved.pageImageAssetId, sourceId: input.sourceId,
    pageNumber: input.pageNumber, pageText: prepared.page.text, lessonBlocks: resolved.lessonBlocks,
    diagramRegion: parsed.proposal.region,
    nodes: document.nodes.map((node) => ({ id: node.id, label: node.label,
      quote: node.evidence[0].quote ?? "", evidenceRegion: node.evidence[0].region,
      confidence: node.confidence, explanationBlockIds: node.explanationBlockIds })),
    relations: document.relations.map((relation) => ({ id: relation.id,
      fromNodeId: relation.fromNodeId, toNodeId: relation.toNodeId, kind: relation.kind,
      evidenceModality: relation.evidence[0].modality, quote: relation.evidence[0].quote,
      evidenceRegion: relation.evidence[0].region, confidence: relation.confidence,
      explanationBlockIds: relation.explanationBlockIds })),
  });
  if (!isRecord(verification) || !Array.isArray(verification.approvedNodeIds) ||
      !Array.isArray(verification.approvedRelationIds) ||
      !Array.isArray(verification.rejectedIds) || !Array.isArray(verification.uncertainIds)) {
    warnings.push("لم تتوفر نتيجة تحقق دلالي مستقلة وصالحة؛ أُوقف نشر الرسم.");
    return emptyResult("needs-review", [issue("semantic-verification-unavailable", "يلزم تحقق دلالي مستقل من أجزاء الرسم وعلاقاته.")], parsed.proposal.region);
  }
  const approvedNodes = new Set(verification.approvedNodeIds.filter(isText));
  const approvedRelations = new Set(verification.approvedRelationIds.filter(isText));
  const expectedNodes = document.nodes.map((node) => node.id);
  const expectedRelations = document.relations.map((relation) => relation.id);
  const expectedMappings = [...document.nodes.flatMap((node) => node.explanationBlockIds.map((blockId) => `node:${node.id}:${blockId}`)),
    ...document.relations.flatMap((relation) => relation.explanationBlockIds.map((blockId) => `relation:${relation.id}:${blockId}`))];
  const rawMappings = Array.isArray(verification.approvedExplanationMappings) ? verification.approvedExplanationMappings : [];
  const approvedMappings = rawMappings.filter(isText);
  const allMappingsVerified = rawMappings.every(isText) && expectedMappings.every((mapping) => approvedMappings.includes(mapping)) &&
    new Set(approvedMappings).size === expectedMappings.length && approvedMappings.length === expectedMappings.length;
  const allVerified = expectedNodes.every((id) => approvedNodes.has(id)) &&
    expectedRelations.every((id) => approvedRelations.has(id)) &&
    verification.rejectedIds.length === 0 && verification.uncertainIds.length === 0 && allMappingsVerified &&
    verification.approvedNodeIds.every(isText) && verification.approvedRelationIds.every(isText) &&
    new Set(verification.approvedNodeIds).size === expectedNodes.length &&
    new Set(verification.approvedRelationIds).size === expectedRelations.length &&
    approvedNodes.size === expectedNodes.length && approvedRelations.size === expectedRelations.length;
  if (!allVerified) {
    warnings.push("لم يجتز جزء أو علاقة التحقق الدلالي المستقل؛ لم يُنشر الرسم كدرس جاهز.");
    return emptyResult("needs-review", [issue("semantic-verification-incomplete", "يجب التحقق من كل جزء وعلاقة ومن صحة ربط كل جزء بكتلة الشرح قبل تدريس الرسم.")], parsed.proposal.region);
  }
  const compiled = compileTextbookDiagramTeaching(
    input.lessonId, input.lessonBlockIds, prepared.page, document,
  );
  if (compiled.issues.length) {
    warnings.push("لم يجتز الرسم التحقق النهائي من المصدر والعلاقات والثقة؛ يحتاج إلى مراجعة.");
    return emptyResult("needs-review", compiled.issues, parsed.proposal.region);
  }
  return {
    status: "ready-for-teaching", diagram: compiled, sourcePage: prepared.page,
    detectedRegion: parsed.proposal.region, warnings, issues: [], providerId: provider.providerId, verifierId: verifier.verifierId,
  };
}
