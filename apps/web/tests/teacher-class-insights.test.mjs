import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const engine = await loadTypeScriptModule(new URL("../src/lib/teacher-class-insights.ts", import.meta.url));
const now = "2026-12-27T12:00:00.000Z";
const skill = (status, overrides = {}) => ({
  skillKey: '["official-curriculum","science","grade-1","edition-1","cells"]',
  skillId: "cells", skillTitle: "أجزاء الخلية", subjectId: "science",
  curriculumId: "grade-1", textbookEditionId: "edition-1", lessonIds: ["lesson-1"],
  status, evidence: {
    attempts: 3, independentAttempts: 3, independentCorrect: status === "practice-needed" ? 0 : 2,
    independentIncorrect: status === "practice-needed" ? 2 : 0, incorrectAttempts: status === "practice-needed" ? 2 : 0,
    assistedAttempts: 0, unresolvedReviews: status === "needs-teacher-review" ? 1 : 0,
    distinctQuestionIds: 3, sourceBlockIds: ["exercise-1"], attemptEventIds: ["a1"], latestItemEventIds: ["a1"]
  }, latestAttemptAt: now, masteryAssessment: null,
  masteryEvidenceStatus: status === "needs-teacher-review" ? "pending-teacher-review" : "available",
  nextAction: status === "needs-teacher-review" ? "teacher-review" : "revisit-source-lesson",
  ...overrides
});
const report = (learnerId, status, overrides = {}) => ({
  schemaVersion: "learner-skill-intelligence/1.0", learnerId, generatedAt: now,
  contentScope: "official-curriculum",
  summary: { registeredSkills: 1, startedSkills: 1, demonstratedSkills: 0, skillsNeedingReview: 0,
    skillsNeedingPractice: 0, acceptedLedgers: 1, rejectedLedgers: 0, ignoredEvents: 0, unmappedAttempts: 0 },
  skills: [skill(status)], issues: [], ...overrides
});

test("flags a class-wide skill concern only when cohort and concern thresholds are met", () => {
  const result = engine.buildTeacherClassInsights({
    classId: "class-1", now, contentScope: "official-curriculum",
    learnerReports: [report("s1", "practice-needed"), report("s2", "practice-needed"),
      report("s3", "demonstrated"), report("s4", "not-started")]
  });
  assert.equal(result.summary.learnersIncluded, 4);
  assert.equal(result.summary.classSupportSkills, 1);
  assert.equal(result.skills[0].patternStatus, "class-support-needed");
  assert.deepEqual(result.skills[0].learnerIdsNeedingPractice, ["s1", "s2"]);
  assert.deepEqual(result.skills[0].sourceBlockIds, ["exercise-1"]);
});

test("does not label a small cohort as a class-wide learning problem", () => {
  const result = engine.buildTeacherClassInsights({
    classId: "class-1", now, contentScope: "official-curriculum",
    learnerReports: [report("s1", "practice-needed"), report("s2", "practice-needed")]
  });
  assert.equal(result.skills[0].patternStatus, "insufficient-cohort");
  assert.equal(result.summary.classSupportSkills, 0);
});

test("keeps human review cases separate and exposes an evidence-linked review queue", () => {
  const result = engine.buildTeacherClassInsights({
    classId: "class-1", now, contentScope: "official-curriculum",
    learnerReports: [report("s1", "needs-teacher-review"), report("s2", "demonstrated"), report("s3", "not-started")]
  });
  assert.equal(result.summary.unresolvedReviewCases, 1);
  assert.equal(result.reviewQueue.length, 1);
  assert.equal(result.reviewQueue[0].learnerId, "s1");
  assert.deepEqual(result.reviewQueue[0].sourceBlockIds, ["exercise-1"]);
});

test("rejects reports from a different content scope", () => {
  const result = engine.buildTeacherClassInsights({
    classId: "class-1", now, contentScope: "official-curriculum",
    learnerReports: [report("s1", "practice-needed", { contentScope: "learner-upload" })]
  });
  assert.equal(result.summary.learnersIncluded, 0);
  assert.equal(result.summary.learnersExcluded, 1);
});

test("excludes all copies when a learner identity appears more than once", () => {
  const result = engine.buildTeacherClassInsights({
    classId: "class-1", now, contentScope: "official-curriculum",
    learnerReports: [report("s1", "practice-needed"), report("s1", "demonstrated"),
      report("s1", "needs-teacher-review"), report("s2", "not-started")]
  });
  assert.equal(result.summary.learnersIncluded, 1);
  assert.equal(result.summary.excludedDuplicateLearners, 1);
  assert.equal(result.summary.unresolvedReviewCases, 0);
});

test("rejects invalid cohort thresholds", () => {
  const result = engine.buildTeacherClassInsights({
    classId: "class-1", now, contentScope: "official-curriculum",
    learnerReports: [], minimumLearnersForPattern: 1
  });
  assert.ok(result.issues.length > 0);
});

test("rejects a skill whose key does not match its curriculum identity", () => {
  const malformed = report("s1", "practice-needed");
  malformed.skills[0].skillKey = "same-skill-id-from-another-edition";
  const result = engine.buildTeacherClassInsights({
    classId: "class-1", now, contentScope: "official-curriculum",
    learnerReports: [malformed, report("s2", "not-started"), report("s3", "not-started")]
  });
  assert.equal(result.skills[0].learnersNeedingPractice, 0);
  assert.ok(result.issues.length > 0);
});

test("rejects negative or fractional evidence counters", () => {
  const malformed = report("s1", "practice-needed");
  malformed.skills[0].evidence.independentCorrect = -1;
  const result = engine.buildTeacherClassInsights({
    classId: "class-1", now, contentScope: "official-curriculum",
    learnerReports: [malformed]
  });
  assert.equal(result.skills.length, 0);
  assert.ok(result.issues.length > 0);
});

test("rejects reports with an unsupported schema version", () => {
  const malformed = report("s1", "practice-needed", { schemaVersion: "legacy/0.1" });
  const result = engine.buildTeacherClassInsights({
    classId: "class-1", now, contentScope: "official-curriculum",
    learnerReports: [malformed]
  });
  assert.equal(result.summary.learnersIncluded, 0);
  assert.equal(result.summary.learnersExcluded, 1);
});
