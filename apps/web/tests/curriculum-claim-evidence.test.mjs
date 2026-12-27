import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const audit = await loadTypeScriptModule(new URL("../src/lib/curriculum-claim-evidence.ts", import.meta.url));
const evidence = (overrides = {}) => ({
  sourceId: "student-book",
  bookRole: "student",
  pageNumber: 12,
  spanId: "p12-line-4",
  excerpt: "نص المصدر المعتمد",
  extractionMethod: "native",
  relation: "supported",
  ...overrides,
});
const claim = (overrides = {}) => ({
  id: "claim-1",
  blockId: "explanation-1",
  kind: "explanation",
  text: "ادعاء مرتبط بمصدر الدرس",
  evidence: [evidence()],
  ...overrides,
});
const options = { allowedSourceIds: ["student-book", "activity-book"] };

test("accepts a scoped, located claim as ready for semantic review, never as verified", () => {
  const report = audit.inspectCurriculumClaims([claim()], options);
  assert.equal(report.readyForSemanticReview, true);
  assert.equal(report.semanticallyVerified, false);
  assert.equal(report.publishable, false);
  assert.equal(report.supportedClaimCount, 1);
});

test("blocks evidence from a book outside the lesson allow-list", () => {
  const report = audit.inspectCurriculumClaims([claim({ evidence: [evidence({ sourceId: "other-book" })] })], options);
  assert.ok(report.issues.some(issue => issue.code === "unknown-source"));
  assert.equal(report.readyForSemanticReview, false);
});

test("requires a page or section and a precise evidence span", () => {
  const report = audit.inspectCurriculumClaims([claim({ evidence: [evidence({ pageNumber: undefined, section: undefined, spanId: undefined, excerpt: undefined })] })], options);
  assert.ok(report.issues.some(issue => issue.code === "missing-locator"));
  assert.ok(report.issues.some(issue => issue.code === "missing-evidence-span"));
});

test("blocks activity-book evidence when it is used for a conceptual claim", () => {
  const report = audit.inspectCurriculumClaims([claim({ evidence: [evidence({ sourceId: "activity-book", bookRole: "activity" })] })], options);
  assert.ok(report.issues.some(issue => issue.code === "activity-source-for-concept"));
});

test("blocks external reference evidence unless explicitly enabled", () => {
  const report = audit.inspectCurriculumClaims([claim({ evidence: [evidence({ sourceId: "student-book", bookRole: "reference" })] })], options);
  assert.ok(report.issues.some(issue => issue.code === "reference-source-not-permitted"));
  const allowed = audit.inspectCurriculumClaims([claim({ evidence: [evidence({ sourceId: "student-book", bookRole: "reference" })] })], { ...options, allowReferenceEvidence: true });
  assert.equal(allowed.readyForSemanticReview, true);
});

test("blocks missing and weak OCR confidence", () => {
  const unknown = audit.inspectCurriculumClaims([claim({ evidence: [evidence({ extractionMethod: "ocr" })] })], options);
  assert.ok(unknown.issues.some(issue => issue.code === "unknown-ocr-confidence"));
  const weak = audit.inspectCurriculumClaims([claim({ evidence: [evidence({ extractionMethod: "ocr", ocrConfidence: 0.4 })] })], options);
  assert.ok(weak.issues.some(issue => issue.code === "weak-ocr"));
});

test("blocks unsupported, contradicted, partial and ambiguous evidence relations", () => {
  for (const relation of ["unsupported", "contradicted", "partially-supported", "ambiguous-source", "low-extraction-quality", "out-of-scope", "not-verifiable-automatically"]) {
    const report = audit.inspectCurriculumClaims([claim({ evidence: [evidence({ relation })] })], options);
    assert.equal(report.readyForSemanticReview, false, relation);
  }
});

test("blocks missing evidence and duplicate claim identifiers", () => {
  const report = audit.inspectCurriculumClaims([claim({ evidence: [] }), claim()], options);
  assert.ok(report.issues.some(issue => issue.code === "missing-evidence"));
  const duplicates = audit.inspectCurriculumClaims([claim(), claim()], options);
  assert.ok(duplicates.issues.some(issue => issue.code === "duplicate-claim-id"));
});

test("does not mistake a passing metadata audit for semantic verification", () => {
  const report = audit.inspectCurriculumClaims([claim()], options);
  assert.equal(report.semanticallyVerified, false);
  assert.equal(report.publishable, false);
});


test("rejects OCR confidence outside zero-to-one and unknown extraction methods", () => {
  for (const confidence of [-0.01, 1.01, Number.NaN]) {
    const report = audit.inspectCurriculumClaims(
      [claim({ evidence: [evidence({ extractionMethod: "ocr", ocrConfidence: confidence })] })],
      options,
    );
    assert.ok(report.issues.some(issue => issue.code === "unknown-ocr-confidence"));
    assert.equal(report.readyForSemanticReview, false);
  }
  const invalidMethod = audit.inspectCurriculumClaims(
    [claim({ evidence: [evidence({ extractionMethod: "third-party-import" })] })],
    options,
  );
  assert.ok(invalidMethod.issues.some(issue => issue.code === "invalid-extraction-method"));
});

test("counts every malformed claim as blocked instead of collapsing them into one", () => {
  const report = audit.inspectCurriculumClaims([null, {}, claim({ evidence: [] })], options);
  assert.equal(report.claimCount, 3);
  assert.equal(report.blockedClaimCount, 3);
  assert.equal(report.supportedClaimCount, 0);
});

test("counts duplicate identifiers as separate blocked records", () => {
  const report = audit.inspectCurriculumClaims([claim(), claim()], options);
  assert.equal(report.blockedClaimCount, 2);
  assert.equal(report.supportedClaimCount, 0);
});


test("fails closed when audit options are malformed or omit the source allow-list", () => {
  const noOptions = audit.inspectCurriculumClaims([claim()], null);
  assert.equal(noOptions.readyForSemanticReview, false);
  assert.ok(noOptions.issues.some(issue => issue.code === "unknown-source"));
  const missingAllowList = audit.inspectCurriculumClaims([claim()], {});
  assert.equal(missingAllowList.readyForSemanticReview, false);
});


test("allows a documented derivation relation to proceed only to semantic review", () => {
  const report = audit.inspectCurriculumClaims(
    [claim({ evidence: [evidence({ relation: "supported-with-derivation" })] })],
    options,
  );
  assert.equal(report.readyForSemanticReview, true);
  assert.equal(report.semanticallyVerified, false);
  assert.equal(report.publishable, false);
});
