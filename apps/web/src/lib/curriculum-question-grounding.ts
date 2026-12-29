import type { LearningBlock } from "./learning-content";
import type { CurriculumQuestionCandidate } from "./curriculum-question-engine";

export type QuestionGroundingIssueCode =
  | "missing-source-block"
  | "ambiguous-source-block"
  | "empty-source-content"
  | "evidence-not-in-source"
  | "answer-not-in-source"
  | "citation-not-in-source"
  | "prompt-not-in-source"
  | "choice-not-in-source";

export type QuestionGroundingIssue = {
  code: QuestionGroundingIssueCode;
  message: string;
};

export type QuestionGroundingReport = {
  schemaVersion: "curriculum-question-grounding/1.0";
  candidateId: string;
  sourceBlockId: string;
  grounded: boolean;
  sourceCharacterCount: number;
  evidenceMatched: boolean;
  answerMatched: boolean;
  citationMatched: boolean;
  issues: QuestionGroundingIssue[];
};

const record = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));

function normalizeEvidenceText(value: string): string {
  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/[ىي]/g, "ي")
    .replace(/[ؤ]/g, "و")
    .replace(/[ئ]/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function collectText(value: unknown, output: string[], depth = 0): void {
  if (depth > 5 || value == null) return;
  if (typeof value === "string") {
    if (value.trim()) output.push(value.trim());
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectText(item, output, depth + 1);
    return;
  }
  if (!record(value)) return;
  for (const [key, item] of Object.entries(value)) {
    if (key === "citations" || key === "id" || key === "type") continue;
    collectText(item, output, depth + 1);
  }
}

function sourceText(block: LearningBlock): string {
  const parts: string[] = [];
  collectText(block, parts);
  return parts.join(" ");
}

function citationKey(citation: { sourceId?: unknown; pageNumber?: unknown; section?: unknown }): string {
  return [
    typeof citation.sourceId === "string" ? citation.sourceId.trim() : "",
    Number.isInteger(citation.pageNumber) ? String(citation.pageNumber) : "",
    typeof citation.section === "string" ? normalizeEvidenceText(citation.section) : "",
  ].join("|");
}

/**
 * Deterministic guardrail: verifies that evidence, answer and provenance can be
 * traced to the original typed curriculum block. It does not prove entailment.
 */
export function auditCurriculumQuestionGrounding(
  candidate: CurriculumQuestionCandidate,
  sourceBlocks: LearningBlock[],
): QuestionGroundingReport {
  const issues: QuestionGroundingIssue[] = [];
  const matches = Array.isArray(sourceBlocks)
    ? sourceBlocks.filter((block) => block && block.id === candidate.sourceBlockId)
    : [];

  if (!matches.length) {
    issues.push({ code: "missing-source-block", message: "لم يُعثر على كتلة المصدر الأصلية لهذا السؤال." });
  }
  if (matches.length > 1) {
    issues.push({ code: "ambiguous-source-block", message: "معرّف كتلة المصدر غير فريد؛ تعذّر تحديد المصدر بدقة." });
  }

  const block = matches.length === 1 ? matches[0] : undefined;
  const text = block ? sourceText(block) : "";
  const normalizedSource = normalizeEvidenceText(text);
  const normalizedEvidence = normalizeEvidenceText(candidate.evidenceExcerpt ?? "");
  const sourceTokens = normalizedSource.split(" ").filter(Boolean);
  const evidenceTokens = normalizedEvidence.split(" ").filter(Boolean);
  // Require source tokens in the same order. A bag-of-words check could accept
  // fabricated excerpts that merely recombine unrelated words from the block.
  let sourceCursor = 0;
  const evidenceMatched = Boolean(evidenceTokens.length && evidenceTokens.every((token) => {
    const matchIndex = sourceTokens.indexOf(token, sourceCursor);
    if (matchIndex < 0) return false;
    sourceCursor = matchIndex + 1;
    return true;
  }));
  const answerValues = (Array.isArray(candidate.answerKey) ? candidate.answerKey : [candidate.answerKey])
    .filter((value): value is string => typeof value === "string" && Boolean(value.trim()));
  const answerMatched = Boolean(answerValues.length && answerValues.every((answer) => {
    const normalizedAnswer = normalizeEvidenceText(answer);
    return Boolean(normalizedAnswer && normalizedSource.includes(normalizedAnswer));
  }));
  const requiresVerbatimPrompt = candidate.generationRule === "existing-textbook-exercise" ||
    candidate.generationRule === "source-analysis-question";
  const promptMatched = !requiresVerbatimPrompt || Boolean(
    normalizeEvidenceText(candidate.prompt ?? "") &&
    normalizedSource.includes(normalizeEvidenceText(candidate.prompt ?? "")),
  );
  const choices = Array.isArray(candidate.choices) ? candidate.choices : [];
  const choicesMatched = choices.every((choice) => {
    const normalizedChoice = normalizeEvidenceText(choice);
    return Boolean(normalizedChoice && normalizedSource.includes(normalizedChoice));
  });

  if (block && requiresVerbatimPrompt && !promptMatched) {
    issues.push({ code: "prompt-not-in-source", message: "نص السؤال الأصلي غير موجود في كتلة المصدر؛ لا يجوز تعديل صياغة تمرين الكتاب دون مراجعة." });
  }
  if (block && choices.length && !choicesMatched) {
    issues.push({ code: "choice-not-in-source", message: "أحد خيارات الإجابة غير موجود في كتلة المصدر الأصلية." });
  }

  const blockCitationKeys = new Set((block?.citations ?? []).map(citationKey));
  const candidateCitations = Array.isArray(candidate.citations) && candidate.citations.length
    ? candidate.citations
    : candidate.citation ? [candidate.citation] : [];
  const citationMatched = Boolean(candidateCitations.length && candidateCitations.every((citation) =>
    blockCitationKeys.has(citationKey(citation)),
  ));

  if (block && !normalizedSource) {
    issues.push({ code: "empty-source-content", message: "كتلة المصدر لا تحتوي نصاً قابلاً للتحقق." });
  }
  if (block && normalizedSource && !evidenceMatched) {
    issues.push({ code: "evidence-not-in-source", message: "مقتطف الدليل غير موجود في النص الأصلي للكتلة." });
  }
  if (block && normalizedSource && !answerMatched) {
    issues.push({ code: "answer-not-in-source", message: "مفتاح الإجابة غير مثبت نصياً داخل كتلة المصدر." });
  }
  if (block && !citationMatched) {
    issues.push({ code: "citation-not-in-source", message: "إحالات السؤال لا تطابق إحالات كتلة المصدر الأصلية." });
  }

  return {
    schemaVersion: "curriculum-question-grounding/1.0",
    candidateId: candidate.id,
    sourceBlockId: candidate.sourceBlockId,
    grounded: issues.length === 0,
    sourceCharacterCount: text.length,
    evidenceMatched,
    answerMatched,
    citationMatched,
    issues,
  };
}
