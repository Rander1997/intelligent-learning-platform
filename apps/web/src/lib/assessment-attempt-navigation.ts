/**
 * Pure learner-attempt navigation and final-review model.
 *
 * This module contains no persistence or authorization logic. Persist answers and
 * review flags through the attempt runtime/outbox; derive this view from the
 * immutable ordered snapshot plus the learner's current local view state.
 */
export type AssessmentNavigationMethod = "free" | "sequential";
export type AssessmentNavigationQuestion = { questionId: string; order: number };
export type AssessmentNavigationAnswer = null | boolean | number | string | AssessmentNavigationAnswer[] |
  { [key: string]: AssessmentNavigationAnswer };

export type AssessmentNavigationEntry = {
  questionId: string;
  order: number;
  current: boolean;
  answered: boolean;
  flagged: boolean;
  visited: boolean;
  canNavigate: boolean;
};

export type AssessmentNavigationSummary = {
  currentQuestionId: string;
  currentIndex: number;
  total: number;
  answered: number;
  unanswered: number;
  flagged: number;
  visited: number;
  unvisited: number;
  canGoPrevious: boolean;
  canGoNext: boolean;
  isLastQuestion: boolean;
  entries: AssessmentNavigationEntry[];
  unansweredQuestionIds: string[];
  flaggedQuestionIds: string[];
};

function isAnswered(value: AssessmentNavigationAnswer | undefined): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.keys(value).length > 0;
  return true;
}

function validateQuestions(questions: AssessmentNavigationQuestion[]): void {
  if (!Array.isArray(questions) || questions.length < 1 || questions.length > 1000) {
    throw new Error("قائمة أسئلة المحاولة غير صالحة.");
  }
  const seen = new Set<string>();
  if (Reflect.ownKeys(questions).length !== questions.length + 1) {
    throw new Error("قائمة الأسئلة تحتوي خصائص غير متوقعة.");
  }
  for (let index = 0; index < questions.length; index += 1) {
    const slot = Object.getOwnPropertyDescriptor(questions, String(index));
    if (!slot?.enumerable || !("value" in slot)) {
      throw new Error("قائمة الأسئلة تحتوي عناصر مفقودة أو غير صالحة.");
    }
    const question = slot.value as AssessmentNavigationQuestion;
    if (!question || typeof question !== "object" ||
        (Object.getPrototypeOf(question) !== Object.prototype && Object.getPrototypeOf(question) !== null)) {
      throw new Error("ترتيب الأسئلة أو معرّفاتها غير صالحة.");
    }
    const id = Object.getOwnPropertyDescriptor(question, "questionId");
    const order = Object.getOwnPropertyDescriptor(question, "order");
    if (!id || !("value" in id) || !order || !("value" in order) ||
        typeof id.value !== "string" || !id.value.trim() ||
        !Number.isSafeInteger(order.value) || order.value !== index + 1 || seen.has(id.value)) {
      throw new Error("ترتيب الأسئلة أو معرّفاتها غير صالحة.");
    }
    seen.add(id.value);
  }
}

/** Derives the question map and the pre-submission review summary without mutating inputs. */
export function deriveAssessmentNavigation(input: {
  questions: AssessmentNavigationQuestion[];
  answers: Record<string, AssessmentNavigationAnswer>;
  flaggedQuestionIds?: Iterable<string>;
  visitedQuestionIds?: Iterable<string>;
  currentQuestionId: string;
  method?: AssessmentNavigationMethod;
}): AssessmentNavigationSummary {
  if (!input || !input.answers || typeof input.answers !== "object" || Array.isArray(input.answers) ||
      (Object.getPrototypeOf(input.answers) !== Object.prototype && Object.getPrototypeOf(input.answers) !== null) ||
      typeof input.currentQuestionId !== "string" ||
      (input.method !== undefined && input.method !== "free" && input.method !== "sequential")) {
    throw new Error("بيانات التنقل بين أسئلة المحاولة غير صالحة.");
  }
  validateQuestions(input.questions);
  const currentIndex = input.questions.findIndex((question) => question.questionId === input.currentQuestionId);
  if (currentIndex < 0) throw new Error("السؤال الحالي غير موجود في نسخة الاختبار المثبتة.");

  const answerKeys = Reflect.ownKeys(input.answers);
  if (answerKeys.some((key) => typeof key !== "string")) throw new Error("مفاتيح الإجابات غير صالحة.");
  for (const key of answerKeys as string[]) {
    const descriptor = Object.getOwnPropertyDescriptor(input.answers, key);
    if (!descriptor?.enumerable || !("value" in descriptor)) throw new Error("خريطة الإجابات تحتوي قيمة غير صالحة.");
  }
  const flagged = new Set(input.flaggedQuestionIds ?? []);
  const visited = new Set(input.visitedQuestionIds ?? []);
  const method = input.method ?? "free";
  const entries = input.questions.map((question, index) => {
    const answered = Object.prototype.hasOwnProperty.call(input.answers, question.questionId) &&
      isAnswered(input.answers[question.questionId]);
    const isFlagged = flagged.has(question.questionId);
    const isVisited = visited.has(question.questionId) || index === currentIndex;
    const canNavigate = method === "free" || index === currentIndex || index === currentIndex + 1;
    return {
      questionId: question.questionId,
      order: question.order,
      current: index === currentIndex,
      answered,
      flagged: isFlagged,
      visited: isVisited,
      canNavigate,
    };
  });
  const unansweredQuestionIds = entries.filter((entry) => !entry.answered).map((entry) => entry.questionId);
  const flaggedQuestionIds = entries.filter((entry) => entry.flagged).map((entry) => entry.questionId);
  const answered = entries.length - unansweredQuestionIds.length;
  const visitedCount = entries.filter((entry) => entry.visited).length;
  return {
    currentQuestionId: input.currentQuestionId,
    currentIndex,
    total: entries.length,
    answered,
    unanswered: entries.length - answered,
    flagged: flaggedQuestionIds.length,
    visited: visitedCount,
    unvisited: entries.length - visitedCount,
    canGoPrevious: method === "free" && currentIndex > 0,
    canGoNext: currentIndex < entries.length - 1,
    isLastQuestion: currentIndex === entries.length - 1,
    entries,
    unansweredQuestionIds,
    flaggedQuestionIds,
  };
}

/** A sequential attempt cannot jump forward or backward; free navigation can jump anywhere. */
export function canNavigateAssessmentQuestion(input: {
  method: AssessmentNavigationMethod;
  currentIndex: number;
  targetIndex: number;
  total: number;
}): boolean {
  if (!input || !Number.isSafeInteger(input.total) || input.total < 1 ||
      !Number.isSafeInteger(input.currentIndex) || !Number.isSafeInteger(input.targetIndex) ||
      input.currentIndex < 0 || input.currentIndex >= input.total ||
      input.targetIndex < 0 || input.targetIndex >= input.total ||
      (input.method !== "free" && input.method !== "sequential")) return false;
  return input.method === "free" || input.targetIndex === input.currentIndex + 1 ||
    input.targetIndex === input.currentIndex;
}

/** Returns the IDs that must be surfaced in a final review gate before submission. */
export function buildAssessmentFinalReview(summary: AssessmentNavigationSummary): {
  readyToSubmit: boolean;
  hasReviewFlags: boolean;
  unansweredQuestionIds: string[];
  flaggedQuestionIds: string[];
  message: string;
} {
  if (!summary || !Array.isArray(summary.entries)) throw new Error("ملخص مراجعة المحاولة غير صالح.");
  const unansweredQuestionIds = [...summary.unansweredQuestionIds];
  const flaggedQuestionIds = [...summary.flaggedQuestionIds];
  return {
    // A review flag is a reminder, not a hard submission lock.
    readyToSubmit: unansweredQuestionIds.length === 0,
    hasReviewFlags: flaggedQuestionIds.length > 0,
    unansweredQuestionIds,
    flaggedQuestionIds,
    message: unansweredQuestionIds.length
      ? `لديك ${unansweredQuestionIds.length} سؤالاً بلا إجابة.`
      : flaggedQuestionIds.length
        ? `حددت ${flaggedQuestionIds.length} سؤالاً للمراجعة قبل التسليم.`
        : "راجعت جميع الأسئلة؛ يمكنك تسليم المحاولة.",
  };
}
