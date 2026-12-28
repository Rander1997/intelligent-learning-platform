import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const review = await loadTypeScriptModule(new URL("../src/lib/pdf-ocr-review.ts", import.meta.url));
const gate = await loadTypeScriptModule(new URL("../src/lib/curriculum-ocr-review-gate.ts", import.meta.url));

const lesson = (citationOverrides = {}) => ({
  blocks: [{
    id: "concept", type: "explanation", body: "Matter has states.",
    citations: [{
      sourceId: "student-book", sourceTitle: "Student Book", pageNumber: 7,
      extractionMethod: "ocr", ocrConfidence: 0.97,
      ocrReview: { sessionId: "review-7", sourcePageRef: "page-7", revision: 3, regionIds: ["heading", "paragraph"] },
      ...citationOverrides,
    }],
  }],
});
const baseEvidence = {
  provider: "mathpix-v3-pdf", pageNumber: 7, sourcePageRef: "page-7",
  regions: [
    { id: "heading", kind: "heading", text: "States of matter" },
    { id: "paragraph", kind: "text", text: "Matter has states." },
  ],
  relationships: [],
};
const reviewed = (dispositions = {}) => {
  let session = review.createPdfOcrReviewSession(baseEvidence, "review-7", "2026-12-27T09:00:00.000Z");
  for (const region of baseEvidence.regions) {
    session = review.appendPdfOcrReviewDecision(session, {
      eventId: `review-${region.id}`, actorId: "teacher-1",
      occurredAt: "2026-12-27T09:30:00.000Z",
      reason: "Compared this region with the source page image.",
      decision: "accepted",
      change: { type: "review-region", regionId: region.id, disposition: dispositions[region.id] ?? "verified" },
    });
  }
  session = review.appendPdfOcrReviewDecision(session, {
    eventId: "confirm-1", actorId: "teacher-1", occurredAt: "2026-12-27T10:00:00.000Z",
    reason: "Compared the OCR output with the source page image.",
    decision: "accepted", change: { type: "confirm-review" },
  });
  return session;
};

test("accepts OCR citations only when pinned to a confirmed exact review revision and existing regions", () => {
  const report = gate.inspectCurriculumOcrReviewEvidence(lesson(), [reviewed()]);
  assert.equal(report.ocrCitationCount, 1);
  assert.equal(report.verifiedCitationCount, 1);
  assert.equal(report.blockedCitationCount, 0);
  assert.equal(report.readyForTeacherReview, true);
  assert.equal(report.publishable, false);
});

test("blocks OCR citations without explicit review provenance", () => {
  const report = gate.inspectCurriculumOcrReviewEvidence(lesson({ ocrReview: undefined }), [reviewed()]);
  assert.ok(report.issues.some((issue) => issue.code === "missing-review-reference"));
});

test("blocks sessions that have edits but no explicit final teacher confirmation", () => {
  let session = review.createPdfOcrReviewSession(baseEvidence, "review-7", "2026-12-27T09:00:00.000Z");
  session = review.appendPdfOcrReviewDecision(session, {
    eventId: "edit-1", actorId: "teacher-1", occurredAt: "2026-12-27T09:30:00.000Z",
    reason: "Corrected a label.", decision: "accepted",
    change: { type: "replace-text", regionId: "heading", value: "States of matter" },
  });
  const report = gate.inspectCurriculumOcrReviewEvidence(lesson({ ocrReview: { sessionId: "review-7", revision: 1, regionIds: ["heading"] } }), [session]);
  assert.ok(report.issues.some((issue) => issue.code === "review-not-confirmed"));
});

test("blocks stale review revisions, page mismatches and missing regions", () => {
  const session = reviewed();
  assert.ok(gate.inspectCurriculumOcrReviewEvidence(lesson({
    ocrReview: { sessionId: "review-7", sourcePageRef: "page-7", revision: 0, regionIds: ["heading"] },
  }), [session]).issues.some((issue) => issue.code === "stale-review-revision"));
  assert.ok(gate.inspectCurriculumOcrReviewEvidence(lesson({ pageNumber: 99 }), [session])
    .issues.some((issue) => issue.code === "review-page-mismatch"));
  assert.ok(gate.inspectCurriculumOcrReviewEvidence(lesson({
    ocrReview: { sessionId: "review-7", sourcePageRef: "page-7", revision: 3, regionIds: ["absent"] },
  }), [session]).issues.some((issue) => issue.code === "review-region-missing"));
});

test("fails closed for duplicate or malformed review sessions", () => {
  const session = reviewed();
  const duplicate = gate.inspectCurriculumOcrReviewEvidence(lesson(), [session, session]);
  assert.ok(duplicate.issues.some((issue) => issue.code === "duplicate-review-session"));
  const malformed = gate.inspectCurriculumOcrReviewEvidence(lesson(), [{ sessionId: "review-7" }]);
  assert.ok(malformed.issues.some((issue) => issue.code === "invalid-review-session"));
});

test("does not require OCR review metadata for native or manually transcribed citations", () => {
  const native = lesson({ extractionMethod: "native", ocrReview: undefined });
  const report = gate.inspectCurriculumOcrReviewEvidence(native, []);
  assert.equal(report.ocrCitationCount, 0);
  assert.equal(report.readyForTeacherReview, true);
});

test("rejects duplicate OCR citations even when they point to the same reviewed session", () => {
  const duplicateLesson = lesson();
  duplicateLesson.blocks[0].citations.push({ ...duplicateLesson.blocks[0].citations[0] });
  const report = gate.inspectCurriculumOcrReviewEvidence(duplicateLesson, [reviewed()]);
  assert.ok(report.issues.some((issue) => issue.code === "duplicate-ocr-citation"));
  assert.equal(report.readyForTeacherReview, false);
});

test("rejects a citation whose page image reference differs from the reviewed OCR source", () => {
  const report = gate.inspectCurriculumOcrReviewEvidence(lesson({
    ocrReview: { sessionId: "review-7", sourcePageRef: "other-image", revision: 3, regionIds: ["heading"] },
  }), [reviewed()]);
  assert.ok(report.issues.some((issue) => issue.code === "review-page-mismatch"));
});

test("blocks citations that point to regions explicitly excluded by the teacher", () => {
  const report = gate.inspectCurriculumOcrReviewEvidence(
    lesson({ ocrReview: { sessionId: "review-7", sourcePageRef: "page-7", revision: 3, regionIds: ["heading"] } }),
    [reviewed({ heading: "excluded" })],
  );
  assert.ok(report.issues.some((issue) => issue.code === "review-region-excluded"));
  assert.equal(report.verifiedCitationCount, 0);
  assert.equal(report.readyForTeacherReview, false);
});
