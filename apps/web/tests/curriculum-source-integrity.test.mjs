import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const audit = await loadTypeScriptModule(new URL("../src/lib/curriculum-source-integrity.ts", import.meta.url));
const student = { sourceId: "student-book", sourceTitle: "كتاب الطالب", pageNumber: 12, bookRole: "student", extractionMethod: "native" };
const lesson = (overrides = {}) => ({
  schemaVersion: "universal-lesson/1.0",
  id: "lesson-1",
  status: "draft",
  curriculum: { subjectId: "science", subjectTitle: "العلوم", language: "ar", textbookIds: ["student-book", "activity-book"] },
  title: "درس المادة",
  learningObjectives: ["تمييز حالات المادة"],
  capabilities: ["explanation", "practice"],
  blocks: [
    { id: "concept", type: "explanation", body: "شرح حالات المادة", citations: [student] },
    { id: "practice", type: "exercise", prompt: "صنف الحالة", answerKey: "سائل", citations: [{ sourceId: "activity-book", sourceTitle: "كتاب النشاط", pageNumber: 4, bookRole: "activity" }] },
  ],
  review: { required: true },
  ...overrides,
});

test("accepts a lesson whose concepts cite the student book and exercises cite the activity book", () => {
  const report = audit.inspectCurriculumSourceIntegrity(lesson());
  assert.equal(report.readyForTeacherReview, true);
  assert.equal(report.publishable, false);
  assert.equal(report.sourceCoverage, 1);
  assert.equal(report.citationCount, 2);
});

test("blocks references to documents outside the lesson's registered textbook list", () => {
  const data = lesson();
  data.blocks[0].citations = [{ ...student, sourceId: "unregistered-book" }];
  const report = audit.inspectCurriculumSourceIntegrity(data);
  assert.ok(report.issues.some(issue => issue.code === "unknown-source-document"));
});

test("allows activity-book citations for practical experiments", () => {
  const data = lesson();
  data.blocks[0] = { id: "experiment", type: "experiment", objective: "ملاحظة التغير", procedure: ["نفذ النشاط"], citations: [{ sourceId: "activity-book", sourceTitle: "كتاب النشاط", pageNumber: 3, bookRole: "activity" }] };
  const report = audit.inspectCurriculumSourceIntegrity(data);
  assert.equal(report.issues.some(issue => issue.code === "activity-source-used-as-concept"), false);
});

test("blocks activity-book citations used as conceptual explanation", () => {
  const data = lesson();
  data.blocks[0].citations = [{ sourceId: "activity-book", sourceTitle: "النشاط", pageNumber: 3, bookRole: "activity" }];
  const report = audit.inspectCurriculumSourceIntegrity(data);
  assert.ok(report.issues.some(issue => issue.code === "activity-source-used-as-concept"));
});

test("blocks missing page or section locators", () => {
  const data = lesson();
  data.blocks[0].citations = [{ sourceId: "student-book", sourceTitle: "كتاب الطالب" }];
  const report = audit.inspectCurriculumSourceIntegrity(data);
  assert.ok(report.issues.some(issue => issue.code === "missing-page-or-section"));
});

test("blocks OCR with unknown or weak confidence", () => {
  const unknown = lesson();
  unknown.blocks[0].citations = [{ ...student, extractionMethod: "ocr", ocrConfidence: undefined }];
  assert.ok(audit.inspectCurriculumSourceIntegrity(unknown).issues.some(issue => issue.code === "unknown-ocr-confidence"));
  const weak = lesson();
  weak.blocks[0].citations = [{ ...student, extractionMethod: "ocr", ocrConfidence: 0.52 }];
  assert.ok(audit.inspectCurriculumSourceIntegrity(weak).issues.some(issue => issue.code === "weak-ocr-confidence"));
});

test("blocks uncited content and duplicate block identifiers", () => {
  const data = lesson();
  data.blocks[0].citations = [];
  data.blocks.push({ ...data.blocks[1], id: "concept" });
  const report = audit.inspectCurriculumSourceIntegrity(data);
  assert.ok(report.issues.some(issue => issue.code === "uncited-block"));
  assert.ok(report.issues.some(issue => issue.code === "duplicate-block-id"));
});

test("rejects malformed lessons and duplicate source allow-list entries", () => {
  assert.equal(audit.inspectCurriculumSourceIntegrity(null).readyForTeacherReview, false);
  const data = lesson();
  data.curriculum.textbookIds = ["student-book", "student-book"];
  assert.ok(audit.inspectCurriculumSourceIntegrity(data).issues.some(issue => issue.code === "duplicate-textbook-id"));
});

test("supports a deliberate opt-out from strict page or section locator checks", () => {
  const data = lesson();
  data.blocks[0].citations = [{ sourceId: "student-book", sourceTitle: "كتاب الطالب" }];
  const report = audit.inspectCurriculumSourceIntegrity(data, { requirePageOrSection: false });
  assert.equal(report.issues.some(issue => issue.code === "missing-page-or-section"), false);
});

test("blocks OCR confidence values outside the normalized range", () => {
  for (const value of [-0.01, 1.01, 5]) {
    const data = lesson();
    data.blocks[0].citations = [{ ...student, extractionMethod: "ocr", ocrConfidence: value }];
    assert.ok(audit.inspectCurriculumSourceIntegrity(data).issues
      .some(issue => issue.code === "invalid-ocr-confidence"));
  }
});
