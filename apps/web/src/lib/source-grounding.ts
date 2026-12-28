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
  | "invalid-reviewed-page"
  | "duplicate-reviewed-page"
  | "invalid-input"
  | "empty-content"
  | "duplicate-unit-id"
  | "unsupported-content-kind";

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
): SourceGroundingIssue[] {
  const issues: SourceGroundingIssue[] = [];
  if (!Array.isArray(units) || !Array.isArray(reviewedPages)) {
    return [{ code: "invalid-input", unitId: "*", message: "يجب تمرير قائمة محتوى وقائمة صفحات مصدر صالحتين للتحقق." }];
  }
  if (units.length === 0) {
    return [{ code: "empty-content", unitId: "*", message: "لا توجد وحدات محتوى يمكن اعتمادها؛ يجب إيقاف مسار التوليد الفارغ." }];
  }
  if (!validScope(selectedScope)) {
    return [{ code: "invalid-scope", unitId: "*", message: "يجب تحديد المادة والمنهج والصف والطبعة والدرس قبل التوليد." }];
  }

  const pageIndex = new Map<string, SourcePage>();
  const ambiguousPageKeys = new Set<string>();
  for (const rawPage of reviewedPages as unknown[]) {
    if (!isRecord(rawPage) || !isText(rawPage.sourceId) ||
        !Number.isSafeInteger(rawPage.pageNumber) || Number(rawPage.pageNumber) < 1 ||
        typeof rawPage.text !== "string") {
      issues.push({
        code: "invalid-reviewed-page",
        unitId: "*",
        message: "توجد صفحة مصدر غير صالحة؛ يجب إيقاف التحقق حتى تصحيح معرّف المصدر ورقم الصفحة والنص.",
      });
      continue;
    }
    const page = rawPage as unknown as SourcePage;
    const key = page.sourceId + "#" + page.pageNumber;
    if (pageIndex.has(key)) {
      ambiguousPageKeys.add(key);
      issues.push({
        code: "duplicate-reviewed-page",
        unitId: "*",
        sourceId: page.sourceId,
        pageNumber: page.pageNumber,
        message: "تكرر معرّف المصدر ورقم الصفحة؛ لا يمكن اختيار نسخة موثوقة تلقائياً.",
      });
      continue;
    }
    pageIndex.set(key, page);
  }

  const seenUnitIds = new Set<string>();
  for (const raw of units) {
    const unitId = isRecord(raw) && isText(raw.id) ? raw.id.trim() : "*";
    if (!isRecord(raw) || !isText(raw.id) || !isText(raw.text) || !validScope(raw.scope)) {
      issues.push({ code: "invalid-scope", unitId, message: "وحدة المحتوى لا تحتوي على نص أو نطاق منهجي صالح." });
      continue;
    }
    if (seenUnitIds.has(unitId)) {
      issues.push({ code: "duplicate-unit-id", unitId, message: "معرّف وحدة المحتوى مكرر؛ يجب أن يكون لكل وحدة محتوى معرّف ثابت وفريد." });
    }
    seenUnitIds.add(unitId);
    if (!sameScope(raw.scope, selectedScope)) {
      issues.push({ code: "scope-mismatch", unitId, message: "المحتوى لا يطابق المادة والمنهج والصف والطبعة والدرس المحدد." });
    }

    const origin = raw.origin ?? "textbook";
    if (origin === "external-analogy") {
      if (raw.kind !== "analogy") {
        issues.push({ code: "external-content-not-analogy", unitId, message: "المحتوى الخارجي مسموح فقط إذا صُنّف تشبيهاً توضيحياً." });
      }
      if (raw.assessed !== false) {
        issues.push({ code: "analogy-used-as-assessment", unitId, message: "يجب التصريح بأن التشبيه الخارجي غير مُقيَّم؛ لا يُقبل غياب حالة التقييم أو تحويله إلى سؤال أو تمرين." });
      }
      continue;
    }
    if (origin !== "textbook") {
      issues.push({ code: "external-content-not-analogy", unitId, message: "مصدر المحتوى غير معروف؛ تم رفضه." });
      continue;
    }
    if (!["explanation", "example", "worked-example", "question", "exercise", "answer", "hint", "feedback", "summary"].includes(String(raw.kind))) {
      issues.push({ code: "unsupported-content-kind", unitId, message: "نوع وحدة المحتوى غير مدعوم؛ لا يمكن اعتماد نوع غير معروف ضمن محتوى المنهج." });
      continue;
    }

    if (!Array.isArray(raw.evidence) || raw.evidence.length === 0) {
      issues.push({ code: "missing-evidence", unitId, message: "يجب إرفاق دليل حرفي من صفحات الكتاب لكل شرح أو مثال أو سؤال أو تمرين أو إجابة." });
      continue;
    }

    for (const rawEvidence of raw.evidence) {
      if (!isRecord(rawEvidence) || !isText(rawEvidence.sourceId) ||
          !Number.isSafeInteger(rawEvidence.pageNumber) || Number(rawEvidence.pageNumber) < 1 ||
          !isText(rawEvidence.quote)) {
        issues.push({ code: "invalid-evidence", unitId, message: "مرجع الدليل يجب أن يتضمن معرّف المصدر ورقم الصفحة واقتباساً حرفياً." });
        continue;
      }
      const key = rawEvidence.sourceId + "#" + rawEvidence.pageNumber;
      const page = pageIndex.get(key);
      if (ambiguousPageKeys.has(key)) {
        issues.push({
          code: "duplicate-reviewed-page",
          unitId,
          sourceId: rawEvidence.sourceId,
          pageNumber: Number(rawEvidence.pageNumber),
          message: "لا يمكن التحقق من الدليل لأن صفحة المصدر مكررة في مجموعة الصفحات المعتمدة.",
        });
        continue;
      }
      if (!page) {
        issues.push({
          code: reviewedPages.some((candidate) => candidate.sourceId === rawEvidence.sourceId)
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
): boolean {
  return inspectSourceGrounding(units, selectedScope, reviewedPages).length === 0;
}
