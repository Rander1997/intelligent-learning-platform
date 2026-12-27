import type { LearningBlock, UniversalLesson } from "./learning-content";
import { validateUniversalLesson } from "./lesson-validation";

export type CurriculumSourceIssueCode =
  | "invalid-lesson"
  | "duplicate-textbook-id"
  | "unknown-source-document"
  | "missing-page-or-section"
  | "weak-ocr-confidence"
  | "unknown-ocr-confidence"
  | "invalid-ocr-confidence"
  | "duplicate-block-id"
  | "uncited-block"
  | "activity-source-used-as-concept"
  | "source-role-conflict"
  | "empty-curriculum-source-list";

export type CurriculumSourceIssue = {
  code: CurriculumSourceIssueCode;
  message: string;
  blockId?: string;
  sourceId?: string;
  citationIndex?: number;
};

export type CurriculumSourceIntegrityReport = {
  schemaVersion: "curriculum-source-integrity/1.0";
  lessonId: string;
  blockCount: number;
  citationCount: number;
  textbookCount: number;
  sourceCoverage: number;
  readyForTeacherReview: boolean;
  publishable: false;
  issues: CurriculumSourceIssue[];
  warnings: string[];
};

export type CurriculumSourceIntegrityOptions = {
  minimumOcrConfidence?: number;
  requirePageOrSection?: boolean;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const text = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;
const normalizeId = (value: string) => value.trim();

/**
 * Audits provenance against the exact curriculum source allow-list.
 *
 * Student textbooks are the conceptual authority. Activity/workbook sources
 * are expected to support exercises, not silently replace the student book's
 * conceptual explanation. This is a deterministic metadata gate: it cannot
 * prove that cited text semantically entails a block.
 */
export function inspectCurriculumSourceIntegrity(
  rawLesson: unknown,
  options: CurriculumSourceIntegrityOptions = {},
): CurriculumSourceIntegrityReport {
  const lessonId = isRecord(rawLesson) && text(rawLesson.id) ? rawLesson.id : "";
  const report = (
    issues: CurriculumSourceIssue[],
    blockCount = 0,
    citationCount = 0,
    textbookCount = 0,
  ): CurriculumSourceIntegrityReport => ({
    schemaVersion: "curriculum-source-integrity/1.0",
    lessonId,
    blockCount,
    citationCount,
    textbookCount,
    sourceCoverage: blockCount ? Math.max(0, (blockCount - new Set(issues.filter(i => i.blockId).map(i => i.blockId)).size) / blockCount) : 0,
    readyForTeacherReview: issues.length === 0,
    publishable: false,
    issues,
    warnings: [],
  });

  if (!validateUniversalLesson(rawLesson)) {
    return report([{ code: "invalid-lesson", message: "بيانات الدرس لا تطابق عقد المحتوى التعليمي المعتمد." }]);
  }
  const lesson: UniversalLesson = rawLesson;
  const minimumOcrConfidence = Math.min(1, Math.max(0,
    Number.isFinite(options.minimumOcrConfidence) ? Number(options.minimumOcrConfidence) : 0.85));
  const requirePageOrSection = options.requirePageOrSection !== false;
  const issues: CurriculumSourceIssue[] = [];
  const allowedIds = new Set<string>();

  if (!lesson.curriculum.textbookIds.length) {
    issues.push({ code: "empty-curriculum-source-list", message: "لا توجد قائمة بمصادر الكتب المعتمدة لهذا الدرس." });
  }
  for (const rawId of lesson.curriculum.textbookIds) {
    const id = normalizeId(rawId);
    if (allowedIds.has(id)) {
      issues.push({ code: "duplicate-textbook-id", sourceId: id, message: "معرّف الكتاب مكرر في قائمة مصادر المنهج." });
    }
    allowedIds.add(id);
  }

  const blockGroups = new Map<string, LearningBlock[]>();
  for (const block of lesson.blocks) {
    const group = blockGroups.get(block.id) ?? [];
    group.push(block);
    blockGroups.set(block.id, group);
  }
  for (const [blockId, group] of blockGroups) {
    if (group.length > 1) {
      issues.push({ code: "duplicate-block-id", blockId, message: "معرّف كتلة المحتوى غير فريد؛ لا يمكن تتبع أصلها بأمان." });
    }
  }

  let citationCount = 0;
  for (const block of lesson.blocks) {
    if (!block.citations.length) {
      issues.push({ code: "uncited-block", blockId: block.id, message: "كتلة تعليمية بلا مرجع إلى مصدر أصلي." });
      continue;
    }
    for (let citationIndex = 0; citationIndex < block.citations.length; citationIndex += 1) {
      citationCount += 1;
      const citation = block.citations[citationIndex];
      const sourceId = normalizeId(citation.sourceId);
      if (!allowedIds.has(sourceId)) {
        issues.push({
          code: "unknown-source-document",
          blockId: block.id,
          sourceId,
          citationIndex,
          message: "مرجع الكتلة لا يطابق أياً من الكتب المصرح بها لهذا الدرس.",
        });
      }
      if (requirePageOrSection && !(Number.isSafeInteger(citation.pageNumber) && Number(citation.pageNumber) > 0) &&
          !text(citation.section)) {
        issues.push({
          code: "missing-page-or-section",
          blockId: block.id,
          sourceId,
          citationIndex,
          message: "يجب تحديد صفحة أو قسم يمكن للمعلم الرجوع إليه في النسخة الأصلية.",
        });
      }
      if (citation.extractionMethod === "ocr" &&
          (typeof citation.ocrConfidence !== "number" || !Number.isFinite(citation.ocrConfidence))) {
        issues.push({
          code: "unknown-ocr-confidence",
          blockId: block.id,
          sourceId,
          citationIndex,
          message: "مصدر OCR لا يحتوي على درجة ثقة رقمية؛ يلزم فحص النص مقابل صورة الصفحة.",
        });
      } else if (citation.extractionMethod === "ocr" &&
          (citation.ocrConfidence! < 0 || citation.ocrConfidence! > 1)) {
        issues.push({
          code: "invalid-ocr-confidence",
          blockId: block.id,
          sourceId,
          citationIndex,
          message: "درجة ثقة OCR يجب أن تقع ضمن النطاق من صفر إلى واحد.",
        });
      } else if (citation.extractionMethod === "ocr" && citation.ocrConfidence! < minimumOcrConfidence) {
        issues.push({
          code: "weak-ocr-confidence",
          blockId: block.id,
          sourceId,
          citationIndex,
          message: `ثقة OCR أقل من الحد المطلوب ${Math.round(minimumOcrConfidence * 100)}%؛ لا تعتمد المحتوى قبل تصحيح الاستخراج.`,
        });
      }
      if ((citation.bookRole === "activity" || citation.bookRole === "workbook") && !["exercise", "experiment"].includes(block.type)) {
        issues.push({
          code: "activity-source-used-as-concept",
          blockId: block.id,
          sourceId,
          citationIndex,
          message: "مصدر كتاب النشاط أو التمارين لا يجوز أن يحل محل كتاب الطالب في بناء الشرح المفاهيمي؛ اربط هذا المصدر بكتلة تمرين أو تجربة/نشاط موثق.",
        });
      }
    }
  }

  const uniqueIssueBlocks = new Set(issues.filter(issue => issue.blockId).map(issue => issue.blockId));
  const reportResult = report(issues, lesson.blocks.length, citationCount, allowedIds.size);
  return {
    ...reportResult,
    sourceCoverage: lesson.blocks.length
      ? Math.max(0, (lesson.blocks.length - uniqueIssueBlocks.size) / lesson.blocks.length)
      : 0,
    warnings: lesson.blocks.length === 0 ? ["لا يحتوي الدرس على كتل تعليمية بعد."] : [],
  };
}
