import type { LearningBlock, LearningCitation, UniversalLesson } from "./learning-content";
import { validateUniversalLesson } from "./lesson-validation.js";
import {
  inspectCurriculumQuestionCandidate,
  type CurriculumQuestionCandidate,
  type QuestionQualityIssue,
} from "./curriculum-question-engine.js";

export type LessonReviewIssueCode =
  | "lesson-id-missing"
  | "lesson-title-missing"
  | "curriculum-subject-missing"
  | "textbook-not-linked"
  | "learning-objectives-missing"
  | "lesson-blocks-missing"
  | "block-id-missing"
  | "block-source-missing"
  | "block-page-missing"
  | "question-not-in-lesson"
  | "question-source-mismatch"
  | "question-blocked"
  | "question-review-required"
  | "question-evidence-missing"
  | "duplicate-block-id"
  | "unsupported-status-transition"
  | "reviewer-identity-missing"
  | "review-timestamp-invalid"
  | "approval-evidence-incomplete"
  | "publication-not-approved"
  | "lesson-structure-invalid";

export type LessonReviewIssue = {
  code: LessonReviewIssueCode;
  severity: "blocking" | "warning";
  message: string;
  blockId?: string;
  questionId?: string;
};

export type LessonReviewReport = {
  lessonId: string;
  generatedAt: string;
  /** Structural/source readiness to enter the teacher queue; unresolved question candidates remain reviewable. */
  readyForReview: boolean;
  readyForApproval: boolean;
  readyForPublication: boolean;
  blockCount: number;
  citedBlockCount: number;
  questionCount: number;
  blockedQuestionCount: number;
  issues: LessonReviewIssue[];
};

export type LessonReviewDecision = {
  reviewerId: string;
  reviewedAt: string;
  reviewedQuestionIds: string[];
  notes?: string[];
};

function clean(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function validCitation(citation: LearningCitation): boolean {
  return Boolean(
    clean(citation.sourceId) &&
    clean(citation.sourceTitle) &&
    ((Number.isInteger(citation.pageNumber) && Number(citation.pageNumber) > 0) || clean(citation.section)),
  );
}

function blockCitations(block: LearningBlock): LearningCitation[] {
  return Array.isArray(block.citations) ? block.citations : [];
}

/**
 * Produces a deterministic editorial report. It never rewrites lesson content,
 * generates missing answers, or silently upgrades lesson status.
 */
export function createLessonReviewReport(
  lesson: UniversalLesson,
  questions: CurriculumQuestionCandidate[] = [],
  generatedAt = new Date().toISOString(),
): LessonReviewReport {
  const issues: LessonReviewIssue[] = [];
  const add = (
    code: LessonReviewIssueCode,
    message: string,
    blockId?: string,
    questionId?: string,
    severity: "blocking" | "warning" = "blocking",
  ) => issues.push({ code, severity, message, ...(blockId ? { blockId } : {}), ...(questionId ? { questionId } : {}) });

  const rawLesson: unknown = lesson;
  if (!validateUniversalLesson(rawLesson)) {
    const invalidLesson = rawLesson as { id?: unknown; blocks?: unknown };
    add("lesson-structure-invalid", "بنية الدرس غير صالحة؛ أوقفنا المراجعة قبل قراءة الحقول الداخلية.");
    return {
      lessonId: invalidLesson && typeof invalidLesson.id === "string" ? invalidLesson.id : "",
      generatedAt,
      readyForReview: false,
      readyForApproval: false,
      readyForPublication: false,
      blockCount: Array.isArray(invalidLesson?.blocks) ? invalidLesson.blocks.length : 0,
      citedBlockCount: 0,
      questionCount: Array.isArray(questions) ? questions.length : 0,
      blockedQuestionCount: Array.isArray(questions) ? questions.length : 0,
      issues,
    };
  }
  if (!Array.isArray(questions)) {
    add("question-evidence-missing", "قائمة الأسئلة غير صالحة؛ يجب توفير مصفوفة أسئلة.");
    questions = [];
  }

  if (!clean(lesson.id)) add("lesson-id-missing", "معرّف الدرس غير موجود.");
  if (!clean(lesson.title)) add("lesson-title-missing", "عنوان الدرس غير موجود.");
  if (!clean(lesson.curriculum.subjectId) || !clean(lesson.curriculum.subjectTitle)) {
    add("curriculum-subject-missing", "يجب تحديد المادة الدراسية.");
  }
  if (!Array.isArray(lesson.curriculum.textbookIds) || lesson.curriculum.textbookIds.length === 0) {
    add("textbook-not-linked", "يجب ربط الدرس بكتاب رسمي واحد على الأقل.");
  }
  if (!Array.isArray(lesson.learningObjectives) || lesson.learningObjectives.every((item) => !clean(item))) {
    add("learning-objectives-missing", "يجب تحديد أهداف تعليمية واضحة.");
  }
  if (!Array.isArray(lesson.blocks) || lesson.blocks.length === 0) {
    add("lesson-blocks-missing", "لا يحتوي الدرس على محتوى تعليمي.");
  }

  const ids = new Set<string>();
  const blocksById = new Map<string, LearningBlock>();
  let citedBlockCount = 0;
  for (const block of lesson.blocks ?? []) {
    if (!clean(block.id)) add("block-id-missing", "توجد كتلة تعليمية بلا معرّف.");
    else if (ids.has(block.id)) add("duplicate-block-id", "معرّف الكتلة التعليمية مكرر.", block.id);
    else { ids.add(block.id); blocksById.set(block.id, block); }

    const citations = blockCitations(block);
    if (!citations.length) {
      add("block-source-missing", "الكتلة التعليمية لا تحتوي على مرجع للمصدر.", block.id);
      continue;
    }
    if (citations.every(validCitation)) citedBlockCount += 1;
    else add("block-page-missing", "يجب أن يحتوي كل مرجع للكتلة على مصدر ورقم صفحة أو قسم موثق.", block.id);
  }

  const questionIds = new Set<string>();
  let blockedQuestionCount = 0;
  for (const rawQuestion of questions as unknown[]) {
    if (!rawQuestion || typeof rawQuestion !== "object" || Array.isArray(rawQuestion)) {
      blockedQuestionCount += 1;
      add("question-evidence-missing", "توجد قيمة سؤال ليست كائناً صالحاً.");
      continue;
    }
    const question = rawQuestion as Partial<CurriculumQuestionCandidate>;
    if (!clean(question.id) || !clean(question.sourceBlockId)) {
      blockedQuestionCount += 1;
      add("question-evidence-missing", "السؤال يفتقر إلى معرّف أو كتلة مصدر صالحة.");
      continue;
    }
    const safeQuestion = question as CurriculumQuestionCandidate;
    const sourceBlock = blocksById.get(safeQuestion.sourceBlockId);
    if (!sourceBlock) {
      add("question-not-in-lesson", "السؤال يشير إلى كتلة غير موجودة في هذا الدرس.", undefined, question.id);
    } else {
      const sourceCitations = blockCitations(sourceBlock);
      const questionCitations: unknown[] = Array.isArray(question.citations) && question.citations.length
        ? question.citations : question.citation ? [question.citation] : [];
      const matchesSource = questionCitations.length > 0 && questionCitations.every((rawCitation) =>
        Boolean(rawCitation && typeof rawCitation === "object" && !Array.isArray(rawCitation) &&
          typeof (rawCitation as LearningCitation).sourceId === "string" &&
          sourceCitations.some((sourceCitation) =>
            sourceCitation.sourceId === (rawCitation as LearningCitation).sourceId &&
            ((sourceCitation.pageNumber && sourceCitation.pageNumber === (rawCitation as LearningCitation).pageNumber) ||
             (sourceCitation.section && sourceCitation.section === (rawCitation as LearningCitation).section)),
          )),
      );
      if (!matchesSource) {
        add("question-source-mismatch", "مرجع السؤال لا يطابق مرجع الكتلة التعليمية التي استُخرج منها.", question.sourceBlockId, question.id);
      }
    }
    if (questionIds.has(safeQuestion.id)) {
      add("question-evidence-missing", "معرّف السؤال مكرر.", undefined, question.id);
    }
    questionIds.add(safeQuestion.id);
    const qualityIssues: QuestionQualityIssue[] = inspectCurriculumQuestionCandidate(safeQuestion);
    if (safeQuestion.reviewState === "blocked" || qualityIssues.length > 0) {
      blockedQuestionCount += 1;
      add("question-blocked", `السؤال غير صالح للمراجعة النهائية: ${qualityIssues.join(", ") || (Array.isArray(safeQuestion.issues) ? safeQuestion.issues.join(", ") : "بيانات الجودة غير مكتملة")}.`, question.sourceBlockId, question.id);
    } else {
      add("question-review-required", "السؤال يحتاج إلى اعتماد بشري قبل النشر.", question.sourceBlockId, question.id, "warning");
    }
  }

  const questionReviewIssues = new Set<LessonReviewIssueCode>([
    "question-not-in-lesson",
    "question-source-mismatch",
    "question-blocked",
    "question-review-required",
    "question-evidence-missing",
  ]);
  const readyForReview = issues.every((issue) =>
    issue.severity !== "blocking" || questionReviewIssues.has(issue.code),
  );
  const readyForApproval = issues.every((issue) => issue.severity !== "blocking");
  return {
    lessonId: lesson.id,
    generatedAt,
    readyForReview,
    readyForApproval,
    readyForPublication: lesson.status === "approved" && readyForApproval,
    blockCount: lesson.blocks?.length ?? 0,
    citedBlockCount,
    questionCount: questions.length,
    blockedQuestionCount,
    issues,
  };
}

/**
 * Moves a complete draft into the editorial queue. This is a pure domain
 * transition: the caller remains responsible for authorization and persistence.
 */
export function submitLessonForReview(
  lesson: UniversalLesson,
  questions: CurriculumQuestionCandidate[] = [],
): UniversalLesson {
  if (!validateUniversalLesson(lesson)) throw new Error("بنية الدرس غير صالحة للإرسال للمراجعة.");
  if (lesson.status !== "draft") {
    throw new Error("لا يمكن إرسال الدرس للمراجعة إلا من حالة المسودة.");
  }
  const report = createLessonReviewReport(lesson, questions);
  if (!report.readyForReview) {
    const blockingCodes = report.issues
      .filter((issue) => issue.severity === "blocking")
      .map((issue) => issue.code);
    throw new Error(`يجب إصلاح أخطاء المصدر والبنية قبل الإرسال للمراجعة: ${[...new Set(blockingCodes)].join(", ")}`);
  }
  return {
    ...lesson,
    status: "needs-review",
    review: {
      ...lesson.review,
      required: true,
      reviewedBy: undefined,
      reviewedAt: undefined,
    },
  };
}

/**
 * The only supported approval transition. Caller must persist the returned
 * lesson and append the decision to an immutable audit log in the repository.
 */
export function approveLessonForPublication(
  lesson: UniversalLesson,
  questions: CurriculumQuestionCandidate[],
  decision: LessonReviewDecision,
): UniversalLesson {
  if (!validateUniversalLesson(lesson)) throw new Error("بنية الدرس غير صالحة للاعتماد.");
  if (!Array.isArray(questions)) throw new Error("قائمة الأسئلة غير صالحة للاعتماد.");
  if (!decision || typeof decision !== "object" || Array.isArray(decision)) {
    throw new Error("بيانات قرار المعلم غير صالحة.");
  }
  if (decision.notes !== undefined && (!Array.isArray(decision.notes) ||
      !decision.notes.every((note) => typeof note === "string" && note.trim()))) {
    throw new Error("ملاحظات المعلم يجب أن تكون قائمة نصوص غير فارغة.");
  }
  if (lesson.status !== "needs-review") {
    throw new Error("لا يمكن اعتماد الدرس إلا بعد إرساله إلى المراجعة.");
  }
  if (!clean(decision.reviewerId)) throw new Error("هوية المعلم المراجع مطلوبة.");
  if (!Array.isArray(decision.reviewedQuestionIds)) {
    throw new Error("يجب على المعلم مراجعة كل سؤال واعتماده صراحةً قبل اعتماد الدرس.");
  }
  const submittedIds = decision.reviewedQuestionIds;
  const reviewedQuestionIds = new Set(submittedIds);
  const expectedQuestionIds = new Set(questions.map((question) => question.id));
  const hasDuplicateIds = reviewedQuestionIds.size !== submittedIds.length;
  const hasUnknownIds = [...reviewedQuestionIds].some((id) => !expectedQuestionIds.has(id));
  const hasUnreviewedQuestions = [...expectedQuestionIds].some((id) => !reviewedQuestionIds.has(id));
  if (hasDuplicateIds || hasUnknownIds || hasUnreviewedQuestions) {
    throw new Error("يجب على المعلم مراجعة كل سؤال واعتماده صراحةً قبل اعتماد الدرس.");
  }
  const reviewedAt = typeof decision.reviewedAt === "string" ? Date.parse(decision.reviewedAt) : Number.NaN;
  if (!Number.isFinite(reviewedAt)) throw new Error("وقت المراجعة غير صالح.");
  const report = createLessonReviewReport(lesson, questions, decision.reviewedAt);
  if (!report.readyForApproval) {
    throw new Error("لا يمكن اعتماد الدرس قبل معالجة جميع ملاحظات الجودة.");
  }
  return {
    ...lesson,
    status: "approved",
    review: {
      required: false,
      reviewedBy: decision.reviewerId,
      reviewedAt: new Date(reviewedAt).toISOString(),
      notes: [...(lesson.review.notes ?? []), ...(decision.notes ?? [])],
    },
  };
}

/** Publication is a separate explicit transition after human approval. */
export function publishApprovedLesson(lesson: UniversalLesson): UniversalLesson {
  if (!validateUniversalLesson(lesson)) throw new Error("بنية الدرس غير صالحة للنشر.");
  if (lesson.status !== "approved" || lesson.review.required || !clean(lesson.review.reviewedBy) ||
      !Number.isFinite(Date.parse(lesson.review.reviewedAt ?? ""))) {
    throw new Error("لا يمكن نشر الدرس قبل اعتماد المعلم وتوثيق المراجعة.");
  }
  return { ...lesson, status: "published" };
}
