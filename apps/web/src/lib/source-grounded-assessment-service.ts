import type { AssessmentGrade, AssessmentGradeResult } from "./assessment-response-grader";
import { gradeSubmittedAssessmentAttempt } from "./assessment-response-grader";
import type { UniversalLesson } from "./learning-content";
import { validateUniversalLesson } from "./lesson-validation";
import { inspectCurriculumOcrReviewEvidence } from "./curriculum-ocr-review-gate";

export type AssessmentGradeSourceIssue = {
  code: "invalid-grade" | "invalid-lesson" | "lesson-not-approved" |
    "missing-source-reference" | "unknown-source-reference" | "question-context-mismatch" |
    "low-confidence-source-evidence" | "unreviewed-ocr-source-evidence" | "provisional-grade" |
    "oversized-assessment-input";
  reference?: string;
  message: string;
};

export type SourceGroundedAssessmentResult =
  | { status: "graded"; grade: AssessmentGrade; sourceIssues: [] }
  | { status: "needs-review"; attemptId?: string; sourceIssues: AssessmentGradeSourceIssue[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));

const MAX_GRADED_ITEMS = 500;
const MAX_SOURCE_REFS_PER_ITEM = 30;
const MAX_REFERENCE_LENGTH = 500;
const MAX_OCR_REVIEW_SESSIONS = 100;

/**
 * Verifies that every graded item is traceable to the currently selected,
 * approved lesson. OCR-backed evidence additionally requires the real,
 * teacher-confirmed review ledger. This is provenance validation, not proof
 * that a model's semantic judgement is correct.
 */
export function inspectAssessmentGradeSourceEvidence(
  grade: unknown,
  rawLesson: unknown,
  rawOcrReviewSessions: unknown[] = [],
): AssessmentGradeSourceIssue[] {
  if (!isRecord(grade) || grade.schemaVersion !== "rander-assessment-grade/1.0" ||
      typeof grade.attemptId !== "string" || grade.attemptId.trim().length === 0 ||
      grade.attemptId.length > 200 || !Array.isArray(grade.items) ||
      grade.items.length === 0 || grade.items.length > MAX_GRADED_ITEMS ||
      !Array.isArray(rawOcrReviewSessions) || rawOcrReviewSessions.length > MAX_OCR_REVIEW_SESSIONS) {
    return [{ code: "invalid-grade", message: "بيانات نتيجة التقييم غير صالحة للتحقق من مصادرها." }];
  }
  if (!validateUniversalLesson(rawLesson)) {
    return [{ code: "invalid-lesson", message: "لا يمكن اعتماد نتيجة دون درس صالح ومحدد." }];
  }
  const lesson = rawLesson as UniversalLesson;
  if (lesson.status !== "approved" && lesson.status !== "published") {
    return [{ code: "lesson-not-approved", message: "مصادر الدرس لم تعتمد بعد؛ لا يمكن إظهار نتيجة تقييم نهائية." }];
  }

  const references = new Map<string, Array<{ blockId: string; citation: UniversalLesson["blocks"][number]["citations"][number] }>>();
  for (const block of lesson.blocks) {
    for (const citation of block.citations) {
      const entry = { blockId: block.id, citation };
      const add = (key: string) => {
        const current = references.get(key) ?? [];
        current.push(entry);
        references.set(key, current);
      };
      add(block.id);
      add(citation.sourceId);
      if (citation.pageNumber !== undefined) add(citation.sourceId + ":page:" + citation.pageNumber);
    }
  }

  const issues: AssessmentGradeSourceIssue[] = [];
  const referencedBlocks = new Set<string>();
  const referencedCitations = new Set<string>();
  for (const item of grade.items as unknown[]) {
    if (!isRecord(item) || !Array.isArray(item.sourceRefs) || item.sourceRefs.length === 0 ||
        item.sourceRefs.length > MAX_SOURCE_REFS_PER_ITEM ||
        !item.sourceRefs.every((ref) => typeof ref === "string" && ref.trim().length > 0 && ref.length <= MAX_REFERENCE_LENGTH)) {
      issues.push({ code: "missing-source-reference", message: "يوجد سؤال في التقييم بلا مراجع مصدر واضحة." });
      continue;
    }
    for (const reference of item.sourceRefs as string[]) {
      const matches = references.get(reference);
      if (!matches?.length) {
        issues.push({ code: "unknown-source-reference", reference,
          message: "مرجع السؤال لا ينتمي إلى الدرس المحدد؛ أُوقفت النتيجة بدلاً من تصحيح سؤال خارج المنهج." });
        continue;
      }
      for (const match of matches) {
        referencedBlocks.add(match.blockId);
        referencedCitations.add(match.blockId + "#" + match.citation.sourceId + "#" + (match.citation.pageNumber ?? ""));
        if (match.citation.extractionMethod === "ocr" &&
            (match.citation.ocrConfidence === undefined || match.citation.ocrConfidence < 0.85)) {
          issues.push({ code: "low-confidence-source-evidence", reference,
            message: "دليل OCR يفتقر إلى ثقة كافية؛ يلزم التحقق البشري قبل اعتماد التصحيح." });
        }
      }
    }
  }

  const ocrBlocks = lesson.blocks.filter((block) => referencedBlocks.has(block.id) &&
    block.citations.some((citation) => citation.extractionMethod === "ocr" &&
      referencedCitations.has(block.id + "#" + citation.sourceId + "#" + (citation.pageNumber ?? ""))));
  if (ocrBlocks.length) {
    const report = inspectCurriculumOcrReviewEvidence({ ...lesson, blocks: ocrBlocks }, rawOcrReviewSessions);
    for (const issue of report.issues) {
      issues.push({ code: "unreviewed-ocr-source-evidence", reference: issue.sourceId,
        message: issue.detail });
    }
  }
  return issues;
}

/**
 * The only public orchestration entry point for deterministic question-bank
 * grading when the caller has the selected lesson and trusted OCR ledger.
 * No score is returned if provenance is missing, mismatched, or unreviewed.
 */
export function assessSubmittedAttemptAgainstLesson(
  runtime: unknown,
  lesson: unknown,
  rawOcrReviewSessions: unknown[] = [],
): SourceGroundedAssessmentResult | AssessmentGradeResult {
  if (!Array.isArray(rawOcrReviewSessions) || rawOcrReviewSessions.length > MAX_OCR_REVIEW_SESSIONS) {
    return { status: "needs-review", sourceIssues: [{ code: "oversized-assessment-input",
      message: "بيانات مراجعة OCR تتجاوز الحدود الآمنة؛ لم تُعتمد نتيجة التقييم." }] };
  }
  const graded = gradeSubmittedAssessmentAttempt(runtime);
  if (!graded.ok) return graded;
  if (graded.grade.status !== "final") return {
    status: "needs-review",
    attemptId: graded.grade.attemptId,
    sourceIssues: [{
      code: "provisional-grade",
      message: "تحتوي المحاولة على إجابة مفقودة أو يدوية أو غير محسومة؛ لا يمكن إصدار نتيجة نهائية أو تحديث سجل التقدم قبل مراجعتها.",
    }],
  };
  if (!validateUniversalLesson(lesson)) return {
    status: "needs-review",
    attemptId: graded.grade.attemptId,
    sourceIssues: [{ code: "invalid-lesson", message: "لا يمكن مطابقة أسئلة المحاولة مع درس غير صالح." }],
  };
  const runtimeRecord = isRecord(runtime) ? runtime : null;
  const snapshot = runtimeRecord && isRecord(runtimeRecord.snapshot) ? runtimeRecord.snapshot : null;
  const snapshotItems = snapshot && Array.isArray(snapshot.items) ? snapshot.items : [];
  if (snapshotItems.length === 0 || snapshotItems.length > MAX_GRADED_ITEMS ||
      graded.grade.items.length !== snapshotItems.length) return {
    status: "needs-review", attemptId: graded.grade.attemptId,
    sourceIssues: [{ code: "oversized-assessment-input",
      message: "عدد أسئلة المحاولة لا يطابق عدد عناصر التصحيح أو يتجاوز الحدود الآمنة." }],
  };
  const contextIssues: AssessmentGradeSourceIssue[] = [];
  for (const item of snapshotItems) {
    const question = isRecord(item) && isRecord(item.question) ? item.question : null;
    if (!question || question.lessonId !== lesson.id ||
        question.subjectId !== lesson.curriculum.subjectId ||
        (lesson.curriculum.curriculumId !== undefined && question.curriculumId !== lesson.curriculum.curriculumId) ||
        (lesson.curriculum.gradeId !== undefined && question.gradeId !== lesson.curriculum.gradeId)) {
      contextIssues.push({
        code: "question-context-mismatch",
        message: "هوية السؤال أو المادة أو المنهج أو الصف لا تطابق الدرس المحدد؛ أُوقفت النتيجة.",
      });
    }
  }
  if (contextIssues.length) return {
    status: "needs-review",
    attemptId: graded.grade.attemptId,
    sourceIssues: contextIssues,
  };
  const sourceIssues = inspectAssessmentGradeSourceEvidence(graded.grade, lesson, rawOcrReviewSessions);
  if (sourceIssues.length) return {
    status: "needs-review",
    attemptId: graded.grade.attemptId,
    sourceIssues,
  };
  return { status: "graded", grade: graded.grade, sourceIssues: [] };
}