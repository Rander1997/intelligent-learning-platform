import type { LearningCitation, UniversalLesson } from "./learning-content";
import { validateUniversalLesson } from "./lesson-validation";
import { inspectCurriculumOcrReviewEvidence } from "./curriculum-ocr-review-gate";

export type SolutionStepOutcome = "valid" | "invalid" | "uncertain" | "not-assessed";
export type SolutionPathStatus = "valid" | "invalid" | "uncertain" | "not-assessed";
export type SolutionAssessmentVerdict = "correct" | "partially-correct" | "incorrect" | "needs-review";
export type SolutionStepAssessment = {
  stepId: string; index: number; observedWork: string; outcome: SolutionStepOutcome;
  rationale: string; sourceRefs: string[]; dependsOnStepIds?: string[]; credit: 0 | 0.5 | 1;
};
export type SolutionPathAssessment = {
  pathId: string; methodLabel: string;
  validationBasis: "lesson-explicit" | "teacher-approved-alternative" | "subject-validator";
  status: SolutionPathStatus; steps: SolutionStepAssessment[]; sourceRefs: string[];
};
export type WorkedSolutionAssessment = {
  schemaVersion: "worked-solution-assessment/1.0"; attemptId: string; mode: "answer-only" | "worked-solution";
  finalAnswer: { outcome: "correct" | "incorrect" | "uncertain" | "not-assessed"; observed: string; rationale: string; sourceRefs: string[] };
  paths: SolutionPathAssessment[];
};
export type SolutionAssessmentIssue = {
  code: "invalid-assessment" | "invalid-lesson" | "duplicate-path" | "duplicate-step" |
    "invalid-step-order" | "invalid-dependency" | "missing-step-evidence" | "unknown-source-reference" |
    "missing-path-source" | "credit-out-of-range" | "missing-final-answer-evidence" |
    "path-status-conflict" | "answer-reasoning-conflict" | "low-confidence-source-evidence" | "unreviewed-ocr-source-evidence";
  pathId?: string; stepId?: string; reference?: string; message: string;
};
export type SolutionAssessmentDecision = {
  verdict: SolutionAssessmentVerdict; provisionalCredit: number; provisionalCreditPossible: number;
  acceptedPathIds: string[]; rejectedPathIds: string[]; uncertainPathIds: string[];
  requiresHumanReview: boolean; issues: SolutionAssessmentIssue[];
};

const isRecord = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === "object" && !Array.isArray(v));
const isText = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
function lessonReferenceCitations(lesson: UniversalLesson): Map<string, LearningCitation[]> {
  const refs = new Map<string, LearningCitation[]>();
  const add = (reference: string, citation: LearningCitation) => {
    const existing = refs.get(reference) ?? [];
    if (!existing.includes(citation)) existing.push(citation);
    refs.set(reference, existing);
  };
  for (const block of lesson.blocks) {
    for (const citation of block.citations) {
      add(block.id, citation);
      add(citation.sourceId, citation);
      if (citation.pageNumber !== undefined) add(citation.sourceId + ":page:" + citation.pageNumber, citation);
    }
  }
  return refs;
}

export function validateWorkedSolutionAssessment(value: unknown): value is WorkedSolutionAssessment {
  if (!isRecord(value) || value.schemaVersion !== "worked-solution-assessment/1.0" ||
      !isText(value.attemptId) || !["answer-only", "worked-solution"].includes(String(value.mode)) ||
      !isRecord(value.finalAnswer) ||
      !["correct", "incorrect", "uncertain", "not-assessed"].includes(String(value.finalAnswer.outcome)) ||
      !isText(value.finalAnswer.observed) || !isText(value.finalAnswer.rationale) ||
      !Array.isArray(value.finalAnswer.sourceRefs) || !value.finalAnswer.sourceRefs.every(isText) ||
      !Array.isArray(value.paths) || (value.mode === "worked-solution" && value.paths.length === 0)) return false;
  return value.paths.every((path) =>
    isRecord(path) && isText(path.pathId) && isText(path.methodLabel) &&
    ["lesson-explicit", "teacher-approved-alternative", "subject-validator"].includes(String(path.validationBasis)) &&
    ["valid", "invalid", "uncertain", "not-assessed"].includes(String(path.status)) &&
    Array.isArray(path.sourceRefs) && path.sourceRefs.every(isText) &&
    Array.isArray(path.steps) && path.steps.length > 0 &&
    path.steps.every((step) =>
      isRecord(step) && isText(step.stepId) && Number.isInteger(step.index) && Number(step.index) >= 0 &&
      isText(step.observedWork) && ["valid", "invalid", "uncertain", "not-assessed"].includes(String(step.outcome)) &&
      isText(step.rationale) && Array.isArray(step.sourceRefs) && step.sourceRefs.every(isText) &&
      (step.dependsOnStepIds === undefined || (Array.isArray(step.dependsOnStepIds) && step.dependsOnStepIds.every(isText))) &&
      [0, 0.5, 1].includes(Number(step.credit)),
    ),
  );
}

/** Structural and source-lineage checks; does not prove the mathematical/scientific claim itself. */
export function inspectWorkedSolutionAssessment(value: unknown, lesson: unknown, rawOcrReviewSessions: unknown[] = []): SolutionAssessmentIssue[] {
  if (!validateWorkedSolutionAssessment(value)) return [{ code: "invalid-assessment", message: "بنية تقييم خطوات الحل غير مكتملة أو غير صالحة." }];
  if (!validateUniversalLesson(lesson)) return [{ code: "invalid-lesson", message: "لا يمكن التحقق من خطوات الحل دون درس صالح." }];
  const issues: SolutionAssessmentIssue[] = [];
  const refs = lessonReferenceCitations(lesson);
  const referencedIds = new Set<string>([
    ...value.finalAnswer.sourceRefs,
    ...value.paths.flatMap(path => [
      ...path.sourceRefs,
      ...path.steps.flatMap(step => step.sourceRefs),
    ]),
  ]);
  const referencedBlocks = lesson.blocks.flatMap(block => {
    const citations = block.citations.filter(citation =>
      referencedIds.has(block.id) || referencedIds.has(citation.sourceId) ||
      (citation.pageNumber !== undefined && referencedIds.has(citation.sourceId + ":page:" + citation.pageNumber))
    );
    return citations.length ? [{ ...block, citations }] : [];
  });
  if (referencedBlocks.some(block => block.citations.some(citation => citation.extractionMethod === "ocr"))) {
    const ocrReport = inspectCurriculumOcrReviewEvidence({ ...lesson, blocks: referencedBlocks }, rawOcrReviewSessions);
    for (const issue of ocrReport.issues) issues.push({
      code: "unreviewed-ocr-source-evidence",
      pathId: undefined,
      stepId: undefined,
      reference: issue.sourceId,
      message: issue.detail,
    });
  }
  const ids = value.paths.map(path => path.pathId);
  if (new Set(ids).size !== ids.length) issues.push({ code: "duplicate-path", message: "توجد مسارات حل بمعرّفات مكررة." });
  if (value.finalAnswer.outcome !== "not-assessed" && value.finalAnswer.sourceRefs.length === 0)
    issues.push({ code: "missing-final-answer-evidence", message: "يجب ربط تقييم النتيجة النهائية بمصدر من الدرس." });
  const checkRefs = (items: string[], pathId?: string, stepId?: string) => {
    for (const reference of items) {
      const citations = refs.get(reference);
      if (!citations) {
        issues.push({ code: "unknown-source-reference", pathId, stepId, reference,
          message: "المرجع " + reference + " لا ينتمي إلى الدرس الجاري تقييمه." });
        continue;
      }
      for (const citation of citations) {
        if (citation.extractionMethod === "ocr" &&
            (citation.ocrConfidence === undefined || citation.ocrConfidence < 0.85)) {
          issues.push({ code: "low-confidence-source-evidence", pathId, stepId, reference,
            message: "لا يمكن الاعتماد تلقائياً على دليل OCR تقل ثقته عن 85% أو لا تسجل له درجة ثقة." });
        }
      }
    }
  };
  checkRefs(value.finalAnswer.sourceRefs);
  for (const path of value.paths) {
    if (!path.sourceRefs.length) issues.push({ code: "missing-path-source", pathId: path.pathId, message: "يجب ربط مسار الحل بمرجع من الدرس." });
    checkRefs(path.sourceRefs, path.pathId);
    const stepIds = path.steps.map(step => step.stepId);
    const indexById = new Map(path.steps.map(step => [step.stepId, step.index] as const));
    if (new Set(stepIds).size !== stepIds.length) issues.push({ code: "duplicate-step", pathId: path.pathId, message: "يحتوي مسار الحل على معرّفات خطوات مكررة." });
    const ordered = [...path.steps].sort((a, b) => a.index - b.index);
    if (ordered.some((step, index) => step.index !== index)) issues.push({ code: "invalid-step-order", pathId: path.pathId, message: "يجب أن تكون فهارس الخطوات متتابعة من الصفر دون فجوات أو تكرار." });
    for (const step of path.steps) {
      if (!step.sourceRefs.length) issues.push({ code: "missing-step-evidence", pathId: path.pathId, stepId: step.stepId, message: "لا يمكن تقييم خطوة دون مرجع يربطها بمحتوى الدرس." });
      checkRefs(step.sourceRefs, path.pathId, step.stepId);
      for (const dependency of step.dependsOnStepIds ?? []) {
        const dependencyIndex = indexById.get(dependency);
        if (dependencyIndex === undefined || dependencyIndex >= step.index) issues.push({
          code: "invalid-dependency", pathId: path.pathId, stepId: step.stepId,
          message: "تعتمد الخطوة على معرّف غير موجود أو على خطوة لاحقة.",
        });
      }
      if ((step.outcome === "valid" && step.credit !== 1) ||
          ((step.outcome === "invalid" || step.outcome === "not-assessed") && step.credit !== 0) ||
          (step.outcome === "uncertain" && step.credit === 1))
        issues.push({ code: "credit-out-of-range", pathId: path.pathId, stepId: step.stepId, message: "قيمة الدرجة لا تتوافق مع حالة الخطوة." });
    }
    const actual = path.steps.every(step => step.outcome === "not-assessed") ? "not-assessed" :
      path.steps.some(step => step.outcome === "uncertain" || step.outcome === "not-assessed") ? "uncertain" :
      path.steps.some(step => step.outcome === "invalid") ? "invalid" : "valid";
    if (path.status !== actual) issues.push({ code: "path-status-conflict", pathId: path.pathId, message: "حالة مسار الحل لا تتطابق مع حالات خطواته الفردية." });
  }
  return issues;
}

/** Alternative paths are independent; ambiguity and partial credit remain provisional. */
export function decideWorkedSolutionAssessment(
  value: unknown,
  lesson: unknown,
  rawOcrReviewSessions: unknown[] = [],
): SolutionAssessmentDecision {
  const issues = inspectWorkedSolutionAssessment(value, lesson, rawOcrReviewSessions);
  if (issues.length || !validateWorkedSolutionAssessment(value)) return {
    verdict: "needs-review", provisionalCredit: 0, provisionalCreditPossible: 0,
    acceptedPathIds: [], rejectedPathIds: [], uncertainPathIds: [], requiresHumanReview: true, issues,
  };
  const assessment = value as WorkedSolutionAssessment;
  if (assessment.mode === "answer-only") {
    const outcome = assessment.finalAnswer.outcome;
    const verdict = outcome === "correct" ? "correct" : outcome === "incorrect" ? "incorrect" : "needs-review";
    return { verdict, provisionalCredit: outcome === "correct" ? 1 : 0, provisionalCreditPossible: 1,
      acceptedPathIds: [], rejectedPathIds: [], uncertainPathIds: [], requiresHumanReview: verdict === "needs-review", issues: [] };
  }
  const accepted = assessment.paths.filter(path => path.status === "valid");
  const rejected = assessment.paths.filter(path => path.status === "invalid");
  const uncertain = assessment.paths.filter(path => path.status === "uncertain" || path.status === "not-assessed");
  const scoreCandidates = accepted.length > 0 ? accepted : uncertain.length > 0 ? uncertain : rejected;
  const scoredPath = scoreCandidates.reduce((best, path) => {
    const score = path.steps.reduce((sum, step) => sum + step.credit, 0) / path.steps.length;
    const bestScore = best.steps.reduce((sum, step) => sum + step.credit, 0) / best.steps.length;
    return score > bestScore ? path : best;
  });
  const possible = scoredPath.steps.length;
  const credit = scoredPath.steps.reduce((sum, step) => sum + step.credit, 0);
  const final = assessment.finalAnswer.outcome;
  const ids = {
    acceptedPathIds: accepted.map(path => path.pathId),
    rejectedPathIds: rejected.map(path => path.pathId),
    uncertainPathIds: uncertain.map(path => path.pathId),
  };
  if (accepted.length > 0 && final === "incorrect") return {
    verdict: "needs-review", provisionalCredit: credit, provisionalCreditPossible: possible,
    ...ids, requiresHumanReview: true,
    issues: [{ code: "answer-reasoning-conflict", message: "يوجد مسار استدلال صالح بينما صُنفت النتيجة النهائية خطأ؛ يلزم فحص اتساق التصحيح." }],
  };
  const verdict: SolutionAssessmentVerdict =
    accepted.length > 0 && final === "correct" ? "correct" :
    accepted.length > 0 && (final === "uncertain" || final === "not-assessed") ? "needs-review" :
    accepted.length > 0 ? "partially-correct" :
    uncertain.length > 0 ? "needs-review" :
    rejected.length > 0 && final === "incorrect" && credit > 0 ? "partially-correct" :
    rejected.length > 0 && final === "incorrect" ? "incorrect" : "needs-review";
  return { verdict, provisionalCredit: credit, provisionalCreditPossible: possible, ...ids,
    requiresHumanReview: verdict === "needs-review" || verdict === "partially-correct" || uncertain.length > 0, issues: [] };
}
