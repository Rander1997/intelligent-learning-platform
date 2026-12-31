import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const api = await loadTypeScriptModule(new URL("../src/lib/learner-skill-intelligence.ts", import.meta.url));
const now = "2026-12-27T12:00:00.000Z";
const registry = [
  { itemId: "q1", lessonId: "lesson-1", learnerScope: "official-curriculum", subjectId: "biology",
    curriculumId: "iraq-national", textbookEditionId: "2026", skillId: "cell-structure",
    skillTitle: "تركيب الخلية", lessonTitle: "الخلية", sourceBlockIds: ["exercise-a"], status: "approved" },
  { itemId: "q2", lessonId: "lesson-1", learnerScope: "official-curriculum", subjectId: "biology",
    curriculumId: "iraq-national", textbookEditionId: "2026", skillId: "cell-structure",
    skillTitle: "تركيب الخلية", lessonTitle: "الخلية", sourceBlockIds: ["exercise-b"], status: "published" },
  { itemId: "q4", lessonId: "lesson-1", learnerScope: "official-curriculum", subjectId: "biology",
    curriculumId: "iraq-national", textbookEditionId: "2026", skillId: "cell-structure",
    skillTitle: "تركيب الخلية", lessonTitle: "الخلية", sourceBlockIds: ["exercise-transfer"], status: "approved" },
  { itemId: "q3", lessonId: "lesson-2", learnerScope: "official-curriculum", subjectId: "biology",
    curriculumId: "iraq-national", textbookEditionId: "2026", skillId: "cell-division",
    skillTitle: "انقسام الخلية", lessonTitle: "انقسام الخلية", sourceBlockIds: ["exercise-c"], status: "approved" },
];
const scope = { learnerId: "student-1", lessonId: "lesson-1", contentScope: "official-curriculum", now };
function event(id, sequence, itemId, result = "correct", assistance = "none", sourceBlockIds = [itemId === "q1" ? "exercise-a" : itemId === "q4" ? "exercise-transfer" : "exercise-b"]) {
  const time = new Date(Date.parse("2026-12-27T10:00:00.000Z") + sequence * 1000).toISOString();
  return { schemaVersion: "learning-progress-event/1.0", eventId: id, sequence,
    learnerId: "student-1", lessonId: "lesson-1", contentScope: "official-curriculum",
    actorId: "student-1", actorRole: "learner", occurredAt: time, recordedAt: time,
    eventType: "assessment-attempt-recorded",
    payload: { itemId, result, assistance, sourceBlockIds } };
}
function ledgerWith(events) {
  return { schemaVersion: "learning-progress-ledger/1.0", learnerId: "student-1",
    lessonId: "lesson-1", contentScope: "official-curriculum", events };
}

test("calculates long-term mastery only when retrieval, transfer and activity modes are explicitly recorded", () => {
  const dates = ["2026-12-01T10:00:00.000Z","2026-12-09T10:00:00.000Z","2026-12-10T10:00:00.000Z","2026-12-11T10:00:00.000Z","2026-12-12T10:00:00.000Z","2026-12-13T10:00:00.000Z"];
  const modes = ["retrieval","retrieval","practice","transfer","practice","practice"];
  const events = dates.map((occurredAt, index) => ({
    ...event("mastery-" + index, index + 1, index === 3 ? "q4" : index % 2 === 0 ? "q1" : "q2"),
    occurredAt,
    recordedAt: new Date(Date.parse(occurredAt) + 1000).toISOString(),
    payload: { ...event("mastery-" + index, index + 1, index === 3 ? "q4" : index % 2 === 0 ? "q1" : "q2").payload,
      learningMode: modes[index], responseTimeMs: 12000, selfConfidence: 0.8 },
  }));
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledgerWith(events)], assessmentRegistry: registry });
  const skill = result.skills.find((item) => item.skillId === "cell-structure");
  assert.equal(skill.masteryEvidenceStatus, "available");
  assert.equal(skill.masteryAssessment.level, "mastered");
  assert.equal(skill.masteryAssessment.delayedRetrievalCount, 2);
  assert.equal(skill.masteryAssessment.transferAttemptCount, 1);
  assert.equal(skill.masteryAssessment.independentAttemptCount, 6);
});

test("repeated attempts on one question cannot unlock the long-term mastery model", () => {
  const dates = ["2026-12-01T10:00:00.000Z","2026-12-09T10:00:00.000Z","2026-12-10T10:00:00.000Z","2026-12-11T10:00:00.000Z","2026-12-12T10:00:00.000Z"];
  const modes = ["retrieval","retrieval","practice","transfer","practice"];
  const events = dates.map((occurredAt, index) => ({
    ...event("repeat-" + index, index + 1, "q1"),
    occurredAt, recordedAt: new Date(Date.parse(occurredAt) + 1000).toISOString(),
    payload: { ...event("repeat-" + index, index + 1, "q1").payload, learningMode: modes[index] },
  }));
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledgerWith(events)], assessmentRegistry: registry });
  const skill = result.skills.find((item) => item.skillId === "cell-structure");
  assert.equal(skill.masteryAssessment, null);
  assert.equal(skill.masteryEvidenceStatus, "insufficient-question-diversity");
});

test("does not infer retrieval or transfer when older ledger events lack explicit learning mode", () => {
  const ledger = ledgerWith([event("legacy-1", 1, "q1"), event("legacy-2", 2, "q2")]);
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledger], assessmentRegistry: registry });
  const skill = result.skills.find((item) => item.skillId === "cell-structure");
  assert.equal(skill.masteryAssessment, null);
  assert.equal(skill.masteryEvidenceStatus, "missing-learning-mode");
});

test("creates a subject-neutral skill dashboard from approved source-linked items", () => {
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledgerWith([])], assessmentRegistry: registry });
  assert.equal(result.skills.length, 2);
  assert.equal(result.skills.find((skill) => skill.skillId === "cell-structure").status, "not-started");
  assert.equal(result.summary.registeredSkills, 2);
});

test("two distinct correct questions alone do not establish demonstrated mastery", () => {
  const ledger = ledgerWith([
    event("attempt-1", 1, "q1"),
    event("attempt-2", 2, "q2"),
  ]);
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledger], assessmentRegistry: registry });
  const skill = result.skills.find((item) => item.skillId === "cell-structure");
  assert.equal(skill.status, "emerging");
  assert.equal(skill.masteryEvidenceStatus, "missing-learning-mode");
  assert.equal(skill.evidence.distinctQuestionIds, 2);
  assert.deepEqual(skill.evidence.attemptEventIds, ["attempt-1", "attempt-2"]);
});

test("question identity is scoped by lesson when item IDs are reused", () => {
  const secondLessonItem = { ...registry[0], lessonId: "lesson-2", sourceBlockIds: ["exercise-x"] };
  const secondLessonEvent = { ...event("lesson-2-attempt", 1, "q1", "correct", "none", ["exercise-x"]),
    lessonId: "lesson-2" };
  const secondLessonLedger = { ...ledgerWith([secondLessonEvent]), lessonId: "lesson-2" };
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum",
    ledgers: [ledgerWith([event("lesson-1-attempt", 1, "q1")]), secondLessonLedger],
    assessmentRegistry: [...registry, secondLessonItem] });
  const skill = result.skills.find((item) => item.skillId === "cell-structure");
  assert.equal(skill.evidence.distinctQuestionIds, 2);
  assert.equal(skill.status, "emerging");
});

test("demonstrated status requires the learner model's repeated independent evidence threshold", () => {
  const events = [1, 2, 3, 4].map((sequence) => ({
    ...event("independent-" + sequence, sequence, sequence % 2 ? "q1" : "q2"),
    payload: { ...event("independent-" + sequence, sequence, sequence % 2 ? "q1" : "q2").payload,
      learningMode: "practice" },
  }));
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledgerWith(events)], assessmentRegistry: registry });
  const skill = result.skills.find((item) => item.skillId === "cell-structure");
  assert.equal(skill.masteryAssessment.level, "proficient");
  assert.equal(skill.status, "demonstrated");
});

test("a historical independent failure cannot be hidden by a later correct retry", () => {
  const events = [
    event("wrong-first", 1, "q1", "incorrect"),
    event("corrected-q1", 2, "q1", "correct"),
    event("correct-q2", 3, "q2", "correct"),
  ].map((item) => ({ ...item, payload: { ...item.payload, learningMode: "practice" } }));
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledgerWith(events)], assessmentRegistry: registry });
  const skill = result.skills.find((item) => item.skillId === "cell-structure");
  assert.equal(skill.masteryAssessment.level, "needs-review");
  assert.equal(skill.status, "practice-needed");
});

test("assisted answers do not count as independent mastery evidence", () => {
  const ledger = ledgerWith([
    event("attempt-1", 1, "q1", "correct", "hint"),
    event("attempt-2", 2, "q2", "correct", "guided"),
  ]);
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledger], assessmentRegistry: registry });
  const skill = result.skills.find((item) => item.skillId === "cell-structure");
  assert.equal(skill.status, "emerging");
  assert.equal(skill.evidence.independentCorrect, 0);
  assert.equal(skill.evidence.assistedAttempts, 2);
});

test("independent incorrect evidence routes the learner back to the source lesson", () => {
  const ledger = ledgerWith([event("attempt-1", 1, "q1", "incorrect")]);
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledger], assessmentRegistry: registry });
  const skill = result.skills.find((item) => item.skillId === "cell-structure");
  assert.equal(skill.status, "practice-needed");
  assert.equal(skill.nextAction, "revisit-source-lesson");
});

test("unresolved teacher review takes precedence over provisional performance", () => {
  let ledger = ledgerWith([{ ...event("attempt-1", 1, "q1", "needs-review"), actorId: "grader-1", actorRole: "system" }]);
  const reviewTime = "2026-12-27T10:00:03.000Z";
  ledger.events.push({ schemaVersion: "learning-progress-event/1.0", eventId: "review-1", sequence: 2,
    learnerId: "student-1", lessonId: "lesson-1", contentScope: "official-curriculum",
    actorId: "teacher-1", actorRole: "teacher", occurredAt: reviewTime, recordedAt: reviewTime,
    eventType: "teacher-review-recorded", payload: { targetEventId: "attempt-1", decision: "needs-review" } });
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledger], assessmentRegistry: registry });
  const skill = result.skills.find((item) => item.skillId === "cell-structure");
  assert.equal(skill.status, "needs-teacher-review");
  assert.equal(skill.nextAction, "teacher-review");
});

test("a later learner answer cannot silently clear an unresolved teacher review", () => {
  const ledger = ledgerWith([
    { ...event("needs-review-1", 1, "q1", "needs-review"), actorId: "grader-1", actorRole: "system" },
    event("later-answer", 2, "q1", "correct"),
  ]);
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledger], assessmentRegistry: registry });
  const skill = result.skills.find((item) => item.skillId === "cell-structure");
  assert.equal(skill.status, "needs-teacher-review");
  assert.equal(skill.evidence.unresolvedReviews, 1);
  assert.equal(skill.nextAction, "teacher-review");
});

test("rejects mismatched learner, tampered ledger and duplicate lesson snapshots", () => {
  const valid = ledgerWith([event("attempt-1", 1, "q1")]);
  const tampered = { ...valid, events: [{ ...valid.events[0], sequence: 4 }] };
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [
      { ...valid, learnerId: "student-2" }, tampered, valid, valid,
    ], assessmentRegistry: registry });
  assert.equal(result.summary.acceptedLedgers, 1);
  assert.equal(result.summary.rejectedLedgers, 3);
  assert.equal(result.skills.find((skill) => skill.skillId === "cell-structure").evidence.attempts, 1);
});

test("unregistered questions and source mismatches cannot contribute to skill evidence", () => {
  const ledger = ledgerWith([
    event("attempt-1", 1, "unknown-question"),
    event("attempt-2", 2, "q1", "correct", "none", ["foreign-source"]),
  ]);
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledger], assessmentRegistry: registry });
  assert.equal(result.summary.unmappedAttempts, 2);
  assert.equal(result.skills.find((skill) => skill.skillId === "cell-structure").evidence.attempts, 0);
});

test("keeps personal uploads and official curriculum evidence in separate dashboards", () => {
  const personal = { ...registry[0], learnerScope: "learner-upload" };
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "learner-upload", ledgers: [], assessmentRegistry: [personal, ...registry] });
  assert.equal(result.skills.length, 1);
  assert.equal(result.skills[0].curriculumId, "iraq-national");
  assert.equal(result.skills[0].status, "not-started");
});

test("rejects invalid dashboard scope and malformed approved registry records", () => {
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [], assessmentRegistry: [
      { ...registry[0], sourceBlockIds: [] },
    ] });
  assert.equal(result.skills.length, 0);
  assert.ok(result.issues.length > 0);
  const invalid = api.buildLearnerSkillIntelligence({ learnerId: "", now,
    contentScope: "official-curriculum", ledgers: [], assessmentRegistry: registry });
  assert.equal(invalid.skills.length, 0);
  assert.ok(invalid.issues.length > 0);
});

test("does not let passive lesson or scene events create skill mastery", () => {
  const scene = { schemaVersion: "learning-progress-event/1.0", eventId: "scene-1", sequence: 1,
    learnerId: "student-1", lessonId: "lesson-1", contentScope: "official-curriculum",
    actorId: "student-1", actorRole: "learner", occurredAt: "2026-12-27T10:00:01.000Z",
    recordedAt: "2026-12-27T10:00:01.000Z", eventType: "scene-viewed",
    payload: { sceneId: "scene-a", sourceBlockIds: ["explanation-1"] } };
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledgerWith([scene])], assessmentRegistry: registry });
  assert.equal(result.skills.find((skill) => skill.skillId === "cell-structure").status, "not-started");
  assert.equal(result.summary.ignoredEvents, 1);
});

test("repeating one question cannot substitute for evidence across distinct questions", () => {
  const ledger = ledgerWith([
    event("attempt-1", 1, "q1"),
    event("attempt-2", 2, "q1"),
  ]);
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledger], assessmentRegistry: registry });
  const skill = result.skills.find((item) => item.skillId === "cell-structure");
  assert.equal(skill.status, "emerging");
  assert.equal(skill.evidence.distinctQuestionIds, 1);
});

test("assisted incorrect responses still request practice without counting as independent failure", () => {
  const ledger = ledgerWith([event("attempt-1", 1, "q1", "incorrect", "hint")]);
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledger], assessmentRegistry: registry });
  const skill = result.skills.find((item) => item.skillId === "cell-structure");
  assert.equal(skill.status, "practice-needed");
  assert.equal(skill.evidence.independentIncorrect, 0);
  assert.equal(skill.evidence.incorrectAttempts, 1);
});

test("a later independent correction supersedes an older incorrect answer for the same item", () => {
  const ledger = ledgerWith([
    event("attempt-wrong", 1, "q1", "incorrect"),
    event("attempt-corrected", 2, "q1", "correct"),
    event("attempt-q2", 3, "q2", "correct"),
  ]);
  const result = api.buildLearnerSkillIntelligence({ learnerId: "student-1", now,
    contentScope: "official-curriculum", ledgers: [ledger], assessmentRegistry: registry });
  const skill = result.skills.find((item) => item.skillId === "cell-structure");
  assert.equal(skill.status, "emerging");
  assert.equal(skill.masteryEvidenceStatus, "missing-learning-mode");
  assert.equal(skill.evidence.attempts, 3);
  assert.equal(skill.evidence.distinctQuestionIds, 2);
  assert.deepEqual(skill.evidence.latestItemEventIds, ["attempt-corrected", "attempt-q2"]);
});
