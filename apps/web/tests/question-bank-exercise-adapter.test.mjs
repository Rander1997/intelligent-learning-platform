import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const adapter = await loadTypeScriptModule(new URL("../src/lib/question-bank-exercise-adapter.ts", import.meta.url));
const now = "2026-12-29T10:00:00.000Z";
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
  review: { required: false, reviewedBy: "teacher-1", reviewedAt: now },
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
const question = overrides => ({
  schemaVersion: "rander-question/1.0",
  id: "question-usually",
  version: 2,
  lifecycle: "approved",
  subjectId: "english",
  curriculumId: "iraq-national",
  textbookEditionId: "2026",
  gradeId: "grade-7",
  lessonId: "lesson-frequency",
  interaction: "choice",
  stem: "What does usually mean?",
  choices: [{ id: "a", text: "Most of the time" }, { id: "b", text: "Never" }],
  scoring: { mode: "exact-choice", correctChoiceId: "a" },
  skillIds: ["skill-frequency-adverbs"],
  learningObjectiveIds: ["objective-frequency"],
  difficulty: "developing",
  cognitiveDemand: "understand",
  sourceRefs: ["student-book:page:12"],
  tags: ["curriculum-generated"],
  ...overrides,
});
const blueprint = overrides => ({
  schemaVersion: "assessment-activity-blueprint/1.0",
  blueprintId: "blueprint-frequency",
  lessonId: "lesson-frequency",
  status: "approved",
  approvedBy: "teacher-1",
  approvedAt: now,
  items: [{
    itemId: "question-usually",
    sourceBlockId: "activity-usually",
    learningMode: "retrieval",
    skillId: "skill-frequency-adverbs",
    questionVersion: 2,
  }],
  ...overrides,
});

test("projects an exact approved choice question into a source-linked local practice exercise", () => {
  const result = adapter.projectApprovedQuestionBankItemsToLearningExercises(
    lesson, [question()], blueprint(),
  );
  assert.equal(result.ready, true);
  assert.equal(result.localPracticeOnly, true);
  assert.equal(result.issues.length, 0);
  assert.equal(result.exercises.length, 1);
  assert.equal(result.exercises[0].id, "question-usually");
  assert.equal(result.exercises[0].responseType, "choice");
  assert.equal(result.exercises[0].answerKey, "Most of the time");
  assert.deepEqual(result.exercises[0].choices, ["Most of the time", "Never"]);
  assert.deepEqual(result.exercises[0].evidenceBlockIds, ["explain-usually"]);
  assert.deepEqual(result.exercises[0].skillIds, ["skill-frequency-adverbs"]);
});

test("rejects a question version that differs from the immutable activity blueprint", () => {
  const result = adapter.projectApprovedQuestionBankItemsToLearningExercises(
    lesson, [question({ version: 3 })], blueprint(),
  );
  assert.equal(result.ready, false);
  assert.ok(result.issues.some(issue => issue.code === "question-version-mismatch"));
});

test("rejects a question whose evidence points outside the linked lesson sources", () => {
  const result = adapter.projectApprovedQuestionBankItemsToLearningExercises(
    lesson, [question({ sourceRefs: ["other-book:page:99"] })], blueprint(),
  );
  assert.equal(result.ready, false);
  assert.ok(result.issues.some(issue => issue.code === "question-source-mismatch"));
});

test("keeps manually-scored question types out of the deterministic local grader", () => {
  const manual = question({
    interaction: "essay",
    choices: undefined,
    scoring: { mode: "manual" },
  });
  const result = adapter.projectApprovedQuestionBankItemsToLearningExercises(
    lesson, [manual], blueprint(),
  );
  assert.equal(result.ready, true);
  assert.equal(result.exercises[0].responseType, "custom");
  assert.equal(result.exercises[0].answerKey, undefined);
});

test("rejects unit-aware numeric items until a specialist answer input is available", () => {
  const numeric = question({
    interaction: "numeric",
    choices: undefined,
    scoring: { mode: "numeric", acceptedValues: [12], unit: "cm" },
  });
  const result = adapter.projectApprovedQuestionBankItemsToLearningExercises(
    lesson, [numeric], blueprint(),
  );
  assert.equal(result.ready, false);
  assert.ok(result.issues.some(issue => issue.code === "unsupported-numeric-scoring"));
});

test("refuses to show an approved question when lesson review is still open", () => {
  const result = adapter.projectApprovedQuestionBankItemsToLearningExercises(
    { ...lesson, review: { ...lesson.review, required: true } }, [question()], blueprint(),
  );
  assert.equal(result.ready, false);
  assert.equal(result.issues[0].code, "lesson-review-open");
});


test("rejects a bank projection blueprint that does not pin a skill and question version", () => {
  const incomplete = blueprint({
    items: [{
      itemId: "question-usually",
      sourceBlockId: "activity-usually",
      learningMode: "retrieval",
    }],
  });
  const result = adapter.projectApprovedQuestionBankItemsToLearningExercises(
    lesson, [question()], incomplete,
  );
  assert.equal(result.ready, false);
  assert.equal(result.issues[0].code, "invalid-blueprint");
});
