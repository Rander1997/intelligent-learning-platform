export type PdfLearningNodeKind =
  | "document" | "section" | "lesson" | "paragraph" | "heading"
  | "question" | "option" | "answer" | "explanation"
  | "term" | "definition" | "example" | "figure" | "table" | "table-cell";

export type PdfLearningRelation =
  | "contains" | "has-option" | "answers" | "explains"
  | "defines" | "example-of" | "illustrates" | "cell-of";

export type PdfLearningReviewState = "proposed" | "reviewed" | "confirmed" | "rejected";

export type PdfLearningEvidence = {
  pageNumber: number;
  /** Normalized page rectangle; optional when only textual evidence is available. */
  bounds?: { x: number; y: number; width: number; height: number };
  /** Indexes into the page's immutable OCR word array. */
  sourceWordIndexes: number[];
  /** Exact source excerpt; never replace this with generated explanatory text. */
  evidenceText: string;
  /** OCR/structure evidence score, not a calibrated probability of truth. */
  confidence: number | null;
};

export type PdfLearningNode = {
  id: string;
  documentId: string;
  kind: PdfLearningNodeKind;
  text: string;
  evidence: PdfLearningEvidence;
  reviewState: PdfLearningReviewState;
};

export type PdfLearningEdge = {
  id: string;
  documentId: string;
  fromNodeId: string;
  toNodeId: string;
  relation: PdfLearningRelation;
  evidence: PdfLearningEvidence;
  reviewState: PdfLearningReviewState;
};

export type PdfLearningGraph = {
  schemaVersion: 1;
  scope: "personal-pdf";
  documentId: string;
  nodes: PdfLearningNode[];
  edges: PdfLearningEdge[];
};

export type PdfLearningGraphIssue = {
  code:
    | "invalid-graph" | "invalid-document-id" | "duplicate-node-id" | "duplicate-edge-id"
    | "invalid-node" | "invalid-edge" | "missing-endpoint" | "cross-document-link"
    | "self-link" | "incompatible-relation" | "invalid-evidence" | "invalid-confidence"
    | "invalid-bounds" | "invalid-word-index" | "duplicate-word-index" | "empty-evidence" | "empty-node-text" | "hierarchy-cycle";
  path: string;
  message: string;
};

const NODE_KINDS = new Set<PdfLearningNodeKind>([
  "document", "section", "lesson", "paragraph", "heading", "question", "option",
  "answer", "explanation", "term", "definition", "example", "figure", "table", "table-cell",
]);
const RELATIONS = new Set<PdfLearningRelation>([
  "contains", "has-option", "answers", "explains", "defines", "example-of", "illustrates", "cell-of",
]);
const CONTAINERS = new Set<PdfLearningNodeKind>(["document", "section", "lesson", "paragraph"]);
const CONTAINABLE = new Set<PdfLearningNodeKind>([
  "section", "lesson", "paragraph", "heading", "question", "option", "answer",
  "explanation", "term", "definition", "example", "figure", "table", "table-cell",
]);

function validId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
}

function validateEvidence(evidence: PdfLearningEvidence, path: string, issues: PdfLearningGraphIssue[]) {
  if (!evidence || typeof evidence !== "object" || !Number.isInteger(evidence.pageNumber) || evidence.pageNumber < 1 ||
      typeof evidence.evidenceText !== "string" || !Array.isArray(evidence.sourceWordIndexes) ||
      !(evidence.confidence === null || typeof evidence.confidence === "number")) {
    issues.push({ code: "invalid-evidence", path, message: "Evidence must include a positive page, exact text, word indexes and a numeric or null confidence value." });
    if (evidence && typeof evidence === "object" && typeof evidence.evidenceText === "string" && !evidence.evidenceText.trim()) issues.push({ code: "empty-evidence", path: path + ".evidenceText", message: "Evidence text must not be empty." });
    return;
  }
  if (!evidence.evidenceText.trim()) {
    issues.push({ code: "empty-evidence", path: path + ".evidenceText", message: "Evidence text must not be empty." });
  }
  if (evidence.confidence !== null && (!Number.isFinite(evidence.confidence) ||
      evidence.confidence < 0 || evidence.confidence > 1)) {
    issues.push({ code: "invalid-confidence", path: path + ".confidence", message: "Confidence must be between 0 and 1, or null." });
  }
  if (evidence.sourceWordIndexes.some((index) => !Number.isInteger(index) || index < 0)) {
    issues.push({ code: "invalid-word-index", path: path + ".sourceWordIndexes", message: "OCR word indexes must be non-negative integers." });
  }
  if (new Set(evidence.sourceWordIndexes).size !== evidence.sourceWordIndexes.length) {
    issues.push({ code: "duplicate-word-index", path: path + ".sourceWordIndexes", message: "OCR word indexes must not repeat within one evidence span." });
  }
  if (evidence.bounds) {
    const { x, y, width, height } = evidence.bounds;
    if (![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 ||
        width <= 0 || height <= 0 || x + width > 1.001 || y + height > 1.001) {
      issues.push({ code: "invalid-bounds", path: path + ".bounds", message: "Bounds must be a positive normalized rectangle inside the page." });
    }
  }
}

function compatible(relation: PdfLearningRelation, from: PdfLearningNodeKind, to: PdfLearningNodeKind): boolean {
  switch (relation) {
    case "contains": return CONTAINERS.has(from) && CONTAINABLE.has(to);
    case "has-option": return from === "question" && to === "option";
    case "answers": return from === "answer" && to === "question";
    case "explains": return from === "explanation" && ["question", "answer", "term", "paragraph"].includes(to);
    case "defines": return from === "definition" && to === "term";
    case "example-of": return from === "example" && to === "term";
    case "illustrates": return from === "figure" && ["paragraph", "term", "question"].includes(to);
    case "cell-of": return from === "table-cell" && to === "table";
  }
}

function containsCycle(edges: PdfLearningEdge[]): boolean {
  const adjacency = new Map<string, string[]>();
  for (const edge of edges) {
    if (edge.relation !== "contains") continue;
    const next = adjacency.get(edge.fromNodeId) ?? [];
    next.push(edge.toNodeId);
    adjacency.set(edge.fromNodeId, next);
  }
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string): boolean => {
    if (visiting.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id);
    for (const child of adjacency.get(id) ?? []) if (visit(child)) return true;
    visiting.delete(id);
    visited.add(id);
    return false;
  };
  for (const id of adjacency.keys()) if (visit(id)) return true;
  return false;
}

/**
 * Validates a proposed knowledge graph extracted from one student's private PDF.
 * It is intentionally a pure validator: it does not persist, publish, or promote
 * AI-proposed facts into the official curriculum.
 */
export function validatePdfLearningGraph(graph: PdfLearningGraph): PdfLearningGraphIssue[] {
  const issues: PdfLearningGraphIssue[] = [];
  if (!graph || typeof graph !== "object" || graph.schemaVersion !== 1 ||
      graph.scope !== "personal-pdf" || !validId(graph.documentId) ||
      !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) {
    return [{ code: "invalid-graph", path: "$", message: "Expected schema version 1, personal-pdf scope, a document ID, nodes and edges." }];
  }

  const nodeById = new Map<string, PdfLearningNode>();
  const edgeIds = new Set<string>();
  graph.nodes.forEach((node, index) => {
    const path = "nodes[" + index + "]";
    if (!node || typeof node !== "object" || !validId(node.id) || !validId(node.documentId) ||
        !NODE_KINDS.has(node.kind) || typeof node.text !== "string" || !node.text.trim() ||
        !["proposed", "reviewed", "confirmed", "rejected"].includes(node.reviewState)) {
      issues.push({ code: "invalid-node", path, message: "Node identity, kind, text or review state is invalid." });
      if (node && typeof node === "object" && typeof node.text === "string" && !node.text.trim()) issues.push({ code: "empty-node-text", path: path + ".text", message: "A learning node must contain text." });
      return;
    }
    if (nodeById.has(node.id)) issues.push({ code: "duplicate-node-id", path: path + ".id", message: "Node IDs must be unique within the graph." });
    else nodeById.set(node.id, node);
    if (node.documentId !== graph.documentId) {
      issues.push({ code: "cross-document-link", path: path + ".documentId", message: "A personal PDF graph cannot contain nodes from another document." });
    }
    validateEvidence(node.evidence, path + ".evidence", issues);
  });

  graph.edges.forEach((edge, index) => {
    const path = "edges[" + index + "]";
    if (!edge || typeof edge !== "object" || !validId(edge.id) || !validId(edge.documentId) ||
        !validId(edge.fromNodeId) || !validId(edge.toNodeId) || !RELATIONS.has(edge.relation) ||
        !["proposed", "reviewed", "confirmed", "rejected"].includes(edge.reviewState)) {
      issues.push({ code: "invalid-edge", path, message: "Edge identity, relation or review state is invalid." });
      return;
    }
    if (edgeIds.has(edge.id)) issues.push({ code: "duplicate-edge-id", path: path + ".id", message: "Edge IDs must be unique within the graph." });
    edgeIds.add(edge.id);
    if (edge.documentId !== graph.documentId) {
      issues.push({ code: "cross-document-link", path: path + ".documentId", message: "An edge cannot cross personal document boundaries." });
    }
    const from = nodeById.get(edge.fromNodeId);
    const to = nodeById.get(edge.toNodeId);
    if (!from || !to) {
      issues.push({ code: "missing-endpoint", path, message: "Both edge endpoints must exist in this graph." });
    } else {
      if (from.documentId !== edge.documentId || to.documentId !== edge.documentId) {
        issues.push({ code: "cross-document-link", path, message: "Both endpoints must belong to the edge's source document." });
      }
      if (edge.fromNodeId === edge.toNodeId) {
        issues.push({ code: "self-link", path, message: "A node cannot be related to itself." });
      }
      if (!compatible(edge.relation, from.kind, to.kind)) {
        issues.push({ code: "incompatible-relation", path, message: "The relation is not valid for these node kinds." });
      }
    }
    validateEvidence(edge.evidence, path + ".evidence", issues);
  });

  if (containsCycle(graph.edges)) {
    issues.push({ code: "hierarchy-cycle", path: "edges", message: "The contains hierarchy must be acyclic." });
  }
  return issues;
}
