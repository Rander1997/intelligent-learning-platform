import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const engine = await loadTypeScriptModule(new URL("../src/lib/curriculum-question-engine.ts", import.meta.url));
const grounding = await loadTypeScriptModule(new URL("../src/lib/curriculum-question-grounding.ts", import.meta.url));
const citation = {
  sourceId: "iraq-english-student-2026",
  sourceTitle: "كتاب الطالب",
  pageNumber: 14,
  extractionMethod: "native",
  bookRole: "student",
  edition: "2026",
};

test("accepts question evidence, answer and citation that trace to the original block", () => {
  const block = { id: "vocab-1", type: "vocabulary", term: "usually", meaning: "عادةً", citations: [citation] };
  const [candidate] = engine.generateCurriculumQuestionCandidates([block]);
  const report = grounding.auditCurriculumQuestionGrounding(
    { ...candidate, evidenceExcerpt: "usually عادةً" }, [block],
  );
  assert.equal(report.grounded, true);
  assert.equal(report.evidenceMatched, true);
  assert.equal(report.answerMatched, true);
  assert.equal(report.citationMatched, true);
  assert.deepEqual(report.issues, []);
});

test("blocks an answer that was altered after question generation", () => {
  const block = { id: "vocab-1", type: "vocabulary", term: "usually", meaning: "عادةً", citations: [citation] };
  const [candidate] = engine.generateCurriculumQuestionCandidates([block]);
  const report = grounding.auditCurriculumQuestionGrounding({ ...candidate, answerKey: "دائماً" }, [block]);
  assert.equal(report.grounded, false);
  assert.equal(report.answerMatched, false);
  assert.ok(report.issues.some((issue) => issue.code === "answer-not-in-source"));
});

test("rejects evidence that recombines source words in a different order", () => {
  const block = { id: "vocab-1", type: "vocabulary", term: "usually", meaning: "عادةً", citations: [citation] };
  const [candidate] = engine.generateCurriculumQuestionCandidates([block]);
  const report = grounding.auditCurriculumQuestionGrounding(
    { ...candidate, evidenceExcerpt: "عادةً usually" }, [block],
  );
  assert.equal(report.grounded, false);
  assert.equal(report.evidenceMatched, false);
  assert.ok(report.issues.some((issue) => issue.code === "evidence-not-in-source"));
});

test("rejects missing and ambiguous source blocks", () => {
  const block = { id: "vocab-1", type: "vocabulary", term: "usually", meaning: "عادةً", citations: [citation] };
  const [candidate] = engine.generateCurriculumQuestionCandidates([block]);
  const missing = grounding.auditCurriculumQuestionGrounding(candidate, []);
  const ambiguous = grounding.auditCurriculumQuestionGrounding(candidate, [block, block]);
  assert.ok(missing.issues.some((issue) => issue.code === "missing-source-block"));
  assert.ok(ambiguous.issues.some((issue) => issue.code === "ambiguous-source-block"));
});


test("rejects an altered textbook exercise prompt", () => {
  const block = { id: "exercise-1", type: "exercise", prompt: "Choose the correct answer", choices: ["usually", "always"], answerKey: "usually", responseType: "choice", citations: [citation] };
  const [candidate] = engine.generateCurriculumQuestionCandidates([block]);
  const report = grounding.auditCurriculumQuestionGrounding({ ...candidate, prompt: "Choose a different answer" }, [block]);
  assert.equal(report.grounded, false);
  assert.ok(report.issues.some((issue) => issue.code === "prompt-not-in-source"));
});

test("rejects an invented answer choice after question generation", () => {
  const block = { id: "exercise-1", type: "exercise", prompt: "Choose the correct answer", choices: ["usually", "always"], answerKey: "usually", responseType: "choice", citations: [citation] };
  const [candidate] = engine.generateCurriculumQuestionCandidates([block]);
  const report = grounding.auditCurriculumQuestionGrounding({ ...candidate, choices: ["usually", "never"] }, [block]);
  assert.equal(report.grounded, false);
  assert.ok(report.issues.some((issue) => issue.code === "choice-not-in-source"));
});
