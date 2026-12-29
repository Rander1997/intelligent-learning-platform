import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const grounding = await loadTypeScriptModule(new URL("../src/lib/source-grounding.ts", import.meta.url));
const scope = {
  subjectId: "science",
  curriculumId: "iraq",
  gradeId: "grade-7",
  textbookEditionId: "edition-2026",
  lessonId: "unit-1-lesson-2",
};
const pages = [{
  sourceId: "student-book",
  pageNumber: 14,
  text: "Plants need sunlight, water and carbon dioxide to make food.",
}];
function unit(overrides = {}) {
  return {
    id: "unit-1",
    kind: "explanation",
    text: "النباتات تحتاج إلى ضوء الشمس والماء وثاني أكسيد الكربون لصنع الغذاء.",
    scope,
    evidence: [{
      sourceId: "student-book",
      pageNumber: 14,
      quote: "Plants need sunlight, water and carbon dioxide",
    }],
    ...overrides,
  };
}

test("accepts textbook-grounded content with an exact excerpt from the selected page", () => {
  assert.deepEqual(grounding.inspectSourceGrounding([unit()], scope, pages), []);
  assert.equal(grounding.passesSourceGrounding([unit()], scope, pages), true);
});

test("requires source evidence for explanations, examples, questions, exercises and answers", () => {
  for (const kind of ["explanation", "example", "worked-example", "question", "exercise", "answer", "hint", "feedback", "summary"]) {
    const issues = grounding.inspectSourceGrounding([unit({ kind, evidence: [] })], scope, pages);
    assert.ok(issues.some((issue) => issue.code === "missing-evidence"), kind);
  }
});

test("rejects content from another lesson, grade, subject, curriculum or edition", () => {
  for (const changed of [
    { lessonId: "unit-2-lesson-1" },
    { gradeId: "grade-8" },
    { subjectId: "history" },
    { curriculumId: "other-curriculum" },
    { textbookEditionId: "edition-2025" },
  ]) {
    const issues = grounding.inspectSourceGrounding([unit({ scope: { ...scope, ...changed } })], scope, pages);
    assert.ok(issues.some((issue) => issue.code === "scope-mismatch"));
  }
});

test("rejects evidence from unknown books and pages", () => {
  const unknownBook = unit({ evidence: [{ sourceId: "other-book", pageNumber: 14, quote: "Plants need sunlight" }] });
  const unknownPage = unit({ evidence: [{ sourceId: "student-book", pageNumber: 99, quote: "Plants need sunlight" }] });
  assert.ok(grounding.inspectSourceGrounding([unknownBook], scope, pages).some((issue) => issue.code === "unknown-source"));
  assert.ok(grounding.inspectSourceGrounding([unknownPage], scope, pages).some((issue) => issue.code === "unknown-page"));
});

test("rejects a citation quote that does not occur in the source page", () => {
  const invalid = unit({ evidence: [{ sourceId: "student-book", pageNumber: 14, quote: "Plants make oxygen at night" }] });
  assert.ok(grounding.inspectSourceGrounding([invalid], scope, pages).some((issue) => issue.code === "evidence-not-verbatim"));
});

test("rejects external analogies by default and requires explicit opt-in", () => {
  const analogy = unit({ kind: "analogy", origin: "external-analogy", evidence: [], assessed: false });
  assert.ok(grounding.inspectSourceGrounding([analogy], scope, pages)
    .some((issue) => issue.code === "external-analogy-not-enabled"));
  assert.equal(grounding.passesSourceGrounding([analogy], scope, pages), false);
  assert.deepEqual(grounding.inspectSourceGrounding([analogy], scope, pages, { allowExternalAnalogies: true }), []);
  assert.equal(grounding.passesSourceGrounding([analogy], scope, pages, { allowExternalAnalogies: true }), true);
  const assessed = { ...analogy, assessed: true };
  assert.ok(grounding.inspectSourceGrounding([assessed], scope, pages, { allowExternalAnalogies: true })
    .some((issue) => issue.code === "analogy-used-as-assessment"));
  const externalQuestion = { ...analogy, kind: "question", assessed: false };
  assert.ok(grounding.inspectSourceGrounding([externalQuestion], scope, pages, { allowExternalAnalogies: true })
    .some((issue) => issue.code === "external-content-not-analogy"));
});

test("normalizes Arabic diacritics and whitespace for verbatim evidence matching", () => {
  const arabicPages = [{ sourceId: "arabic-book", pageNumber: 2, text: "يَحْتَاجُ النَّبَاتُ إِلَى الْمَاءِ." }];
  const arabicUnit = unit({
    evidence: [{ sourceId: "arabic-book", pageNumber: 2, quote: "يحتاج النبات إلى الماء." }],
  });
  assert.deepEqual(grounding.inspectSourceGrounding([arabicUnit], scope, arabicPages), []);
});


test("fails closed on oversized inputs, pages, units and evidence lists", () => {
  assert.ok(grounding.inspectSourceGrounding(new Array(5001).fill(unit()), scope, pages)
    .some((issue) => issue.code === "oversized-input"));
  assert.ok(grounding.inspectSourceGrounding([unit({ text: "x".repeat(50001) })], scope, pages)
    .some((issue) => issue.code === "invalid-scope"));
  assert.ok(grounding.inspectSourceGrounding([unit({ evidence: new Array(21).fill(unit().evidence[0]) })], scope, pages)
    .some((issue) => issue.code === "oversized-input"));
  const hugePage = [{ ...pages[0], text: "x".repeat(250001) }];
  assert.ok(grounding.inspectSourceGrounding([unit()], scope, hugePage)
    .some((issue) => issue.code === "unknown-page"));
});

test("rejects unknown content kinds and duplicate source page identities", () => {
  assert.ok(grounding.inspectSourceGrounding([unit({ kind: "made-up-kind" })], scope, pages)
    .some((issue) => issue.code === "invalid-content-kind"));
  const duplicatePages = [pages[0], { ...pages[0], text: "conflicting source page" }];
  assert.ok(grounding.inspectSourceGrounding([unit()], scope, duplicatePages)
    .some((issue) => issue.code === "duplicate-source-page"));
  assert.equal(grounding.passesSourceGrounding([unit()], scope, duplicatePages), false);
});

test("handles malformed runtime inputs without throwing", () => {
  assert.ok(grounding.inspectSourceGrounding(null, scope, pages)
    .some((issue) => issue.code === "oversized-input"));
  assert.ok(grounding.inspectSourceGrounding([unit()], scope, [null])
    .some((issue) => issue.code === "unknown-page"));
});
