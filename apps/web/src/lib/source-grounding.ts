/**
 * Source-grounding contract shared by curriculum, lesson, explanation and assessment engines.
 *
 * This module is a deterministic provenance gate, not a semantic truth detector.
 * A matching quotation proves that evidence exists in the selected source; it does
 * not by itself prove that a generated paraphrase is entailed by that evidence.
 * Semantic verification and teacher approval remain separate required stages.
 */

export type CurriculumScope = {
  subjectId: string;
  curriculumId: string;
  gradeId: string;
  textbookEditionId: string;
  lessonId: string;
};

export type SourcePage = {
  sourceId: string;
  pageNumber: number;
  text: string;
};

export type SourceEvidence = {
  sourceId: string;
  pageNumber: number;
  /** Verbatim excerpt from the selected, reviewed source page. */
  quote: string;
};

export type GroundedContentKind =
  | "explanation"
  | "example"
  | "worked-example"
  | "question"
  | "exercise"
  | "answer"
  | "hint"
  | "feedback"
  | "summary";

export type GroundedContentUnit = {
  id: string;
  kind: GroundedContentKind | "analogy";
  text: string;
  scope: CurriculumScope;
  evidence: SourceEvidence[];
  /** External analogies are explanatory only and must never be assessed. */
  origin?: "textbook" | "external-analogy";
  assessed?: boolean;
};

export type SourceGroundingIssueCode =
  | "invalid-scope"
  | "scope-mismatch"
  | "unknown-source"
  | "unknown-page"
  | "missing-evidence"
  | "invalid-evidence"
  | "evidence-not-verbatim"
  | "external-content-not-analogy"
  | "analogy-used-as-assessment"
  | "oversized-input"
  | "external-analogy-not-enabled"
  | "invalid-content-kind"
  | "duplicate-source-page";

export type SourceGroundingIssue = {
  code: SourceGroundingIssueCode;
  unitId: string;
  message: string;
  sourceId?: string;
  pageNumber?: number;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

const MAX_REVIEWED_PAGES = 2_000;
const MAX_UNITS = 5_000;
const MAX_PAGE_TEXT_LENGTH = 250_000;
const MAX_UNIT_TEXT_LENGTH = 50_000;
const MAX_EVIDENCE_PER_UNIT = 20;
const MAX_QUOTE_LENGTH = 10_000;
const CONTENT_KINDS = new Set<GroundedContentKind | "analogy">([
  "explanation", "example", "worked-example", "question", "exercise",
  "answer", "hint", "feedback", "summary", "analogy",
]);

export function normalizeEvidenceText(value: string): string {
  return value.normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[\u200e\u200f\u202a-\u202e]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLocaleLowerCase();
}

function sameScope(left: CurriculumScope, right: CurriculumScope): boolean {
  return left.subjectId === right.subjectId &&
    left.curriculumId === right.curriculumId &&
    left.gradeId === right.gradeId &&
    left.textbookEditionId === right.textbookEditionId &&
    left.lessonId === right.lessonId;
}

function validScope(value: unknown): value is CurriculumScope {
  return isRecord(value) && isText(value.subjectId) &&
    isText(value.curriculumId) && isText(value.gradeId) &&
    isText(value.textbookEditionId) && isText(value.lessonId);
}

/**
 * Checks provenance and exact curriculum scope for every generated unit.
 * Textbook-derived learning content must cite at least one exact source excerpt.
 * External material is accepted only as an explicitly-labelled, unassessed analogy.
 */
export function inspectSourceGrounding(
  units: unknown[],
  selectedScope: CurriculumScope,
  reviewedPages: SourcePage[],
  options: { allowExternalAnalogies?: boolean } = {},
): SourceGroundingIssue[] {
  const issues: SourceGroundingIssue[] = [];
  if (!Array.isArray(units) || !Array.isArray(reviewedPages) ||
      units.length > MAX_UNITS || reviewedPages.length > MAX_REVIEWED_PAGES) {
    return [{ code: "oversized-input", unitId: "*", message: "حجم بيانات التحقق غير صالح أو يتجاوز الحدود الآمنة." }];
  }
  if (!validScope(selectedScope)) {
    return [{ code: "invalid-scope", unitId: "*", message: "يجب تحديد المادة والمنهج والصف والطبعة والدرس قبل التوليد." }];
  }

  const pageIndex = new Map<string, SourcePage>();
  const ambiguousPages = new Set<string>();
  for (const rawPage of reviewedPages as unknown[]) {
    if (!isRecord(rawPage) || !isText(rawPage.sourceId) || !Number.isSafeInteger(rawPage.pageNumber) ||
        Number(rawPage.pageNumber) < 1 || typeof rawPage.text !== "string" ||
        rawPage.text.length === 0 || rawPage.text.length > MAX_PAGE_TEXT_LENGTH) {
      issues.push({ code: "unknown-page", unitId: "*",
        ...(isRecord(rawPage) && isText(rawPage.sourceId) ? { sourceId: rawPage.sourceId } : {}),
        message: "تحتوي صفحات المصدر المقدمة على سجل مفقود أو غير صالح؛ لم يتم تجاهله بصمت." });
      continue;
    }
    const page = rawPage as unknown as SourcePage;
    const key = page.sourceId + "#" + page.pageNumber;
    if (pageIndex.has(key)) {
      ambiguousPages.add(key);
      pageIndex.delete(key);
      issues.push({ code: "duplicate-source-page", unitId: "*", sourceId: page.sourceId,
        pageNumber: page.pageNumber, message: "تكرر معرّف الصفحة المصدرية؛ تم رفض الصفحة الملتبسة." });
    } else if (!ambiguousPages.has(key)) {
      pageIndex.set(key, page as SourcePage);
    }
  }

  for (const raw of units) {
    const unitId = isRecord(raw) && isText(raw.id) ? raw.id : "*";
    if (!isRecord(raw) || !isText(raw.text) || raw.text.length > MAX_UNIT_TEXT_LENGTH || !validScope(raw.scope)) {
      issues.push({ code: "invalid-scope", unitId, message: "وحدة المحتوى لا تحتوي على نص أو نطاق منهجي صالح." });
      continue;
    }
    if (!sameScope(raw.scope, selectedScope)) {
      issues.push({ code: "scope-mismatch", unitId, message: "المحتوى لا يطابق المادة والمنهج والصف والطبعة والدرس المحدد." });
    }

    if (!CONTENT_KINDS.has(raw.kind as GroundedContentKind | "analogy")) {
      issues.push({ code: "invalid-content-kind", unitId, message: "نوع المحتوى غير معروف؛ تم رفضه." });
      continue;
    }

    const origin = raw.origin ?? "textbook";
    if (origin === "external-analogy") {
      if (options.allowExternalAnalogies !== true) {
        issues.push({ code: "external-analogy-not-enabled", unitId,
          message: "التشبيه الخارجي غير مفعّل لهذا المسار؛ يجب السماح به صراحةً قبل استخدامه." });
      }
      if (raw.kind !== "analogy") {
        issues.push({ code: "external-content-not-analogy", unitId, message: "المحتوى الخارجي مسموح فقط إذا صُنّف تشبيهاً توضيحياً." });
      }
      if (raw.assessed === true) {
        issues.push({ code: "analogy-used-as-assessment", unitId, message: "لا يجوز تحويل التشبيه الخارجي إلى سؤال أو تمرين أو عنصر تقييم." });
      }
      continue;
    }
    if (origin !== "textbook") {
      issues.push({ code: "external-content-not-analogy", unitId, message: "مصدر المحتوى غير معروف؛ تم رفضه." });
      continue;
    }

    if (!Array.isArray(raw.evidence) || raw.evidence.length === 0) {
      issues.push({ code: "missing-evidence", unitId, message: "يجب إرفاق دليل حرفي من صفحات الكتاب لكل شرح أو مثال أو سؤال أو تمرين أو إجابة." });
      continue;
    }
    if (raw.evidence.length > MAX_EVIDENCE_PER_UNIT) {
      issues.push({ code: "oversized-input", unitId, message: "عدد مراجع الدليل يتجاوز الحد المسموح للوحدة." });
      continue;
    }

    for (const rawEvidence of raw.evidence) {
      if (!isRecord(rawEvidence) || !isText(rawEvidence.sourceId) ||
          !Number.isSafeInteger(rawEvidence.pageNumber) || Number(rawEvidence.pageNumber) < 1 ||
          !isText(rawEvidence.quote) || rawEvidence.quote.length > MAX_QUOTE_LENGTH) {
        issues.push({ code: "invalid-evidence", unitId, message: "مرجع الدليل يجب أن يتضمن معرّف المصدر ورقم الصفحة واقتباساً حرفياً." });
        continue;
      }
      const key = rawEvidence.sourceId + "#" + rawEvidence.pageNumber;
      const page = pageIndex.get(key);
      if (ambiguousPages.has(key)) continue;
      if (!page) {
        issues.push({
          code: reviewedPages.some((candidate) => isRecord(candidate) && candidate.sourceId === rawEvidence.sourceId)
            ? "unknown-page" : "unknown-source",
          unitId,
          sourceId: rawEvidence.sourceId,
          pageNumber: Number(rawEvidence.pageNumber),
          message: "مرجع الدليل لا ينتمي إلى صفحات المصدر المعتمدة للدرس المحدد.",
        });
        continue;
      }
      if (!normalizeEvidenceText(page.text).includes(normalizeEvidenceText(rawEvidence.quote))) {
        issues.push({
          code: "evidence-not-verbatim",
          unitId,
          sourceId: rawEvidence.sourceId,
          pageNumber: Number(rawEvidence.pageNumber),
          message: "النص المرفق كدليل غير موجود حرفياً في الصفحة المعتمدة؛ لا تعتمد هذا المحتوى.",
        });
      }
    }
  }
  return issues;
}

/** True only when the deterministic provenance/scope gate has no findings. */
export function passesSourceGrounding(
  units: unknown[],
  selectedScope: CurriculumScope,
  reviewedPages: SourcePage[],
  options: { allowExternalAnalogies?: boolean } = {},
): boolean {
  return inspectSourceGrounding(units, selectedScope, reviewedPages, options).length === 0;
}
