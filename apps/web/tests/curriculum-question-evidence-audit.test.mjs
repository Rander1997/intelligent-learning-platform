import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const audit = await loadTypeScriptModule(new URL("../src/lib/curriculum-question-evidence-audit.ts", import.meta.url));

const citation = {
  sourceId: "student-book",
  sourceTitle: "كتاب الطالب",
  pageNumber: 14,
  extractionMethod: "native",
};
const blocks = [
  { id: "vocab-1", type: "vocabulary", term: "usually", meaning: "عادةً", citations: [citation] },
  { id: "table-1", type: "table", columns: ["المادة", "الحالة"], rows: [["الماء", "سائل"]], citations: [citation] },
  { id: "exercise-1", type: "exercise", prompt: "اختر الحالة الصحيحة للماء", responseType: "choice", choices: ["سائل", "صلب"], answerKey: "سائل", citations: [citation] },
];

function candidate(overrides = {}) {
  return {
    id: "question-1",
    sourceBlockId: "vocab-1",
    kind: "short-answer",
    prompt: "ما معنى usually؟",
    answerKey: "عادةً",
    evidenceExcerpt: "المصطلح: usually\nالمعنى: عادةً",
    citation,
    citations: [citation],
    reviewState: "review-required",
    issues: [],
    generationRule: "vocabulary-definition",
    ...overrides,
  };
}

test("clears only source-verifiable candidates for teacher review, never publication", () => {
  const report = audit.auditCurriculumQuestionEvidence([candidate()], blocks);
  assert.equal(report.readyForTeacherReview, 1);
  assert.equal(report.blocked, 0);
  assert.equal(report.publishable, false);
});

test("blocks an answer key that is absent from the selected source block", () => {
  const report = audit.auditCurriculumQuestionEvidence([candidate({ answerKey: "سريع" })], blocks);
  assert.ok(report.items[0].issues.some((issue) => issue.code === "answer-not-in-source"));
});

test("blocks citations borrowed from another page or textbook", () => {
  const foreign = { ...citation, sourceId: "activity-book", pageNumber: 99 };
  const report = audit.auditCurriculumQuestionEvidence([candidate({ citation: foreign, citations: [foreign] })], blocks);
  assert.ok(report.items[0].issues.some((issue) => issue.code === "citation-not-linked-to-block"));
});

test("blocks fabricated multiple-choice distractors", () => {
  const report = audit.auditCurriculumQuestionEvidence([candidate({
    sourceBlockId: "exercise-1",
    kind: "choice",
    prompt: "اختر الحالة الصحيحة للماء",
    answerKey: "سائل",
    choices: ["سائل", "غاز", "بلازما"],
    evidenceExcerpt: "اختر الحالة الصحيحة للماء\nسائل\nصلب",
  })], blocks);
  assert.ok(report.items[0].issues.some((issue) => issue.code === "choice-not-in-source"));
});

test("blocks OCR evidence below the configured confidence threshold", () => {
  const weak = { ...citation, extractionMethod: "ocr", ocrConfidence: 0.42 };
  const weakBlock = [{ ...blocks[0], citations: [weak] }];
  const report = audit.auditCurriculumQuestionEvidence([candidate({ citation: weak, citations: [weak] })], weakBlock);
  assert.ok(report.items[0].issues.some((issue) => issue.code === "weak-ocr-evidence"));
});

test("blocks unknown and ambiguous source block identifiers", () => {
  const unknown = audit.auditCurriculumQuestionEvidence([candidate({ sourceBlockId: "missing" })], blocks);
  assert.ok(unknown.items[0].issues.some((issue) => issue.code === "unknown-source-block"));
  const ambiguous = audit.auditCurriculumQuestionEvidence([candidate()], [...blocks, blocks[0]]);
  assert.ok(ambiguous.items[0].issues.some((issue) => issue.code === "duplicate-source-block-id"));
});

test("blocks duplicate candidate IDs and normalized duplicate prompts", () => {
  const second = candidate({ id: "question-1", prompt: "  ما معنى usually؟  " });
  const report = audit.auditCurriculumQuestionEvidence([candidate(), second], blocks);
  assert.ok(report.items[1].issues.some((issue) => issue.code === "duplicate-candidate-id"));
  assert.ok(report.items[1].issues.some((issue) => issue.code === "duplicate-candidate-prompt"));
});

test("blocks candidate records already marked with generation quality issues", () => {
  const report = audit.auditCurriculumQuestionEvidence([candidate({ issues: ["low-ocr-confidence"] })], blocks);
  assert.ok(report.items[0].issues.some((issue) => issue.code === "candidate-already-blocked"));
});

test("validates evidence excerpts against the original table row and answer", () => {
  const tableCandidate = candidate({
    id: "table-question",
    sourceBlockId: "table-1",
    kind: "table-lookup",
    prompt: "وفق الجدول، ما حالة الماء؟",
    answerKey: "سائل",
    evidenceExcerpt: "المادة | الحالة\nالماء | سائل",
  });
  const report = audit.auditCurriculumQuestionEvidence([tableCandidate], blocks);
  assert.equal(report.blocked, 0);
});

test("does not accept empty or missing answer keys even when citations exist", () => {
  const report = audit.auditCurriculumQuestionEvidence([candidate({ answerKey: undefined })], blocks);
  assert.ok(report.items[0].issues.some((issue) => issue.code === "answer-not-in-source"));
});


test("integrated generation sends only independently audited questions to teacher review", () => {
  const result = audit.generateAuditedCurriculumQuestionCandidates([{
    id: "integrated-vocab",
    type: "vocabulary",
    term: "usually",
    meaning: "عادةً",
    citations: [citation],
  }]);
  assert.equal(result.candidates.length, 1);
  assert.equal(result.blockedCandidates.length, 0);
  assert.equal(result.candidates[0].answerKey, "عادةً");
  assert.equal(result.audit.publishable, false);
});

test("integrated generation keeps weak-source candidates out of the review-ready collection", () => {
  const weakCitation = { ...citation, extractionMethod: "ocr", ocrConfidence: 0.2 };
  const result = audit.generateAuditedCurriculumQuestionCandidates([{
    id: "integrated-weak",
    type: "vocabulary",
    term: "usually",
    meaning: "عادةً",
    citations: [weakCitation],
  }]);
  assert.equal(result.candidates.length, 0);
  assert.equal(result.blockedCandidates.length, 1);
});

test("blocks malformed candidates and multiple-choice sets without a valid answer option",()=>{
 const malformed=audit.auditCurriculumQuestionEvidence([candidate({prompt:"",kind:"choice"})],blocks);
 assert.ok(malformed.items[0].issues.some(x=>x.code==="invalid-question-shape"));
 const missingChoices=audit.auditCurriculumQuestionEvidence([candidate({kind:"choice",choices:[]})],blocks);
 assert.ok(missingChoices.items[0].issues.some(x=>x.code==="invalid-choice-set"));
 const answerNotOffered=audit.auditCurriculumQuestionEvidence([candidate({
  sourceBlockId:"exercise-1",kind:"choice",prompt:"اختر الحالة الصحيحة للماء",
  answerKey:"غاز",choices:["سائل","صلب"],evidenceExcerpt:"اختر الحالة الصحيحة للماء\nسائل\nصلب"
 })],blocks);
 assert.ok(answerNotOffered.items[0].issues.some(x=>x.code==="invalid-choice-set"));
});

test("fails closed on malformed source registries, candidate batches, and citation records",()=>{
 const malformedRegistry=audit.auditCurriculumQuestionEvidence([candidate()],[null]);
 assert.equal(malformedRegistry.readyForTeacherReview,0);
 assert.ok(malformedRegistry.items[0].issues.some(x=>x.code==="invalid-source-block-registry"));
 const malformedBatch=audit.auditCurriculumQuestionEvidence(null,blocks);
 assert.equal(malformedBatch.blocked,1);
 assert.ok(malformedBatch.items[0].issues.some(x=>x.code==="invalid-candidate-batch"));
 const malformedCitation=audit.auditCurriculumQuestionEvidence([candidate({citations:[null]})],blocks);
 assert.equal(malformedCitation.readyForTeacherReview,0);
 assert.ok(malformedCitation.items[0].issues.some(x=>x.code==="invalid-citation-shape"));
});


test("rejects duplicate citations in both the source registry and candidate citation list",()=>{
 const duplicateSource=[{...blocks[0],citations:[citation,citation]}];
 const sourceReport=audit.auditCurriculumQuestionEvidence([candidate()],duplicateSource);
 assert.equal(sourceReport.readyForTeacherReview,0);
 assert.ok(sourceReport.items[0].issues.some(issue=>issue.code==="invalid-source-block-registry"));
 const candidateReport=audit.auditCurriculumQuestionEvidence([
  candidate({citations:[citation,citation]})
 ],blocks);
 assert.equal(candidateReport.readyForTeacherReview,0);
 assert.ok(candidateReport.items[0].issues.some(issue=>issue.code==="invalid-citation-shape"));
});


test("blocks citations that omit the source title in either the source registry or candidate",()=>{
 const noTitle={sourceId:"student-book",pageNumber:14};
 const badSource=[{...blocks[0],citations:[noTitle]}];
 const sourceReport=audit.auditCurriculumQuestionEvidence([candidate()],badSource);
 assert.ok(sourceReport.items[0].issues.some(issue=>issue.code==="invalid-source-block-registry"));
 const candidateReport=audit.auditCurriculumQuestionEvidence([
  candidate({citation:noTitle,citations:[noTitle]})
 ],blocks);
 assert.ok(candidateReport.items[0].issues.some(issue=>issue.code==="invalid-citation-shape"));
 assert.equal(candidateReport.readyForTeacherReview,0);
});


test("fails safely when audit options are malformed", () => {
  const report = audit.auditCurriculumQuestionEvidence([candidate()], blocks, null);
  assert.equal(report.blocked, 1);
  assert.ok(report.items[0].issues.some((issue) => issue.code === "candidate-already-blocked") ||
    report.items[0].status === "ready-for-teacher-review");
  const generated = audit.generateAuditedCurriculumQuestionCandidates(blocks, null);
  assert.equal(generated.candidates.length + generated.blockedCandidates.length,
    generated.audit.total);
});
