import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const service = await loadTypeScriptModule(new URL("../src/lib/source-grounded-adaptive-practice-service.ts", import.meta.url));
const factory = await loadTypeScriptModule(new URL("../src/lib/lesson-factory.ts", import.meta.url));

function makeLesson() {
  const draft = factory.buildLessonDraft({
    schemaVersion: "textbook-extraction/1.0", reviewStatus: "reviewed",
    source: { title: "Science Student Book", subject: "Science", grade: "Grade 7", bookRole: "student", edition: "2026" },
    extraction: { pages: [
      { pageNumber: 12, text: "Cells are the basic unit of life.", extractionMethod: "native" },
      { pageNumber: 13, text: "Living organisms contain cells.", extractionMethod: "native" },
    ] },
  });
  const lesson = factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science", language: "en", learningObjectives: ["Identify cells."],
  });
  lesson.status = "approved";
  lesson.review = { required: true, reviewedBy: "teacher-1", reviewedAt: "2026-12-28T09:00:00.000Z" };
  return lesson;
}
function inputFor(lesson) {
  const [first, second] = lesson.blocks;
  return {
    learnerId: "student-a", lessonId: lesson.id, lessonStatus: "approved",
    now: "2026-12-29T12:00:00.000Z",
    items: [
      { id: "q1", lessonId: lesson.id, skillId: "cells", sourceBlockId: first.id,
        citationKeys: [first.citations[0].sourceId + ":page:" + first.citations[0].pageNumber], approved: true },
      { id: "q2", lessonId: lesson.id, skillId: "organisms", sourceBlockId: second.id,
        citationKeys: [second.citations[0].sourceId], approved: true },
    ],
    attempts: [],
  };
}

test("schedules approved practice items only when their exact block and citations belong to the lesson", () => {
  const lesson = makeLesson();
  const result = service.createSourceGroundedAdaptivePracticeSequence(inputFor(lesson), lesson);
  assert.equal(result.status, "ready");
  assert.equal(result.sequence.selected.length, 2);
});
test("rejects a fabricated citation key even when the item and block are approved", () => {
  const lesson = makeLesson();
  const input = inputFor(lesson);
  input.items[0].citationKeys = ["another-book:page:999"];
  const result = service.createSourceGroundedAdaptivePracticeSequence(input, lesson);
  assert.equal(result.status, "needs-review");
  assert.ok(result.sourceIssues.some(issue => issue.code === "unknown-citation-reference"));
});
test("rejects a source block borrowed from another lesson", () => {
  const lesson = makeLesson();
  const input = inputFor(lesson);
  input.items[0].sourceBlockId = "foreign-lesson-block";
  const result = service.createSourceGroundedAdaptivePracticeSequence(input, lesson);
  assert.equal(result.status, "needs-review");
  assert.ok(result.sourceIssues.some(issue => issue.code === "unknown-source-block"));
});
test("rejects a plan for a different lesson even if the citation text happens to match", () => {
  const lesson = makeLesson();
  const input = inputFor(lesson);
  input.lessonId = "different-lesson";
  const result = service.createSourceGroundedAdaptivePracticeSequence(input, lesson);
  assert.equal(result.status, "needs-review");
  assert.ok(result.sourceIssues.some(issue => issue.code === "lesson-mismatch"));
});
test("does not schedule practice from an unapproved lesson", () => {
  const lesson = makeLesson();
  lesson.status = "draft";
  const result = service.createSourceGroundedAdaptivePracticeSequence(inputFor(lesson), lesson);
  assert.equal(result.status, "needs-review");
  assert.ok(result.sourceIssues.some(issue => issue.code === "lesson-not-approved"));
});
test("ignores unapproved candidates for source verification while the selector excludes them", () => {
  const lesson = makeLesson();
  const input = inputFor(lesson);
  input.items.push({ id: "draft-question", lessonId: lesson.id, skillId: "cells",
    sourceBlockId: "not-yet-created", citationKeys: ["outside"], approved: false });
  const result = service.createSourceGroundedAdaptivePracticeSequence(input, lesson);
  assert.equal(result.status, "ready");
  assert.ok(!result.sequence.selected.some(item => item.itemId === "draft-question"));
});

test("fails closed for malformed practice candidates instead of throwing", () => {
  const lesson = makeLesson();
  const input = inputFor(lesson);
  input.items[0].citationKeys = null;
  const result = service.createSourceGroundedAdaptivePracticeSequence(input, lesson);
  assert.equal(result.status, "needs-review");
  assert.ok(result.sourceIssues.some(issue => issue.code === "invalid-input"));
});
test("fails closed when the practice input itself is malformed", () => {
  const result = service.createSourceGroundedAdaptivePracticeSequence(null, makeLesson());
  assert.equal(result.status, "needs-review");
  assert.ok(result.sourceIssues.some(issue => issue.code === "invalid-input"));
});

test("preserves a valid empty queue so the caller can keep a mastered learner mastered", () => {
  const lesson = makeLesson();
  const input = inputFor(lesson);
  input.items = input.items.map(item => ({ ...item, approved: false }));
  const result = service.createSourceGroundedAdaptivePracticeSequence(input, lesson);
  assert.equal(result.status, "ready");
  assert.equal(result.sequence.selected.length, 0);
  assert.ok(result.sequence.issues.length > 0);
});


test("bounds adaptive practice candidates and citation references", () => {
  const lesson = makeLesson();
  const tooManyItems = inputFor(lesson);
  tooManyItems.items = new Array(1001).fill(tooManyItems.items[0]);
  const oversized = service.createSourceGroundedAdaptivePracticeSequence(tooManyItems, lesson);
  assert.equal(oversized.status, "needs-review");
  assert.ok(oversized.sourceIssues.some(issue => issue.code === "invalid-input"));

  const tooManyCitations = inputFor(lesson);
  tooManyCitations.items[0].citationKeys = new Array(21).fill(tooManyCitations.items[0].citationKeys[0]);
  const citations = service.createSourceGroundedAdaptivePracticeSequence(tooManyCitations, lesson);
  assert.equal(citations.status, "needs-review");
  assert.ok(citations.sourceIssues.some(issue => issue.code === "invalid-input"));
});
