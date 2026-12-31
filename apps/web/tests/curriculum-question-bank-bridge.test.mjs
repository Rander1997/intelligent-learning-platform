import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const bridge = await loadTypeScriptModule(new URL("../src/lib/curriculum-question-bank-bridge.ts", import.meta.url));

const lesson = {
  schemaVersion: "universal-lesson/1.0",
  id: "lesson-frequency",
  status: "approved",
  curriculum: {
    subjectId: "english",
    subjectTitle: "English",
    curriculumId: "iraq-national",
    gradeId: "grade-7",
    language: "en",
    textbookIds: ["student-book", "activity-book"],
  },
  title: "Adverbs of frequency",
  learningObjectives: ["Identify the meaning of frequency adverbs."],
  capabilities: ["explanation", "practice"],
  review: { required: false, reviewedBy: "teacher-1", reviewedAt: "2026-12-29T10:00:00.000Z" },
  blocks: [
    {
      id: "explain-usually",
      type: "explanation",
      title: "Usually",
      body: "Usually means something happens most of the time.",
      citations: [{
        sourceId: "student-book",
        sourceTitle: "English Student Book",
        pageNumber: 12,
        edition: "2026",
        bookRole: "student",
      }],
    },
    {
      id: "activity-usually",
      type: "exercise",
      prompt: "What does usually mean?",
      responseType: "text",
      skillIds: ["skill-frequency-adverbs"],
      learningMode: "retrieval",
      evidenceBlockIds: ["explain-usually"],
      citations: [{
        sourceId: "activity-book",
        sourceTitle: "English Activity Book",
        pageNumber: 4,
        edition: "2026",
        bookRole: "activity",
      }],
    },
  ],
};

const candidate = overrides => ({
  id: "q-usually",
  sourceBlockId: "explain-usually",
  kind: "choice",
  prompt: "What does usually mean?",
  answerKey: "Usually",
  choices: ["Usually", "Never"],
  evidenceExcerpt: "Usually means something happens most of the time.",
  citation: lesson.blocks[0].citations[0],
  citations: [lesson.blocks[0].citations[0]],
  reviewState: "review-required",
  issues: [],
  generationRule: "vocabulary-definition",
  ...overrides,
});

const review = overrides => ({
  candidateId: "q-usually",
  activityExerciseId: "activity-usually",
  skillIds: ["skill-frequency-adverbs"],
  learningObjectiveIds: ["objective-frequency-adverbs"],
  difficulty: "developing",
  cognitiveDemand: "remember",
  interaction: "choice",
  choices: [
    { id: "choice-1", text: "Usually" },
    { id: "choice-2", text: "Never" },
  ],
  scoring: { mode: "exact-choice", correctChoiceId: "choice-1" },
  ...overrides,
});

const options = overrides => ({
  reviews: [review()],
  allowedSkillIds: ["skill-frequency-adverbs"],
  allowedLearningObjectiveIds: ["objective-frequency-adverbs"],
  ...overrides,
});

test("projects reviewed candidates to non-deliverable drafts linked to an activity exercise", () => {
  const result = bridge.projectReviewedCurriculumQuestionsToBank(
    [candidate()], lesson, options(),
  );
  assert.equal(result.projected.length, 1);
  assert.equal(result.blocked.length, 0);
  assert.equal(result.projected[0].item.lifecycle, "needs-review");
  assert.equal(result.projected[0].item.sourceRefs[0], "student-book:page:12");
  assert.equal(result.projected[0].activityExerciseId, "activity-usually");
  assert.equal(result.approvedForDelivery, false);
});

test("blocks a candidate mapped to an activity exercise without exact source evidence", () => {
  const invalidLesson = {
    ...lesson,
    blocks: [
      ...lesson.blocks.map(block => block.id === "activity-usually"
        ? { ...block, evidenceBlockIds: ["another-block"] }
        : block),
      {
        id: "another-block",
        type: "explanation",
        title: "Another source block",
        body: "A separate source-grounded explanation.",
        citations: lesson.blocks[0].citations,
      },
    ],
  };
  const result = bridge.projectReviewedCurriculumQuestionsToBank(
    [candidate()], invalidLesson, options(),
  );
  assert.equal(result.projected.length, 0);
  assert.equal(result.blocked[0].code, "activity-exercise-link-invalid");
});

test("blocks a candidate when the selected question skill is not assigned to the exercise", () => {
  const result = bridge.projectReviewedCurriculumQuestionsToBank(
    [candidate()], lesson,
    options({ reviews: [review({ skillIds: ["skill-other"] })], allowedSkillIds: ["skill-other"] }),
  );
  assert.equal(result.projected.length, 0);
  assert.equal(result.blocked[0].code, "activity-exercise-link-invalid");
});

test("blocks unknown curriculum skills and learning objectives", () => {
  const invalidSkill = bridge.projectReviewedCurriculumQuestionsToBank(
    [candidate()], lesson,
    options({ reviews: [review({ skillIds: ["unknown-skill"] })] }),
  );
  assert.equal(invalidSkill.blocked[0].code, "invalid-skill-map");

  const invalidObjective = bridge.projectReviewedCurriculumQuestionsToBank(
    [candidate()], lesson,
    options({ reviews: [review({ learningObjectiveIds: ["unknown-objective"] })] }),
  );
  assert.equal(invalidObjective.blocked[0].code, "invalid-objective-map");
});

test("blocks choices or answer keys that differ from the source-grounded candidate", () => {
  const badChoices = bridge.projectReviewedCurriculumQuestionsToBank(
    [candidate()], lesson,
    options({ reviews: [review({ choices: [
      { id: "choice-1", text: "Usually" },
      { id: "choice-2", text: "Sometimes" },
    ] })] }),
  );
  assert.equal(badChoices.blocked[0].code, "choice-map-mismatch");

  const badAnswer = bridge.projectReviewedCurriculumQuestionsToBank(
    [candidate({ answerKey: "Sometimes" })], lesson, options(),
  );
  assert.equal(badAnswer.blocked[0].code, "answer-key-mismatch");
});

test("projects manual-scored question types without pretending to grade them automatically", () => {
  const manual = candidate({ kind: "ordering", answerKey: undefined, choices: undefined });
  const result = bridge.projectReviewedCurriculumQuestionsToBank(
    [manual], lesson,
    options({ reviews: [review({
      interaction: "ordering",
      choices: undefined,
      scoring: { mode: "manual" },
    })] }),
  );
  assert.equal(result.projected.length, 1);
  assert.equal(result.projected[0].requiresManualScoring, true);
  assert.equal(result.projected[0].item.scoring.mode, "manual");
});

test("normalizes Unicode digits through the shared numeral policy before numeric projection", () => {
  const numericCandidate = candidate({
    id: "q-number",
    kind: "numeric",
    prompt: "What is the value?",
    answerKey: "\u0661\u0662",
    choices: undefined,
    citation: lesson.blocks[0].citations[0],
  });
  const numericReview = review({
    candidateId: "q-number",
    interaction: "numeric",
    choices: undefined,
    scoring: { mode: "numeric", acceptedValues: [12] },
  });
  const result = bridge.projectReviewedCurriculumQuestionsToBank(
    [numericCandidate], lesson, options({ reviews: [numericReview] }),
  );
  assert.equal(result.projected.length, 1);
  assert.deepEqual(result.projected[0].item.scoring.acceptedValues, [12]);
});

test("blocks malformed nested citations instead of throwing", () => {
  const malformed = candidate({ citations: [null] });
  const result = bridge.projectReviewedCurriculumQuestionsToBank(
    [malformed], lesson, options(),
  );
  assert.equal(result.projected.length, 0);
  assert.equal(result.blocked[0].code, "candidate-not-reviewable");
});

test("allows a teacher to keep an otherwise valid question in the bank draft without delivery mapping", () => {
  const result = bridge.projectReviewedCurriculumQuestionsToBank(
    [candidate()], lesson,
    options({ reviews: [review({ activityExerciseId: undefined })] }),
  );
  assert.equal(result.projected.length, 1);
  assert.equal(result.projected[0].activityExerciseId, undefined);
  assert.equal(result.approvedForDelivery, false);
});


test("rejects skill and objective identifiers that are not stable ASCII IDs", () => {
  const invalidSkill = bridge.projectReviewedCurriculumQuestionsToBank(
    [candidate()], lesson,
    options({ reviews: [review({ skillIds: ["\\u0645\\u0647\\u0627\\u0631\\u0629"] })] }),
  );
  assert.equal(invalidSkill.projected.length, 0);
  assert.equal(invalidSkill.blocked[0].code, "missing-review-map");

  const invalidObjective = bridge.projectReviewedCurriculumQuestionsToBank(
    [candidate()], lesson,
    options({ reviews: [review({ learningObjectiveIds: ["\\u0647\\u062f\\u0641"] })] }),
  );
  assert.equal(invalidObjective.projected.length, 0);
  assert.equal(invalidObjective.blocked[0].code, "missing-review-map");
});


test("finalizes teacher-approved candidates into exact-version bank records and an approval-bound activity blueprint", () => {
  const result = bridge.finalizeReviewedCurriculumQuestionBank(
    [candidate()],
    lesson,
    options(),
    { "q-usually": "approved" },
  );
  assert.equal(result.ok, true);
  assert.equal(result.approvedQuestions.length, 1);
  assert.equal(result.approvedQuestions[0].lifecycle, "approved");
  assert.equal(result.approvedQuestions[0].version, 1);
  assert.equal(result.activityBlueprint.lessonId, lesson.id);
  assert.equal(result.activityBlueprint.approvedBy, lesson.review.reviewedBy);
  assert.equal(result.activityBlueprint.approvedAt, lesson.review.reviewedAt);
  assert.deepEqual(result.activityBlueprint.items, [{
    itemId: result.approvedQuestions[0].id,
    sourceBlockId: "activity-usually",
    learningMode: "retrieval",
    skillId: "skill-frequency-adverbs",
    questionVersion: 1,
  }]);
});

test("keeps explicitly rejected candidates out of the approved question bank", () => {
  const result = bridge.finalizeReviewedCurriculumQuestionBank(
    [candidate()],
    lesson,
    options(),
    { "q-usually": "rejected" },
  );
  assert.equal(result.ok, true);
  assert.equal(result.approvedQuestions.length, 0);
  assert.equal(result.activityBlueprint, undefined);
});

test("does not finalize candidates when the teacher decision or exact activity mapping is missing", () => {
  const missingDecision = bridge.finalizeReviewedCurriculumQuestionBank(
    [candidate()], lesson, options(), {},
  );
  assert.equal(missingDecision.ok, false);

  const noExercise = bridge.finalizeReviewedCurriculumQuestionBank(
    [candidate()], lesson,
    options({ reviews: [review({ activityExerciseId: undefined })] }),
    { "q-usually": "approved" },
  );
  assert.equal(noExercise.ok, false);
});

test("rejects stale approved decisions that do not belong to the current candidate batch", () => {
  const result = bridge.finalizeReviewedCurriculumQuestionBank(
    [candidate()], lesson, options(),
    { "q-usually": "approved", "q-old": "approved" },
  );
  assert.equal(result.ok, false);
});

test("requires exactly one explicit assessment skill for each question mapped to an activity exercise", () => {
  const result = bridge.projectReviewedCurriculumQuestionsToBank(
    [candidate()], lesson,
    options({
      reviews: [review({ skillIds: ["skill-frequency-adverbs", "skill-second"] })],
      allowedSkillIds: ["skill-frequency-adverbs", "skill-second"],
    }),
  );
  assert.equal(result.projected.length, 0);
  assert.equal(result.blocked[0].code, "missing-review-map");
});
