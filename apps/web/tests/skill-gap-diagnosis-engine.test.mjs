import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const intelligenceApi = await loadTypeScriptModule(new URL("../src/lib/learner-skill-intelligence.ts", import.meta.url));
const api = await loadTypeScriptModule(new URL("../src/lib/skill-gap-diagnosis-engine.ts", import.meta.url));
const context = { contentScope: "official-curriculum", subjectId: "physics",
  curriculumId: "iraq-national", textbookEditionId: "2026" };
const nodes = [
  { skillId: "fractions", title: "الكسور", lessonIds: ["lesson-f"], sourceBlockIds: ["page-f"] },
  { skillId: "ratios", title: "النسب", lessonIds: ["lesson-r"], sourceBlockIds: ["page-r"] },
  { skillId: "proportionality", title: "التناسب", lessonIds: ["lesson-p"], sourceBlockIds: ["page-p"] },
  { skillId: "motion", title: "الحركة", lessonIds: ["lesson-m"], sourceBlockIds: ["page-m"] },
];
const edges = [
  { prerequisiteSkillId: "fractions", targetSkillId: "ratios", relationship: "required", status: "approved", authoredBy: "curriculum-owner" },
  { prerequisiteSkillId: "ratios", targetSkillId: "proportionality", relationship: "required", status: "approved", authoredBy: "curriculum-owner" },
  { prerequisiteSkillId: "fractions", targetSkillId: "motion", relationship: "supporting", status: "approved", authoredBy: "curriculum-owner" },
];
const graph = { schemaVersion: "skill-dependency-graph/1.0", graphId: "physics-2026-v1", ...context, nodes, edges };
function learner(statuses = {}, contentScope = "official-curriculum") {
  return { schemaVersion: "learner-skill-intelligence/1.0", learnerId: "student-1",
    generatedAt: "2026-12-27T12:00:00.000Z", contentScope,
    summary: { registeredSkills: nodes.length, startedSkills: 0, demonstratedSkills: 0,
      skillsNeedingReview: 0, skillsNeedingPractice: 0, acceptedLedgers: 0, rejectedLedgers: 0,
      ignoredEvents: 0, unmappedAttempts: 0 },
    skills: nodes.map((node) => ({
      skillKey: intelligenceApi.createSkillEvidenceKey({ ...context, skillId: node.skillId,
        learnerScope: contentScope }),
      skillId: node.skillId, skillTitle: node.title, subjectId: context.subjectId,
      curriculumId: context.curriculumId, textbookEditionId: context.textbookEditionId,
      lessonIds: node.lessonIds, status: statuses[node.skillId] ?? "not-started",
      evidence: { attempts: 0, independentAttempts: 0, independentCorrect: 0,
        independentIncorrect: 0, incorrectAttempts: 0, assistedAttempts: 0, unresolvedReviews: 0,
        distinctQuestionIds: 0, sourceBlockIds: [], attemptEventIds: [], latestItemEventIds: [] },
      latestAttemptAt: null, nextAction: "start-source-lesson",
    })),
    issues: [],
  };
}

test("validates an approved acyclic subject-neutral skill graph", () => {
  const result = api.validateSkillDependencyGraph(graph);
  assert.equal(result.valid, true);
  assert.deepEqual(result.topologicalOrder, ["fractions", "motion", "ratios", "proportionality"]);
});

test("rejects prerequisite cycles before producing a learning path", () => {
  const cyclic = { ...graph, edges: [...edges,
    { prerequisiteSkillId: "proportionality", targetSkillId: "fractions",
      relationship: "required", status: "approved", authoredBy: "curriculum-owner" }] };
  const result = api.validateSkillDependencyGraph(cyclic);
  assert.equal(result.valid, false);
  assert.ok(result.issues.some((issue) => issue.includes("دورة")));
});

test("rejects missing node provenance, unapproved edges and dangling references", () => {
  const invalid = { ...graph, nodes: [...nodes, { skillId: "bad", title: "Bad",
    lessonIds: [], sourceBlockIds: ["page"] }] };
  assert.equal(api.validateSkillDependencyGraph(invalid).valid, false);
  const dangling = { ...graph, edges: [...edges, { prerequisiteSkillId: "missing",
    targetSkillId: "motion", relationship: "required", status: "approved", authoredBy: "owner" }] };
  assert.equal(api.validateSkillDependencyGraph(dangling).valid, false);
  const unapproved = { ...graph, edges: edges.map((edge) => ({ ...edge, status: "draft" })) };
  assert.equal(api.validateSkillDependencyGraph(unapproved).valid, false);
});

test("finds transitive required prerequisites in curriculum order", () => {
  const result = api.analyzeLearnerSkillGaps({ learner: learner({ proportionality: "practice-needed" }),
    graph, targetSkillIds: ["proportionality"] });
  const recommendation = result.recommendations[0];
  assert.equal(recommendation.reason, "prerequisite-not-demonstrated");
  assert.equal(recommendation.diagnosisIsCausal, false);
  assert.deepEqual(recommendation.recommendedPath.map((step) => step.skillId),
    ["fractions", "ratios", "proportionality"]);
  assert.deepEqual(recommendation.recommendedPath.slice(0, 2).map((step) => step.role),
    ["required-prerequisite", "required-prerequisite"]);
});

test("does not block target learning on supporting-only prerequisite risks", () => {
  const result = api.analyzeLearnerSkillGaps({ learner: learner({ motion: "practice-needed" }),
    graph, targetSkillIds: ["motion"] });
  const recommendation = result.recommendations[0];
  assert.equal(recommendation.reason, "target-skill-needs-practice");
  assert.equal(recommendation.recommendedPath[0].role, "supporting-prerequisite");
  assert.equal(recommendation.recommendedPath.at(-1).role, "target");
});

test("omits demonstrated prerequisites and recommends direct practice when required foundations are shown", () => {
  const result = api.analyzeLearnerSkillGaps({ learner: learner({
    fractions: "demonstrated", ratios: "demonstrated", proportionality: "practice-needed",
  }), graph, targetSkillIds: ["proportionality"] });
  assert.equal(result.recommendations[0].reason, "target-skill-needs-practice");
  assert.deepEqual(result.recommendations[0].recommendedPath.map((step) => step.skillId),
    ["proportionality"]);
});

test("teacher review blocks automated diagnosis and routes to teacher", () => {
  const result = api.analyzeLearnerSkillGaps({ learner: learner({ proportionality: "needs-teacher-review" }),
    graph, targetSkillIds: ["proportionality"] });
  assert.equal(result.recommendations[0].reason, "teacher-review-required");
  assert.equal(result.recommendations[0].recommendedPath[0].nextAction, "teacher-review");
});

test("a not-started target requests baseline assessment rather than diagnosing a gap", () => {
  const result = api.analyzeLearnerSkillGaps({ learner: learner(), graph, targetSkillIds: ["proportionality"] });
  assert.equal(result.recommendations[0].reason, "baseline-assessment-needed");
  assert.equal(result.recommendations[0].recommendedPath[0].nextAction, "take-independent-check");
});

test("demonstrated targets are not unnecessarily prescribed remedial work", () => {
  const result = api.analyzeLearnerSkillGaps({ learner: learner({ proportionality: "demonstrated" }),
    graph, targetSkillIds: ["proportionality"] });
  assert.equal(result.recommendations.length, 0);
});

test("rejects mixing official curriculum and personal-upload evidence", () => {
  const result = api.analyzeLearnerSkillGaps({ learner: learner({}, "learner-upload"),
    graph, targetSkillIds: ["proportionality"] });
  assert.equal(result.summary.invalidGraph, true);
  assert.equal(result.recommendations.length, 0);
});

test("unknown target IDs are reported without fabricating lesson paths", () => {
  const result = api.analyzeLearnerSkillGaps({ learner: learner(), graph, targetSkillIds: ["not-in-graph"] });
  assert.equal(result.recommendations.length, 0);
  assert.ok(result.issues.length > 0);
});

test("duplicate edges and duplicate target IDs fail closed", () => {
  const duplicateGraph = { ...graph, edges: [...edges, edges[0]] };
  assert.equal(api.validateSkillDependencyGraph(duplicateGraph).valid, false);
  const result = api.analyzeLearnerSkillGaps({ learner: learner(), graph, targetSkillIds: ["ratios", "ratios"] });
  assert.equal(result.summary.invalidGraph, true);
});

test("a required dependency remains required through a supporting-only intermediate edge", () => {
  const chain = { ...graph, edges: [
    { prerequisiteSkillId: "fractions", targetSkillId: "ratios", relationship: "supporting", status: "approved", authoredBy: "owner" },
    { prerequisiteSkillId: "ratios", targetSkillId: "proportionality", relationship: "required", status: "approved", authoredBy: "owner" },
  ] };
  const result = api.analyzeLearnerSkillGaps({ learner: learner({ proportionality: "practice-needed" }),
    graph: chain, targetSkillIds: ["proportionality"] });
  assert.equal(result.recommendations[0].reason, "prerequisite-not-demonstrated");
  assert.equal(result.recommendations[0].recommendedPath[0].role, "required-prerequisite");
  assert.equal(result.recommendations[0].recommendedPath[1].role, "required-prerequisite");
});

test("shared prerequisite branches are emitted once with the strongest required classification", () => {
  const diamond = { ...graph, edges: [
    { prerequisiteSkillId: "fractions", targetSkillId: "ratios", relationship: "required", status: "approved", authoredBy: "owner" },
    { prerequisiteSkillId: "fractions", targetSkillId: "motion", relationship: "supporting", status: "approved", authoredBy: "owner" },
    { prerequisiteSkillId: "ratios", targetSkillId: "proportionality", relationship: "required", status: "approved", authoredBy: "owner" },
    { prerequisiteSkillId: "motion", targetSkillId: "proportionality", relationship: "required", status: "approved", authoredBy: "owner" },
  ] };
  const result = api.analyzeLearnerSkillGaps({ learner: learner({ proportionality: "practice-needed" }),
    graph: diamond, targetSkillIds: ["proportionality"] });
  const path = result.recommendations[0].recommendedPath;
  assert.equal(path.filter((step) => step.skillId === "fractions").length, 1);
  assert.equal(path.find((step) => step.skillId === "fractions").role, "required-prerequisite");
});

test("supports multiple targets without blending their lesson source references", () => {
  const result = api.analyzeLearnerSkillGaps({ learner: learner({
    ratios: "practice-needed", motion: "practice-needed",
  }), graph, targetSkillIds: ["ratios", "motion"] });
  assert.equal(result.summary.targetsAnalyzed, 2);
  assert.deepEqual(result.recommendations[0].recommendedPath.at(-1).lessonIds, ["lesson-r"]);
  assert.deepEqual(result.recommendations[1].recommendedPath.at(-1).lessonIds, ["lesson-m"]);
});

test("a prerequisite of an optional supporting skill stays optional for the target", () => {
  const optionalChain = { ...graph, edges: [
    { prerequisiteSkillId: "fractions", targetSkillId: "motion", relationship: "required", status: "approved", authoredBy: "owner" },
    { prerequisiteSkillId: "motion", targetSkillId: "proportionality", relationship: "supporting", status: "approved", authoredBy: "owner" },
  ] };
  const result = api.analyzeLearnerSkillGaps({ learner: learner({ proportionality: "practice-needed" }),
    graph: optionalChain, targetSkillIds: ["proportionality"] });
  assert.equal(result.recommendations[0].reason, "target-skill-needs-practice");
  assert.deepEqual(result.recommendations[0].recommendedPath.map((step) => step.role),
    ["supporting-prerequisite", "supporting-prerequisite", "target"]);
});


test("rejects duplicate learner skill keys before mapping evidence", () => {
  const record = learner();
  record.skills[1].skillKey = record.skills[0].skillKey;
  const result = api.analyzeLearnerSkillGaps({ learner: record, graph, targetSkillIds: ["proportionality"] });
  assert.equal(result.summary.invalidGraph, true);
  assert.equal(result.recommendations.length, 0);
});

test("rejects learner skill keys that do not match their scope and curriculum identity", () => {
  const record = learner();
  record.skills[0].skillKey = "forged-skill-key";
  const result = api.analyzeLearnerSkillGaps({ learner: record, graph, targetSkillIds: ["proportionality"] });
  assert.equal(result.summary.invalidGraph, true);
});

test("rejects malformed learner skill status and lesson lineage", () => {
  for (const patch of [{ status: "mastered-without-evidence" }, { lessonIds: [" "] }, { subjectId: "" }]) {
    const record = learner();
    record.skills[0] = { ...record.skills[0], ...patch };
    const result = api.analyzeLearnerSkillGaps({ learner: record, graph, targetSkillIds: ["proportionality"] });
    assert.equal(result.summary.invalidGraph, true);
  }
});

test("rejects contradictory duplicate dependency pairs", () => {
  const contradictory = { ...graph, edges: [...edges,
    { prerequisiteSkillId: "fractions", targetSkillId: "ratios", relationship: "supporting",
      status: "approved", authoredBy: "curriculum-owner" }] };
  assert.equal(api.validateSkillDependencyGraph(contradictory).valid, false);
});
