import type { UniversalLesson } from "./learning-content";
import type { AssessmentFeedback } from "./assessment-feedback";
import { canAutoFinalizeAssessmentFeedback, validateAssessmentFeedback } from "./assessment-feedback";
import { validateUniversalLesson } from "./lesson-validation";

export type AssessmentSourceTraceabilityIssue = {
  code: "invalid-feedback" | "invalid-lesson" | "missing-source-reference" | "unknown-source-reference";
  criterionId?: string;
  reference?: string;
  message: string;
};

/**
 * Resolve criterion references against the exact lesson being assessed.
 * A reference may identify a stable lesson block or a source document ID
 * cited by a block. Display labels and page titles are deliberately not keys.
 */
export function inspectAssessmentSourceTraceability(
  feedback: unknown,
  lesson: unknown,
): AssessmentSourceTraceabilityIssue[] {
  if (!validateAssessmentFeedback(feedback)) {
    return [{ code: "invalid-feedback", message: "تعذر ربط التقييم بالمصدر لأن بيانات التقييم غير صالحة." }];
  }
  if (!validateUniversalLesson(lesson)) {
    return [{ code: "invalid-lesson", message: "تعذر التحقق من مراجع التقييم لأن بنية الدرس غير صالحة." }];
  }

  const lessonRefs = new Set<string>();
  for (const block of lesson.blocks) {
    lessonRefs.add(block.id);
    for (const citation of block.citations) {\n      lessonRefs.add(citation.sourceId);\n      if (citation.pageNumber !== undefined) {\n        lessonRefs.add(`${citation.sourceId}:page:${citation.pageNumber}`);\n      }\n    }
  }

  const issues: AssessmentSourceTraceabilityIssue[] = [];
  for (const criterion of feedback.criteria) {
    const refs = criterion.sourceRefs ?? [];
    if (!refs.length) {
      issues.push({
        code: "missing-source-reference",
        criterionId: criterion.criterionId,
        message: `معيار «${criterion.criterionId}» لا يرتبط بفقرة من الدرس أو بمصدر موثق.`,
      });
      continue;
    }
    for (const reference of refs) {
      if (!lessonRefs.has(reference)) {
        issues.push({
          code: "unknown-source-reference",
          criterionId: criterion.criterionId,
          reference,
          message: `مرجع «${reference}» في معيار «${criterion.criterionId}» غير موجود في الدرس الجاري تقييمه.`,
        });
      }
    }
  }
  return issues;
}

/** A result is finalizable only when both grading logic and lesson-source links pass. */
export function canFinalizeAssessmentAgainstLesson(
  feedback: unknown,
  lesson: unknown,
): feedback is AssessmentFeedback {
  return canAutoFinalizeAssessmentFeedback(feedback) &&
    inspectAssessmentSourceTraceability(feedback, lesson).length === 0;
}
