import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const api = await loadTypeScriptModule(new URL("../src/lib/learner-remediation-runtime.ts", import.meta.url));

const graph = {
  schemaVersion: "skill-dependency-graph/1.0", graphId: "biology-v1",
  contentScope: "official-curriculum", subjectId: "biology", curriculumId: "iraq",
  textbookEditionId: "2026",
  nodes: [{ skillId: "cells", title: "الخلايا", lessonIds: ["lesson-cells"], sourceBlockIds: ["block-cells"] }],
  edges: [],
};
const learner = (learnerId = "student-1") => ({
  schemaVersion: "learner-skill-intelligence/1.0", learnerId,
  generatedAt: "2026-12-29T12:00:00.000Z", contentScope: "official-curriculum",
  summary: { registeredSkills: 1, startedSkills: 0, demonstratedSkills: 0, skillsNeedingReview: 0,
    skillsNeedingPractice: 0, acceptedLedgers: 0, rejectedLedgers: 0, ignoredEvents: 0, unmappedAttempts: 0 },
  skills: [], issues: [],
});
const check = {
  itemId: "check-cells", skillId: "cells", lessonId: "lesson-cells",
  sourceBlockId: "block-cells", citationKeys: ["book:p4"],
  contentScope: "official-curriculum", subjectId: "biology", curriculumId: "iraq",
  textbookEditionId: "2026", approvalStatus: "approved",
};
const input = (overrides = {}) => ({
  learnerId: "student-1", learner: learner(), graph, targetSkillIds: ["cells"],
  assets: [], independentChecks: [check], ...overrides,
});

test("turns a baseline skill gap into an approved independent-check step", () => {
  const source = input();
  const result = api.createLearnerRemediationRuntime(source);
  assert.equal(result.accepted, true);
  assert.equal(result.analysis.recommendations[0].reason, "baseline-assessment-needed");
  assert.equal(result.plan.status, "ready");
  assert.equal(result.plan.steps.length, 1);
  assert.equal(result.plan.steps[0].itemId, "check-cells");
  assert.equal(api.isLearnerRemediationRuntimeSafe(result, source), true);
});

test("rejects learner identity mismatch before creating a plan", () => {
  const result = api.createLearnerRemediationRuntime(input({ learner: learner("student-2") }));
  assert.equal(result.accepted, false);
  assert.equal(result.plan, null);
});

test("rejects an unknown target skill without fabricating a remedial path", () => {
  const source = input({ targetSkillIds: ["unknown-skill"] });
  const result = api.createLearnerRemediationRuntime(source);
  assert.equal(result.accepted, false);
  assert.equal(result.plan, null);
  assert.ok(result.issues.length > 0);
});

test("preserves partial readiness when a skill has no approved independent check", () => {
  const source = input({ independentChecks: [] });
  const result = api.createLearnerRemediationRuntime(source);
  assert.equal(result.accepted, true);
  assert.equal(result.plan.status, "partially-ready");
  assert.equal(result.plan.summary.skillsMissingIndependentChecks, 1);
});

test("detects tampering with the diagnosis or generated remediation plan", () => {
  const source = input();
  const result = api.createLearnerRemediationRuntime(source);
  assert.equal(api.isLearnerRemediationRuntimeSafe({ ...result, issues: ["tampered"] }, source), false);
  assert.equal(api.isLearnerRemediationRuntimeSafe({ ...result, plan: null }, source), false);
});
