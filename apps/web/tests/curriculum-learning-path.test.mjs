import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const api = await loadTypeScriptModule(new URL("../src/lib/curriculum-learning-path.ts", import.meta.url));

function node(skillId, order, prerequisiteSkillKeys = [], overrides = {}) {
  const skillKey = "key-" + skillId;
  return {
    skillKey, skillId, subjectId: "biology", curriculumId: "iraq-national",
    textbookEditionId: "2026", lessonId: "official-lesson-" + skillId,
    title: "عنوان من الكتاب: " + skillId, order, prerequisiteSkillKeys, ...overrides,
  };
}

function card(item, status = "not-started", overrides = {}) {
  return {
    key: item.skillKey, skillId: item.skillId, subjectId: item.subjectId,
    curriculumId: item.curriculumId, textbookEditionId: item.textbookEditionId,
    displayName: item.skillId,
    progress: {
      skillId: item.skillId, status, totalAttempts: status === "not-started" ? 0 : 2,
      independentAttempts: 1, independentCorrect: 1, assistedCorrect: 0,
      incorrect: 0, pendingReview: 0, distinctIndependentStudyDays: 1,
      masteryEvidence: {
        requiredIndependentCorrect: 3, observedIndependentCorrect: 1,
        requiredStudyDays: 2, observedStudyDays: 1,
        lastThreeIndependentAttemptsCorrect: false,
      },
    },
    latestAttempt: {}, nextReviewAt: "2026-12-27T10:00:00.000Z",
    reviewDue: true, ...overrides,
  };
}

test("unlocks the next textbook lesson only after all explicit prerequisites are mastered", () => {
  const basics = node("cell-basics", 1);
  const membrane = node("cell-membrane", 2, [basics.skillKey]);
  const transport = node("cell-transport", 3, [basics.skillKey, membrane.skillKey]);
  const plan = api.buildCurriculumLearningPath([transport, membrane, basics], [
    card(basics, "mastered"),
    card(membrane, "practicing"),
    card(transport),
  ]);
  assert.equal(plan.status, "ready");
  assert.equal(plan.completedCount, 1);
  assert.equal(plan.activeCount, 1);
  assert.equal(plan.lockedCount, 1);
  assert.equal(plan.items.find((item) => item.skillKey === transport.skillKey).unmetPrerequisiteKeys[0], membrane.skillKey);
  assert.equal(plan.nextLesson.lessonId, membrane.lessonId);
});

test("does not unlock downstream content from assisted or provisional prerequisite success", () => {
  const first = node("fractions", 1);
  const second = node("equivalent-fractions", 2, [first.skillKey]);
  const plan = api.buildCurriculumLearningPath([first, second], [card(first, "provisional")]);
  assert.equal(plan.items[1].status, "locked");
  assert.equal(plan.nextLesson.lessonId, first.lessonId);
});

test("keeps progress isolated by subject, curriculum and textbook edition", () => {
  const item = node("photosynthesis", 1);
  const wrongScope = card(item, "mastered", { textbookEditionId: "2025" });
  const plan = api.buildCurriculumLearningPath([item], [wrongScope]);
  assert.equal(plan.items[0].status, "available");
  assert.equal(plan.nextLesson.textbookEditionId, "2026");
});

test("rejects duplicate curriculum skill keys instead of choosing an arbitrary lesson", () => {
  const first = node("same", 1);
  const second = node("same", 2, [], { lessonId: "different-lesson" });
  const plan = api.buildCurriculumLearningPath([first, second], []);
  assert.equal(plan.duplicateNodeCount, 2);
  assert.equal(plan.items.length, 0);
  assert.equal(plan.status, "blocked");
});

test("rejects nodes with missing prerequisite definitions", () => {
  const item = node("advanced", 1, ["missing-prerequisite"]);
  const plan = api.buildCurriculumLearningPath([item], []);
  assert.equal(plan.items.length, 0);
  assert.equal(plan.invalidNodeCount, 1);
});

test("rejects cyclic prerequisite graphs rather than silently opening lessons", () => {
  const first = node("first", 1, ["key-second"]);
  const second = node("second", 2, ["key-first"]);
  const plan = api.buildCurriculumLearningPath([first, second], []);
  assert.equal(plan.items.length, 0);
  assert.equal(plan.invalidNodeCount, 2);
  assert.equal(plan.status, "blocked");
});

test("marks a fully mastered path complete and has no next lesson", () => {
  const first = node("one", 1);
  const second = node("two", 2, [first.skillKey]);
  const plan = api.buildCurriculumLearningPath([first, second], [
    card(first, "mastered"), card(second, "mastered"),
  ]);
  assert.equal(plan.status, "completed");
  assert.equal(plan.completedCount, 2);
  assert.equal(plan.nextLesson, null);
});

test("fails closed on malformed nodes and duplicate progress records", () => {
  const item = node("safe", 1);
  const malformed = { ...node("bad", 2), order: -1 };
  const plan = api.buildCurriculumLearningPath([item, malformed], [
    card(item, "mastered"), card(item, "mastered"),
  ]);
  assert.equal(plan.invalidNodeCount, 1);
  assert.equal(plan.items[0].status, "available");
});


test("filters nodes outside the explicitly selected curriculum", () => {
  const official = node("official", 1);
  const foreign = node("foreign", 2, [], { curriculumId: "unselected-curriculum" });
  const plan = api.buildCurriculumLearningPath([official, foreign], [], {
    curriculumId: "iraq-national",
  });
  assert.equal(plan.items.length, 1);
  assert.equal(plan.items[0].skillId, "official");
  assert.equal(plan.invalidNodeCount, 1);
});


test("propagates a missing prerequisite block to every dependent lesson", () => {
  const first = node("first", 1, ["missing"]);
  const second = node("second", 2, [first.skillKey]);
  const third = node("third", 3, [second.skillKey]);
  const plan = api.buildCurriculumLearningPath([first, second, third], []);
  assert.equal(plan.items.length, 0);
  assert.equal(plan.invalidNodeCount, 3);
  assert.equal(plan.status, "blocked");
});


test("validates long prerequisite chains without recursive stack growth", () => {
  const nodes = [];
  for (let index = 0; index < 5000; index++) {
    const skillId = "long-" + index;
    const prerequisite = index === 0 ? [] : ["key-long-" + (index - 1)];
    nodes.push(node(skillId, index, prerequisite));
  }
  const plan = api.buildCurriculumLearningPath(nodes, []);
  assert.equal(plan.items.length, 5000);
  assert.equal(plan.invalidNodeCount, 0);
  assert.equal(plan.nextLesson.skillId, "long-0");
});


test("malformed mastery cards cannot unlock dependent curriculum lessons", () => {
  const first = node("unverified", 1);
  const second = node("dependent", 2, [first.skillKey]);
  const forgedMastery = card(first, "mastered", {
    progress: { status: "mastered", totalAttempts: "many" },
  });
  const plan = api.buildCurriculumLearningPath([first, second], [forgedMastery]);
  assert.equal(plan.items[0].status, "available");
  assert.equal(plan.items[1].status, "locked");
  assert.equal(plan.nextLesson.lessonId, first.lessonId);
});
