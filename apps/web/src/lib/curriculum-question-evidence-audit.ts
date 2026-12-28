import type { LearningBlock, LearningCitation } from "./learning-content";
import { generateCurriculumQuestionCandidates, type CurriculumQuestionCandidate, type QuestionEngineOptions } from "./curriculum-question-engine";

/**
 * A deterministic second-line audit for generated question candidates.
 * It checks that answer-bearing evidence and citations are actually present
 * in the exact source block. It does not prove semantic entailment or approve
 * an assessment; teacher review remains mandatory.
 */
export type QuestionEvidenceIssueCode =
  | "unknown-source-block"
  | "duplicate-source-block-id"
  | "duplicate-candidate-id"
  | "duplicate-candidate-prompt"
  | "missing-source-citation"
  | "citation-not-linked-to-block"
  | "weak-ocr-evidence"
  | "missing-evidence-excerpt"
  | "evidence-excerpt-not-in-source"
  | "answer-not-in-source"
  | "choice-not-in-source"
  | "candidate-already-blocked"
  | "invalid-question-shape"
  | "invalid-choice-set"
  | "invalid-source-block-registry"
  | "invalid-candidate-batch"
  | "invalid-citation-shape";

export type QuestionEvidenceIssue = {
  code: QuestionEvidenceIssueCode;
  candidateId: string;
  sourceBlockId?: string;
  detail: string;
};

export type QuestionEvidenceAuditItem = {
  candidateId: string;
  sourceBlockId: string;
  status: "ready-for-teacher-review" | "blocked";
  issues: QuestionEvidenceIssue[];
};

export type QuestionEvidenceAuditReport = {
  schemaVersion: "question-evidence-audit/1.0";
  total: number;
  readyForTeacherReview: number;
  blocked: number;
  items: QuestionEvidenceAuditItem[];
  publishable: false;
};

export type QuestionEvidenceAuditOptions = {
  minimumOcrConfidence?: number;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const clean = (value: unknown): string => typeof value === "string" ? value.trim() : "";

export function normalizeQuestionEvidenceText(value: string): string {
  const digits: Record<string, string> = {
    "٠":"0","١":"1","٢":"2","٣":"3","٤":"4","٥":"5","٦":"6","٧":"7","٨":"8","٩":"9",
    "۰":"0","۱":"1","۲":"2","۳":"3","۴":"4","۵":"5","۶":"6","۷":"7","۸":"8","۹":"9",
  };
  return value.normalize("NFKC")
    .replace(/[٠-٩۰-۹]/g, (digit) => digits[digit] ?? digit)
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase();
}

function collectSourceFragments(value: unknown, output: string[] = []): string[] {
  if (typeof value === "string") {
    if (value.trim()) output.push(value.trim());
    return output;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectSourceFragments(item, output);
    return output;
  }
  if (isRecord(value)) {
    for (const [key, child] of Object.entries(value)) {
      if (key === "id" || key === "type" || key === "citations") continue;
      collectSourceFragments(child, output);
    }
  }
  return output;
}

function citationKey(citation: LearningCitation): string {
  return [citation.sourceId, citation.pageNumber ?? "", clean(citation.section)].join("#");
}

function candidateAnswerValues(candidate: Partial<CurriculumQuestionCandidate>): string[] {
  if (Array.isArray(candidate.answerKey)) return candidate.answerKey.map(clean).filter(Boolean);
  return clean(candidate.answerKey) ? [clean(candidate.answerKey)] : [];
}

/**
 * Audits candidates against the original typed LearningBlock records.
 * A candidate is only cleared for human review, never for publication.
 */
export function auditCurriculumQuestionEvidence(
  candidates: unknown[],
  sourceBlocks: LearningBlock[],
  options: QuestionEvidenceAuditOptions = {},
): QuestionEvidenceAuditReport {
  const safeOptions = isRecord(options) ? options : {};
  const minimumOcrConfidence = Math.min(1, Math.max(0,
    Number.isFinite(safeOptions.minimumOcrConfidence) ? Number(safeOptions.minimumOcrConfidence) : 0.8));
  const blockGroups = new Map<string, LearningBlock[]>();
  const sourceRegistryValid = Array.isArray(sourceBlocks) && sourceBlocks.every((block) =>
    isRecord(block) && clean(block.id) && Array.isArray(block.citations) &&
    block.citations.every((citation) => isRecord(citation) && clean(citation.sourceId) && clean(citation.sourceTitle) &&
      (Number.isSafeInteger(citation.pageNumber) && Number(citation.pageNumber) >= 1 || clean(citation.section))) &&
    new Set(block.citations.map((citation) => citationKey(citation as LearningCitation))).size === block.citations.length);
  if (Array.isArray(sourceBlocks)) {
    for (const rawBlock of sourceBlocks as unknown[]) {
      if (!isRecord(rawBlock) || !clean(rawBlock.id) || !Array.isArray(rawBlock.citations) ||
          !rawBlock.citations.every((citation) => isRecord(citation) && clean(citation.sourceId) && clean(citation.sourceTitle) &&
            (Number.isSafeInteger(citation.pageNumber) && Number(citation.pageNumber) >= 1 || clean(citation.section)))) continue;
      const block = rawBlock as unknown as LearningBlock;
      const group = blockGroups.get(block.id) ?? [];
      group.push(block);
      blockGroups.set(block.id, group);
    }
  }
  if (!Array.isArray(candidates)) {
    const issue: QuestionEvidenceIssue = {
      code: "invalid-candidate-batch", candidateId: "*",
      detail: "دفعة الأسئلة ليست مصفوفة صالحة؛ تم إيقاف التدقيق.",
    };
    return { schemaVersion: "question-evidence-audit/1.0", total: 1, readyForTeacherReview: 0,
      blocked: 1, items: [{ candidateId: "*", sourceBlockId: "", status: "blocked", issues: [issue] }],
      publishable: false };
  }
  const candidateIds = new Set<string>();
  const prompts = new Set<string>();
  const items: QuestionEvidenceAuditItem[] = [];

  for (const raw of candidates) {
    const candidate = isRecord(raw) ? raw as Partial<CurriculumQuestionCandidate> : {};
    const candidateId = clean(candidate.id) || "*";
    const sourceBlockId = clean(candidate.sourceBlockId);
    const issues: QuestionEvidenceIssue[] = [];
    const add = (code: QuestionEvidenceIssueCode, detail: string) =>
      issues.push({ code, candidateId, ...(sourceBlockId ? { sourceBlockId } : {}), detail });

    if (!sourceRegistryValid) {
      add("invalid-source-block-registry", "سجل كتل المصدر غير صالح أو غير مكتمل؛ لا يمكن اعتماد أي سؤال في هذه الدفعة.");
    }
    if (candidateId === "*" || !sourceBlockId || !clean(candidate.prompt) ||
        !clean(candidate.kind) || !Array.isArray(candidate.issues)) {
      add("invalid-question-shape", "يجب أن يحتوي السؤال على معرّف ونوع ونص ومصدر وقائمة مشكلات صالحة.");
    }
    if (candidateId !== "*") {
      if (candidateIds.has(candidateId)) add("duplicate-candidate-id", "معرّف السؤال مكرر داخل دفعة التدقيق.");
      candidateIds.add(candidateId);
    }
    const promptKey = normalizeQuestionEvidenceText(clean(candidate.prompt));
    if (promptKey) {
      if (prompts.has(promptKey)) add("duplicate-candidate-prompt", "نص السؤال مكرر بعد تطبيع المسافات والتشكيل والأرقام.");
      prompts.add(promptKey);
    }

    const matchingBlocks = blockGroups.get(sourceBlockId) ?? [];
    if (!sourceBlockId || matchingBlocks.length === 0) {
      add("unknown-source-block", "السؤال يشير إلى كتلة مصدر غير موجودة في الدرس المحدد.");
    } else if (matchingBlocks.length > 1) {
      add("duplicate-source-block-id", "معرّف كتلة المصدر غير فريد؛ لا يمكن تحديد الأصل بثقة.");
    }
    const sourceBlock = matchingBlocks.length === 1 ? matchingBlocks[0] : undefined;
    const sourceFragments = sourceBlock ? collectSourceFragments(sourceBlock) : [];
    const normalizedFragments = sourceFragments.map(normalizeQuestionEvidenceText).filter(Boolean);
    const sourceText = normalizedFragments.join(" ");

    const citations = Array.isArray(candidate.citations) ? candidate.citations : [];
    if (citations.length && citations.some((citation) => !isRecord(citation)) === false &&
        new Set(citations.map((citation) => citationKey(citation as LearningCitation))).size !== citations.length) {
      add("invalid-citation-shape", "قائمة إحالات السؤال تحتوي مراجع مكررة؛ يجب أن تكون كل إحالة محددة مرة واحدة.");
    }
    const primaryCitation = candidate.citation;
    const rawCitations = [primaryCitation, ...citations].filter((citation) => citation !== undefined && citation !== null);
    const allCitations = rawCitations.filter((citation): citation is LearningCitation =>
      isRecord(citation) && clean(citation.sourceId) && clean(citation.sourceTitle) &&
      (Number.isSafeInteger(citation.pageNumber) && Number(citation.pageNumber) >= 1 || clean(citation.section)));
    if (rawCitations.length !== allCitations.length) {
      add("invalid-citation-shape", "توجد إحالة غير صالحة؛ يجب أن تحتوي على مصدر وصفحة أو قسم صحيح.");
    }
    if (!primaryCitation || !isRecord(primaryCitation) || !clean(primaryCitation.sourceId) || !clean(primaryCitation.sourceTitle) ||
        (!Number.isSafeInteger(primaryCitation.pageNumber) && !clean(primaryCitation.section))) {
      add("missing-source-citation", "يجب أن يحمل السؤال مرجع كتاب وصفحة أو قسماً صالحاً.");
    }
    if (sourceBlock) {
      const allowed = new Set(sourceBlock.citations.map(citationKey));
      if (!allCitations.length || allCitations.some((citation) => !allowed.has(citationKey(citation)))) {
        add("citation-not-linked-to-block", "أحد مراجع السؤال لا يطابق مراجع كتلة المصدر الأصلية.");
      }
      for (const citation of allCitations) {
        if (citation.extractionMethod === "ocr" &&
            (typeof citation.ocrConfidence !== "number" || !Number.isFinite(citation.ocrConfidence) ||
             (citation.ocrConfidence < minimumOcrConfidence || citation.ocrConfidence > 1))) {
          add("weak-ocr-evidence", "ثقة OCR أقل من الحد المطلوب؛ يلزم تصحيح المصدر يدوياً.");
          break;
        }
      }
    }

    const excerpt = clean(candidate.evidenceExcerpt);
    if (!excerpt) {
      add("missing-evidence-excerpt", "لا يوجد مقتطف يوضح الدليل الذي بُني عليه السؤال.");
    } else if (sourceBlock) {
      const fragments = excerpt.split(/[\n|]/).flatMap((part) => part.split(" — ")).map((part) => {
        const separator = part.search(/[:：]/);
        return separator >= 0 ? part.slice(separator + 1) : part;
      }).map((part) => normalizeQuestionEvidenceText(part))
        .filter((part) => part.length >= 2);
      const unsupported = fragments.filter((fragment) =>
        !normalizedFragments.some((source) => source.includes(fragment)) && !sourceText.includes(fragment));
      if (unsupported.length) add("evidence-excerpt-not-in-source",
        "يتضمن مقتطف الدليل نصاً لا يمكن العثور عليه في كتلة المصدر الأصلية.");
    }

    if (sourceBlock) {
      const answers = candidateAnswerValues(candidate);
      if (!answers.length) {
        add("answer-not-in-source", "لا توجد إجابة صريحة قابلة للتحقق في كتلة المصدر؛ لا يجوز تخمينها.");
      } else if (answers.some((answer) => !sourceText.includes(normalizeQuestionEvidenceText(answer)))) {
        add("answer-not-in-source", "مفتاح الإجابة لا يظهر في محتوى كتلة المصدر المحددة.");
      }
      const choices = Array.isArray(candidate.choices) ? candidate.choices.map(clean).filter(Boolean) : [];
      if (candidate.kind === "choice") {
        const normalizedChoices = choices.map(normalizeQuestionEvidenceText);
        if (choices.length < 2 || new Set(normalizedChoices).size !== normalizedChoices.length ||
            answers.some((answer) => !normalizedChoices.includes(normalizeQuestionEvidenceText(answer)))) {
          add("invalid-choice-set", "سؤال الاختيار يجب أن يحتوي بدائل فريدة كافية، وأن تكون كل الإجابات المقبولة ضمنها.");
        }
      }
      if (choices.some((choice) => !sourceText.includes(normalizeQuestionEvidenceText(choice)))) {
        add("choice-not-in-source", "أحد بدائل الإجابة غير موجود في كتلة المصدر؛ لا تُنشأ مشتتات من خارج الكتاب.");
      }
    }
    if (Array.isArray(candidate.issues) && candidate.issues.length) {
      add("candidate-already-blocked", "محرك التوليد الأصلي وضع علامات جودة على هذا السؤال؛ لا تتجاوز هذه العلامات.");
    }

    items.push({
      candidateId,
      sourceBlockId,
      status: issues.length ? "blocked" : "ready-for-teacher-review",
      issues,
    });
  }

  const readyForTeacherReview = items.filter((item) => item.status === "ready-for-teacher-review").length;
  return {
    schemaVersion: "question-evidence-audit/1.0",
    total: items.length,
    readyForTeacherReview,
    blocked: items.length - readyForTeacherReview,
    items,
    publishable: false,
  };
}


/**
 * Safe orchestration entry point: generated questions are split into candidates
 * that may enter teacher review and candidates that must remain blocked.
 * This is still not a publication or student-delivery operation.
 */
export function generateAuditedCurriculumQuestionCandidates(
  sourceBlocks: LearningBlock[],
  options: QuestionEngineOptions & QuestionEvidenceAuditOptions = {},
): {
  candidates: CurriculumQuestionCandidate[];
  blockedCandidates: CurriculumQuestionCandidate[];
  audit: QuestionEvidenceAuditReport;
} {
  const safeOptions = isRecord(options) ? options : {};
  const generated = generateCurriculumQuestionCandidates(sourceBlocks, safeOptions);
  const audit = auditCurriculumQuestionEvidence(generated, sourceBlocks, safeOptions);
  const readyIds = new Set(audit.items
    .filter((item) => item.status === "ready-for-teacher-review")
    .map((item) => item.candidateId));
  return {
    candidates: generated.filter((item) => readyIds.has(item.id)),
    blockedCandidates: generated.filter((item) => !readyIds.has(item.id)),
    audit,
  };
}
