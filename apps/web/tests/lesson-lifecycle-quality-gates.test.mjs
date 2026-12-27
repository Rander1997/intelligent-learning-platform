import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const factory = await loadTypeScriptModule(new URL("../src/lib/lesson-factory.ts", import.meta.url));
const validation = await loadTypeScriptModule(new URL("../src/lib/lesson-validation.ts", import.meta.url));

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
