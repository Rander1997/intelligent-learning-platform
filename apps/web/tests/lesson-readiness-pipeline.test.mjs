import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const readiness = await loadTypeScriptModule(new URL("../src/lib/lesson-readiness-pipeline.ts", import.meta.url));
const ocrReview = await loadTypeScriptModule(new URL("../src/lib/pdf-ocr-review.ts", import.meta.url));
const validLesson = (overrides = {}) => ({
  schemaVersion: "universal-lesson/1.0",
  id: "lesson-readiness-1",
  status: "draft",
  curriculum: { subjectId: "science", subjectTitle: "العلوم", language: "ar", textbookIds: ["student-book"] },
  title: "درس تجريبي",
  learningObjectives: ["فهم المفهوم"],
  capabilities: ["explanation"],
  blocks: [{ id: "concept-1", type: "explanation", body: "شرح موثق", citations: [{ sourceId: "student-book", sourceTitle: "كتاب الطالب", pageNumber: 12, bookRole: "student", extractionMethod: "native" }] }],
  review: { required: true },
  ...overrides,
});

test("runs schema, source and editorial gates and keeps human approval separate", () => {
  const report = readiness.inspectLessonReadiness(validLesson());
  assert.equal(report.readyForTeacherReview, true);
  assert.equal(report.readyForOwnerApproval, false);
  assert.equal(report.publishable, false);
  assert.deepEqual(report.gates.map(g => g.id), ["lesson-schema", "source-integrity", "ocr-review", "editorial-quality", "presentation", "teaching-flow", "human-review"]);
  assert.equal(report.gates.find(g => g.id === "source-integrity").status, "passed");
});

test("blocks unregistered source documents and exposes the exact failing gate", () => {
  const lesson = validLesson();
  lesson.blocks[0].citations[0].sourceId = "foreign-book";
  const report = readiness.inspectLessonReadiness(lesson);
  assert.equal(report.readyForTeacherReview, false);
  assert.ok(report.issues.some(issue => issue.gate === "source-integrity" && issue.code === "unknown-source-document"));
});

test("does not run downstream checks for an invalid lesson schema", () => {
  const report = readiness.inspectLessonReadiness({ id: "broken", blocks: [] });
  assert.equal(report.readyForTeacherReview, false);
  assert.equal(report.gates.find(g => g.id === "source-integrity").status, "not-run");
});

test("warns rather than blocks when optional presentation and teaching flow are absent", () => {
  const report = readiness.inspectLessonReadiness(validLesson());
  assert.equal(report.readyForTeacherReview, true);
  assert.equal(report.gates.find(g => g.id === "presentation").status, "not-provided");
  assert.equal(report.gates.find(g => g.id === "teaching-flow").status, "not-provided");
});

test("blocks a teaching flow when its matching presentation is absent", () => {
  const report = readiness.inspectLessonReadiness(validLesson(), { teachingFlow: { schemaVersion: "rander-teaching-flow/1.0", lessonId: "lesson-readiness-1", beats: [] } });
  assert.equal(report.readyForTeacherReview, false);
  assert.ok(report.issues.some(issue => issue.code === "missing-presentation"));
});

test("keeps low OCR confidence visible as a blocking quality issue", () => {
  const lesson = validLesson();
  lesson.blocks[0].citations[0] = { sourceId: "student-book", sourceTitle: "كتاب الطالب", pageNumber: 12, bookRole: "student", extractionMethod: "ocr", ocrConfidence: 0.4 };
  const report = readiness.inspectLessonReadiness(lesson);
  assert.equal(report.readyForTeacherReview, false);
  assert.ok(report.issues.some(issue => issue.gate === "source-integrity" && issue.code === "weak-ocr-confidence"));
});

test("surfaces non-blocking editorial observations as warnings", () => {
  const lesson = validLesson({ blocks: [{ id: "concept-1", type: "explanation", body: "شرح موثق", citations: [{ sourceId: "student-book", sourceTitle: "كتاب الطالب", pageNumber: 12, bookRole: "student", extractionMethod: "native" }] }] });
  const report = readiness.inspectLessonReadiness(lesson);
  assert.ok(Array.isArray(report.warnings));
  assert.equal(report.publishable, false);
});


function makeConfirmedOcrSession() {
  const evidence = {
    provider: "test-provider",
    pageNumber: 12,
    sourcePageRef: "student-book-image-12",
    regions: [
      { id: "heading", kind: "heading", text: "عنوان الدرس" },
      { id: "paragraph", kind: "paragraph", text: "شرح موثق" },
    ],
    relationships: [],
  };
  let session = ocrReview.createPdfOcrReviewSession(evidence, "readiness-review-12", "2026-12-28T09:00:00.000Z");
  for (const region of evidence.regions) {
    session = ocrReview.appendPdfOcrReviewDecision(session, {
      eventId: "verify-" + region.id,
      actorId: "teacher-1",
      occurredAt: "2026-12-28T09:10:00.000Z",
      reason: "تمت المقارنة مع صورة الصفحة الأصلية.",
      decision: "accepted",
      change: { type: "review-region", regionId: region.id, disposition: "verified" },
    });
  }
  return ocrReview.appendPdfOcrReviewDecision(session, {
    eventId: "confirm-readiness-review",
    actorId: "teacher-1",
    occurredAt: "2026-12-28T09:20:00.000Z",
    reason: "اكتملت مراجعة مناطق الصفحة.",
    decision: "accepted",
    change: { type: "confirm-review" },
  });
}

test("blocks OCR-backed lesson readiness without the exact confirmed review ledger", () => {
  const session = makeConfirmedOcrSession();
  const lesson = validLesson();
  lesson.blocks[0].citations[0] = {
    ...lesson.blocks[0].citations[0],
    extractionMethod: "ocr",
    ocrConfidence: 0.97,
    ocrReview: {
      sessionId: session.sessionId,
      sourcePageRef: "student-book-image-12",
      revision: ocrReview.projectPdfOcrReviewSession(session).revision,
      regionIds: ["heading", "paragraph"],
    },
  };
  const blocked = readiness.inspectLessonReadiness(lesson);
  assert.equal(blocked.readyForTeacherReview, false);
  assert.equal(blocked.gates.find(gate => gate.id === "ocr-review").status, "blocked");
  const passed = readiness.inspectLessonReadiness(lesson, { ocrReviewSessions: [session] });
  assert.equal(passed.readyForTeacherReview, true);
  assert.equal(passed.ocrReview.verifiedCitationCount, 1);
});
