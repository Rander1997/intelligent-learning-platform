/**
 * Textbook-grounded diagram teaching engine.
 * Vision/OCR supplies structured page analysis; this module validates its
 * provenance and compiles a deterministic visual lesson. It does not invent
 * labels, facts, measurements or relationships.
 */
export type DiagramPoint = { x: number; y: number };
export type DiagramRegion = { x: number; y: number; width: number; height: number };
export type DiagramKind = "anatomical" | "geographical-map" | "electrical-circuit" | "chemical-structure" | "physical-model" | "process" | "graph" | "geometry" | "general";
export type DiagramEvidence = { sourceId: string; pageNumber: number; modality: "text" | "visual"; quote?: string; region: DiagramRegion };
export type TextbookDiagramNode = {
  id: string; kind: "part" | "landmark" | "symbol" | "stage" | "label"; label: string;
  evidence: DiagramEvidence[]; confidence: number; explanationBlockIds: string[]; shape?: DiagramPoint[]; cropAssetRef?: string;
};
export type TextbookDiagramRelation = {
  id: string; fromNodeId: string; toNodeId: string;
  kind: "part-of" | "located-at" | "connects-to" | "flows-to" | "sequence" | "compares";
  evidence: DiagramEvidence[]; confidence: number; explanationBlockIds: string[];
};
export type TextbookDiagramDocument = {
  schemaVersion: "textbook-diagram/1.0"; id: string; lessonId: string; kind: DiagramKind;
  title: string; sourceId: string; pageNumber: number; pageWidth: number; pageHeight: number;
  nodes: TextbookDiagramNode[]; relations: TextbookDiagramRelation[];
};
export type DiagramSourcePage = { sourceId: string; pageNumber: number; width: number; height: number; text: string };
export type DiagramIssue = { code: string; message: string; itemId?: string };
export type DiagramTeachingStepKind = "overview" | "part-focus" | "relationship" | "reconstruction" | "active-recall" | "answer-review";
export type DiagramTeachingStep = {
  id: string; kind: DiagramTeachingStepKind; focusNodeIds: string[];
  focusRelationIds: string[]; explanationBlockIds: string[];
};
export type CompiledDiagramMark =
  | { id: string; kind: "region"; points: DiagramPoint[]; nodeId: string; label: string; explanationBlockIds: string[] }
  | { id: string; kind: "connector"; fromNodeId: string; toNodeId: string; from: DiagramPoint; to: DiagramPoint; relationId: string; relationKind: TextbookDiagramRelation["kind"] }
  | { id: string; kind: "label"; nodeId: string; text: string; at: DiagramPoint };
export type CompiledDiagramTeaching = {
  diagramId: string; lessonId: string; kind: DiagramKind; title: string;
  sourceId: string; pageNumber: number; pageAspectRatio: number; steps: DiagramTeachingStep[];
  marks: CompiledDiagramMark[]; issues: DiagramIssue[];
};
const MAX_NODES = 160, MAX_RELATIONS = 320, MAX_STEPS = 500, MAX_TEXT = 500;
const isRecord = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === "object" && !Array.isArray(v));
const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= MAX_TEXT;
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const inUnit = (v: unknown): v is number => finite(v) && v >= 0 && v <= 1;
const issue = (code: string, message: string, itemId?: string): DiagramIssue => ({ code, message, ...(itemId ? { itemId } : {}) });
const validRegion = (v: unknown): v is DiagramRegion =>
  isRecord(v) && finite(v.x) && finite(v.y) && finite(v.width) && finite(v.height) &&
  v.x >= 0 && v.y >= 0 && v.width > 0 && v.height > 0 && v.x + v.width <= 1.000001 && v.y + v.height <= 1.000001;
const polygonCross = (a: DiagramPoint, b: DiagramPoint, c: DiagramPoint): number =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const polygonOnSegment = (a: DiagramPoint, b: DiagramPoint, p: DiagramPoint): boolean =>
  Math.abs(polygonCross(a, b, p)) < 1e-9 &&
  p.x >= Math.min(a.x, b.x) - 1e-9 && p.x <= Math.max(a.x, b.x) + 1e-9 &&
  p.y >= Math.min(a.y, b.y) - 1e-9 && p.y <= Math.max(a.y, b.y) + 1e-9;
const polygonSegmentsIntersect = (a: DiagramPoint, b: DiagramPoint, c: DiagramPoint, d: DiagramPoint): boolean => {
  const abC = polygonCross(a, b, c), abD = polygonCross(a, b, d);
  const cdA = polygonCross(c, d, a), cdB = polygonCross(c, d, b);
  if (((abC > 1e-9 && abD < -1e-9) || (abC < -1e-9 && abD > 1e-9)) &&
      ((cdA > 1e-9 && cdB < -1e-9) || (cdA < -1e-9 && cdB > 1e-9))) return true;
  return (Math.abs(abC) < 1e-9 && polygonOnSegment(a, b, c)) ||
    (Math.abs(abD) < 1e-9 && polygonOnSegment(a, b, d)) ||
    (Math.abs(cdA) < 1e-9 && polygonOnSegment(c, d, a)) ||
    (Math.abs(cdB) < 1e-9 && polygonOnSegment(c, d, b));
};
/** Canonical geometry guard shared by direct diagram compilation and OCR extraction. */
export function isSimpleDiagramPolygon(v: unknown): v is DiagramPoint[] {
  if (!Array.isArray(v) || v.length < 3 || v.length > 80 ||
      !v.every((p) => isRecord(p) && inUnit(p.x) && inUnit(p.y))) return false;
  const points = v as DiagramPoint[];
  if (new Set(points.map((p) => `${p.x},${p.y}`)).size !== points.length) return false;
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
      if (second === (first + 1) % points.length || (second + 1) % points.length === first) continue;
      if (polygonSegmentsIntersect(a, b, points[second], points[(second + 1) % points.length])) return false;
    }
  }
  return true;
}
const validPolygon = isSimpleDiagramPolygon;
const validEvidence = (v: unknown): v is DiagramEvidence[] =>
  Array.isArray(v) && v.length > 0 && v.length <= 12 && v.every((e) =>
    isRecord(e) && isText(e.sourceId) && Number.isSafeInteger(e.pageNumber) && (e.pageNumber as number) > 0 &&
    (e.modality === "text" ? isText(e.quote) : e.modality === "visual" && (e.quote === undefined || typeof e.quote === "string")) && validRegion(e.region));

function inspectEvidence(evidence: DiagramEvidence[], page: DiagramSourcePage, itemId: string, issues: DiagramIssue[]): void {
  for (const item of evidence) {
    if (item.sourceId !== page.sourceId || item.pageNumber !== page.pageNumber) {
      issues.push(issue("evidence-page-mismatch", "يجب أن يعود دليل الرسم إلى صفحة الكتاب المحددة نفسها.", itemId));
    } else if (item.modality === "text" && (!item.quote || !page.text.includes(item.quote))) {
      issues.push(issue("evidence-quote-not-found", "النص المستشهد به غير موجود حرفياً في نص الصفحة؛ يجب إعادة التحقق من OCR أو موضع الدليل.", itemId));
    }
  }
}

/** Validate vision/OCR output before it becomes a teaching asset. */
export function inspectTextbookDiagram(lessonId: string, lessonBlockIds: string[], page: DiagramSourcePage, document: unknown): DiagramIssue[] {
  const issues: DiagramIssue[] = [];
  if (!isText(lessonId) || !Array.isArray(lessonBlockIds) || !lessonBlockIds.length ||
      lessonBlockIds.some((id) => !isText(id)) || new Set(lessonBlockIds).size !== lessonBlockIds.length) {
    return [issue("invalid-lesson-evidence", "معرّف الدرس أو كتل الشرح المرتبطة به غير صالحة.")];
  }
  if (!isRecord(page) || !isText(page.sourceId) || !Number.isSafeInteger(page.pageNumber) || page.pageNumber < 1 ||
      !finite(page.width) || page.width <= 0 || !finite(page.height) || page.height <= 0 || typeof page.text !== "string") {
    return [issue("invalid-source-page", "بيانات صفحة الكتاب غير صالحة.")];
  }
  if (!isRecord(document) || document.schemaVersion !== "textbook-diagram/1.0" || !isText(document.id) ||
      document.lessonId !== lessonId ||
      !["anatomical", "geographical-map", "electrical-circuit", "chemical-structure", "physical-model", "process", "graph", "geometry", "general"].includes(String(document.kind)) ||
      !isText(document.title) || document.sourceId !== page.sourceId || document.pageNumber !== page.pageNumber ||
      document.pageWidth !== page.width || document.pageHeight !== page.height || !Array.isArray(document.nodes) ||
      !document.nodes.length || document.nodes.length > MAX_NODES || !Array.isArray(document.relations) ||
      document.relations.length > MAX_RELATIONS) {
    return [issue("invalid-diagram-document", "تحليل الرسم لا يطابق الدرس أو صفحة الكتاب أو حدود المخطط المعتمدة.")];
  }
  const nodeIds = new Set<string>(), nodes = new Map<string, Record<string, unknown>>();
  for (const raw of document.nodes) {
    if (!isRecord(raw) || !isText(raw.id) || !isText(raw.label) ||
        !["part", "landmark", "symbol", "stage", "label"].includes(String(raw.kind)) || !validEvidence(raw.evidence) || !finite(raw.confidence) || raw.confidence < 0 || raw.confidence > 1 ||
        !Array.isArray(raw.explanationBlockIds) || !raw.explanationBlockIds.length ||
        raw.explanationBlockIds.some((id) => !isText(id) || !lessonBlockIds.includes(id)) ||
        new Set(raw.explanationBlockIds).size !== raw.explanationBlockIds.length ||
        (raw.shape !== undefined && !validPolygon(raw.shape)) || (raw.cropAssetRef !== undefined && !isText(raw.cropAssetRef))) {
      issues.push(issue("invalid-diagram-node", "يوجد عنصر لا يطابق مخطط العناصر الموثقة.", isRecord(raw) && isText(raw.id) ? raw.id : undefined));
      continue;
    }
    if (nodeIds.has(raw.id)) issues.push(issue("duplicate-node-id", "معرّف عنصر الرسم مكرر.", raw.id));
    nodeIds.add(raw.id); nodes.set(raw.id, raw);
    inspectEvidence(raw.evidence as DiagramEvidence[], page, raw.id, issues);
    if ((raw.confidence as number) < 0.75) issues.push(issue("low-confidence-node", "ثقة استخراج هذا الجزء منخفضة؛ يجب الامتناع عن تدريسه حتى تتم مراجعة الصورة.", raw.id));
    if (!(raw.evidence as DiagramEvidence[]).some((e) => e.modality === "text" && Boolean(e.quote?.includes(raw.label as string)))) {
      issues.push(issue("node-label-not-grounded", "اسم العنصر لا يظهر حرفياً في أدلته؛ لا يجوز اختراع تسمية للرسم.", raw.id));
    }
  }
  const relationIds = new Set<string>();
  for (const raw of document.relations) {
    if (!isRecord(raw) || !isText(raw.id) || !isText(raw.fromNodeId) || !isText(raw.toNodeId) ||
        raw.fromNodeId === raw.toNodeId ||
        !["part-of", "located-at", "connects-to", "flows-to", "sequence", "compares"].includes(String(raw.kind)) ||
        !validEvidence(raw.evidence) || !finite(raw.confidence) || raw.confidence < 0 || raw.confidence > 1 ||
        !Array.isArray(raw.explanationBlockIds) || !raw.explanationBlockIds.length ||
        raw.explanationBlockIds.some((id) => !isText(id) || !lessonBlockIds.includes(id)) ||
        new Set(raw.explanationBlockIds).size !== raw.explanationBlockIds.length) {
      issues.push(issue("invalid-diagram-relation", "توجد علاقة غير صالحة بين عناصر الرسم.", isRecord(raw) && isText(raw.id) ? raw.id : undefined));
      continue;
    }
    if (relationIds.has(raw.id)) issues.push(issue("duplicate-relation-id", "معرّف العلاقة مكرر.", raw.id));
    relationIds.add(raw.id);
    if (!nodes.has(raw.fromNodeId) || !nodes.has(raw.toNodeId)) issues.push(issue("unknown-relation-node", "العلاقة تشير إلى عنصر غير موجود في الرسم.", raw.id));
    inspectEvidence(raw.evidence as DiagramEvidence[], page, raw.id, issues);
    if ((raw.confidence as number) < 0.75) issues.push(issue("low-confidence-relation", "ثقة استخراج العلاقة منخفضة؛ يجب الامتناع عن عرضها كحقيقة.", raw.id));
  }
  return issues;
}

/** Deterministic teaching: whole figure, one part at a time, relationships, rebuild, recall. */
export function createDiagramTeachingPlan(document: TextbookDiagramDocument, explanationBlockIds: string[]): DiagramTeachingStep[] {
  const ids = [...new Set(explanationBlockIds.filter(isText))];
  const steps: DiagramTeachingStep[] = [{
    id: "overview", kind: "overview", focusNodeIds: document.nodes.map((n) => n.id),
    focusRelationIds: document.relations.map((r) => r.id),
    explanationBlockIds: [...new Set(document.nodes.flatMap((node) => node.explanationBlockIds))].filter((id) => ids.includes(id)),
  }];
  for (const node of document.nodes) steps.push({
    id: "focus-" + node.id, kind: "part-focus", focusNodeIds: [node.id],
    focusRelationIds: [], explanationBlockIds: node.explanationBlockIds.filter((id) => ids.includes(id)),
  });
  // Batch relation walkthroughs so the compiled plan stays within MAX_STEPS
  // even for the largest accepted textbook diagrams.
  const relationBatchSize = 10;
  for (let offset = 0; offset < document.relations.length; offset += relationBatchSize) {
    const batch = document.relations.slice(offset, offset + relationBatchSize);
    steps.push({
      id: "relations-" + (Math.floor(offset / relationBatchSize) + 1),
      kind: "relationship",
      focusNodeIds: [...new Set(batch.flatMap((relation) => [relation.fromNodeId, relation.toNodeId]))],
      focusRelationIds: batch.map((relation) => relation.id),
      explanationBlockIds: [...new Set(batch.flatMap((relation) => relation.explanationBlockIds))].filter((id) => ids.includes(id)),
    });
  }
  const rebuiltNodeIds = new Set<string>();
  for (let index = 0; index < document.nodes.length; index += 1) {
    rebuiltNodeIds.add(document.nodes[index].id);
    const visibleRelations = document.relations.filter((relation) =>
      rebuiltNodeIds.has(relation.fromNodeId) && rebuiltNodeIds.has(relation.toNodeId)).map((relation) => relation.id);
    steps.push({ id: "reconstruct-" + (index + 1), kind: "reconstruction",
      focusNodeIds: document.nodes.slice(0, index + 1).map((node) => node.id),
      focusRelationIds: visibleRelations,
      explanationBlockIds: [...new Set(document.nodes.slice(0, index + 1).flatMap((node) => node.explanationBlockIds))].filter((id) => ids.includes(id)) });
  }
  steps.push({ id: "active-recall", kind: "active-recall",
    focusNodeIds: document.nodes.map((n) => n.id), focusRelationIds: document.relations.map((r) => r.id),
    explanationBlockIds: [] });
  steps.push({ id: "answer-review", kind: "answer-review",
    focusNodeIds: document.nodes.map((n) => n.id), focusRelationIds: document.relations.map((r) => r.id),
    explanationBlockIds: [...new Set([...document.nodes.flatMap((node) => node.explanationBlockIds),
      ...document.relations.flatMap((relation) => relation.explanationBlockIds)])].filter((id) => ids.includes(id)) });
  return steps;
}

export function inspectDiagramTeachingPlan(document: TextbookDiagramDocument, lessonBlockIds: string[], steps: unknown): DiagramIssue[] {
  if (!Array.isArray(steps) || !steps.length || steps.length > MAX_STEPS) {
    return [issue("invalid-teaching-plan", "خطة تدريس الرسم فارغة أو تتجاوز الحد المسموح.")];
  }
  const nodeIds = new Set(document.nodes.map((n) => n.id)), relationIds = new Set(document.relations.map((r) => r.id));
  const blockIds = new Set(lessonBlockIds), stepIds = new Set<string>(), issues: DiagramIssue[] = [];
  for (const raw of steps) {
    if (!isRecord(raw) || !isText(raw.id) ||
        !["overview", "part-focus", "relationship", "reconstruction", "active-recall", "answer-review"].includes(String(raw.kind)) ||
        !Array.isArray(raw.focusNodeIds) || !raw.focusNodeIds.length || !raw.focusNodeIds.every((id) => nodeIds.has(String(id))) ||
        !Array.isArray(raw.focusRelationIds) || !raw.focusRelationIds.every((id) => relationIds.has(String(id))) ||
        !Array.isArray(raw.explanationBlockIds) || !raw.explanationBlockIds.every((id) => isText(id) && blockIds.has(id))) {
      issues.push(issue("invalid-teaching-step", "خطوة التدريس تشير إلى عنصر أو علاقة أو كتلة شرح غير موجودة.", isRecord(raw) && isText(raw.id) ? raw.id : undefined));
      continue;
    }
    if (stepIds.has(raw.id)) issues.push(issue("duplicate-teaching-step-id", "معرّف خطوة التدريس مكرر.", raw.id));
    stepIds.add(raw.id);
    if (raw.kind === "relationship" && !(raw.focusRelationIds as unknown[]).length)
      issues.push(issue("relationship-step-without-relation", "خطوة شرح العلاقة يجب أن تحدد علاقة موثقة.", raw.id));
    if (raw.kind === "part-focus" && (raw.focusNodeIds as unknown[]).length !== 1)
      issues.push(issue("part-focus-not-isolated", "خطوة التركيز على الجزء يجب أن تعزل عنصراً واحداً.", raw.id));
  }
  return issues;
}

export function compileTextbookDiagramTeaching(
  lessonId: string, lessonBlockIds: string[], page: DiagramSourcePage, input: unknown, steps?: unknown,
): CompiledDiagramTeaching {
  const issues = inspectTextbookDiagram(lessonId, lessonBlockIds, page, input);
  if (issues.length || !isRecord(input)) return {
    diagramId: isRecord(input) && isText(input.id) ? input.id : "invalid", lessonId, kind: "general",
    title: "", sourceId: page.sourceId, pageNumber: page.pageNumber, pageAspectRatio: page.width / page.height, steps: [], marks: [], issues,
  };
  const document = input as unknown as TextbookDiagramDocument;
  const plan = steps ?? createDiagramTeachingPlan(document, lessonBlockIds);
  issues.push(...inspectDiagramTeachingPlan(document, lessonBlockIds, plan));
  if (issues.length) return { diagramId: document.id, lessonId, kind: document.kind, title: document.title,
    sourceId: document.sourceId, pageNumber: document.pageNumber, pageAspectRatio: page.width / page.height, steps: [], marks: [], issues };
  const marks: CompiledDiagramMark[] = [];
  const connectorAnchors = new Map(document.nodes.map((node) => {
    const region = node.evidence[0].region;
    const points = node.shape ?? [
      { x: region.x, y: region.y },
      { x: region.x + region.width, y: region.y },
      { x: region.x + region.width, y: region.y + region.height },
      { x: region.x, y: region.y + region.height },
    ];
    return [node.id, {
      x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
      y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
    }] as const;
  }));
  for (const node of document.nodes) {
    const evidenceRegion = node.evidence[0].region;
    const points = node.shape ?? [
      { x: evidenceRegion.x, y: evidenceRegion.y },
      { x: evidenceRegion.x + evidenceRegion.width, y: evidenceRegion.y },
      { x: evidenceRegion.x + evidenceRegion.width, y: evidenceRegion.y + evidenceRegion.height },
      { x: evidenceRegion.x, y: evidenceRegion.y + evidenceRegion.height },
    ];
    marks.push({ id: "region-" + node.id, kind: "region", points, nodeId: node.id, label: node.label, explanationBlockIds: node.explanationBlockIds });
    marks.push({ id: "label-" + node.id, kind: "label", nodeId: node.id, text: node.label, at: { x: evidenceRegion.x + evidenceRegion.width / 2, y: evidenceRegion.y + evidenceRegion.height / 2 } });
  }
  for (const relation of document.relations) marks.push({
    id: "relation-" + relation.id, kind: "connector", fromNodeId: relation.fromNodeId,
    toNodeId: relation.toNodeId, from: connectorAnchors.get(relation.fromNodeId)!,
    to: connectorAnchors.get(relation.toNodeId)!, relationId: relation.id, relationKind: relation.kind,
  });
  return { diagramId: document.id, lessonId, kind: document.kind, title: document.title,
    sourceId: document.sourceId, pageNumber: document.pageNumber, pageAspectRatio: document.pageWidth / document.pageHeight, steps: plan as DiagramTeachingStep[], marks, issues: [] };
}

/** Snapshot marks for a step. Recall suppresses labels but preserves the target nodes. */
export function getDiagramTeachingStepState(compiled: CompiledDiagramTeaching, stepIndex: number, reducedMotion = false) {
  if (compiled.issues.length || !Number.isFinite(stepIndex) || !compiled.steps.length) return null;
  const index = Math.max(0, Math.min(compiled.steps.length - 1, Math.floor(stepIndex))), step = compiled.steps[index];
  const focused = new Set(step.focusNodeIds);
  const visibleMarks = compiled.marks.filter((mark) => {
    if (mark.kind === "region") return step.kind !== "reconstruction" || focused.has(mark.nodeId);
    if (mark.kind === "connector") {
      if (step.kind === "overview" || step.kind === "active-recall" || step.kind === "answer-review") return true;
      if (step.kind === "part-focus") return focused.has(mark.fromNodeId) || focused.has(mark.toNodeId);
      if (step.kind === "reconstruction") return focused.has(mark.fromNodeId) && focused.has(mark.toNodeId);
      return step.focusRelationIds.includes(mark.relationId);
    }
    if (step.kind === "active-recall") return false;
    if (step.kind === "overview" || step.kind === "answer-review") return true;
    return focused.has(mark.nodeId);
  });
  void reducedMotion;
  return { step, visibleMarks, focusedNodeIds: step.focusNodeIds,
    hiddenNodeIds: step.kind === "active-recall" ? step.focusNodeIds : [] };
}

/** Backwards-compatible public name used by existing curriculum integrations. */
export function compileTextbookDiagram(
  lessonId: string, lessonBlockIds: string[], page: DiagramSourcePage, input: unknown, steps?: unknown,
): CompiledDiagramTeaching {
  return compileTextbookDiagramTeaching(lessonId, lessonBlockIds, page, input, steps);
}
