import type { LearningBlock, LearningCitation, UniversalLesson } from "./learning-content";
import { validateUniversalLesson } from "./lesson-validation";
import {
  validateQuestionBankItem,
  type QuestionBankItem,
} from "./question-bank";
import type { ApprovedAssessmentActivityBlueprint } from "./assessment-ledger-bridge";

export type ApprovedQuestionExerciseIssueCode =
  | "invalid-lesson"
  | "lesson-review-open"
  | "invalid-blueprint"
  | "approval-metadata-mismatch"
  | "edition-mismatch"
  | "invalid-question"
  | "question-not-in-blueprint"
  | "question-version-mismatch"
  | "question-scope-mismatch"
  | "activity-block-mismatch"
  | "activity-evidence-invalid"
  | "question-source-mismatch"
  | "unsupported-numeric-scoring";

export type ApprovedQuestionExerciseIssue = {
  questionId?: string;
  code: ApprovedQuestionExerciseIssueCode;
  detail: string;
};

export type ApprovedQuestionExerciseProjection = {
  schemaVersion: "rander-approved-question-exercises/1.0";
  lessonId: string;
  exercises: Array<Extract<LearningBlock, { type: "exercise" }>>;
  issues: ApprovedQuestionExerciseIssue[];
  ready: boolean;
  localPracticeOnly: true;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

function citationKey(citation: LearningCitation): string {
  return citation.sourceId + ":" + (Number.isInteger(citation.pageNumber)
    ? "page:" + citation.pageNumber
    : "section:" + (citation.section ?? ""));
}

function sourceReferencesFor(
  lesson: UniversalLesson,
  activity: Extract<LearningBlock, { type: "exercise" }>,
): string[] {
  return [
    ...activity.citations.map(citationKey),
    ...(activity.evidenceBlockIds ?? []).flatMap(id => {
      const evidence = lesson.blocks.find(block => block.id === id);
      return evidence ? evidence.citations.map(citationKey) : [];
    }),
    activity.id,
    ...(activity.evidenceBlockIds ?? []),
  ];
}

function validateBlueprint(value: unknown, lesson: UniversalLesson): value is ApprovedAssessmentActivityBlueprint {
  if (!isRecord(value) || value.schemaVersion !== "assessment-activity-blueprint/1.0" ||
      value.status !== "approved" || value.lessonId !== lesson.id ||
      !isText(value.blueprintId) || !isText(value.approvedBy) ||
      value.approvedBy !== lesson.review.reviewedBy ||
      value.approvedAt !== lesson.review.reviewedAt ||
      !Number.isFinite(Date.parse(String(value.approvedAt))) ||
      !Array.isArray(value.items) || value.items.length === 0 || value.items.length > 500) return false;
  const ids = new Set<string>();
  return value.items.every(item => {
    if (!isRecord(item) || !isText(item.itemId) || ids.has(item.itemId) ||
        !isText(item.sourceBlockId) ||
        !["retrieval", "practice", "transfer"].includes(String(item.learningMode)) ||
        !isText(item.skillId) ||
        !Number.isInteger(item.questionVersion) || Number(item.questionVersion) < 1) {
      return false;
    }
    ids.add(item.itemId);
    return true;
  });
}

function projectInteraction(
  question: QuestionBankItem,
): Pick<Extract<LearningBlock, { type: "exercise" }>,
  "responseType" | "choices" | "answerKey" | "acceptedAnswers" | "numericTolerance"> {
  const scoring = question.scoring;
  if (question.interaction === "choice" && scoring.mode === "exact-choice") {
    const choices = question.choices ?? [];
    const answer = choices.find(choice => choice.id === scoring.correctChoiceId);
    if (!answer) throw new Error("مفتاح التصحيح لا يشير إلى بديل موجود في السؤال.");
    return {
      responseType: "choice",
      choices: choices.map(choice => choice.text),
      answerKey: answer.text,
    };
  }
  if (question.interaction === "numeric" && question.scoring.mode === "numeric" &&
      question.scoring.acceptedValues.length === 1 && !question.scoring.unit) {
    return {
      responseType: "numeric",
      answerKey: String(question.scoring.acceptedValues[0]),
      numericTolerance: question.scoring.tolerance ?? 0,
    };
  }
  if (question.interaction === "short-text" && question.scoring.mode === "accepted-text") {
    return {
      responseType: "text",
      acceptedAnswers: [...question.scoring.acceptedAnswers],
      answerKey: question.scoring.acceptedAnswers[0],
    };
  }
  // Multi-value numeric questions, unit-aware answers and manually-scored
  // interactions are never coerced into the deterministic local grader.
  return { responseType: "custom" };
}

/**
 * Projects already-approved bank questions into local practice components.
 * This validates an approved activity blueprint but does not authenticate its
 * caller, unlock an exam, hide client-visible answer keys or persist results.
 */
export function projectApprovedQuestionBankItemsToLearningExercises(
  rawLesson: unknown,
  rawQuestions: unknown,
  rawBlueprint: unknown,
): ApprovedQuestionExerciseProjection {
  const lesson = rawLesson as UniversalLesson;
  const issues: ApprovedQuestionExerciseIssue[] = [];
  const exercises: Array<Extract<LearningBlock, { type: "exercise" }>> = [];
  const fail = (code: ApprovedQuestionExerciseIssueCode, detail: string): ApprovedQuestionExerciseProjection => ({
    schemaVersion: "rander-approved-question-exercises/1.0",
    lessonId: isRecord(lesson) && isText(lesson.id) ? lesson.id : "",
    exercises: [],
    issues: [{ code, detail }],
    ready: false,
    localPracticeOnly: true,