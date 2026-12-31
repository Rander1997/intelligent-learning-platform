import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const factory = await loadTypeScriptModule(new URL("../src/lib/lesson-factory.ts", import.meta.url));
const validation = await loadTypeScriptModule(new URL("../src/lib/lesson-validation.ts", import.meta.url));
const lifecycle = await loadTypeScriptModule(new URL("../src/lib/lesson-lifecycle.ts", import.meta.url));

function makeLesson(confidence = 0.96) {
  const source = {
    schemaVersion: "textbook-extraction/1.0",
    reviewStatus: "reviewed",
    source: { title: "Science Student Book", subject: "Science", grade: "Grade 7", bookRole: "student", edition: "2026", country: "IQ", curriculum: "Iraqi curriculum" },
    extraction: { pages: [{ pageNumber: 12, text: "Photosynthesis is the process by which green plants make food.", extractionMethod: "ocr", ...(confidence === null ? {} : { ocrConfidence: confidence }) }] },
  };
  const draft = factory.buildLessonDraft(source);
  return factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science",
    language: "en",
    learningObjectives: ["Explain photosynthesis using the textbook source."],
  });
}

test("shared approval and publishing blockers reject low-confidence OCR", () => {
  const blockers = validation.getLessonApprovalBlockers(makeLesson(0.84));
  assert.ok(blockers.some((issue) => issue.code === "low-source-confidence"));
});

test("shared approval and publishing blockers reject OCR with missing confidence", () => {
  const blockers = validation.getLessonApprovalBlockers(makeLesson(null));
  assert.ok(blockers.some((issue) => issue.code === "unknown-source-confidence"));
});

test("shared blockers allow high-confidence cited content with objectives", () => {
  assert.deepEqual(validation.getLessonApprovalBlockers(makeLesson(0.96)), []);
});

test("shared blockers include incomplete choice exercises", () => {
  const lesson = makeLesson(0.96);
  lesson.blocks.push({
    id: "choice-1",
    type: "exercise",
    prompt: "Choose the correct answer.",
    responseType: "choice",
    choices: ["A"],
    citations: lesson.blocks[0].citations,
  });
  const blockers = validation.getLessonApprovalBlockers(lesson);
  assert.ok(blockers.some((issue) => issue.code === "unanswered-exercise"));
});


test("approval closes the review gate before adaptive teaching and publishing", () => {
  const created = lifecycle.createLessonLifecycle(makeLesson(0.96), {
    actor: "author", at: "2026-12-28T10:00:00.000Z", eventId: "created-lifecycle-1",
  });
  const submitted = lifecycle.submitLessonForReview(created, {
    actor: "author", at: "2026-12-28T10:01:00.000Z", eventId: "submitted-lifecycle-1",
  });
  assert.equal(submitted.lesson.review.required, true);
  const approved = lifecycle.approveLesson(submitted, {
    actor: "teacher", at: "2026-12-28T10:02:00.000Z", eventId: "approved-lifecycle-1",
  });
  assert.equal(approved.lesson.status, "approved");
  assert.equal(approved.lesson.review.required, false);
  assert.equal(approved.lesson.review.reviewedBy, "teacher");
  assert.deepEqual(validation.getLessonApprovalBlockers(approved.lesson), []);
  const published = lifecycle.publishLesson(approved, {
    actor: "publisher", at: "2026-12-28T10:03:00.000Z", eventId: "published-lifecycle-1",
  });
  assert.equal(published.lesson.status, "published");
});

test("returning and revising a lesson invalidates old approval and requires a fresh review", () => {
  const created = lifecycle.createLessonLifecycle(makeLesson(0.96), {
    actor: "author", at: "2026-12-28T10:00:00.000Z", eventId: "created-lifecycle-2",
  });
  const submitted = lifecycle.submitLessonForReview(created, {
    actor: "author", at: "2026-12-28T10:01:00.000Z", eventId: "submitted-lifecycle-2",
  });
  const approved = lifecycle.approveLesson(submitted, {
    actor: "teacher", at: "2026-12-28T10:02:00.000Z", eventId: "approved-lifecycle-2",
  });
  const returned = lifecycle.returnLessonToDraft(approved, {
    actor: "teacher", at: "2026-12-28T10:03:00.000Z", eventId: "returned-lifecycle-2",
  });
  assert.equal(returned.lesson.status, "draft");
  assert.equal(returned.lesson.review.required, true);
  assert.equal(returned.lesson.review.reviewedBy, undefined);
  assert.equal(returned.lesson.review.reviewedAt, undefined);
  const revised = lifecycle.reviseLesson(returned, returned.lesson, {
    actor: "author", at: "2026-12-28T10:04:00.000Z", eventId: "revised-lifecycle-2",
  });
  assert.equal(revised.lesson.review.required, true);
  assert.equal(revised.lesson.review.reviewedBy, undefined);
});


test("universal lesson schema rejects incomplete OCR review provenance", () => {
  const lesson = makeLesson(0.96);
  lesson.blocks[0].citations[0].ocrReview = {
    sessionId: "ocr-session-1",
    revision: 0,
    sourcePageRef: "page-image-1",
    regionIds: [],
  };
  assert.equal(validation.validateUniversalLesson(lesson), false);
});


test("normalizes new lifecycle drafts and rejects approval state with stale review flags", () => {
  const created = lifecycle.createLessonLifecycle(makeLesson(0.96), {
    actor: "author", at: "2026-12-28T11:00:00.000Z", eventId: "created-normalized-1",
  });
  assert.equal(created.lesson.review.required, true);
  assert.equal(created.lesson.review.reviewedBy, undefined);
  assert.equal(lifecycle.validateLessonLifecycle(created), true);

  const submitted = lifecycle.submitLessonForReview(created, {
    actor: "author", at: "2026-12-28T11:01:00.000Z", eventId: "submitted-normalized-1",
  });
  const approved = lifecycle.approveLesson(submitted, {
    actor: "teacher", at: "2026-12-28T11:02:00.000Z", eventId: "approved-normalized-1",
  });
  assert.equal(approved.lesson.review.required, false);
  assert.equal(lifecycle.validateLessonLifecycle(approved), true);

  const legacyApproved = {
    ...approved,
    lesson: { ...approved.lesson, review: { ...approved.lesson.review, required: true } },
  };
  assert.equal(lifecycle.validateLessonLifecycle(legacyApproved), true);
  assert.equal(lifecycle.normalizeLessonLifecycle(legacyApproved)?.lesson.review.required, false);

  const legacyDraft = {
    ...created,
    lesson: { ...created.lesson, review: { ...created.lesson.review, required: false } },
  };
  assert.equal(lifecycle.validateLessonLifecycle(legacyDraft), true);
  assert.equal(lifecycle.normalizeLessonLifecycle(legacyDraft)?.lesson.review.required, true);
});


test("binds lesson approval identity and timestamp to the immutable approval event", () => {
  const created = lifecycle.createLessonLifecycle(makeLesson(0.96), {
    actor: "author", at: "2026-12-28T12:00:00.000Z", eventId: "created-event-bound-1",
  });
  const submitted = lifecycle.submitLessonForReview(created, {
    actor: "author", at: "2026-12-28T12:01:00.000Z", eventId: "submitted-event-bound-1",
  });
  const approved = lifecycle.approveLesson(submitted, {
    actor: "teacher", at: "2026-12-28T12:02:00.000Z", eventId: "approved-event-bound-1",
  });
  assert.equal(lifecycle.validateLessonLifecycle(approved), true);

  assert.equal(lifecycle.validateLessonLifecycle({
    ...approved,
    lesson: {
      ...approved.lesson,
      review: { ...approved.lesson.review, reviewedBy: "other-teacher" },
    },
  }), false);

  assert.equal(lifecycle.validateLessonLifecycle({
    ...approved,
    lesson: {
      ...approved.lesson,
      review: { ...approved.lesson.review, reviewedAt: "2026-12-28T12:03:00.000Z" },
    },
  }), false);
});


test("normalizes valid legacy lifecycle records without deleting their audit events", () => {
  const created = lifecycle.createLessonLifecycle(makeLesson(0.96), {
    actor: "author", at: "2026-12-28T13:00:00.000Z", eventId: "legacy-created-1",
  });
  const legacyDraft = {
    ...created,
    lesson: { ...created.lesson, review: { ...created.lesson.review, required: false } },
  };
  const migratedDraft = lifecycle.normalizeLessonLifecycle(legacyDraft);
  assert.ok(migratedDraft);
  assert.equal(migratedDraft.lesson.review.required, true);
  assert.deepEqual(migratedDraft.events, created.events);

  const submitted = lifecycle.submitLessonForReview(created, {
    actor: "author", at: "2026-12-28T13:01:00.000Z", eventId: "legacy-submitted-1",
  });
  const legacyReview = {
    ...submitted,
    lesson: { ...submitted.lesson, review: { ...submitted.lesson.review, required: false } },
  };
  const migratedReview = lifecycle.normalizeLessonLifecycle(legacyReview);
  assert.ok(migratedReview);
  assert.equal(migratedReview.lesson.review.required, true);

  const approved = lifecycle.approveLesson(submitted, {
    actor: "teacher", at: "2026-12-28T13:02:00.000Z", eventId: "legacy-approved-1",
  });
  const legacyApproved = {
    ...approved,
    lesson: { ...approved.lesson, review: { ...approved.lesson.review, required: true } },
  };
  const migratedApproved = lifecycle.normalizeLessonLifecycle(legacyApproved);
  assert.ok(migratedApproved);
  assert.equal(migratedApproved.lesson.review.required, false);
  assert.equal(migratedApproved.lesson.review.reviewedBy, "teacher");
  assert.deepEqual(migratedApproved.events, approved.events);

  const corrupted = {
    ...legacyApproved,
    lesson: {
      ...legacyApproved.lesson,
      review: { ...legacyApproved.lesson.review, reviewedBy: "unrecorded-reviewer" },
    },
  };
  assert.equal(lifecycle.normalizeLessonLifecycle(corrupted), null);
});
