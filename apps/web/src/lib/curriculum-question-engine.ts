import type { LearningBlock, LearningCitation } from "./learning-content";
import { toAsciiDigits } from "./numeral-policy";

export type QuestionKind = "short-answer" | "numeric" | "choice" | "ordering" | "table-lookup" | "teacher-authored";
export type QuestionReviewState = "review-required" | "blocked";
export type QuestionQualityIssue =
  | "missing-source"
  | "missing-page-or-section"
  | "low-ocr-confidence"
  | "missing-answer-evidence"
  | "ambiguous-table"
  | "ambiguous-choice-set"
  | "insufficient-items"
  | "unsupported-block-type"
  | "duplicate-question"
  | "oversized-content";

export type CurriculumQuestionCandidate = {
  id: string;
  sourceBlockId: string;
  kind: QuestionKind;
  prompt: string;
  answerKey?: string | string[];
  choices?: string[];
  explanation?: string;
  evidenceExcerpt: string;
  citation: LearningCitation;
  citations: LearningCitation[];
  reviewState: QuestionReviewState;
  issues: QuestionQualityIssue[];
  generationRule: string;
};

export type QuestionEngineOptions = {
  minimumOcrConfidence?: number;
  maximumCandidates?: number;
  maximumTextLength?: number;
};

const DEFAULTS = {
  minimumOcrConfidence: 0.8,
  maximumCandidates: 100,
  maximumTextLength: 12_000,
} as const;

function clean(value: unknown): string {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function stableId(blockId: string, rule: string, suffix = "1"): string {
  return `q-${blockId.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 48)}-${rule}-${suffix}`;
}

function validCitation(citation: LearningCitation | undefined): citation is LearningCitation {
  if (!citation || !clean(citation.sourceId) || !clean(citation.sourceTitle)) return false;
  return (Number.isInteger(citation.pageNumber) && Number(citation.pageNumber) >= 1) || Boolean(clean(citation.section));
}

function sourceIssues(citation: LearningCitation | undefined, minimumOcrConfidence: number): QuestionQualityIssue[] {
  if (!citation) return ["missing-source", "missing-page-or-section"];
  const issues: QuestionQualityIssue[] = [];
  if (!clean(citation.sourceId) || !clean(citation.sourceTitle)) issues.push("missing-source");
  if (!validCitation(citation)) issues.push("missing-page-or-section");
  if (citation.extractionMethod === "ocr" &&
      (typeof citation.ocrConfidence !== "number" || !Number.isFinite(citation.ocrConfidence) ||
       citation.ocrConfidence < 0 || citation.ocrConfidence > 1 ||
       citation.ocrConfidence < minimumOcrConfidence)) {
    issues.push("low-ocr-confidence");
  }
  return issues;
}

function candidate(
  block: LearningBlock,
  citation: LearningCitation,
  kind: QuestionKind,
  prompt: string,
  answerKey: string | string[] | undefined,
  evidenceExcerpt: string,
  generationRule: string,
  issues: QuestionQualityIssue[] = [],
  suffix = "1",
  explanation?: string,
  choices?: string[],
): CurriculumQuestionCandidate {
  const allIssues = [...issues];
  if (!answerKey || (Array.isArray(answerKey) && answerKey.length === 0)) allIssues.push("missing-answer-evidence");
  if (!clean(prompt) || !clean(evidenceExcerpt)) allIssues.push("missing-answer-evidence");
  return {
    id: stableId(block.id, generationRule, suffix),
    sourceBlockId: block.id,
    kind,
    prompt: toAsciiDigits(prompt),
    ...(answerKey ? { answerKey: Array.isArray(answerKey)
      ? answerKey.map(toAsciiDigits)
      : toAsciiDigits(answerKey) } : {}),
    ...(choices?.length ? { choices: choices.map(toAsciiDigits) } : {}),
    ...(explanation ? { explanation: toAsciiDigits(explanation) } : {}),
    // Evidence remains verbatim; only learner-facing generated fields are normalized.
    evidenceExcerpt,
    citation,
    citations: [citation],
    reviewState: allIssues.length ? "blocked" : "review-required",
    issues: [...new Set(allIssues)],
    generationRule,
  };
}

/**
 * Creates conservative question drafts only from explicit, typed textbook
 * content. It never invents distractors, facts, examples, answer keys or
 * curriculum context. Every result remains subject to teacher review.
 */
export function generateCurriculumQuestionCandidates(
  blocks: LearningBlock[],
  options: QuestionEngineOptions = {},
): CurriculumQuestionCandidate[] {
  const safeOptions = options && typeof options === "object" ? options : {};
  const minimumOcrConfidence = Number.isFinite(safeOptions.minimumOcrConfidence)
    ? Math.min(1, Math.max(0, safeOptions.minimumOcrConfidence as number))
    : DEFAULTS.minimumOcrConfidence;
  const maximumCandidates = Number.isFinite(safeOptions.maximumCandidates)
    ? Math.max(1, Math.min(500, Math.floor(safeOptions.maximumCandidates as number)))
    : DEFAULTS.maximumCandidates;
  const maximumTextLength = Number.isFinite(safeOptions.maximumTextLength)
    ? Math.max(100, Math.min(50_000, Math.floor(safeOptions.maximumTextLength as number)))
    : DEFAULTS.maximumTextLength;
  const results: CurriculumQuestionCandidate[] = [];
  const seenPrompts = new Set<string>();

  if (!Array.isArray(blocks)) return results;

  const add = (item: CurriculumQuestionCandidate) => {
    if (results.length >= maximumCandidates) return;
    if (item.prompt.length > maximumTextLength || item.evidenceExcerpt.length > maximumTextLength) {
      item.issues = [...new Set<QuestionQualityIssue>([...item.issues, "oversized-content"])];
      item.reviewState = "blocked";
    }
    const key = clean(item.prompt).toLocaleLowerCase();
    const sameBlockDuplicate = key
      ? results.find((existing) => existing.id === item.id &&
          existing.sourceBlockId === item.sourceBlockId &&
          clean(existing.prompt).toLocaleLowerCase() === key)
      : undefined;
    if (sameBlockDuplicate) {
      if (!sameBlockDuplicate.citations.some((existing) =>
        existing.sourceId === item.citation.sourceId &&
        existing.pageNumber === item.citation.pageNumber &&
        existing.section === item.citation.section)) {
        sameBlockDuplicate.citations.push(item.citation);
      }
      sameBlockDuplicate.issues = [...new Set([...sameBlockDuplicate.issues, ...item.issues])];
      if (sameBlockDuplicate.issues.length) sameBlockDuplicate.reviewState = "blocked";
      return;
    }
    if (key && seenPrompts.has(key)) {
      item.issues = [...new Set<QuestionQualityIssue>([...item.issues, "duplicate-question"])];
      item.reviewState = "blocked";
    }
    if (key) seenPrompts.add(key);
    results.push(item);
  };

  for (const block of blocks.slice(0, 2_000)) {
    if (results.length >= maximumCandidates) break;
    if (!block || typeof block !== "object") continue;
    const citations = Array.isArray(block.citations) ? block.citations.slice(0, 100) : [];
    const sourceCitations = citations.length ? citations : [{ sourceId: "", sourceTitle: "" } as LearningCitation];
    for (const citation of sourceCitations) {
      if (results.length >= maximumCandidates) break;
      const baseIssues = [
        ...sourceIssues(citation, minimumOcrConfidence),
        ...(Array.isArray(block.citations) && block.citations.length > 100 ? ["oversized-content" as const] : []),
      ];

      switch (block.type) {
        case "vocabulary": {
          const term = clean(block.term);
          const meaning = clean(block.meaning);
          if (!term || !meaning) break;
          add(candidate(block, citation, "short-answer", `ما معنى المصطلح «${term}» كما ورد في الكتاب؟`,
            meaning, `${term}\n${meaning}`, "vocabulary-definition", baseIssues,
            "1", "الإجابة مأخوذة من معنى المصطلح المسجل في كتلة المفردات."));
          break;
        }
        case "formula": {
          const expression = clean(block.expression);
          if (!expression) break;
          const variables = Array.isArray(block.variables) ? block.variables.slice(0, 100) : [];
          const conditions = Array.isArray(block.conditions) ? block.conditions.slice(0, 100) : [];
          const evidence = [expression, ...variables
            .filter((item) => item && typeof item === "object")
            .map((item) => [clean(item.symbol), clean(item.meaning), clean(item.unit)].filter(Boolean).join(" — ")),
          ...conditions.map(clean)].filter(Boolean).join("\n");
          add(candidate(block, citation, "short-answer", "اكتب الصيغة كما وردت في الكتاب.",
            expression, evidence, "formula-recall", baseIssues, "1",
            "تُصحح المطابقة مع الصيغة المصدرية؛ لا تُقبل صيغة بديلة دون اعتماد المعلم."));
          break;
        }
        case "worked-example": {
          const prompt = clean(block.prompt);
          const answer = clean(block.answer);
          if (!prompt || !answer) break;
          const evidence = [prompt, ...(block.steps ?? []).map(clean), answer].filter(Boolean).join("\n");
          add(candidate(block, citation, "short-answer", prompt, answer, evidence,
            "worked-example-recall", baseIssues, "1",
            "الإجابة والخطوات من المثال المحلول نفسه؛ يجب على المعلم التأكد من ملاءمة السؤال كاختبار مستقل."));
          break;
        }
        case "table": {
          if (!Array.isArray(block.columns) || block.columns.length < 2) break;
          const headers = block.columns.map(clean);
          if (headers.some((header) => !header)) break;
          const rows = (Array.isArray(block.rows) ? block.rows : []).slice(0, 100);
          const duplicateHeaders = new Set(headers).size !== headers.length;
          const rowLabels = rows.filter((row) => Array.isArray(row)).map((row) => clean(row[0])).filter(Boolean);
          const duplicateRowLabels = new Set(rowLabels).size !== rowLabels.length;
          rows.forEach((row, rowIndex) => {
            if (results.length >= maximumCandidates || !Array.isArray(row) || row.length !== headers.length) return;
            const cells = row.map(clean);
            if (cells.some((cell) => !cell)) return;
            for (let columnIndex = 1; columnIndex < headers.length; columnIndex++) {
              if (results.length >= maximumCandidates) break;
              const prompt = `وفق الجدول في الكتاب، ما قيمة «${headers[columnIndex]}» للعنصر «${cells[0]}»؟`;
              add(candidate(block, citation, "table-lookup", prompt, cells[columnIndex],
                [headers.join(" | "), cells.join(" | ")].join("\n"),
                "table-cell-lookup", [...baseIssues, ...(duplicateHeaders || duplicateRowLabels ? ["ambiguous-table" as const] : [])],
                `${rowIndex + 1}-${columnIndex + 1}`,
                "تُستخرج الإجابة من خلية محددة في الجدول الأصلي."));
            }
          });
          break;
        }
        case "timeline": {
          const events = (Array.isArray(block.events) ? block.events : []).slice(0, 200)
            .filter((event) => event && typeof event === "object")
            .map((event) => clean(event.title)).filter(Boolean);
          if (events.length < 2) break;
          add(candidate(block, citation, "ordering", "رتّب الأحداث التالية وفق تسلسلها في الكتاب.",
            events, events.join("\n"), "timeline-order", baseIssues, "1",
            "يحافظ الترتيب على تسلسل الأحداث كما ورد في المصدر."));
          break;
        }
        case "exercise": {
          const prompt = clean(block.prompt);
          if (!prompt) break;
          const answer = clean(block.answerKey);
          const choices = (Array.isArray(block.choices) ? block.choices : []).slice(0, 100).map(clean).filter(Boolean);
          const duplicateChoices = new Set(choices).size !== choices.length;
          const answerMissingFromChoices = Boolean(answer) && !choices.some((choice) => choice === answer);
          const choiceIssues = block.responseType === "choice" && (choices.length < 2 || duplicateChoices || answerMissingFromChoices)
            ? ["ambiguous-choice-set" as const] : [];
          const kind: QuestionKind = block.responseType === "numeric" ? "numeric"
            : block.responseType === "choice" ? "choice" : "teacher-authored";
          add(candidate(block, citation, kind, prompt, answer || undefined,
            [prompt, ...choices, answer].filter(Boolean).join("\n"),
            "existing-textbook-exercise", [...baseIssues, ...choiceIssues], "1",
            answer ? "تم نقل مفتاح الإجابة من سجل التمرين الأصلي." : undefined,
            choices.length ? choices : undefined));
          break;
        }
        case "source-analysis": {
          const prompt = clean(Array.isArray(block.questions) ? block.questions[0] : undefined);
          const sourceText = clean(block.sourceText);
          if (!prompt || !sourceText) break;
          add(candidate(block, citation, "teacher-authored", prompt, undefined,
            sourceText, "source-analysis-question", [...baseIssues, "missing-answer-evidence"],
            "1", "السؤال موجود في المصدر، لكن لا يوجد مفتاح إجابة موثق؛ يلزم إعداد الإجابة ومراجعتها."));
          break;
        }
        default:
          // Explanations, media, diagrams and free-form blocks are not
          // converted into quiz questions without an explicit answer-bearing structure.
          break;
      }
    }
  }

  return results;
}

/** Rechecks candidate integrity before it can enter an editorial review queue. */
export function inspectCurriculumQuestionCandidate(value: unknown): QuestionQualityIssue[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return ["missing-answer-evidence"];
  const item = value as Partial<CurriculumQuestionCandidate>;
  const issues: QuestionQualityIssue[] = [];
  if (!clean(item.sourceBlockId) || !clean(item.prompt) || !clean(item.evidenceExcerpt)) issues.push("missing-answer-evidence");
  const citations = Array.isArray(item.citations) && item.citations.length ? item.citations.slice(0, 100) : [item.citation];
  if (Array.isArray(item.citations) && item.citations.length > 100) issues.push("oversized-content");
  if (!citations.length) {
    issues.push("missing-source");
  } else {
    for (const citation of citations) {
      issues.push(...sourceIssues(citation, DEFAULTS.minimumOcrConfidence));
    }
  }
  if (!item.answerKey || (Array.isArray(item.answerKey) && !item.answerKey.length)) issues.push("missing-answer-evidence");
  if (item.kind === "choice") {
    const choices = Array.isArray(item.choices) ? item.choices.slice(0, 100).map(clean).filter(Boolean) : [];
    if (Array.isArray(item.choices) && item.choices.length > 100) issues.push("oversized-content");
    const answer = clean(item.answerKey);
    if (choices.length < 2 || new Set(choices).size !== choices.length ||
        !answer || !choices.includes(answer)) {
      issues.push("ambiguous-choice-set");
    }
  }
  if (Array.isArray(item.issues)) {
    const knownIssues = new Set<QuestionQualityIssue>([
      "missing-source", "missing-page-or-section", "low-ocr-confidence", "missing-answer-evidence",
      "ambiguous-table", "ambiguous-choice-set", "insufficient-items", "unsupported-block-type",
      "duplicate-question", "oversized-content",
    ]);
    for (const issue of item.issues) if (knownIssues.has(issue)) issues.push(issue);
  }
  return [...new Set(issues)];
}
