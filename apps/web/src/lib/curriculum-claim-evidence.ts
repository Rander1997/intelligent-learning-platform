/**
 * Deterministic claim/evidence policy checks.
 *
 * This module verifies evidence scope and provenance metadata only. It does
 * not perform semantic entailment; that requires a separate verifier and
 * human review. Never interpret a passing report as proof of correctness.
 */
export type CurriculumClaimKind =
  | "definition" | "paraphrase" | "explanation" | "formula" | "condition"
  | "worked-step" | "answer" | "question-premise" | "distractor"
  | "diagram-label" | "chart-value" | "timeline-event" | "summary-point";

export type CurriculumEvidenceRelation =
  | "supported" | "supported-with-derivation" | "partially-supported"
  | "unsupported" | "contradicted" | "ambiguous-source"
  | "low-extraction-quality" | "out-of-scope" | "not-verifiable-automatically";

export type CurriculumClaimEvidence = {
  sourceId: string;
  bookRole: "student" | "activity" | "workbook" | "reference";
  pageNumber?: number;
  section?: string;
  spanId?: string;
  excerpt?: string;
  extractionMethod?: "native" | "ocr" | "manual" | "teacher-authored";
  ocrConfidence?: number;
  relation: CurriculumEvidenceRelation;
};

export type CurriculumClaim = {
  id: string;
  blockId: string;
  kind: CurriculumClaimKind;
  text: string;
  evidence: CurriculumClaimEvidence[];
};

export type CurriculumClaimIssueCode =
  | "invalid-claim" | "missing-evidence" | "unknown-source"
  | "missing-locator" | "missing-evidence-span" | "weak-ocr"
  | "unknown-ocr-confidence" | "activity-source-for-concept"
  | "reference-source-not-permitted" | "unsupported-claim"
  | "contradicted-claim" | "ambiguous-evidence" | "partial-evidence"
  | "unverifiable-claim" | "duplicate-claim-id" | "invalid-extraction-method";

export type CurriculumClaimIssue = {
  code: CurriculumClaimIssueCode;
  claimId?: string;
  blockId?: string;
  sourceId?: string;
  message: string;
};

export type CurriculumClaimAuditOptions = {
  allowedSourceIds: string[];
  minimumOcrConfidence?: number;
  allowReferenceEvidence?: boolean;
  requireEvidenceSpan?: boolean;
};

export type CurriculumClaimAuditReport = {
  schemaVersion: "curriculum-claim-evidence/1.0";
  claimCount: number;
  supportedClaimCount: number;
  blockedClaimCount: number;
  readyForSemanticReview: boolean;
  semanticallyVerified: false;
  publishable: false;
  issues: CurriculumClaimIssue[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const claimKinds: CurriculumClaimKind[] = [
  "definition", "paraphrase", "explanation", "formula", "condition",
  "worked-step", "answer", "question-premise", "distractor",
  "diagram-label", "chart-value", "timeline-event", "summary-point",
];
const relations: CurriculumEvidenceRelation[] = [
  "supported", "supported-with-derivation", "partially-supported",
  "unsupported", "contradicted", "ambiguous-source",
  "low-extraction-quality", "out-of-scope", "not-verifiable-automatically",
];

/** Audit evidence metadata and policy. Does not decide whether text is entailed. */
export function inspectCurriculumClaims(
  rawClaims: unknown,
  options: CurriculumClaimAuditOptions,
): CurriculumClaimAuditReport {
  const issues: CurriculumClaimIssue[] = [];
  const safeOptions = isRecord(options)
    ? options as unknown as CurriculumClaimAuditOptions
    : { allowedSourceIds: [] };
  const allowedSourceIds = Array.isArray(safeOptions.allowedSourceIds)
    ? safeOptions.allowedSourceIds
    : [];
  const allowed = new Set(allowedSourceIds.filter(isText).map(id => id.trim()));
  const minimumOcr = Number.isFinite(safeOptions.minimumOcrConfidence)
    ? Math.min(1, Math.max(0, Number(safeOptions.minimumOcrConfidence)))
    : 0.85;
  const requireSpan = safeOptions.requireEvidenceSpan !== false;
  const seen = new Set<string>();
  let invalidClaimCount = 0;
  let duplicateClaimCount = 0;
  const claims = Array.isArray(rawClaims) ? rawClaims : [];

  if (!Array.isArray(rawClaims)) {
    issues.push({ code: "invalid-claim", message: "قائمة الادعاءات التعليمية غير صالحة." });
  }

  for (const raw of claims) {
    if (!isRecord(raw) || !isText(raw.id) || !isText(raw.blockId) ||
        !claimKinds.includes(raw.kind as CurriculumClaimKind) || !isText(raw.text) ||
        !Array.isArray(raw.evidence)) {
      invalidClaimCount += 1;
      issues.push({ code: "invalid-claim", message: "بيانات الادعاء أو نوعه أو أدلته غير صالحة." });
      continue;
    }
    const id = raw.id.trim();
    if (seen.has(id)) {
      duplicateClaimCount += 1;
      issues.push({ code: "duplicate-claim-id", claimId: id, blockId: raw.blockId as string, message: "معرّف الادعاء مكرر." });
    }
    seen.add(id);
    const evidence = raw.evidence as unknown[];
    if (!evidence.length) {
      issues.push({ code: "missing-evidence", claimId: id, blockId: raw.blockId as string, message: "الادعاء لا يحتوي على أي دليل مرتبط بمصدر." });
      continue;
    }

    for (const item of evidence) {
      if (!isRecord(item) || !isText(item.sourceId) ||
          !["student", "activity", "workbook", "reference"].includes(String(item.bookRole)) ||
          !relations.includes(item.relation as CurriculumEvidenceRelation)) {
        issues.push({ code: "invalid-claim", claimId: id, blockId: raw.blockId as string, message: "سجل الدليل لا يطابق عقد المصدر والعلاقة المعتمد." });
        continue;
      }
      const sourceId = item.sourceId.trim();
      if (!allowed.has(sourceId)) {
        issues.push({ code: "unknown-source", claimId: id, blockId: raw.blockId as string, sourceId, message: "الدليل صادر عن كتاب غير مصرح به ضمن مصادر الدرس المحدد." });
      }
      if (item.bookRole === "reference" && safeOptions.allowReferenceEvidence !== true) {
        issues.push({ code: "reference-source-not-permitted", claimId: id, blockId: raw.blockId as string, sourceId, message: "المراجع الخارجية غير مسموح بها كدليل لمحتوى المنهج الرسمي." });
      }
      if ((item.bookRole === "activity" || item.bookRole === "workbook") &&
          ["definition", "paraphrase", "explanation", "formula", "condition", "summary-point"].includes(String(raw.kind))) {
        issues.push({ code: "activity-source-for-concept", claimId: id, blockId: raw.blockId as string, sourceId, message: "لا يجوز استخدام كتاب النشاط بديلاً عن كتاب الطالب لإثبات ادعاء مفاهيمي." });
      }
      const hasPage = Number.isSafeInteger(item.pageNumber) && Number(item.pageNumber) > 0;
      if (!hasPage && !isText(item.section)) {
        issues.push({ code: "missing-locator", claimId: id, blockId: raw.blockId as string, sourceId, message: "الدليل يفتقر إلى رقم صفحة أو اسم قسم محدد." });
      }
      if (requireSpan && !isText(item.spanId) && !isText(item.excerpt)) {
        issues.push({ code: "missing-evidence-span", claimId: id, blockId: raw.blockId as string, sourceId, message: "يجب ربط الادعاء بمقطع نصي أو منطقة مرئية محددة، لا بصفحة عامة فقط." });
      }
      if (item.extractionMethod !== undefined &&
          !["native", "ocr", "manual", "teacher-authored"].includes(String(item.extractionMethod))) {
        issues.push({ code: "invalid-extraction-method", claimId: id, blockId: raw.blockId as string, sourceId, message: "طريقة استخراج الدليل غير معروفة أو غير معتمدة." });
      }
      if (item.extractionMethod === "ocr") {
        if (typeof item.ocrConfidence !== "number" || !Number.isFinite(item.ocrConfidence) ||
            item.ocrConfidence < 0 || item.ocrConfidence > 1) {
          issues.push({ code: "unknown-ocr-confidence", claimId: id, blockId: raw.blockId as string, sourceId, message: "ثقة OCR غير معروفة؛ يلزم فحص الدليل يدوياً." });
        } else if (item.ocrConfidence < minimumOcr) {
          issues.push({ code: "weak-ocr", claimId: id, blockId: raw.blockId as string, sourceId, message: "ثقة OCR أقل من الحد المعتمد لهذا التدقيق." });
        }
      }
      const relation = item.relation as CurriculumEvidenceRelation;
      const relationIssue: Partial<Record<CurriculumEvidenceRelation, CurriculumClaimIssueCode>> = {
        "partially-supported": "partial-evidence",
        unsupported: "unsupported-claim",
        contradicted: "contradicted-claim",
        "ambiguous-source": "ambiguous-evidence",
        "low-extraction-quality": "weak-ocr",
        "out-of-scope": "unknown-source",
        "not-verifiable-automatically": "unverifiable-claim",
      };
      const code = relationIssue[relation];
      if (code) {
        issues.push({ code, claimId: id, blockId: raw.blockId as string, sourceId, message: "نتيجة علاقة الدليل لا تسمح بتمرير الادعاء؛ يلزم التصحيح أو المراجعة البشرية." });
      }
    }
  }

  const blockedIds = new Set(issues.filter(issue => issue.claimId).map(issue => issue.claimId));
  const claimCount = claims.length;
  const blockedClaimCount = Math.min(claimCount, blockedIds.size + invalidClaimCount + duplicateClaimCount);
  const supportedClaimCount = Math.max(0, claimCount - blockedClaimCount);
  return {
    schemaVersion: "curriculum-claim-evidence/1.0",
    claimCount,
    supportedClaimCount,
    blockedClaimCount,
    readyForSemanticReview: issues.length === 0 && claimCount > 0,
    semanticallyVerified: false,
    publishable: false,
    issues,
  };
}
