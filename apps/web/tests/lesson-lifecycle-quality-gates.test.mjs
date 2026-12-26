import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const factory = await loadTypeScriptModule(new URL("../src/lib/lesson-factory.ts", import.meta.url));
const lifecycle = await loadTypeScriptModule(new URL("../src/lib/lesson-lifecycle.ts", import.meta.url));

function makeLesson(confidence = 0.96) {
  const source = {
    schemaVersion: "textbook-extraction/1.0",
    reviewStatus: "reviewed",
    source: { title: "Science Student Book", subject: "Science", grade: "Grade 7", bookRole: "student", edition: "2026", country: "IQ", curriculum: "Iraqi curriculum" },
    extraction: { pages: [{ pageNumber: 12, text: "Photosynthesis is the process by which green plants make food.", extractionMethod: "ocr", ocrConfidence: confidence }] },
  };
  const draft = factory.buildLessonDraft(source);
  const lesson = factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science",
    language: "en",
    learningObjectives: ["Explain photosynthesis using the textbook source."],
  });
  return { ...lesson, review: { ...lesson.review, required: true } };
}

const event = (eventId) => ({ actor: "teacher-1", at: "2026-12-26T10:00:00.000Z", eventId });

function submittedRecord(lesson) {
  const created = lifecycle.createLessonLifecycle(lesson, event("created"));
  return lifecycle.submitLessonForReview(created, event("submitted"));
}

test("teacher approval rejects low-confidence OCR even when the lesson structure is valid", () => {
  const record = submittedRecord(makeLesson(0.84));
  assert.throws(() => lifecycle.approveLesson(record, event("approved")), /ثقة OCR/);
});

test("teacher approval rejects OCR with missing confidence", () => {
  const lesson = makeLesson(0.96);
  delete lesson.blocks[0].citations[0].ocrConfidence;
  const record = submittedRecord(lesson);
  assert.throws(() => lifecycle.approveLesson(record, event("approved")), /درجة ثقة/);
});

test("a lesson with verified high-confidence source can pass approval and publishing", () => {
  const record = submittedRecord(makeLesson(0.96));
  const approved = lifecycle.approveLesson(record, event("approved"));
  assert.equal(approved.lesson.status, "approved");
  const published = lifecycle.publishLesson(approved, event("published"));
  assert.equal(published.lesson.status, "published");
  assert.equal(published.events.at(-1).action, "published");
});

test("publishing rechecks source quality instead of trusting an earlier approval", () => {
  const record = submittedRecord(makeLesson(0.96));
  const approved = lifecycle.approveLesson(record, event("approved"));
  const changed = {
    ...approved,
    lesson: {
      ...approved.lesson,
      blocks: approved.lesson.blocks.map((block, index) => index === 0
        ? { ...block, citations: block.citations.map((citation) => ({ ...citation, ocrConfidence: 0.4 })) }
        : block),
    },
  };
  assert.throws(() => lifecycle.publishLesson(changed, event("published")), /ثقة OCR/);
});
