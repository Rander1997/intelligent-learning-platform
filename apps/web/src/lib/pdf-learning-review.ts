import type { PdfLearningGraph, PdfLearningNode, PdfLearningEdge, PdfLearningReviewState } from "./pdf-learning-graph";
import { validatePdfLearningGraph } from "./pdf-learning-graph";

export type PdfLearningReviewTarget = "node" | "edge";
export type PdfLearningReviewAction = "mark-reviewed" | "confirm" | "reject";

export type PdfLearningReviewEvent = {
  eventId: string;
  documentId: string;
  targetType: PdfLearningReviewTarget;
  targetId: string;
  action: PdfLearningReviewAction;
  actorId: string;
  occurredAt: string;
  previousState: PdfLearningReviewState;
  nextState: PdfLearningReviewState;
  note: string | null;
};

export type PdfLearningReviewResult =
  | { ok: true; graph: PdfLearningGraph; event: PdfLearningReviewEvent }
  | { ok: false; code: "invalid-input" | "invalid-graph" | "not-found" | "state-conflict" | "invalid-transition"; message: string };

export type ApplyPdfLearningReviewInput = {
  graph: PdfLearningGraph;
  targetType: PdfLearningReviewTarget;
  targetId: string;
  action: PdfLearningReviewAction;
  actorId: string;
  occurredAt: string;
  eventId: string;
  expectedState?: PdfLearningReviewState;
  note?: string | null;
};

/**
 * Applies one explicit human review decision without mutating the input graph.
 * The returned event is an audit record for the caller to persist atomically
 * with the graph update. This function itself never writes to storage.
 */
export function applyPdfLearningReview(input: ApplyPdfLearningReviewInput): PdfLearningReviewResult {
  if (!input || !input.graph || !["node", "edge"].includes(input.targetType) ||
      !["mark-reviewed", "confirm", "reject"].includes(input.action) ||
      !validToken(input.targetId) || !validToken(input.actorId) || !validToken(input.eventId) ||
      typeof input.occurredAt !== "string" || !Number.isFinite(Date.parse(input.occurredAt)) ||
      (input.note !== undefined && input.note !== null && typeof input.note !== "string")) {
    return { ok: false, code: "invalid-input", message: "A valid target, action, actor, event ID and timestamp are required." };
  }

  const graphIssues = validatePdfLearningGraph(input.graph);
  if (graphIssues.length) {
    return { ok: false, code: "invalid-graph", message: "The learning graph must pass validation before review." };
  }

  const collection = input.targetType === "node" ? input.graph.nodes : input.graph.edges;
  const target = collection.find((item) => item.id === input.targetId) as PdfLearningNode | PdfLearningEdge | undefined;
  if (!target) return { ok: false, code: "not-found", message: "The review target does not exist in this document." };
  if (input.expectedState && target.reviewState !== input.expectedState) {
    return { ok: false, code: "state-conflict", message: "The item changed since it was opened. Reload it before reviewing." };
  }

  const transitions: Record<PdfLearningReviewAction, { from: PdfLearningReviewState[]; to: PdfLearningReviewState }> = {
    "mark-reviewed": { from: ["proposed"], to: "reviewed" },
    confirm: { from: ["reviewed"], to: "confirmed" },
    reject: { from: ["proposed", "reviewed"], to: "rejected" },
  };
  const transition = transitions[input.action];
  if (!transition.from.includes(target.reviewState)) {
    return { ok: false, code: "invalid-transition", message: "This review decision is not allowed from the item's current state." };
  }

  const nextState = transition.to;
  const nextCollection = collection.map((item) =>
    item.id === input.targetId ? { ...item, reviewState: nextState } : item
  );
  const nextGraph: PdfLearningGraph = input.targetType === "node"
    ? { ...input.graph, nodes: nextCollection as PdfLearningNode[] }
    : { ...input.graph, edges: nextCollection as PdfLearningEdge[] };

  return {
    ok: true,
    graph: nextGraph,
    event: {
      eventId: input.eventId,
      documentId: input.graph.documentId,
      targetType: input.targetType,
      targetId: input.targetId,
      action: input.action,
      actorId: input.actorId,
      occurredAt: new Date(input.occurredAt).toISOString(),
      previousState: target.reviewState,
      nextState,
      note: input.note?.trim() || null,
    },
  };
}

function validToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
}
