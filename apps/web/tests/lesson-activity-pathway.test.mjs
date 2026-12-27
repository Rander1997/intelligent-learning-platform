import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const speechApi = await loadTypeScriptModule(new URL("../src/lib/lesson-speech-manifest.ts", import.meta.url));
const releaseApi = await loadTypeScriptModule(new URL("../src/lib/curriculum-release-package.ts", import.meta.url));
const pathwayApi = await loadTypeScriptModule(new URL("../src/lib/lesson-activity-pathway.ts", import.meta.url));
const lesson = {
  schemaVersion: "universal-lesson/1.0", id: "biology-cell", status: "published", title: "Cell structure",
  curriculum: { countryCode: "IQ", curriculumId: "national", gradeId: "g1", subjectId: "biology",
    subjectTitle: "Biology", language: "en", textbookIds: ["student-book"] },
  learningObjectives: ["Identify cell structures"], capabilities: ["explanation", "practice"],
  blocks: [{ id: "cell-explanation", type: "explanation", title: "Cell", body: "The cell is the basic unit of life.",
    citations: [{ sourceId: "student-source", sourceTitle: "Biology Student Book", pageNumber: 10,
      section: "Cells", extractionMethod: "native", bookRole: "student", edition: "2026" }] }],
  review: { required: true, reviewedBy: "owner", reviewedAt: "2026-12-27T09:00:00.000Z" },
};
const sources = [
  { sourceId: "student-source", textbookId: "student-book", role: "student", edition: "2026",
    rightsStatus: "approved", pageNumbers: [10], contentFingerprint: "student-v1" },
  { sourceId: "activity-source", textbookId: "activity-book", linkedBookId: "student-book", role: "activity", edition: "2026",
    rightsStatus: "approved", pageNumbers: [22,23,24,25], contentFingerprint: "activity-v1",
    activityItems: [
      { itemId: "exercise-1", title: "Label the cell", pageStart: 22, pageEnd: 22 },
      { itemId: "exercise-2", title: "Compare cell parts", pageStart: 24, pageEnd: 25 },
    ] },
];
function makeRelease(overrides = {}) {
  const result = releaseApi.buildCurriculumReleasePackage({
    lesson, lessonVersion: 2, publishedAt: "2026-12-27T09:30:00.000Z", publishedBy: "owner",
    structurePath: ["Biology", "Chapter 1", "Cell structure"], sources,
    approvedActivityLinks: [
      { id: "activity-2", lessonId: lesson.id, activityBookId: "activity-book", studentBookId: "student-book", studentSourceId: "student-source", sourceId: "activity-source",
        itemId: "exercise-2", title: "Compare cell parts", pageStart: 24, pageEnd: 25,
        approvedBy: "owner", approvedAt: "2026-12-27T09:20:00.000Z" },
      { id: "activity-1", lessonId: lesson.id, activityBookId: "activity-book", studentBookId: "student-book", studentSourceId: "student-source", sourceId: "activity-source",
        itemId: "exercise-1", title: "Label the cell", pageStart: 22, pageEnd: 22,
        approvedBy: "owner", approvedAt: "2026-12-27T09:20:00.000Z" },
    ],
    speechManifest: speechApi.reconcileSpeechAssetManifest(lesson.id, speechApi.collectLessonSpeechLines(lesson)),
    ...overrides,
  });
  assert.equal(result.ok, true, JSON.stringify(result.issues));
  return result.package;
}
test("builds the exact approved activity pathway in textbook page order", () => {
  const result = pathwayApi.buildLessonActivityPathway(makeRelease());
  assert.equal(result.ok, true);
  assert.deepEqual(result.pathway.items.map((item) => item.id), ["activity-1", "activity-2"]);
  assert.equal(result.pathway.items[0].pageStart, 22);
  assert.equal(result.pathway.recommendedNextItemId, "activity-1");
  assert.equal(result.pathway.sourcePolicy.generatedExercisesAllowed, false);
});
test("never invents an activity when the approved release has no activity links", () => {
  const result = pathwayApi.buildLessonActivityPathway(makeRelease({ approvedActivityLinks: [] }));
  assert.equal(result.ok, true);
  assert.equal(result.pathway.status, "no-approved-activities");
  assert.deepEqual(result.pathway.items, []);
  assert.equal(result.pathway.recommendedNextItemId, undefined);
});
test("recommends the next unfinished item and preserves completed progress", () => {
  const result = pathwayApi.buildLessonActivityPathway(makeRelease(), [
    { activityLinkId: "activity-1", state: "completed", attempts: 2, updatedAt: "2026-12-27T10:00:00.000Z" },
    { activityLinkId: "activity-2", state: "started", attempts: 1, updatedAt: "2026-12-27T10:05:00.000Z" },
  ]);
  assert.equal(result.ok, true);
  assert.equal(result.pathway.completedCount, 1);
  assert.equal(result.pathway.remainingCount, 1);
  assert.equal(result.pathway.recommendedNextItemId, "activity-2");
  assert.equal(result.pathway.items[1].state, "in-progress");
});
test("ignores progress records belonging to other lessons or releases", () => {
  const result = pathwayApi.buildLessonActivityPathway(makeRelease(), [
    { activityLinkId: "some-other-lesson", state: "completed", attempts: 4, updatedAt: "2026-12-27T10:00:00.000Z" },
  ]);
  assert.equal(result.ok, true);
  assert.equal(result.pathway.completedCount, 0);
});
test("rejects duplicate or malformed progress records instead of guessing", () => {
  const duplicate = [
    { activityLinkId: "activity-1", state: "started", attempts: 1, updatedAt: "2026-12-27T10:00:00.000Z" },
    { activityLinkId: "activity-1", state: "completed", attempts: 2, updatedAt: "2026-12-27T10:05:00.000Z" },
  ];
  assert.equal(pathwayApi.buildLessonActivityPathway(makeRelease(), duplicate).ok, false);
  assert.equal(pathwayApi.buildLessonActivityPathway(makeRelease(), [{ activityLinkId: "activity-1", state: "started", attempts: -1, updatedAt: "bad" }]).ok, false);
});
test("rejects tampered release artifacts before constructing learner navigation", () => {
  const release = makeRelease();
  const tampered = structuredClone(release);
  tampered.approvedActivityLinks[0].pageStart = 1;
  const result = pathwayApi.buildLessonActivityPathway(tampered);
  assert.equal(result.ok, false);
});
test("records starts and completion monotonically without inventing attempts", () => {
  const first = pathwayApi.recordLessonActivityAttempt(undefined, {
    activityLinkId: "activity-1", outcome: "started", occurredAt: "2026-12-27T10:00:00.000Z",
  });
  assert.deepEqual(first, { activityLinkId: "activity-1", state: "started", attempts: 1, updatedAt: "2026-12-27T10:00:00.000Z" });
  const completed = pathwayApi.recordLessonActivityAttempt(first, {
    activityLinkId: "activity-1", outcome: "completed", occurredAt: "2026-12-27T10:05:00.000Z",
  });
  assert.equal(completed.state, "completed");
  assert.equal(completed.attempts, 1);
  assert.equal(pathwayApi.recordLessonActivityAttempt(completed, {
    activityLinkId: "activity-1", outcome: "started", occurredAt: "2026-12-27T10:04:00.000Z",
  }), null);
});
test("marks a pathway complete only when every approved activity has a completion record", () => {
  const result = pathwayApi.buildLessonActivityPathway(makeRelease(), [
    { activityLinkId: "activity-1", state: "completed", attempts: 1, updatedAt: "2026-12-27T10:00:00.000Z" },
    { activityLinkId: "activity-2", state: "completed", attempts: 3, updatedAt: "2026-12-27T10:05:00.000Z" },
  ]);
  assert.equal(result.ok, true);
  assert.equal(result.pathway.status, "all-completed");
  assert.equal(result.pathway.recommendedNextItemId, undefined);
});

test("rejects an Activity Book linked to a different Student Book", () => {
  const release = makeRelease();
  const tampered = structuredClone(release);
  tampered.approvedActivityLinks[0].studentBookId = "another-student-book";
  assert.equal(pathwayApi.buildLessonActivityPathway(tampered).ok, false);
});
