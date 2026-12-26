import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const factory = await loadTypeScriptModule(new URL("../src/lib/lesson-factory.ts", import.meta.url));
const validation = await loadTypeScriptModule(new URL("../src/lib/lesson-validation.ts", import.meta.url));

function sourceDocument({ method = "ocr", confidence = 0.96, edition = "2026", text = "Photosynthesis is the process by which green plants make food." } = {}) {
  return {
    schemaVersion: "textbook-extraction/1.0",
    reviewStatus: "reviewed",
    source: {
      title: "Science Student Book",
      subject: "Science",
      grade: "Grade 7",
      bookRole: "student",
      edition,
      country: "IQ",
      curriculum: "Iraqi curriculum",
    },
    extraction: {
      pages: [{
        pageNumber: 12,
        text,
        extractionMethod: method,
        ...(confidence === null ? {} : { ocrConfidence: confidence }),
      }],
    },
  };
}

function makeLesson(options = {}) {
  const draft = factory.buildLessonDraft(sourceDocument(options));
  return factory.convertGeneratedDraftToUniversalLesson(draft, {
    subjectId: "science",
    language: "en",
    learningObjectives: ["Explain the basic process described in the source."],
  });
}

test("preserves textbook role, edition, page, and OCR confidence in lesson citations", () => {
  const lesson = makeLesson({ confidence: 0.93, edition: "2026 revised edition" });
  const citation = lesson.blocks[0].citations[0];
  assert.equal(citation.bookRole, "student");
  assert.equal(citation.edition, "2026 revised edition");
  assert.equal(citation.pageNumber, 12);
  assert.equal(citation.extractionMethod, "ocr");
  assert.equal(citation.ocrConfidence, 0.93);
  assert.equal(validation.validateUniversalLesson(lesson), true);
});

test("flags OCR confidence below the 85 percent approval threshold", () => {
  const lesson = makeLesson({ confidence: 0.84 });
  const issues = validation.inspectLessonQuality(lesson);
  assert.ok(issues.some((issue) => issue.code === "low-source-confidence"));
});

test("flags OCR sources whose confidence score is missing", () => {
  const lesson = makeLesson({ confidence: null });
  const issues = validation.inspectLessonQuality(lesson);
  assert.ok(issues.some((issue) => issue.code === "unknown-source-confidence"));
});

test("does not apply OCR confidence rules to manually verified extraction", () => {
  const lesson = makeLesson({ method: "manual", confidence: null });
  const issues = validation.inspectLessonQuality(lesson);
  assert.equal(issues.some((issue) => issue.code === "low-source-confidence" || issue.code === "unknown-source-confidence"), false);
});

test("rejects malformed OCR confidence values at the lesson validation boundary", () => {
  const lesson = makeLesson({ confidence: 0.9 });
  lesson.blocks[0].citations[0].ocrConfidence = 1.2;
  assert.equal(validation.validateUniversalLesson(lesson), false);
});

test("keeps OCR warnings visible in the lesson factory draft quality report", () => {
  const missing = factory.buildLessonDraft(sourceDocument({ confidence: null }));
  const low = factory.buildLessonDraft(sourceDocument({ confidence: 0.7 }));
  assert.ok(factory.inspectDraftQuality(missing).some((issue) => issue.code === "low-ocr-confidence"));
  assert.ok(factory.inspectDraftQuality(low).some((issue) => issue.code === "low-ocr-confidence"));
});

test("approval blockers clear only after OCR content is corrected and manually verified", () => {
  const uncertain = makeLesson({ confidence: 0.72 });
  assert.ok(validation.getLessonApprovalBlockers(uncertain).some((issue) => issue.code === "low-source-confidence"));
  const verified = makeLesson({ method: "manual", confidence: null });
  assert.deepEqual(validation.getLessonApprovalBlockers(verified), []);
});

test("accepts backward-compatible exercise skill and deterministic answer metadata", () => {
  const lesson = makeLesson({ method: "manual", confidence: null });
  lesson.blocks.push({
    id: "practice-1", type: "exercise", prompt: "Choose the correct answer.",
    responseType: "choice", choices: ["A", "B"], answerKey: "B",
    skillIds: ["skill-1"], citations: [{ sourceId: "student-book", sourceTitle: "Science Student Book", pageNumber: 12 }],
  });
  assert.equal(validation.validateUniversalLesson(lesson), true);
  const legacy = makeLesson({ method: "manual", confidence: null });
  legacy.blocks.push({ id: "legacy-exercise", type: "exercise", prompt: "Explain.", citations: [] });
  assert.equal(validation.validateUniversalLesson(legacy), true);
});

test("rejects invalid exercise skill IDs and numeric tolerance metadata", () => {
  const lesson = makeLesson({ method: "manual", confidence: null });
  lesson.blocks.push({
    id: "invalid-practice", type: "exercise", prompt: "Calculate.",
    responseType: "numeric", answerKey: "12", numericTolerance: -1,
    skillIds: ["skill-1", "skill-1"], citations: [],
  });
  assert.equal(validation.validateUniversalLesson(lesson), false);
});
