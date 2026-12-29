import type { UniversalLesson } from "./learning-content";
import { validateUniversalLesson } from "./lesson-validation";
import {
  createAdaptivePracticeSequence,
  isAdaptivePracticeSequenceSafe,
  type PracticeSequenceInput,
  type PracticeSequence,
} from "./adaptive-practice-sequence-engine";

export type PracticeSourceIssue = {
  code: "invalid-input" | "invalid-lesson" | "lesson-not-approved" | "lesson-mismatch" |
    "unknown-source-block" | "unknown-citation-reference" | "invalid-plan";
  itemId?: string;
  reference?: string;
  message: string;
};
export type SourceGroundedPracticeResult =
  | { status: "ready"; sequence: PracticeSequence; sourceIssues: [] }
  | { status: "needs-review"; sourceIssues: PracticeSourceIssue[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>\n  Boolean(value && typeof value === "object" && !Array.isArray(value));\n\nfunction lessonReferencesByBlock(lesson: UniversalLesson): Map<string, Set<string>> {
  const result = new Map<string, Set<string>>();
  for (const block of lesson.blocks) {
    const refs = new Set<string>([block.id]);
    for (const citation of block.citations) {
      refs.add(citation.sourceId);
      if (citation.pageNumber !== undefined) {\n        refs.add(citation.sourceId + ":page:" + citation.pageNumber);\n        refs.add(citation.sourceId + ":p" + citation.pageNumber);\n      }
    }
    result.set(block.id, refs);
  }
  return result;
}

/**
 * Validates the actual lesson lineage of every approved candidate before the
 * adaptive selector can schedule it. Approval flags and non-empty citation
 * strings alone are not proof that a question belongs to this lesson.
 */
export function inspectPracticeItemSources(input: PracticeSequenceInput, rawLesson: unknown): PracticeSourceIssue[] {
  if (!isRecord(input) || !Array.isArray(input.items)) return [{\n    code: "invalid-input", message: "بيانات عناصر التدريب غير صالحة للتحقق من مصادرها."\n  }];\n  if (!validateUniversalLesson(rawLesson)) return [{
    code: "invalid-lesson", message: "لا يمكن إنشاء تدريب متباعد دون درس صالح."
  }];
  const lesson = rawLesson as UniversalLesson;
  if (lesson.status !== "approved" && lesson.status !== "published") return [{
    code: "lesson-not-approved", message: "لا يمكن جدولة أسئلة من درس لم يعتمد أو ينشر بعد."
  }];
  if (input.lessonId !== lesson.id) return [{
    code: "lesson-mismatch", message: "معرّف الدرس في خطة التدريب لا يطابق الدرس المقدم للتحقق."
  }];

  const refsByBlock = lessonReferencesByBlock(lesson);
  const issues: PracticeSourceIssue[] = [];
  for (const item of input.items) {
    if (!item.approved || item.lessonId !== lesson.id) continue;
    const refs = refsByBlock.get(item.sourceBlockId);
    if (!refs) {
      issues.push({ code: "unknown-source-block", itemId: item.id, reference: item.sourceBlockId,
        message: "عنصر التدريب المعتمد يشير إلى كتلة مصدر غير موجودة في الدرس المحدد." });
      continue;
    }
    for (const reference of item.citationKeys) {
      if (!refs.has(reference)) issues.push({
        code: "unknown-citation-reference", itemId: item.id, reference,
        message: "إحالة عنصر التدريب لا تطابق أي اقتباس أو صفحة في كتلة المصدر المحددة."
      });
    }
  }
  return issues;
}

/** A plan is exposed only after its complete candidate set passes lesson lineage checks. */
export function createSourceGroundedAdaptivePracticeSequence(
  input: PracticeSequenceInput,
  lesson: unknown,
): SourceGroundedPracticeResult {
  const sourceIssues = inspectPracticeItemSources(input, lesson);
  if (sourceIssues.length) return { status: "needs-review", sourceIssues };
  const sequence = createAdaptivePracticeSequence(input);
  if (sequence.issues.length || !isAdaptivePracticeSequenceSafe(sequence, input)) return {
    status: "needs-review",
    sourceIssues: [{ code: "invalid-plan", message: "تعذر إنشاء خطة تدريب سليمة؛ لم تُعرض قائمة تدريب غير متحققة." }],
  };
  return { status: "ready", sequence, sourceIssues: [] };
}
