import { validatePdfLearningGraph } from "./pdf-learning-graph";
import type {
  PdfLearningEvidence,
  PdfLearningGraph,
  PdfLearningNode,
} from "./pdf-learning-graph";

export type PdfLearningActivityKind = "multiple-choice" | "short-answer" | "flashcard";

export type PdfLearningActivityEvidence = {
  documentId: string;
  pageNumber: number;
  evidenceText: string;
  sourceWordIndexes: number[];
  confidence: number | null;
  nodeIds: string[];
  edgeIds: string[];
};

export type PdfLearningActivity = {
  id: string;
  documentId: string;
  kind: PdfLearningActivityKind;
  prompt: string;
  options: string[];
  expectedAnswer: string;
  explanation: string | null;
  evidence: PdfLearningActivityEvidence[];
  reviewState: "proposed";
};

export type PdfLearningActivityIssue = {
  code: "invalid-graph" | "low-confidence" | "ambiguous-answer" | "missing-answer" | "duplicate";
  message: string;
  nodeIds: string[];
};

export type PdfLearningActivityGeneration = {
  activities: PdfLearningActivity[];
  issues: PdfLearningActivityIssue[];
  skipped: { lowConfidence: number; missingAnswer: number; ambiguousAnswer: number; duplicates: number };
};

export type PdfLearningActivityOptions = {
  /** OCR confidence is a review signal, not a truth probability. Null is allowed for manually confirmed evidence. */
  minimumConfidence?: number;
  includeMultipleChoice?: boolean;
  includeShortAnswer?: boolean;
  includeFlashcards?: boolean;
};

function normalize(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\s\p{P}\p{S}]+/gu, " ")
    .trim();
}

function stableHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function evidenceFrom(
  graph: PdfLearningGraph,
  nodes: PdfLearningNode[],
  edgeIds: string[],
): PdfLearningActivityEvidence[] {
  const edgeMap = new Map(graph.edges.map((edge) => [edge.id, edge]));
  const evidence: PdfLearningActivityEvidence[] = [];
  for (const node of nodes) {
    evidence.push({
      documentId: graph.documentId,
      pageNumber: node.evidence.pageNumber,
      evidenceText: node.evidence.evidenceText,
      sourceWordIndexes: [...node.evidence.sourceWordIndexes],
      confidence: node.evidence.confidence,
      nodeIds: [node.id],
      edgeIds: [],
    });
  }
  for (const edgeId of edgeIds) {
    const edge = edgeMap.get(edgeId);
    if (!edge) continue;
    evidence.push({
      documentId: graph.documentId,
      pageNumber: edge.evidence.pageNumber,
      evidenceText: edge.evidence.evidenceText,
      sourceWordIndexes: [...edge.evidence.sourceWordIndexes],
      confidence: edge.evidence.confidence,
      nodeIds: [],
      edgeIds: [edge.id],
    });
  }
  return evidence;
}

function confidencePasses(
  items: Array<{ evidence: PdfLearningEvidence }>,
  minimumConfidence: number,
): boolean {
  return items.every((item) => item.evidence.confidence === null || item.evidence.confidence >= minimumConfidence);
}

function makeActivity(
  graph: PdfLearningGraph,
  kind: PdfLearningActivityKind,
  prompt: string,
  options: string[],
  expectedAnswer: string,
  explanation: string | null,
  nodes: PdfLearningNode[],
  edgeIds: string[],
): PdfLearningActivity {
  const normalizedPrompt = normalize(prompt);
  const identity = [graph.documentId, kind, normalizedPrompt, normalize(expectedAnswer)].join("|");
  return {
    id: "activity-" + stableHash(identity),
    documentId: graph.documentId,
    kind,
    prompt,
    options,
    expectedAnswer,
    explanation,
    evidence: evidenceFrom(graph, nodes, edgeIds),
    reviewState: "proposed",
  };
}

/**
 * Creates review-only study activity candidates from confirmed facts and confirmed
 * relationships in one student's personal PDF graph. It never infers a correct
 * answer from OCR order, and it never publishes or persists generated activities.
 */
export function generatePdfLearningActivities(
  graph: PdfLearningGraph,
  options: PdfLearningActivityOptions = {},
): PdfLearningActivityGeneration {
  const invalid = validatePdfLearningGraph(graph);
  if (invalid.length) {
    return {
      activities: [],
      issues: [{ code: "invalid-graph", message: invalid[0].message, nodeIds: [] }],
      skipped: { lowConfidence: 0, missingAnswer: 0, ambiguousAnswer: 0, duplicates: 0 },
    };
  }

  const minimumConfidence = options.minimumConfidence ?? 0.7;
  if (!Number.isFinite(minimumConfidence) || minimumConfidence < 0 || minimumConfidence > 1) {
    return {
      activities: [],
      issues: [{ code: "invalid-graph", message: "الحد الأدنى للثقة يجب أن يكون بين 0 و1.", nodeIds: [] }],
      skipped: { lowConfidence: 0, missingAnswer: 0, ambiguousAnswer: 0, duplicates: 0 },
    };
  }

  const confirmedNodes = graph.nodes.filter((node) => node.reviewState === "confirmed");
  const confirmedEdges = graph.edges.filter((edge) => edge.reviewState === "confirmed");
  const nodeById = new Map(confirmedNodes.map((node) => [node.id, node]));
  const edgesByRelation = (relation: string) => confirmedEdges.filter((edge) => edge.relation === relation);
  const activities: PdfLearningActivity[] = [];
  const issues: PdfLearningActivityIssue[] = [];
  const skipped = { lowConfidence: 0, missingAnswer: 0, ambiguousAnswer: 0, duplicates: 0 };
  const seen = new Set<string>();
  const countedDuplicateGroups = new Set<string>();

  function add(activity: PdfLearningActivity, sourceNodes: PdfLearningNode[], sourceEdges: typeof confirmedEdges) {
    if (!confidencePasses(sourceNodes, minimumConfidence) ||
        !sourceEdges.every((edge) => edge.evidence.confidence === null || edge.evidence.confidence >= minimumConfidence)) {
      skipped.lowConfidence++;
      issues.push({ code: "low-confidence", message: "تم تجاوز نشاط لأن ثقة OCR في أحد أدلته أقل من الحد المحدد.", nodeIds: sourceNodes.map((node) => node.id) });
      return;
    }
    const key = [activity.kind, normalize(activity.prompt), normalize(activity.expectedAnswer)].join("|");
    if (seen.has(key)) {
      const duplicateGroup = [normalize(activity.prompt), normalize(activity.expectedAnswer)].join("|");
      if (!countedDuplicateGroups.has(duplicateGroup)) {
        skipped.duplicates++;
        countedDuplicateGroups.add(duplicateGroup);
      }
      issues.push({ code: "duplicate", message: "تم تجاوز نشاط مكرر بعد تطبيع النص.", nodeIds: sourceNodes.map((node) => node.id) });
      return;
    }
    seen.add(key);
    activities.push(activity);
  }

  if (options.includeMultipleChoice !== false) {
    for (const question of confirmedNodes.filter((node) => node.kind === "question")) {
      const optionEdges = edgesByRelation("has-option").filter((edge) => edge.fromNodeId === question.id && nodeById.has(edge.toNodeId));
      const answerEdges = edgesByRelation("answers").filter((edge) => edge.toNodeId === question.id);
      if (answerEdges.length !== 1) {
        if (answerEdges.length > 1) skipped.ambiguousAnswer++;
        else skipped.missingAnswer++;
        issues.push({
          code: answerEdges.length ? "ambiguous-answer" : "missing-answer",
          message: answerEdges.length ? "لم يُنشأ سؤال اختيار من متعدد لوجود أكثر من إجابة معتمدة." : "لم يُنشأ سؤال اختيار من متعدد لعدم وجود إجابة معتمدة مرتبطة به.",
          nodeIds: [question.id, ...answerEdges.map((edge) => edge.fromNodeId)],
        });
        continue;
      }
      const answer = nodeById.get(answerEdges[0].fromNodeId);
      const optionNodes = optionEdges.map((edge) => nodeById.get(edge.toNodeId)).filter((node): node is PdfLearningNode => Boolean(node && node.kind === "option"));
      if (!answer || answer.kind !== "answer" || optionNodes.length < 2) {
        skipped.missingAnswer++;
        continue;
      }
      const matchingOptions = optionNodes.filter((option) => normalize(option.text) === normalize(answer.text));
      if (matchingOptions.length !== 1) {
        skipped.ambiguousAnswer++;
        issues.push({ code: "ambiguous-answer", message: "الإجابة المعتمدة لا تطابق اختياراً واحداً فقط؛ تم منع إنشاء سؤال قد يملك مفتاح إجابة مضللاً.", nodeIds: [question.id, answer.id, ...optionNodes.map((node) => node.id)] });
        continue;
      }
      const selectedEdges = [...optionEdges, answerEdges[0]];
      const explanationEdges = edgesByRelation("explains").filter((edge) => (edge.toNodeId === answer.id || edge.toNodeId === question.id) && nodeById.has(edge.fromNodeId));
      const explanationNodes = explanationEdges.map((edge) => nodeById.get(edge.fromNodeId)).filter((node): node is PdfLearningNode => Boolean(node && node.kind === "explanation"));
      const sources = [question, answer, ...optionNodes, ...explanationNodes];
      const usedEdges = [...selectedEdges, ...explanationEdges];
      const activity = makeActivity(
        graph, "multiple-choice", question.text, optionNodes.map((node) => node.text),
        matchingOptions[0].text, explanationNodes[0]?.text ?? null, sources, usedEdges.map((edge) => edge.id),
      );
      add(activity, sources, usedEdges);
    }
  }

  if (options.includeShortAnswer !== false) {
    const answerEdgesByQuestion = new Map<string, typeof confirmedEdges>();
    for (const answerEdge of edgesByRelation("answers")) {
      const current = answerEdgesByQuestion.get(answerEdge.toNodeId) ?? [];
      current.push(answerEdge);
      answerEdgesByQuestion.set(answerEdge.toNodeId, current);
    }
    for (const [questionId, answerEdges] of answerEdgesByQuestion) {
      const question = nodeById.get(questionId);
      if (!question || question.kind !== "question") continue;
      if (answerEdges.length !== 1) {
        skipped.ambiguousAnswer++;
        issues.push({ code: "ambiguous-answer", message: "لم تُنشأ إجابة قصيرة لوجود أكثر من إجابة معتمدة للسؤال نفسه.", nodeIds: [questionId, ...answerEdges.map((edge) => edge.fromNodeId)] });
        continue;
      }
      const answerEdge = answerEdges[0];
      const answer = nodeById.get(answerEdge.fromNodeId);
      if (!answer || answer.kind !== "answer") continue;
      const sources = [question, answer];
      const explanationEdges = edgesByRelation("explains").filter((edge) => (edge.toNodeId === answer.id || edge.toNodeId === question.id) && nodeById.has(edge.fromNodeId));
      const explanationNodes = explanationEdges.map((edge) => nodeById.get(edge.fromNodeId)).filter((node): node is PdfLearningNode => Boolean(node && node.kind === "explanation"));
      sources.push(...explanationNodes);
      const usedEdges = [answerEdge, ...explanationEdges];
      const activity = makeActivity(graph, "short-answer", question.text, [], answer.text, explanationNodes[0]?.text ?? null, sources, usedEdges.map((edge) => edge.id));
      add(activity, sources, usedEdges);
    }
  }

  if (options.includeFlashcards !== false) {
    for (const definitionEdge of edgesByRelation("defines")) {
      const definition = nodeById.get(definitionEdge.fromNodeId);
      const term = nodeById.get(definitionEdge.toNodeId);
      if (!definition || definition.kind !== "definition" || !term || term.kind !== "term") continue;
      const sources = [term, definition];
      const activity = makeActivity(graph, "flashcard", term.text, [], definition.text, null, sources, [definitionEdge.id]);
      add(activity, sources, [definitionEdge]);
    }
  }

  return { activities, issues, skipped };
}
