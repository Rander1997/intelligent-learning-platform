import type { UniversalLesson } from "./learning-content";
import { validateUniversalLesson, inspectLessonQuality, getLessonApprovalBlockers } from "./lesson-validation";
import { inspectCurriculumSourceIntegrity, type CurriculumSourceIntegrityReport } from "./curriculum-source-integrity";
import { inspectLessonPresentation, type PresentationIssue } from "./lesson-presentation-engine";
import { inspectLessonTeachingFlow, type LessonTeachingFlowReport } from "./lesson-teaching-flow";
import { inspectCurriculumOcrReviewEvidence, type CurriculumOcrReviewGateReport } from "./curriculum-ocr-review-gate";

export type LessonReadinessGateStatus = "passed" | "blocked" | "not-provided" | "not-run";
export type LessonReadinessGate = {
  id: "lesson-schema" | "source-integrity" | "ocr-review" | "editorial-quality" | "presentation" | "teaching-flow" | "human-review";
  status: LessonReadinessGateStatus;
  issueCount: number;
  summary: string;
};
export type LessonReadinessIssue = {
  gate: LessonReadinessGate["id"];
  code: string;
  message: string;
  blockId?: string;
  sourceId?: string;
  sceneId?: string;
};
export type LessonReadinessReport = {
  schemaVersion: "rander-lesson-readiness/1.0";
  lessonId: string;
  readyForTeacherReview: boolean;
  readyForOwnerApproval: false;
  publishable: false;
  gates: LessonReadinessGate[];
  issues: LessonReadinessIssue[];
  warnings: string[];
  sourceIntegrity?: CurriculumSourceIntegrityReport;
  ocrReview?: CurriculumOcrReviewGateReport;
  teachingFlow?: LessonTeachingFlowReport;
};

export type LessonReadinessOptions = {
  presentation?: unknown;
  teachingFlow?: unknown;
  minimumOcrConfidence?: number;
  requirePageOrSection?: boolean;
  /** Exact OCR session revisions referenced by citations in this lesson. */
  ocrReviewSessions?: unknown[];
};

const gate = (
  id: LessonReadinessGate["id"],
  status: LessonReadinessGateStatus,
  issueCount: number,
  summary: string,
): LessonReadinessGate => ({ id, status, issueCount, summary });

/**
 * Runs the deterministic lesson quality gates in one consistent order.
 * This is a readiness report for human review, never an approval or publishing
 * authority. Semantic grounding and teacher/owner review remain separate.
 */
export function inspectLessonReadiness(
  rawLesson: unknown,
  options: LessonReadinessOptions = {},
): LessonReadinessReport {
  const lessonId = rawLesson && typeof rawLesson === "object" &&
    typeof (rawLesson as { id?: unknown }).id === "string"
    ? (rawLesson as { id: string }).id
    : "";
  const gates: LessonReadinessGate[] = [];
  const issues: LessonReadinessIssue[] = [];
  const warnings: string[] = [];

  if (!validateUniversalLesson(rawLesson)) {
    gates.push(gate("lesson-schema", "blocked", 1, "بنية الدرس لا تطابق عقد المحتوى المعتمد."));
    issues.push({ gate: "lesson-schema", code: "invalid-lesson", message: "بيانات الدرس غير صالحة؛ أصلح البنية قبل متابعة المراجعة." });
    gates.push(gate("source-integrity", "not-run", 0, "لم يُنفذ تدقيق المصادر بسبب عدم صلاحية الدرس."));
    gates.push(gate("ocr-review", "not-run", 0, "لم تُفحص مراجعة OCR قبل تصحيح بنية الدرس."));
    gates.push(gate("editorial-quality", "not-run", 0, "لم يُنفذ التدقيق التحريري بسبب عدم صلاحية الدرس."));
    gates.push(gate("presentation", options.presentation === undefined ? "not-provided" : "not-run", 0, "تعذر فحص العرض قبل تصحيح الدرس."));
    gates.push(gate("teaching-flow", options.teachingFlow === undefined ? "not-provided" : "not-run", 0, "تعذر فحص التسلسل التعليمي قبل تصحيح الدرس."));
    gates.push(gate("human-review", "not-run", 0, "تبدأ المراجعة البشرية بعد اجتياز الفحوص الآلية."));
    return {
      schemaVersion: "rander-lesson-readiness/1.0",
      lessonId,
      readyForTeacherReview: false,
      readyForOwnerApproval: false,
      publishable: false,
      gates,
      issues,
      warnings,
    };
  }

  const lesson = rawLesson as UniversalLesson;
  gates.push(gate("lesson-schema", "passed", 0, "بنية الدرس مطابقة للعقد المعتمد."));

  const sourceIntegrity = inspectCurriculumSourceIntegrity(lesson, {
    minimumOcrConfidence: options.minimumOcrConfidence,
    requirePageOrSection: options.requirePageOrSection,
  });
  gates.push(gate(
    "source-integrity",
    sourceIntegrity.readyForTeacherReview ? "passed" : "blocked",
    sourceIntegrity.issues.length,
    sourceIntegrity.readyForTeacherReview ? "مراجع المحتوى متوافقة مع قائمة الكتب وصفحاتها." : "توجد مشكلات في أصل المحتوى أو مراجع صفحاته.",
  ));
  for (const issue of sourceIntegrity.issues) {
    issues.push({ gate: "source-integrity", code: issue.code, message: issue.message, blockId: issue.blockId, sourceId: issue.sourceId });
  }

  const ocrReview = inspectCurriculumOcrReviewEvidence(lesson, options.ocrReviewSessions ?? []);
  gates.push(gate(
    "ocr-review",
    ocrReview.readyForTeacherReview ? "passed" : "blocked",
    ocrReview.issues.length,
    ocrReview.readyForTeacherReview
      ? "اجتازت إحالات OCR مطابقة سجلات المراجعة المؤكدة وإصداراتها ومناطقها."
      : "توجد إحالات OCR بلا مراجعة مؤكدة أو بإصدار/صفحة/مناطق غير مطابقة.",
  ));
  for (const issue of ocrReview.issues) {
    issues.push({
      gate: "ocr-review",
      code: issue.code,
      message: issue.detail,
      blockId: issue.blockId,
      sourceId: issue.sourceId,
    });
  }

  const quality = inspectLessonQuality(lesson);
  const blockers = getLessonApprovalBlockers(lesson);
  gates.push(gate(
    "editorial-quality",
    blockers.length ? "blocked" : "passed",
    blockers.length,
    blockers.length ? "توجد مشكلات تحريرية تمنع إحالة الدرس للمراجعة." : "اجتاز المحتوى فحوص الجودة التحريرية الأساسية.",
  ));
  for (const issue of quality) {
    const blocking = blockers.some((item) => item.code === issue.code && item.blockId === issue.blockId);
    if (blocking) issues.push({ gate: "editorial-quality", code: issue.code, message: issue.message, blockId: issue.blockId });
    else warnings.push(issue.message);
  }

  if (options.presentation === undefined) {
    gates.push(gate("presentation", "not-provided", 0, "لا يوجد عرض مرئي مرفق؛ يمكن مراجعة الدرس النصي بصورة مستقلة."));
  } else {
    const presentationIssues: PresentationIssue[] = inspectLessonPresentation(lesson, options.presentation);
    gates.push(gate(
      "presentation",
      presentationIssues.length ? "blocked" : "passed",
      presentationIssues.length,
      presentationIssues.length ? "العرض المرئي يحتوي أخطاء بنيوية أو مراجع غير صالحة." : "العرض المرئي صالح بنيوياً ومراجع عناصره معروفة.",
    ));
    for (const issue of presentationIssues) {
      issues.push({ gate: "presentation", code: issue.code, message: issue.message, sceneId: issue.sceneId });
    }
  }

  let teachingFlow: LessonTeachingFlowReport | undefined;
  if (options.teachingFlow === undefined) {
    gates.push(gate("teaching-flow", "not-provided", 0, "لم تُرفق خطة تسلسل تعليمي؛ يمكن إضافتها قبل اعتماد العرض."));
  } else if (options.presentation === undefined) {
    gates.push(gate("teaching-flow", "blocked", 1, "لا يمكن تدقيق خطة التدريس دون عرض مرئي مطابق."));
    issues.push({ gate: "teaching-flow", code: "missing-presentation", message: "أرفق العرض المرئي المرتبط بالدرس قبل تدقيق التسلسل التعليمي." });
  } else {
    teachingFlow = inspectLessonTeachingFlow(lesson, options.presentation as never, options.teachingFlow);
    gates.push(gate(
      "teaching-flow",
      teachingFlow.readyForTeacherReview ? "passed" : "blocked",
      teachingFlow.issues.length,
      teachingFlow.readyForTeacherReview ? "تسلسل الشرح يغطي المشاهد والأهداف ومصادرها." : "تسلسل الشرح لا يطابق المشاهد أو أهداف التعلم أو مصادر الدرس.",
    ));
    for (const issue of teachingFlow.issues) {
      issues.push({ gate: "teaching-flow", code: issue.code, message: issue.message, blockId: issue.sourceBlockId, sceneId: issue.sceneId });
    }
    warnings.push(...teachingFlow.warnings);
  }

  const blocked = gates.some((item) => item.status === "blocked");
  gates.push(gate("human-review", "not-run", 0, "الموافقة البشرية مستقلة ولا يمنحها هذا التقرير."));
  return {
    schemaVersion: "rander-lesson-readiness/1.0",
    lessonId: lesson.id,
    readyForTeacherReview: !blocked,
    readyForOwnerApproval: false,
    publishable: false,
    gates,
    issues,
    warnings: [...new Set(warnings)],
    sourceIntegrity,
    ocrReview,
    teachingFlow,
  };
}
