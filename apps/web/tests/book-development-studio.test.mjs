import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const studio = await loadTypeScriptModule(new URL("../src/lib/book-development-studio.ts", import.meta.url));
const pages = (count = 6) => Array.from({ length: count }, (_, index) => ({
  pageNumber: index + 1, extractionStatus: "native", reviewStatus: "reviewed",
  text: `نص الصفحة ${index + 1}`,
}));
const lesson = (overrides = {}) => ({
  id: "lesson-1", kind: "lesson", title: "الدرس الأول", startPage: 1, endPage: 3,
  order: 1, parentId: "unit-1", confirmed: true, ...overrides,
});
const base = (overrides = {}) => ({
  bookId: "book-1", title: "كتاب العلوم", subjectId: "science",
  curriculumId: "curriculum-1", textbookEditionId: "edition-1", language: "ar",
  rightsStatus: "approved", pageCount: 6, pages: pages(),
  structure: [
    { id: "unit-1", kind: "unit", title: "الوحدة الأولى", startPage: 1, endPage: 6, order: 1, confirmed: true },
    lesson(),
    lesson({ id: "lesson-2", title: "الدرس الثاني", startPage: 4, endPage: 6, order: 2 }),
  ],
  ...overrides,
});

test("plans every confirmed lesson in a complete book without requiring audio", () => {
  const plan = studio.createBookStudioPlan(base());
  assert.equal(plan.book.scope, "whole-book");
  assert.equal(plan.summary.totalLessons, 2);
  assert.equal(plan.summary.readyForDrafting, 2);
  assert.equal(plan.audio.status, "deferred");
  assert.equal(plan.audio.requiredForLessonReadiness, false);
  assert.equal(plan.publication.status, "not-publishable");
  assert.equal(studio.isBookStudioReadyForDrafting(plan), true);
});

test("supports one chapter or half a book through an inclusive page range", () => {
  const plan = studio.createBookStudioPlan(base({ selectedRange: { startPage: 1, endPage: 3 } }));
  assert.equal(plan.book.scope, "selected-range");
  assert.deepEqual(plan.lessons.map((item) => item.lessonId), ["lesson-1"]);
  assert.equal(plan.extraction.expectedPages, 3);
});

test("blocks a lesson when any source page is missing", () => {
  const plan = studio.createBookStudioPlan(base({ pages: pages().filter((page) => page.pageNumber !== 2) }));
  assert.equal(plan.lessons[0].readiness, "blocked");
  assert.ok(plan.lessons[0].blockers.includes("page:2:text-unavailable"));
  assert.ok(plan.issues.some((issue) => issue.code === "missing-page-record"));
});

test("blocks OCR pages below the configured confidence threshold", () => {
  const sourcePages = pages();
  sourcePages[1] = { ...sourcePages[1], extractionStatus: "ocr", ocrConfidence: 0.62 };
  const plan = studio.createBookStudioPlan(base({ pages: sourcePages }));
  assert.equal(plan.lessons[0].readiness, "blocked");
  assert.ok(plan.extraction.pagesNeedingOcrOrCorrection.includes(2));
});

test("requires every source page to be reviewed against the original", () => {
  const sourcePages = pages();
  sourcePages[0] = { ...sourcePages[0], reviewStatus: "pending" };
  const plan = studio.createBookStudioPlan(base({ pages: sourcePages }));
  assert.equal(plan.lessons[0].readiness, "blocked");
  assert.ok(plan.issues.some((issue) => issue.code === "page-review-required"));
});

test("unconfirmed lesson boundaries cannot enter lesson drafting", () => {
  const plan = studio.createBookStudioPlan(base({
    structure: [base().structure[0], lesson({ confirmed: false })],
  }));
  assert.equal(plan.lessons[0].readiness, "blocked");
  assert.ok(plan.issues.some((issue) => issue.code === "unconfirmed-boundary"));
});

test("rejects overlapping lesson page ranges", () => {
  const plan = studio.createBookStudioPlan(base({
    structure: [
      base().structure[0], lesson(),
      lesson({ id: "lesson-2", title: "درس متداخل", startPage: 3, endPage: 6, order: 2 }),
    ],
  }));
  assert.ok(plan.issues.some((issue) => issue.code === "overlapping-lessons"));
});

test("rejects duplicate page and structure identifiers", () => {
  const sourcePages = [...pages(), pages()[0]];
  const plan = studio.createBookStudioPlan(base({
    pages: sourcePages,
    structure: [base().structure[0], lesson(), lesson()],
  }));
  assert.ok(plan.issues.some((issue) => issue.code === "duplicate-page"));
  assert.ok(plan.issues.some((issue) => issue.code === "duplicate-structure-id"));
});

test("restricted or pending rights never make a lesson publishable", () => {
  const restricted = studio.createBookStudioPlan(base({ rightsStatus: "restricted" }));
  assert.equal(restricted.publication.status, "not-publishable");
  assert.equal(restricted.summary.readyForDrafting, 0);
  const pending = studio.createBookStudioPlan(base({ rightsStatus: "pending" }));
  assert.equal(pending.lessons[0].readiness, "needs-review");
  assert.equal(studio.isBookStudioReadyForDrafting(pending), false);
});

test("failed and empty pages remain visible as separate blockers", () => {
  const sourcePages = pages();
  sourcePages[0] = { ...sourcePages[0], extractionStatus: "failed" };
  sourcePages[1] = { ...sourcePages[1], extractionStatus: "empty", text: "" };
  const plan = studio.createBookStudioPlan(base({ pages: sourcePages }));
  assert.ok(plan.extraction.failedPages.includes(1));
  assert.ok(plan.extraction.pagesNeedingOcrOrCorrection.includes(2));
  assert.ok(plan.lessons[0].blockers.includes("page:1:text-unavailable"));
});

test("generation keys are stable for the same book edition and lesson range", () => {
  const first = studio.createBookStudioPlan(base());
  const second = studio.createBookStudioPlan(base());
  assert.equal(first.lessons[0].generationKey, second.lessons[0].generationKey);
  assert.notEqual(first.lessons[0].generationKey, second.lessons[1].generationKey);
});

test("rejects invalid page ranges and incomplete book metadata", () => {
  const plan = studio.createBookStudioPlan(base({
    selectedRange: { startPage: 0, endPage: 99 }, subjectId: "",
  }));
  assert.ok(plan.issues.some((issue) => issue.code === "invalid-page-range"));
  assert.ok(plan.issues.some((issue) => issue.code === "invalid-book-metadata"));
  assert.equal(studio.isBookStudioReadyForDrafting(plan), false);
});

test("flags selected ranges that cut through a lesson boundary", () => {
  const plan = studio.createBookStudioPlan(base({ selectedRange: { startPage: 1, endPage: 2 } }));
  assert.ok(plan.issues.some((issue) => issue.code === "partial-lesson-boundary"));
  assert.equal(studio.isBookStudioReadyForDrafting(plan), false);
});

test("restricted rights block the affected lesson rather than only warning", () => {
  const plan = studio.createBookStudioPlan(base({ rightsStatus: "restricted" }));
  assert.equal(plan.lessons[0].readiness, "blocked");
  assert.ok(plan.lessons[0].blockers.includes("rights-restricted"));
});

test("rejects unknown page states and out-of-range OCR confidence", () => {
  const sourcePages = pages();
  sourcePages[0] = { ...sourcePages[0], reviewStatus: "approved-by-magic" };
  sourcePages[1] = { ...sourcePages[1], extractionStatus: "ocr", ocrConfidence: 1.7 };
  const plan = studio.createBookStudioPlan(base({ pages: sourcePages }));
  assert.ok(plan.issues.some((issue) => issue.code === "invalid-page-record"));
  assert.equal(studio.isBookStudioReadyForDrafting(plan), false);
});

test("book-wide readiness fails on structural issues even if lesson rows appear ready", () => {
  const input = base({
    structure: [base().structure[0], lesson(), lesson({ id: "lesson-2", title: "درس متداخل", startPage: 3, endPage: 6, order: 2 })],
  });
  const plan = studio.createBookStudioPlan(input);
  assert.ok(plan.lessons.every((item) => item.readiness === "ready-for-drafting"));
  assert.equal(studio.isBookStudioReadyForDrafting(plan), false);
});

test("does not count duplicate page records as successfully supplied pages", () => {
  const sourcePages = [...pages(), pages()[0]];
  const plan = studio.createBookStudioPlan(base({ pages: sourcePages }));
  assert.equal(plan.extraction.suppliedPages, 5);
});

test("supports lesson nesting under parts and named topics", () => {
  const plan = studio.createBookStudioPlan(base({
    structure: [
      { id: "part-1", kind: "part", title: "الجزء الأول", startPage: 1, endPage: 6, order: 1, confirmed: true },
      { id: "topic-1", kind: "topic", title: "تركيب الخلية", startPage: 1, endPage: 6, order: 1, parentId: "part-1", confirmed: true },
      lesson({ parentId: "topic-1" }),
    ],
  }));
  assert.equal(plan.summary.totalLessons, 1);
  assert.equal(plan.lessons[0].readiness, "ready-for-drafting");
  assert.equal(studio.isBookStudioReadyForDrafting(plan), true);
});


test("uses corrected page text even when its stored extraction status is stale-empty", () => {
  const sourcePages = pages();
  sourcePages[1] = {
    ...sourcePages[1],
    extractionStatus: "empty",
    reviewStatus: "reviewed",
    text: "تم تصحيح نص الصفحة يدوياً.",
  };
  const plan = studio.createBookStudioPlan(base({ pages: sourcePages }));
  assert.equal(plan.lessons[0].readiness, "ready-for-drafting");
  assert.ok(!plan.extraction.pagesNeedingOcrOrCorrection.includes(2));
  assert.ok(!plan.issues.some(issue => issue.code === "empty-page" && issue.pageNumber === 2));
  assert.ok(plan.issues.some(issue => issue.code === "stale-empty-status" && issue.pageNumber === 2));
  assert.ok(!plan.lessons[0].blockers.includes("page:2:text-unavailable"));
});
