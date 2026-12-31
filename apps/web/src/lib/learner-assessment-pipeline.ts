import type { UniversalLesson } from "./learning-content";
import { validateUniversalLesson } from "./lesson-validation";
import type { AssessmentAttemptRuntime } from "./assessment-attempt-runtime";
import { assessSubmittedAttemptAgainstLesson } from "./source-grounded-assessment-service";
import type { AssessmentGrade } from "./assessment-response-grader";
import { inspectAssessmentFeedback, type AssessmentFeedback } from "./assessment-feedback";
import type { QuestionBankItem } from "./question-bank";
import { validateQuestionBankItem } from "./question-bank";
import {
  buildApprovedAssessmentActivityBlueprint,
  appendFinalizedAssessmentToLedger,
  type ApprovedAssessmentQuestionLink,
  type ApprovedAssessmentActivityBlueprint,
} from "./assessment-ledger-bridge";
import {
  createLearningProgressLedger,
  projectLearningProgressToAdaptiveAttempts,
  type LearningProgressLedger,
} from "./learning-progress-ledger";
import { createAdaptiveLearningRuntime, type AdaptiveLearningRuntimePlan } from "./adaptive-learning-runtime";
import type { ApprovedPracticeItem } from "./adaptive-practice-sequence-engine";

export type LearnerAssessmentQuestionLink = {
  questionId: string;
  sourceBlockId: string;
  /** Must be one explicitly teacher-mapped skill on the approved question. */
  skillId: string;
};

export type LearnerAssessmentPipelineInput = {
  /** Server-authenticated identity; never read this from a browser request body. */
  learnerId: string;
  /** Server/session actor identity used in the progress event audit. */
  actorId: string;
  runtime: AssessmentAttemptRuntime;
  lesson: UniversalLesson;
  /** Approved question-bank records loaded by the trusted application boundary. */
  approvedQuestions: QuestionBankItem[];
  /** Teacher-reviewed mapping from each approved question to its lesson exercise and curriculum skill. */
  questionLinks: LearnerAssessmentQuestionLink[];
  existingLedger?: LearningProgressLedger;
  contentScope: "official-curriculum" | "learner-upload";
  /** Server time captured once for the complete operation. */
  recordedAt: string;
  ocrReviewSessions?: unknown[];
  assistanceByQuestion?: Record<string, "none" | "hint" | "guided">;
  responseTimeMsByQuestion?: Record<string, number>;
  selfConfidenceByQuestion?: Record<string, number>;
  maxPracticeItems?: number;
};

export type LearnerAssessmentPipelineIssue = {
  stage: "identity" | "attempt" | "lesson" | "question" | "activity" | "source" | "ledger" | "adaptive";
  code: string;
  message: string;
  questionId?: string;
};

export type LearnerAssessmentPipelineResult =
  | {
      status: "completed";
      attemptId: string;
      grade: AssessmentGrade;
      feedback: AssessmentFeedback[];
      activityBlueprint: ApprovedAssessmentActivityBlueprint;
      ledger: LearningProgressLedger;
      adaptivePlan: AdaptiveLearningRuntimePlan;
      appendedCount: number;
      duplicateCount: number;
    }
  | {
      status: "needs-review" | "teacher-review";
      attemptId?: string;
      issues: LearnerAssessmentPipelineIssue[];
      grade?: AssessmentGrade;
      feedback?: AssessmentFeedback[];
      activityBlueprint?: ApprovedAssessmentActivityBlueprint;
      ledger?: LearningProgressLedger;
      adaptivePlan?: AdaptiveLearningRuntimePlan;
    };

const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const validDate = (value: unknown): value is string =>
  typeof value === "string" && Number.isFinite(Date.parse(value));

function fail(
  status: "needs-review" | "teacher-review",
  stage: LearnerAssessmentPipelineIssue["stage"],
  code: string,
  message: string,
  attemptId?: string,
  questionId?: string,
): LearnerAssessmentPipelineResult {
  return {
    status,
    ...(attemptId ? { attemptId } : {}),
    issues: [{ stage, code, message, ...(questionId ? { questionId } : {}) }],
  };
}

function samePinnedQuestion(pinned: unknown, approved: QuestionBankItem): boolean {
  if (!validateQuestionBankItem(pinned)) return false;
  const value = pinned as QuestionBankItem;
  return value.id === approved.id && value.version === approved.version &&
    value.lifecycle === "approved" && value.lessonId === approved.lessonId &&
    value.subjectId === approved.subjectId && value.curriculumId === approved.curriculumId &&
    value.textbookEditionId === approved.textbookEditionId && value.gradeId === approved.gradeId &&
    value.interaction === approved.interaction && value.stem === approved.stem &&
    JSON.stringify(value.choices ?? []) === JSON.stringify(approved.choices ?? []) &&
    JSON.stringify(value.scoring) === JSON.stringify(approved.scoring) &&
    JSON.stringify(value.skillIds) === JSON.stringify(approved.skillIds) &&
    JSON.stringify(value.learningObjectiveIds) === JSON.stringify(approved.learningObjectiveIds) &&
    JSON.stringify(value.sourceRefs) === JSON.stringify(approved.sourceRefs) &&
    JSON.stringify(value.tags) === JSON.stringify(approved.tags) &&
    value.estimatedTimeSeconds === approved.estimatedTimeSeconds;
}

function answerEvidence(value: unknown): string | null {
  try {
    const serialized = typeof value === "string" ? value : JSON.stringify(value);
    return typeof serialized === "string" && serialized.trim().length > 0 && serialized.length <= 10000
      ? serialized : null;
  } catch {
    return null;
  }
}

function citationKey(citation: UniversalLesson["blocks"][number]["citations"][number]): string {
  const page = Number.isInteger(citation.pageNumber) ? "p" + citation.pageNumber : (citation.section ?? "").trim();
  return citation.sourceId.trim() + ":" + page;
}

function validateInput(input: LearnerAssessmentPipelineInput): LearnerAssessmentPipelineIssue[] {
  const issues: LearnerAssessmentPipelineIssue[] = [];
  if (!isText(input.learnerId) || !isText(input.actorId)) {
    issues.push({ stage: "identity", code: "missing-authenticated-identity", message: "يجب أن يمرر حدّ الخادم هوية الطالب والفاعل الموثوقين." });
  }
  if (!validDate(input.recordedAt) || !["official-curriculum", "learner-upload"].includes(input.contentScope)) {
    issues.push({ stage: "attempt", code: "invalid-server-clock-or-scope", message: "ساعة الخادم أو نطاق المحتوى غير صالح." });
  }
  const pinnedItems = Array.isArray(input.runtime?.snapshot?.items) ? input.runtime.snapshot.items : [];
  const pinnedIds = pinnedItems.map(item => isRecord(item) ? item.questionId : null);
  const approvedIds = Array.isArray(input.approvedQuestions) ? input.approvedQuestions.map(question => question?.id) : [];
  if (!Array.isArray(input.approvedQuestions) || !input.approvedQuestions.length ||
      input.approvedQuestions.length > 500 || !Array.isArray(input.questionLinks) ||
      input.questionLinks.length !== input.approvedQuestions.length ||
      input.questionLinks.length > 500 || pinnedItems.length !== input.approvedQuestions.length ||
      new Set(pinnedIds).size !== pinnedIds.length || new Set(approvedIds).size !== approvedIds.length ||
      pinnedIds.some(id => !isText(id) || !approvedIds.includes(id)) ||
      approvedIds.some(id => !isText(id) || !pinnedIds.includes(id)) ||
      !Array.isArray(input.ocrReviewSessions ?? []) ||
      (input.ocrReviewSessions?.length ?? 0) > 100) {
    issues.push({ stage: "question", code: "invalid-approved-question-batch", message: "يجب أن تطابق دفعة الأسئلة المعتمدة وروابطها الأسئلة المثبتة داخل المحاولة تماماً، مع سجلات OCR صالحة." });
  }
  if (input.assistanceByQuestion !== undefined && (!isRecord(input.assistanceByQuestion) ||
      Object.values(input.assistanceByQuestion).some(value => !["none", "hint", "guided"].includes(String(value))))) {
    issues.push({ stage: "attempt", code: "invalid-assistance-telemetry", message: "بيانات المساعدة لكل سؤال غير صالحة." });
  }
  if (input.responseTimeMsByQuestion !== undefined && (!isRecord(input.responseTimeMsByQuestion) ||
      Object.values(input.responseTimeMsByQuestion).some(value => typeof value !== "number" || !Number.isFinite(value) || value < 0))) {
    issues.push({ stage: "attempt", code: "invalid-response-time", message: "زمن الإجابة لكل سؤال غير صالح." });
  }
  if (input.selfConfidenceByQuestion !== undefined && (!isRecord(input.selfConfidenceByQuestion) ||
      Object.values(input.selfConfidenceByQuestion).some(value => typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1))) {
    issues.push({ stage: "attempt", code: "invalid-self-confidence", message: "ثقة الطالب لكل سؤال يجب أن تكون بين 0 و1." });
  }
  if (input.maxPracticeItems !== undefined &&
      (!Number.isInteger(input.maxPracticeItems) || input.maxPracticeItems < 1 || input.maxPracticeItems > 12)) {
    issues.push({ stage: "adaptive", code: "invalid-practice-limit", message: "حد عناصر التدريب التكيفي يجب أن يكون بين 1 و12." });
  }
  if (input.existingLedger && (
      input.existingLedger.schemaVersion !== "learning-progress-ledger/1.0" ||
      input.existingLedger.learnerId !== input.learnerId ||
      input.existingLedger.lessonId !== input.lesson?.id ||
      input.existingLedger.contentScope !== input.contentScope ||
      !Array.isArray(input.existingLedger.events))) {
    issues.push({ stage: "ledger", code: "ledger-scope-mismatch", message: "سجل التقدم لا يطابق الطالب أو الدرس أو نطاق المحتوى المحدد." });
  }
  return issues;
}

/**
 * One pure domain transaction for the student attempt path:
 * pinned snapshot -> deterministic source-grounded grade -> exact exercise
 * mapping -> append-only progress ledger -> adaptive lesson/practice plan.
 *
 * The caller must load approved question records and lesson content on a trusted
 * server and persist the returned ledger atomically. This function does not
 * authenticate a browser or commit data to a database.
 */
export function completeLearnerAssessmentPipeline(
  input: LearnerAssessmentPipelineInput,
): LearnerAssessmentPipelineResult {
  if (!input || typeof input !== "object") {
    return fail("needs-review", "attempt", "invalid-input", "بيانات المحاولة غير صالحة.");
  }
  const inputIssues = validateInput(input);
  if (inputIssues.length) return { status: "needs-review", issues: inputIssues };
  if (!input.runtime || !validDate(input.runtime.submittedAt) ||
      Date.parse(input.runtime.submittedAt) > Date.parse(input.recordedAt)) {
    return fail("needs-review", "attempt", "attempt-not-finalized-or-future", "يجب تثبيت تسليم المحاولة قبل تسجيلها، ولا يجوز أن يسبق وقتها ساعة الخادم.", input.runtime?.attemptId);
  }
  if (!validateUniversalLesson(input.lesson) ||
      (input.lesson.status !== "approved" && input.lesson.status !== "published") ||
      input.lesson.review.required !== false ||
      !isText(input.lesson.review.reviewedBy) ||
      !validDate(input.lesson.review.reviewedAt)) {
    return fail("needs-review", "lesson", "lesson-not-approved", "لا يمكن تسجيل تقدم الطالب من درس غير معتمد.", input.runtime.attemptId);
  }

  const approvedById = new Map<string, QuestionBankItem>();
  for (const question of input.approvedQuestions) {
    if (!validateQuestionBankItem(question) || question.lifecycle !== "approved" ||
        question.lessonId !== input.lesson.id ||
        question.subjectId !== input.lesson.curriculum.subjectId ||
        question.curriculumId !== input.lesson.curriculum.curriculumId ||
        question.gradeId !== input.lesson.curriculum.gradeId ||
        approvedById.has(question.id)) {
      return fail("teacher-review", "question", "question-bank-record-not-approved-or-in-scope",
        "توجد نسخة سؤال غير معتمدة أو لا تنتمي إلى المادة والمنهج والصف والدرس الحالي.", input.runtime.attemptId,
        isText((question as unknown as { id?: unknown })?.id) ? (question as QuestionBankItem).id : undefined);
    }
    approvedById.set(question.id, question);
  }

  const questionByLink = new Map(input.questionLinks.map(link => [link.questionId, link]));
  if (questionByLink.size !== input.questionLinks.length ||
      [...approvedById.keys()].some(id => !questionByLink.has(id)) ||
      input.questionLinks.some(link => !approvedById.has(link.questionId) ||
        !isText(link.sourceBlockId) || !isText(link.skillId) ||
        !approvedById.get(link.questionId)!.skillIds.includes(link.skillId))) {
    return fail("teacher-review", "activity", "question-exercise-skill-map-invalid",
      "يجب أن يملك كل سؤال معتمد رابطاً فريداً إلى تمرين في الدرس ومهارة معتمدة ضمن السؤال.", input.runtime.attemptId);
  }

  const activityLinks: ApprovedAssessmentQuestionLink[] = input.approvedQuestions.map(question => {
    const link = questionByLink.get(question.id)!;
    return { question, sourceBlockId: link.sourceBlockId, skillId: link.skillId };
  });
  const builtBlueprint = buildApprovedAssessmentActivityBlueprint(input.lesson, activityLinks);
  if (!builtBlueprint.ok) {
    return {
      status: "teacher-review",
      attemptId: input.runtime.attemptId,
      issues: builtBlueprint.issues.map(message => ({ stage: "activity", code: "activity-blueprint-invalid", message })),
    };
  }
  const activityBlueprint = builtBlueprint.blueprint;

  const assessment = assessSubmittedAttemptAgainstLesson(input.runtime, input.lesson, input.ocrReviewSessions ?? []);
  if (!("status" in assessment) || assessment.status !== "graded") {
    const messages = "sourceIssues" in assessment
      ? assessment.sourceIssues.map(issue => ({ stage: "source" as const, code: issue.code, message: issue.message }))
      : "issues" in assessment
        ? assessment.issues.map(message => ({ stage: "attempt" as const, code: "grading-failed", message }))
        : [{ stage: "attempt" as const, code: "grading-failed", message: "لم تجتز المحاولة فحوص التصحيح." }];
    return { status: "needs-review", attemptId: input.runtime.attemptId, issues: messages };
  }
  const grade = assessment.grade;
  if (grade.status !== "final") {
    return fail("needs-review", "attempt", "provisional-grade", "تتطلب إجابة واحدة على الأقل مراجعة بشرية؛ لم يتم تسجيل أي تقدم.", grade.attemptId);
  }
  if (grade.items.length !== input.runtime.snapshot.items.length) {
    return fail("needs-review", "attempt", "pinned-attempt-count-mismatch", "عدد نتائج التصحيح لا يطابق عدد الأسئلة المثبتة.", grade.attemptId);
  }

  const snapshotById = new Map(input.runtime.snapshot.items.map(item => [item.questionId, item]));
  const ledger = input.existingLedger
    ? { ...input.existingLedger, events: [...input.existingLedger.events] }
    : createLearningProgressLedger({
        learnerId: input.learnerId,
        lessonId: input.lesson.id,
        contentScope: input.contentScope,
        now: input.recordedAt,
      });
  let nextLedger: LearningProgressLedger = ledger;
  const feedbackItems: AssessmentFeedback[] = [];
  let appendedCount = 0;
  let duplicateCount = 0;

  for (const item of grade.items) {
    const pinned = snapshotById.get(item.questionId);
    const approved = approvedById.get(item.questionId);
    const link = input.questionLinks.find(value => value.questionId === item.questionId);
    if (!pinned || !approved || !link || item.questionVersion !== approved.version ||
        !samePinnedQuestion(pinned.question, approved)) {
      return fail("teacher-review", "question", "pinned-question-version-mismatch",
        "نسخة السؤال داخل المحاولة لا تطابق نسخة السؤال المعتمدة المحفوظة في بنك الأسئلة.", grade.attemptId, item.questionId);
    }
    if (item.outcome === "unanswered" || item.outcome === "needs-review") {
      return fail("needs-review", "attempt", "response-not-final",
        "هناك إجابة مفقودة أو يدوية أو غير محسومة؛ لم يتم تسجيل أدلة تعلم من هذه المحاولة.", grade.attemptId, item.questionId);
    }
    const exercise = input.lesson.blocks.find(block => block.id === link.sourceBlockId);
    const evidenceBlockIds = exercise?.type === "exercise" ? exercise.evidenceBlockIds ?? [] : [];
    const answer = answerEvidence(input.runtime.answers[item.questionId]?.value);
    if (!exercise || exercise.type !== "exercise" || !answer || !evidenceBlockIds.length) {
      return fail("needs-review", "source", "exercise-evidence-or-answer-missing",
        "تعذر ربط إجابة الطالب بتمرين محدد وكتل تعليمية موثقة.", grade.attemptId, item.questionId);
    }
    const feedbackAttemptId = grade.attemptId + ":" + item.questionId;
    if (feedbackAttemptId.length > 200) {
      return fail("needs-review", "attempt", "assessment-evidence-id-too-long",
        "معرّف دليل السؤال يتجاوز الحد الآمن؛ لم يتم تحديث سجل التقدم.", grade.attemptId, item.questionId);
    }
    const sourceRefs = [...new Set([...approved.sourceRefs, exercise.id, ...evidenceBlockIds])];
    if (sourceRefs.length > 20) {
      return fail("needs-review", "source", "assessment-evidence-source-limit",
        "عدد إحالات دليل السؤال يتجاوز الحد المسموح؛ لم يتم تحديث سجل التقدم.", grade.attemptId, item.questionId);
    }
    const outcome = item.outcome === "correct" ? "met" as const : "not-met" as const;
    const verdict = item.outcome === "correct" ? "correct" as const : "incorrect" as const;
    const feedback: AssessmentFeedback = {
      schemaVersion: "assessment-feedback/1.0",
      attemptId: feedbackAttemptId,
      verdict,
      assessmentMode: "answer-only",
      confidence: 1,
      summary: verdict === "correct" ? "طابقت الإجابة مفتاح التصحيح المعتمد." : "لم تطابق الإجابة مفتاح التصحيح المعتمد.",
      nextStep: "تحدد الخطوة التالية من سجل التقدم ومصادر الدرس المعتمدة.",
      criteria: [{
        criterionId: item.questionId,
        expectedEvidence: approved.stem,
        observedEvidence: answer,
        outcome,
        sourceRefs,
        evidenceType: "final-answer",
      }],
      reviewRequired: false,
    };
    const feedbackIssues = inspectAssessmentFeedback(feedback);
    if (feedbackIssues.length) {
      return {
        status: "needs-review",
        attemptId: grade.attemptId,
        issues: feedbackIssues.map(issue => ({ stage: "source", code: issue.code, message: issue.message, questionId: item.questionId })),
      };
    }
    feedbackItems.push(feedback);
    const bridge = appendFinalizedAssessmentToLedger(feedback, input.lesson, nextLedger, {
      learnerId: input.learnerId,
      lessonId: input.lesson.id,
      contentScope: input.contentScope,
      actorId: input.actorId,
      itemId: item.questionId,
      activitySourceBlockId: exercise.id,
      activityBlueprint,
      occurredAt: input.runtime.submittedAt,
      recordedAt: input.recordedAt,
      assistance: input.assistanceByQuestion?.[item.questionId] ?? "none",
      learningMode: activityBlueprint.items.find(value => value.itemId === item.questionId)!.learningMode,
      questionVersion: approved.version,
      skillId: link.skillId,
      ...(input.responseTimeMsByQuestion?.[item.questionId] === undefined ? {} : {
        responseTimeMs: input.responseTimeMsByQuestion[item.questionId],
      }),
      ...(input.selfConfidenceByQuestion?.[item.questionId] === undefined ? {} : {
        selfConfidence: input.selfConfidenceByQuestion[item.questionId],
      }),
    });
    if (!bridge.accepted) {
      return {
        status: "needs-review",
        attemptId: grade.attemptId,
        issues: bridge.issues.map(message => ({ stage: "ledger", code: "progress-append-rejected", message, questionId: item.questionId })),
      };
    }
    if (bridge.append.status === "appended") appendedCount++;
    else duplicateCount++;
    nextLedger = bridge.append.ledger;
  }

  const projection = projectLearningProgressToAdaptiveAttempts(nextLedger, {
    learnerId: input.learnerId,
    lessonId: input.lesson.id,
    contentScope: input.contentScope,
    now: input.recordedAt,
  });
  if (projection.issues.length) {
    return {
      status: "needs-review",
      attemptId: grade.attemptId,
      issues: projection.issues.map(message => ({ stage: "ledger", code: "progress-projection-rejected", message })),
      grade, feedback: feedbackItems, activityBlueprint, ledger: nextLedger,
    };
  }

  const adaptiveItems: ApprovedPracticeItem[] = activityBlueprint.items.map(item => {
    const exercise = input.lesson.blocks.find(block => block.id === item.sourceBlockId)!;
    return {
      id: item.itemId,
      lessonId: input.lesson.id,
      skillId: item.skillId ?? approvedById.get(item.itemId)!.skillIds[0],
      sourceBlockId: item.sourceBlockId,
      citationKeys: exercise.citations.map(citationKey),
      approved: true,
    };
  });
  let adaptivePlan: AdaptiveLearningRuntimePlan;
  try {
    adaptivePlan = createAdaptiveLearningRuntime({
      learnerId: input.learnerId,
      now: input.recordedAt,
      lesson: input.lesson,
      contentScope: input.contentScope,
      attempts: projection.attempts,
      assessmentItems: adaptiveItems,
      ...(input.maxPracticeItems !== undefined ? { maxPracticeItems: input.maxPracticeItems } : {}),
    });
  } catch (error) {
    return {
      status: "teacher-review",
      attemptId: grade.attemptId,
      issues: [{
        stage: "adaptive",
        code: "adaptive-runtime-failed",
        message: error instanceof Error ? error.message : "تعذر إعداد خطة التعلم التكيفية.",
      }],
      grade, feedback: feedbackItems, activityBlueprint, ledger: nextLedger,
    };
  }
  if (adaptivePlan.stepKind === "teacher-review" || adaptivePlan.issues.length) {
    return {
      status: "teacher-review",
      attemptId: grade.attemptId,
      issues: adaptivePlan.issues.map(message => ({ stage: "adaptive", code: "adaptive-plan-blocked", message })),
      grade, feedback: feedbackItems, activityBlueprint, ledger: nextLedger, adaptivePlan,
    };
  }
  return {
    status: "completed",
    attemptId: grade.attemptId,
    grade,
    feedback: feedbackItems,
    activityBlueprint,
    ledger: nextLedger,
    adaptivePlan,
    appendedCount,
    duplicateCount,
  };
}
