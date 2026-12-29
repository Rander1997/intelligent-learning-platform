import type { UniversalLesson } from "./learning-content";
import type { LearnerErrorDiagnosis } from "./learner-error-diagnosis";
import { canAutoAssignIntervention, validateLearnerErrorDiagnosis } from "./learner-error-diagnosis";
import { validateUniversalLesson } from "./lesson-validation";

export type LearnerDiagnosisTraceabilityIssue = {
  code: "invalid-diagnosis" | "invalid-lesson" | "missing-source-reference" | "unknown-source-reference";
  evidenceId?: string;
  reference?: string;
  message: string;
};

/**
 * Resolve diagnosis evidence against the exact approved lesson supplied by the caller.
 * Stable block IDs, cited source IDs and exact page references are accepted; labels are not keys.
 */
export function inspectLearnerDiagnosisSourceTraceability(
  diagnosis: unknown,
  lesson: unknown,
): LearnerDiagnosisTraceabilityIssue[] {
  if (!validateLearnerErrorDiagnosis(diagnosis)) {
    return [{ code: "invalid-diagnosis", message: "تعذر التحقق من مصدر التشخيص لأن بياناته غير صالحة." }];
  }
  if (!validateUniversalLesson(lesson)) {
    return [{ code: "invalid-lesson", message: "تعذر التحقق من مراجع التشخيص لأن بنية الدرس غير صالحة." }];
  }

  const lessonRefs = new Set<string>();
  for (const block of lesson.blocks) {
    lessonRefs.add(block.id);
    for (const citation of block.citations) {
      lessonRefs.add(citation.sourceId);
      if (citation.pageNumber !== undefined) {
        lessonRefs.add(`${citation.sourceId}:page:${citation.pageNumber}`);
      }
    }
  }

  const issues: LearnerDiagnosisTraceabilityIssue[] = [];
  for (const item of diagnosis.evidence) {
    if (!item.sourceRef) {
      if (diagnosis.status === "confirmed") {
        issues.push({
          code: "missing-source-reference",
          evidenceId: item.evidenceId,
          message: `دليل «${item.evidenceId}» في التشخيص المؤكد لا يرتبط بموضع من الدرس المعتمد.`,
        });
      }
      continue;
    }
    if (!lessonRefs.has(item.sourceRef)) {
      issues.push({
        code: "unknown-source-reference",
        evidenceId: item.evidenceId,
        reference: item.sourceRef,
        message: `مرجع الدليل «${item.evidenceId}» لا ينتمي إلى الدرس الجاري استخدامه.`,
      });
    }
  }
  return issues;
}

/** A confirmed intervention is eligible only when its evidence resolves in this exact lesson. */
export function canAutoAssignInterventionAgainstLesson(
  diagnosis: unknown,
  lesson: unknown,
): diagnosis is LearnerErrorDiagnosis {
  return canAutoAssignIntervention(diagnosis) &&
    inspectLearnerDiagnosisSourceTraceability(diagnosis, lesson).length === 0;
}
