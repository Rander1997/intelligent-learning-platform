import type { LearningCitation, UniversalLesson } from "./learning-content";
import {
  projectPdfOcrReviewSession,
  type PdfOcrReviewSession,
  type PdfOcrReviewProjection,
} from "./pdf-ocr-review";

export type CurriculumOcrReviewIssueCode =
  | "missing-review-reference"
  | "unknown-review-session"
  | "invalid-review-session"
  | "review-not-confirmed"
  | "stale-review-revision"
  | "review-page-mismatch"
  | "review-region-missing"
  | "review-region-excluded"
  | "duplicate-review-session"
  | "duplicate-ocr-citation";

export type CurriculumOcrReviewIssue = {
  code: CurriculumOcrReviewIssueCode;
  blockId: string;
  sourceId: string;
  pageNumber?: number;
  sessionId?: string;
  detail: string;
};

export type CurriculumOcrReviewGateReport = {
  schemaVersion: "curriculum-ocr-review-gate/1.0";
  ocrCitationCount: number;
  verifiedCitationCount: number;
  blockedCitationCount: number;
  issues: CurriculumOcrReviewIssue[];
  readyForTeacherReview: boolean;
  publishable: false;
};

type ResolvedSession = {
  session: PdfOcrReviewSession;
  projection: PdfOcrReviewProjection;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const clean = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

function citationKey(blockId: string, citation: LearningCitation): string {
  return [blockId, citation.sourceId, citation.pageNumber ?? "", citation.section ?? ""].join("#");
}

/**
 * Requires each OCR-derived curriculum citation to pin an exact, explicitly
 * confirmed teacher-review session revision and the exact supporting regions.
 * This is a provenance gate, not semantic entailment or publication approval.
 */
export function inspectCurriculumOcrReviewEvidence(
  lesson: UniversalLesson,
  rawSessions: unknown[] = [],
): CurriculumOcrReviewGateReport {
  const issues: CurriculumOcrReviewIssue[] = [];
  const sessions = new Map<string, ResolvedSession>();
  const duplicateSessionIds = new Set<string>();
  for (const raw of Array.isArray(rawSessions) ? rawSessions : []) {
    if (!isRecord(raw) || !clean(raw.sessionId)) continue;
    const id = clean(raw.sessionId);
    if (sessions.has(id) || duplicateSessionIds.has(id)) {
      sessions.delete(id);
      duplicateSessionIds.add(id);
      continue;
    }
    try {
      const projection = projectPdfOcrReviewSession(raw as unknown as PdfOcrReviewSession);
      sessions.set(id, { session: raw as unknown as PdfOcrReviewSession, projection });
    } catch {
      issues.push({
        code: "invalid-review-session", blockId: "*", sourceId: "",
        sessionId: id, detail: "سجل مراجعة OCR غير صالح؛ لا يمكن استخدامه لإثبات مصدر المحتوى.",
      });
    }
  }
  for (const id of duplicateSessionIds) {
    issues.push({
      code: "duplicate-review-session", blockId: "*", sourceId: "",
      sessionId: id, detail: "معرّف جلسة مراجعة OCR مكرر؛ تعذر تحديد النسخة الصحيحة.",
    });
  }

  let ocrCitationCount = 0;
  let verifiedCitationCount = 0;
  const seenCitations = new Set<string>();
  for (const block of lesson.blocks) {
    for (const citation of block.citations) {
      if (citation.extractionMethod !== "ocr") continue;
      ocrCitationCount += 1;
      const key = citationKey(block.id, citation);
      if (seenCitations.has(key)) {
        issues.push({
          code: "duplicate-ocr-citation", blockId: block.id, sourceId: citation.sourceId,
          ...(citation.pageNumber ? { pageNumber: citation.pageNumber } : {}),
          detail: "استشهاد OCR مكرر داخل الكتلة نفسها؛ يجب الاحتفاظ بمرجع واحد واضح للمراجعة.",
        });
        continue;
      }
      seenCitations.add(key);
      const reference = citation.ocrReview;
      const add = (code: CurriculumOcrReviewIssueCode, detail: string, sessionId?: string) =>
        issues.push({
          code, blockId: block.id, sourceId: citation.sourceId,
          ...(citation.pageNumber ? { pageNumber: citation.pageNumber } : {}),
          ...(sessionId ? { sessionId } : {}), detail,
        });
      if (!reference || !clean(reference.sessionId) || !Array.isArray(reference.regionIds) ||
          !reference.regionIds.length) {
        add("missing-review-reference", "استشهاد OCR يفتقر إلى جلسة مراجعة مؤكدة ومعرّفات المناطق التي تدعم هذا المحتوى.");
        continue;
      }
      const sessionId = clean(reference.sessionId);
      if (duplicateSessionIds.has(sessionId)) {
        add("duplicate-review-session", "جلسة المراجعة المشار إليها مكررة وغير قابلة للتحديد.", sessionId);
        continue;
      }
      const resolved = sessions.get(sessionId);
      if (!resolved) {
        add("unknown-review-session", "جلسة مراجعة OCR المشار إليها غير موجودة ضمن سجل المراجعات المرفق.", sessionId);
        continue;
      }
      const { session, projection } = resolved;
      if (!projection.reviewConfirmed || projection.status === "review-required") {
        add("review-not-confirmed", "لم يؤكد المدرّس اكتمال مراجعة صفحة OCR؛ لا يُسمح باستخدامها كدليل منهجي.", sessionId);
        continue;
      }
      if (!Number.isSafeInteger(reference.revision) || reference.revision !== projection.revision) {
        add("stale-review-revision", "إصدار الاستشهاد لا يطابق آخر إصدار مؤكد من سجل المراجعة.", sessionId);
        continue;
      }
      if (citation.pageNumber !== session.original.pageNumber) {
        add("review-page-mismatch", "رقم صفحة جلسة المراجعة لا يطابق رقم صفحة الاستشهاد.", sessionId);
        continue;
      }
      if (!clean(session.original.sourcePageRef) ||
          reference.sourcePageRef !== session.original.sourcePageRef) {
        add("review-page-mismatch", "مرجع صورة الصفحة في الاستشهاد لا يطابق هوية الصفحة الأصلية داخل جلسة OCR.", sessionId);
        continue;
      }
      const regionIds = reference.regionIds.map((id: string) => clean(id));
      if (regionIds.some((id) => !id) || new Set(regionIds).size !== regionIds.length ||
          regionIds.some((id) => !projection.evidence.regions.some((region) => region.id === id))) {
        add("review-region-missing", "يجب أن تشير إحالة OCR إلى مناطق موجودة وفريدة في الصفحة التي راجعها المدرّس.", sessionId);
        continue;
      }
      const excludedRegionIds = regionIds.filter((id) =>
        projection.reviewedRegions.some((region) =>
          region.regionId === id && region.disposition === "excluded"));
      if (excludedRegionIds.length) {
        add("review-region-excluded",
          "الاستشهاد يشير إلى منطقة استبعدها المدرّس من المحتوى التعليمي؛ لا يجوز استخدامها مصدرًا لشرح أو سؤال.",
          sessionId);
        continue;
      }
      verifiedCitationCount += 1;
    }
  }

  const blockedCitationCount = ocrCitationCount - verifiedCitationCount;
  return {
    schemaVersion: "curriculum-ocr-review-gate/1.0",
    ocrCitationCount,
    verifiedCitationCount,
    blockedCitationCount,
    issues,
    readyForTeacherReview: issues.length === 0,
    publishable: false,
  };
}
