import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const speechApi = await loadTypeScriptModule(new URL("../src/lib/lesson-speech-manifest.ts", import.meta.url));
const releaseApi = await loadTypeScriptModule(new URL("../src/lib/curriculum-release-package.ts", import.meta.url));
const lesson = {
  schemaVersion: "universal-lesson/1.0", id: "science-cell-lesson", status: "published",
  title: "Cell structure",
  curriculum: { countryCode: "IQ", curriculumId: "national", gradeId: "g1", subjectId: "science",
    subjectTitle: "Science", language: "en", textbookIds: ["student-book"] },
  learningObjectives: ["Identify the main parts of a cell"], capabilities: ["explanation", "practice"],
  blocks: [{ id: "explain-cell", type: "explanation", title: "The cell", body: "A cell is the basic unit of life.",
    citations: [{ sourceId: "student-pdf-2026", sourceTitle: "Science Student Book", pageNumber: 12,
      section: "Cell structure", extractionMethod: "native", bookRole: "student", edition: "2026" }] }],
  review: { required: true, reviewedBy: "owner", reviewedAt: "2026-12-27T09:00:00.000Z" },
};
const sources = [
  { sourceId: "student-pdf-2026", textbookId: "student-book", role: "student", edition: "2026",
    rightsStatus: "approved", pageNumbers: [12,13], contentFingerprint: "student-source-v1" },
  { sourceId: "activity-pdf-2026", textbookId: "activity-book", linkedBookId: "student-book", role: "activity", edition: "2026",
    rightsStatus: "approved", pageNumbers: [18,19], contentFingerprint: "activity-source-v1",
    activityItems: [{ itemId: "exercise-7", title: "Cell parts practice", pageStart: 18, pageEnd: 19 }] },
];
function input(overrides = {}) {
  return {
    lesson, lessonVersion: 3, publishedAt: "2026-12-27T09:30:00.000Z", publishedBy: "owner",
    structurePath: ["Science", "Chapter 2", "Cell structure"], sources,
    approvedActivityLinks: [{ id: "link-1", lessonId: lesson.id, activityBookId: "activity-book", studentBookId: "student-book", studentSourceId: "student-pdf-2026",
      sourceId: "activity-pdf-2026", itemId: "exercise-7", title: "Cell parts practice",
      pageStart: 18, pageEnd: 19, approvedBy: "owner", approvedAt: "2026-12-27T09:20:00.000Z" }],
    speechManifest: speechApi.reconcileSpeechAssetManifest(lesson.id, speechApi.collectLessonSpeechLines(lesson)),
    ...overrides,
  };
}
test("builds a read-only release package with approved source evidence and activity links", () => {
  const result = releaseApi.buildCurriculumReleasePackage(input());
  assert.equal(result.ok, true);
  assert.equal(result.package.schemaVersion, "rander-curriculum-release/1.0");
  assert.equal(result.package.approvedActivityLinks[0].itemId, "exercise-7");
  assert.equal(result.package.runtimePolicy.allowOnDemandSpeechGeneration, false);
  assert.equal(releaseApi.validateCurriculumReleasePackage(result.package), true);
});
test("does not require audio production before lesson publication", () => {
  const result = releaseApi.buildCurriculumReleasePackage(input());
  assert.equal(result.ok, true);
  assert.ok(result.package.speechManifest.entries.every((entry) => entry.status === "pending"));
});
test("rejects draft or unreviewed lesson content", () => {
  const result = releaseApi.buildCurriculumReleasePackage(input({
    lesson: { ...lesson, status: "draft", review: { required: true } },
  }));
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.code === "lesson-not-published"));
  assert.ok(result.issues.some((issue) => issue.code === "missing-owner-review"));
});
test("rejects missing source pages and edition or book-role mismatches", () => {
  const changed = { ...lesson, blocks: [{ ...lesson.blocks[0], citations: [
    { ...lesson.blocks[0].citations[0], pageNumber: 99, edition: "2025", bookRole: "activity" },
  ] }] };
  const result = releaseApi.buildCurriculumReleasePackage(input({ lesson: changed }));
  assert.equal(result.ok, false);
  const codes = result.issues.map((issue) => issue.code);
  assert.ok(codes.includes("citation-page-missing"));
  assert.ok(codes.includes("citation-edition-mismatch"));
  assert.ok(codes.includes("citation-role-mismatch"));
});
test("blocks publishing when any source has pending or restricted rights", () => {
  const restricted = sources.map((source) => source.textbookId === "student-book"
    ? { ...source, rightsStatus: "pending" } : source);
  const result = releaseApi.buildCurriculumReleasePackage(input({ sources: restricted }));
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.code === "source-rights-not-approved"));
});
test("rejects activity links that point to an unrelated book or unsupported source role", () => {
  const badLinks = [{ ...input().approvedActivityLinks[0], activityBookId: "wrong-book" }];
  const result = releaseApi.buildCurriculumReleasePackage(input({ approvedActivityLinks: badLinks }));
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.code === "activity-source-mismatch"));
});
test("rejects malformed speech manifest and never enables live synthesis", () => {
  const result = releaseApi.buildCurriculumReleasePackage(input({
    speechManifest: { schemaVersion: "rander-speech-manifest/1.0", lessonId: "other", entries: [], staleEntries: [] },
  }));
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.code === "invalid-speech-manifest"));
});

test("rejects activity source ranges that extend beyond the recorded page inventory", () => {
  const link = { ...input().approvedActivityLinks[0], pageEnd: 20 };
  const result = releaseApi.buildCurriculumReleasePackage(input({ approvedActivityLinks: [link] }));
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.code === "activity-source-mismatch"));
});

test("rejects activity IDs or titles that are not present in the extracted activity source manifest", () => {
  const link = { ...input().approvedActivityLinks[0], itemId: "invented-exercise" };
  const result = releaseApi.buildCurriculumReleasePackage(input({ approvedActivityLinks: [link] }));
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.code === "activity-item-not-in-source"));
});
test("blocks release when lesson quality gates report uncited or low-confidence content", () => {
  const changed = { ...lesson, blocks: [{ ...lesson.blocks[0], citations: [] }] };
  const result = releaseApi.buildCurriculumReleasePackage(input({ lesson: changed }));
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.code === "lesson-quality-blocker"));
});

test("rejects modified lesson content when the immutable release fingerprint is unchanged", () => {
  const built = releaseApi.buildCurriculumReleasePackage(input());
  assert.equal(built.ok, true);
  const tampered = structuredClone(built.package);
  tampered.lesson.title = "Altered after publication";
  assert.equal(releaseApi.validateCurriculumReleasePackage(tampered), false);
});
test("rejects modified activity provenance even when the link still looks structurally valid", () => {
  const built = releaseApi.buildCurriculumReleasePackage(input());
  assert.equal(built.ok, true);
  const tampered = structuredClone(built.package);
  tampered.approvedActivityLinks[0].pageStart = 19;
  assert.equal(releaseApi.validateCurriculumReleasePackage(tampered), false);
});
test("rejects imported release packages with unapproved audio references", () => {
  const built = releaseApi.buildCurriculumReleasePackage(input());
  assert.equal(built.ok, true);
  const tampered = structuredClone(built.package);
  tampered.speechManifest.entries[0].status = "approved";
  tampered.speechManifest.entries[0].audioAssetRef = "";
  assert.equal(releaseApi.validateCurriculumReleasePackage(tampered), false);
});

test("rejects an Activity Book whose declared linkedBookId points to another Student Book", () => {
  const mismatched = sources.map((source) => source.role === "activity"
    ? { ...source, linkedBookId: "unrelated-student-book" } : source);
  const result = releaseApi.buildCurriculumReleasePackage(input({ sources: mismatched }));
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((issue) => issue.code === "activity-source-mismatch"));
});
test("rejects duplicate source pages and duplicate extracted activity item IDs", () => {
  const duplicatePages = sources.map((source) => source.role === "student"
    ? { ...source, pageNumbers: [12, 12] } : source);
  assert.equal(releaseApi.buildCurriculumReleasePackage(input({ sources: duplicatePages })).ok, false);
  const duplicateItems = sources.map((source) => source.role === "activity"
    ? { ...source, activityItems: [...source.activityItems, source.activityItems[0]] } : source);
  assert.equal(releaseApi.buildCurriculumReleasePackage(input({ sources: duplicateItems })).ok, false);
});
