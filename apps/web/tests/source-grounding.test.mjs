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

test("allows external material only as an explicitly unassessed analogy", () => {
  const analogy = unit({ kind: "analogy", origin: "external-analogy", evidence: [], assessed: false });
  assert.deepEqual(grounding.inspectSourceGrounding([analogy], scope, pages), []);
  const assessed = { ...analogy, assessed: true };
  assert.ok(grounding.inspectSourceGrounding([assessed], scope, pages).some((issue) => issue.code === "analogy-used-as-assessment"));
  const externalQuestion = { ...analogy, kind: "question", assessed: false };
  assert.ok(grounding.inspectSourceGrounding([externalQuestion], scope, pages).some((issue) => issue.code === "external-content-not-analogy"));
});

test("normalizes Arabic diacritics and whitespace for verbatim evidence matching", () => {
  const arabicPages = [{ sourceId: "arabic-book", pageNumber: 2, text: "يَحْتَاجُ النَّبَاتُ إِلَى الْمَاءِ." }];
  const arabicUnit = unit({
    evidence: [{ sourceId: "arabic-book", pageNumber: 2, quote: "يحتاج النبات إلى الماء." }],
  });
  assert.deepEqual(grounding.inspectSourceGrounding([arabicUnit], scope, arabicPages), []);
});


test("requires external analogies to explicitly declare that they are not assessed", () => {
  const analogy = unit({ kind: "analogy", origin: "external-analogy", evidence: [] });
  assert.ok(grounding.inspectSourceGrounding([analogy], scope, pages)
    .some((issue) => issue.code === "analogy-used-as-assessment"));
  assert.deepEqual(grounding.inspectSourceGrounding([{ ...analogy, assessed: false }], scope, pages), []);
});

test("rejects duplicate reviewed source-page identities instead of choosing one silently", () => {
  const duplicatePages = [
    ...pages,
    { sourceId: "student-book", pageNumber: 14, text: "Different conflicting page content." },
  ];
  const issues = grounding.inspectSourceGrounding([unit()], scope, duplicatePages);
  assert.ok(issues.some((issue) => issue.code === "duplicate-reviewed-page"));
});

test("reports malformed reviewed source pages as blocking provenance issues", () => {
  const issues = grounding.inspectSourceGrounding([unit()], scope, [
    ...pages,
    { sourceId: "student-book", pageNumber: 0, text: "Invalid page" },
  ]);
  assert.ok(issues.some((issue) => issue.code === "invalid-reviewed-page"));
});


test("rejects empty or malformed content and source collections", () => {
  assert.ok(grounding.inspectSourceGrounding([], scope, pages).some((issue) => issue.code === "empty-content"));
  assert.ok(grounding.inspectSourceGrounding([unit()], scope, null).some((issue) => issue.code === "invalid-input"));
  assert.ok(grounding.inspectSourceGrounding(null, scope, pages).some((issue) => issue.code === "invalid-input"));
});

test("rejects duplicate content-unit identifiers and unsupported textbook unit kinds", () => {
  const duplicate = unit({ id: "same-id" });
  const issues = grounding.inspectSourceGrounding([duplicate, { ...duplicate, text: "A second unit with the same identity." }], scope, pages);
  assert.ok(issues.some((issue) => issue.code === "duplicate-unit-id"));
  const unsupported = unit({ kind: "invented-content-kind" });
  assert.ok(grounding.inspectSourceGrounding([unsupported], scope, pages)
    .some((issue) => issue.code === "unsupported-content-kind"));
});
