import type { LearningCitation, UniversalLesson } from "./learning-content";
import {
  normalizeQuestionText,
  validateQuestionBankItem,
  type QuestionBankItem,
  type QuestionChoice,
  type QuestionDifficulty,
  type CognitiveDemand,
  type QuestionInteraction,
  type QuestionScoring,
} from "./question-bank";
import type { CurriculumQuestionCandidate } from "./curriculum-question-engine";
import { toAsciiDigits } from "./numeral-policy";
import { validateUniversalLesson as validateLesson } from "./lesson-validation";
import { buildApprovedAssessmentActivityBlueprint, type ApprovedAssessmentActivityBlueprint, type ApprovedAssessmentQuestionLink } from "./assessment-ledger-bridge";

export type CurriculumQuestionBankReview = {
  candidateId: string;
  /** Explicit teacher-selected exercise block that this candidate assesses. */
  activityExerciseId?: string;
  skillIds: string[];
  learningObjectiveIds: string[];
  difficulty: QuestionDifficulty;
  cognitiveDemand: CognitiveDemand;
  interaction: QuestionInteraction;
  scoring: QuestionScoring;
  choices?: QuestionChoice[];
  estimatedTimeSeconds?: number;
};

export type CurriculumQuestionBankProjectionIssue = {
  candidateId: string;
  code: "candidate-not-reviewable" | "missing-review-map" | "invalid-skill-map" |
    "invalid-objective-map" | "activity-exercise-link-invalid" | "invalid-curriculum-scope" | "edition-mismatch" |
    "source-block-mismatch" | "source-citation-mismatch" | "answer-key-mismatch" |
    "choice-map-mismatch" | "scoring-kind-mismatch" | "invalid-question-bank-item";
  detail: string;
};

export type CurriculumQuestionBankProjectionResult = {
  schemaVersion: "rander-curriculum-question-bank-projection/1.0";
  lessonId: string;
  projected: Array<{ candidateId: string; item: QuestionBankItem; requiresManualScoring: boolean; activityExerciseId?: string }>;
  blocked: CurriculumQuestionBankProjectionIssue[];
  approvedForDelivery: false;
};

export type CurriculumQuestionBankProjectionOptions = {
  reviews: CurriculumQuestionBankReview[];
  allowedSkillIds: string[];
  allowedLearningObjectiveIds: string[];
};

const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const validList = (value: unknown): value is string[] => Array.isArray(value) &&
  value.length > 0 && value.length <= 5000 && value.every(isText) && new Set(value).size === value.length;
const validIdentifierList = (value: unknown): value is string[] =>
  validList(value) && value.every(id => /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(id));
function validCitation(value: unknown): value is LearningCitation {
  return isRecord(value) && isText(value.sourceId) && isText(value.sourceTitle) &&
    (value.pageNumber === undefined || (Number.isSafeInteger(value.pageNumber) && Number(value.pageNumber) > 0)) &&
    (value.section === undefined || typeof value.section === "string") &&
    (value.edition === undefined || typeof value.edition === "string");
}
function numericAnswer(value: string): number | null {
  const normalized = toAsciiDigits(value).trim().replace(/\s+/g, "");
  if (!/^[+-]?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/.test(normalized)) return null;
  const result = Number(normalized);
  return Number.isFinite(result) ? result : null;
}
function validCandidateCitation(value: unknown): value is CurriculumQuestionCandidate["citation"] {
  return isRecord(value) && isText(value.sourceId) && isText(value.sourceTitle) &&
    (value.pageNumber === undefined || Number.isSafeInteger(value.pageNumber) && Number(value.pageNumber) > 0) &&
    (value.section === undefined || isText(value.section)) &&
    ((Number.isSafeInteger(value.pageNumber) && Number(value.pageNumber) > 0) || isText(value.section)) &&
    (value.edition === undefined || isText(value.edition)) &&
    (value.bookRole === undefined || ["student", "activity", "workbook", "reference"].includes(String(value.bookRole))) &&
    (value.extractionMethod === undefined || ["native", "ocr", "manual", "empty"].includes(String(value.extractionMethod)));
}
function citationsMatch(candidate: CurriculumQuestionCandidate, block: UniversalLesson["blocks"][number]): boolean {
  const key = (citation: { sourceId: string; pageNumber?: number; section?: string }) =>
    citation.sourceId + ":" + (Number.isInteger(citation.pageNumber)
      ? "page:" + citation.pageNumber : "section:" + (citation.section ?? ""));
  const expected = new Set(block.citations.map(key));
  return candidate.citations.length > 0 && Boolean(candidate.citation) &&
    expected.has(key(candidate.citation)) &&
    candidate.citations.every(citation => expected.has(key(citation)));
}
function sourceRefs(candidate: CurriculumQuestionCandidate): string[] {
  return [...new Set(candidate.citations.map(citation => citation.sourceId + ":" +
    (Number.isInteger(citation.pageNumber) ? "page:" + citation.pageNumber : "section:" + (citation.section ?? ""))))];
}
function makeIssue(candidateId: string, code: CurriculumQuestionBankProjectionIssue["code"], detail: string): CurriculumQuestionBankProjectionIssue {
  return { candidateId, code, detail };
}
function validReview(value: unknown): value is CurriculumQuestionBankReview {
  if (!isRecord(value)) return false;
  const interactions: QuestionInteraction[] = ["choice", "numeric", "short-text", "essay", "drawing", "matching", "ordering"];
  const difficulties: QuestionDifficulty[] = ["introductory", "developing", "proficient", "advanced"];
  const demands: CognitiveDemand[] = ["remember", "understand", "apply", "analyze", "evaluate", "create"];
  return isText(value.candidateId) &&
    (value.activityExerciseId === undefined || isText(value.activityExerciseId)) &&
    (value.activityExerciseId === undefined || /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/.test(value.activityExerciseId)) &&
    validIdentifierList(value.skillIds) &&
    (value.activityExerciseId === undefined || value.skillIds.length === 1) &&
    validIdentifierList(value.learningObjectiveIds) &&
    difficulties.includes(value.difficulty as QuestionDifficulty) &&
    demands.includes(value.cognitiveDemand as CognitiveDemand) &&
    interactions.includes(value.interaction as QuestionInteraction) &&
    isRecord(value.scoring) &&
    (value.choices === undefined || (Array.isArray(value.choices) && value.choices.length <= 30 &&
      value.choices.every(choice => isRecord(choice) && isText(choice.id) && isText(choice.text)))) &&
    (value.estimatedTimeSeconds === undefined || (Number.isInteger(value.estimatedTimeSeconds) &&
      Number(value.estimatedTimeSeconds) >= 5 && Number(value.estimatedTimeSeconds) <= 3600));
}

/**
 * Converts source-grounded candidates into bank drafts only. No record produced
 * here is approved, selected for an assessment, or available to learners.
 */
export function projectReviewedCurriculumQuestionsToBank(
  rawCandidates: unknown,
  rawLesson: unknown,
  rawOptions: unknown,
): CurriculumQuestionBankProjectionResult {
  const lesson = rawLesson as UniversalLesson;
  const empty = (blocked: CurriculumQuestionBankProjectionIssue[] = []): CurriculumQuestionBankProjectionResult => ({
    schemaVersion: "rander-curriculum-question-bank-projection/1.0",
    lessonId: lesson && typeof lesson.id === "string" ? lesson.id : "",
    projected: [],
    blocked,
    approvedForDelivery: false,
  });
  if (!Array.isArray(rawCandidates) || rawCandidates.length > 500 ||
      !validateLesson(lesson) || !isRecord(rawOptions)) {
    return empty([makeIssue("*", "candidate-not-reviewable", "بيانات المرشحين أو الدرس أو خريطة المراجعة غير صالحة.")]);
  }
  const options = rawOptions as CurriculumQuestionBankProjectionOptions;
  if (!Array.isArray(options.reviews) || options.reviews.length > 500 ||
      !validIdentifierList(options.allowedSkillIds) || !validIdentifierList(options.allowedLearningObjectiveIds) ||
      options.reviews.some(review => !validReview(review))) {
    return empty([makeIssue("*", "missing-review-map", "يلزم توفير قوائم مهارات وأهداف صالحة وقرار مراجعة بنيوي لكل مرشح.")]);
  }
  const curricula = lesson.curriculum;
  const citations = lesson.blocks.flatMap(block => block.citations);
  const editions = new Set(citations.map(citation => citation.edition).filter(isText));
  const missingEdition = citations.some(citation => !isText(citation.edition));
  const scopeValid = isText(curricula.subjectId) && isText(curricula.curriculumId) && isText(curricula.gradeId);
  const reviewIds = options.reviews.map(review => review.candidateId);
  if (new Set(reviewIds).size !== reviewIds.length) {
    return empty([makeIssue("*", "missing-review-map", "معرّفات قرارات مراجعة بنك الأسئلة مكررة.")]);
  }
  const reviewById = new Map(options.reviews.map(review => [review.candidateId, review]));
  const projected: CurriculumQuestionBankProjectionResult["projected"] = [];
  const blocked: CurriculumQuestionBankProjectionIssue[] = [];
  const usedIds = new Set<string>();

  for (const rawCandidate of rawCandidates) {
    const candidate = rawCandidate as CurriculumQuestionCandidate;
    const candidateId = candidate && typeof candidate.id === "string" ? candidate.id : "";
    const push = (code: CurriculumQuestionBankProjectionIssue["code"], detail: string) =>
      blocked.push(makeIssue(candidateId || "*", code, detail));
    if (!candidate || !isRecord(candidate) || !isText(candidate.id) ||
        !isText(candidate.prompt) || !isText(candidate.sourceBlockId) ||
        !isText(candidate.kind) || !isText(candidate.evidenceExcerpt) ||
        !isText(candidate.generationRule) ||
        !validCandidateCitation(candidate.citation) || !Array.isArray(candidate.citations) ||
        candidate.citations.length === 0 || !candidate.citations.every(validCandidateCitation) ||
        (candidate.choices !== undefined && (!Array.isArray(candidate.choices) ||
          candidate.choices.length > 30 || candidate.choices.some(choice => !isText(choice)))) ||
        (candidate.answerKey !== undefined &&
          !(isText(candidate.answerKey) || Array.isArray(candidate.answerKey) && candidate.answerKey.every(isText))) ||
        (candidate.explanation !== undefined && typeof candidate.explanation !== "string") ||
        candidate.reviewState !== "review-required" ||
        !Array.isArray(candidate.issues) || candidate.issues.length > 100 ||
        candidate.issues.some(issue => typeof issue !== "string")) {
      push("candidate-not-reviewable", "مرشح السؤال لا يجتاز فحص المصدر والجودة الأولي.");
      continue;
    }
    const review = reviewById.get(candidate.id);
    if (!review) {
      push("missing-review-map", "لا توجد مراجعة بنيوية صريحة لهذا السؤال.");
      continue;
    }
    const block = lesson.blocks.find(item => item.id === candidate.sourceBlockId);
    if (!block) {
      push("source-block-mismatch", "كتلة المصدر التي أُنشئ منها السؤال غير موجودة داخل الدرس.");
      continue;
    }
    if (!citationsMatch(candidate, block)) {
      push("source-citation-mismatch", "إحالات السؤال لا تطابق إحالات كتلة المصدر نفسها.");
      continue;
    }
    if (!scopeValid) {
      push("invalid-curriculum-scope", "يلزم تعريف المادة والمنهج والصف قبل إسقاط السؤال إلى البنك.");
      continue;
    }
    if (missingEdition || editions.size !== 1 ||
        candidate.citations.some(citation => citation.edition !== [...editions][0])) {
      push("edition-mismatch", "يجب أن تنتمي إحالات السؤال وكل الدرس إلى طبعة واحدة محددة.");
      continue;
    }
    if (review.skillIds.some(id => !options.allowedSkillIds.includes(id))) {
      push("invalid-skill-map", "يجب ربط السؤال بمهارات معروفة ومسموح بها في المنهج.");
      continue;
    }
    if (review.learningObjectiveIds.some(id => !options.allowedLearningObjectiveIds.includes(id))) {
      push("invalid-objective-map", "يجب ربط السؤال بأهداف تعليمية معروفة ومسموح بها.");
      continue;
    }
    if (review.activityExerciseId) {
      const exercise = lesson.blocks.find(item => item.id === review.activityExerciseId);
      if (!exercise || exercise.type !== "exercise" ||
          !exercise.citations.some(citation => citation.bookRole === "activity" || citation.bookRole === "workbook") ||
          !["retrieval", "practice", "transfer"].includes(exercise.learningMode ?? "") ||
          !exercise.evidenceBlockIds?.includes(candidate.sourceBlockId) ||
          !Array.isArray(exercise.skillIds) ||
          review.skillIds.some(skillId => !exercise.skillIds!.includes(skillId))) {
        push("activity-exercise-link-invalid",
          "يجب ربط السؤال بتمرين نشاط في هذا الدرس، مرتبط بكتلة المصدر نفسها ويحمل نمط تعلم ومهارات معتمدة متطابقة.");
        continue;
      }
    }
    const id = "curriculum-" + candidate.id.replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 100);
    if (usedIds.has(id)) {
      push("invalid-question-bank-item", "معرّف سؤال بنك مكرر بعد تطبيع حروفه.");
      continue;
    }

    const scoring = review.scoring;
    let choices = review.choices;
    let requiresManualScoring = false;
    if (review.interaction === "choice") {
      const candidateChoices = candidate.choices ?? [];
      if (!Array.isArray(choices) || choices.length !== candidateChoices.length ||
          choices.some((choice, index) => choice.text !== candidateChoices[index])) {
        push("choice-map-mismatch", "بدائل البنك يجب أن تطابق ترتيب ونص بدائل المصدر دون إضافة أو حذف.");
        continue;
      }
      const answers = Array.isArray(candidate.answerKey) ? candidate.answerKey : [candidate.answerKey];
      if (answers.length !== 1 || !isText(answers[0]) || scoring.mode !== "exact-choice") {
        push("scoring-kind-mismatch", "سؤال الاختيار يحتاج مفتاحاً واحداً واضحاً وتصحيح اختيار محدد.");
        continue;
      }
      const correct = choices.filter(choice => normalizeQuestionText(choice.text) === normalizeQuestionText(answers[0] as string));
      if (correct.length !== 1 || scoring.correctChoiceId !== correct[0].id) {
        push("answer-key-mismatch", "اختيار الإجابة الصحيحة يجب أن يطابق مفتاح المصدر بدقة.");
        continue;
      }
    } else if (review.interaction === "short-text") {
      const answers = Array.isArray(candidate.answerKey) ? candidate.answerKey : [candidate.answerKey];
      if (!answers.length || answers.some(answer => !isText(answer)) || scoring.mode !== "accepted-text" ||
          !Array.isArray(scoring.acceptedAnswers) || scoring.acceptedAnswers.length !== answers.length ||
          scoring.acceptedAnswers.some(answer => !answers.some(source => normalizeQuestionText(source as string) === normalizeQuestionText(answer)))) {
        push("answer-key-mismatch", "الإجابات المقبولة يجب أن تطابق مفاتيح المصدر دون إضافة إجابات غير موثقة.");
        continue;
      }
    } else if (review.interaction === "numeric") {
      const rawAnswers = Array.isArray(candidate.answerKey) ? candidate.answerKey : [candidate.answerKey];
      const values = rawAnswers.map(answer => typeof answer === "string" ? numericAnswer(answer) : null);
      if (!values.length || values.some(value => value === null) || scoring.mode !== "numeric" ||
          !Array.isArray(scoring.acceptedValues) || scoring.acceptedValues.length !== values.length ||
          scoring.acceptedValues.some(value => !values.includes(value))) {
        push("answer-key-mismatch", "المفتاح الرقمي يجب أن يكون قيمة رقمية صريحة ومطابقة للمصدر دون تحويل وحدات.");
        continue;
      }
    } else {
      if (scoring.mode !== "manual" || !["essay", "ordering", "matching", "drawing"].includes(review.interaction)) {
        push("scoring-kind-mismatch", "هذا النوع يحتاج تصحيحاً يدوياً صريحاً ولا يُحوّل إلى تصحيح آلي.");
        continue;
      }
      requiresManualScoring = true;
      choices = undefined;
    }

    const item: QuestionBankItem = {
      schemaVersion: "rander-question/1.0",
      id,
      version: 1,
      lifecycle: "needs-review",
      subjectId: curricula.subjectId,
      curriculumId: curricula.curriculumId!,
      textbookEditionId: [...editions][0],
      gradeId: curricula.gradeId!,
      lessonId: lesson.id,
      interaction: review.interaction,
      stem: candidate.prompt,
      ...(choices ? { choices } : {}),
      scoring,
      skillIds: [...review.skillIds],
      learningObjectiveIds: [...review.learningObjectiveIds],
      difficulty: review.difficulty,
      cognitiveDemand: review.cognitiveDemand,
      sourceRefs: sourceRefs(candidate),
      tags: ["curriculum-generated", candidate.kind],
      ...(review.estimatedTimeSeconds !== undefined ? { estimatedTimeSeconds: review.estimatedTimeSeconds } : {}),
    };
    if (!validateQuestionBankItem(item)) {
      push("invalid-question-bank-item", "السؤال الناتج لا يجتاز عقد بنك الأسئلة.");
      continue;
    }
    usedIds.add(id);
    projected.push({
      candidateId: candidate.id,
      item,
      requiresManualScoring,
      ...(review.activityExerciseId ? { activityExerciseId: review.activityExerciseId } : {}),
    });
  }

  return {
    schemaVersion: "rander-curriculum-question-bank-projection/1.0",
    lessonId: lesson.id,
    projected,
    blocked,
    approvedForDelivery: false,
  };
}


export type CurriculumQuestionBankFinalizationResult =
  | {
      ok: true;
      projection: CurriculumQuestionBankProjectionResult;
      approvedQuestions: QuestionBankItem[];
      activityBlueprint?: ApprovedAssessmentActivityBlueprint;
    }
  | {
      ok: false;
      projection?: CurriculumQuestionBankProjectionResult;
      issues: string[];
    };

/**
 * Applies explicit teacher decisions to a validated question-bank projection.
 * Only mapped questions become approved versioned records; rejected candidates
 * remain outside the bank. The blueprint shares the approved lesson's exact
 * reviewer identity and timestamp.
 */
export function finalizeReviewedCurriculumQuestionBank(
  rawCandidates: unknown,
  rawApprovedLesson: unknown,
  rawOptions: unknown,
  rawDecisions: unknown,
): CurriculumQuestionBankFinalizationResult {
  const projection = projectReviewedCurriculumQuestionsToBank(rawCandidates, rawApprovedLesson, rawOptions);
  const fail = (...issues: string[]): CurriculumQuestionBankFinalizationResult =>
    ({ ok: false, projection, issues });
  if (!validateLesson(rawApprovedLesson)) {
    return fail("الدرس المعتمد لا يجتاز التحقق البنيوي.");
  }
  const lesson = rawApprovedLesson as UniversalLesson;
  if ((lesson.status !== "approved" && lesson.status !== "published") ||
      lesson.review.required !== false || !isText(lesson.review.reviewedBy) ||
      !isText(lesson.review.reviewedAt) || !Number.isFinite(Date.parse(lesson.review.reviewedAt))) {
    return fail("يجب أن يكون الدرس معتمداً وأن تكون بوابة المراجعة مغلقة وبيانات المراجع موثقة.");
  }
  if (!isRecord(rawDecisions)) return fail("قرارات المعلم لكل سؤال غير صالحة.");
  const candidates = Array.isArray(rawCandidates) ? rawCandidates : [];
  const candidateIds = candidates.map(candidate => isRecord(candidate) && isText(candidate.id) ? candidate.id : "");
  if (candidateIds.some(id => !id) || new Set(candidateIds).size !== candidateIds.length) {
    return fail("قائمة مرشحي الأسئلة تحتوي معرّفات فارغة أو مكررة.");
  }
  for (const id of candidateIds) {
    if (rawDecisions[id] !== "approved" && rawDecisions[id] !== "rejected") {
      return fail("يجب أن يراجع المعلم كل مرشح سؤال ويعتمده أو يرفضه قبل اعتماد بنك الأسئلة.");
    }
  }
  const knownCandidateIds = new Set(candidateIds);
  if (Object.entries(rawDecisions).some(([id, value]) =>
      (value !== "approved" && value !== "rejected") ||
      (!knownCandidateIds.has(id) && value !== "rejected"))) {
    return fail("توجد قرارات أسئلة قديمة أو مجهولة لا تطابق المرشحين الحاليين.");
  }
  const projectedByCandidate = new Map(projection.projected.map(value => [value.candidateId, value]));
  const accepted = candidateIds.filter(id => rawDecisions[id] === "approved");
  const missingAccepted = accepted.filter(id => !projectedByCandidate.has(id));
  if (missingAccepted.length) {
    return fail("لا يمكن اعتماد مرشحين لا يملكون مسودات بنك صالحة: " + missingAccepted.join(", "));
  }
  const acceptedDrafts = accepted.map(id => projectedByCandidate.get(id)!);
  if (acceptedDrafts.some(value => !value.activityExerciseId || value.item.skillIds.length !== 1)) {
    return fail("كل سؤال معتمد يحتاج تمرين نشاط محدداً ومهارة واحدة مطابقة قبل إدخاله إلى البنك.");
  }
  const approvedQuestions = acceptedDrafts.map(value => ({
    ...value.item,
    lifecycle: "approved" as const,
  }));
  if (!approvedQuestions.length) {
    return { ok: true, projection, approvedQuestions: [] };
  }
  const links: ApprovedAssessmentQuestionLink[] = acceptedDrafts.map((value, index) => ({
    question: approvedQuestions[index],
    sourceBlockId: value.activityExerciseId!,
    skillId: approvedQuestions[index].skillIds[0],
  }));
  const blueprint = buildApprovedAssessmentActivityBlueprint(lesson, links);
  if (!blueprint.ok) return fail(...blueprint.issues);
  return {
    ok: true,
    projection,
    approvedQuestions,
    activityBlueprint: blueprint.blueprint,
  };
}
