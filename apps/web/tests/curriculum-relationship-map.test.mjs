import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const engine = await loadTypeScriptModule(new URL("../src/lib/curriculum-relationship-map.ts", import.meta.url));
const source = (bookId, bookRole, pageStart, pageEnd = pageStart) => ({ bookId, bookRole, pageStart, pageEnd, editionId: "2026" });
const student = {
  id: "student-book", role: "student", linkedBookId: "activity-book",
  nodes: [
    { id: "u1", kind: "unit", title: "Living things", order: 1, source: source("student-book","student",1,30), confirmed: true },
    { id: "l1", kind: "lesson", title: "Characteristics of living things", contentText: "living organisms grow reproduce and respond to environment", order: 1, parentId: "u1", source: source("student-book","student",4,8), confirmed: true },
    { id: "l2", kind: "lesson", title: "Classification of animals", order: 2, parentId: "u1", source: source("student-book","student",9,14), confirmed: true },
  ]
};
const activity = {
  id: "activity-book", role: "activity", linkedBookId: "student-book",
  nodes: [
    { id: "a1", kind: "exercise", title: "Living things: characteristics", contentText: "describe how organisms grow reproduce and respond", order: 1, parentId: "au1", source: source("activity-book","activity",5,6), confirmed: true },
    { id: "a2", kind: "exercise", title: "Animal classification practice", order: 2, parentId: "au1", source: source("activity-book","activity",7,8), confirmed: true },
    { id: "au1", kind: "unit", title: "Living things", order: 1, source: source("activity-book","activity",1,20), confirmed: true },
  ]
};
test("maps Activity Book exercises to the best matching Student Book lesson with evidence", () => {
  const result = engine.buildCurriculumRelationshipMap(student, activity);
  assert.equal(result.relationships.length, 2);
  assert.equal(result.relationships[0].status, "suggested");
  assert.equal(result.relationships[0].candidates[0].lessonId, "l1");
  assert.ok(result.relationships[0].candidates[0].evidence.sharedTitleTerms.length > 0);
  assert.equal(result.relationships[0].candidates[0].activitySource.pageStart, 5);
});
test("matching context includes parent unit names, not page adjacency", () => {
  const result = engine.buildCurriculumRelationshipMap(student, activity);
  assert.equal(result.relationships[0].candidates[0].evidence.sameNamedParent, true);
});
test("all proposed links require explicit human approval and cannot publish", () => {
  const result = engine.buildCurriculumRelationshipMap(student, activity);
  assert.ok(result.relationships.every((item) => item.requiresHumanApproval));
  assert.deepEqual(result.publication, { publishable: false, requiresOwnerApproval: true });
  assert.ok(result.relationships.every((item) => !("approvedLessonId" in item)));
});
test("unconfirmed structural nodes are never used as match targets", () => {
  const unreviewed = { ...student, nodes: student.nodes.map((node) => ({ ...node, confirmed: false })) };
  const result = engine.buildCurriculumRelationshipMap(unreviewed, activity);
  assert.equal(result.summary.lessons, 0);
  assert.ok(result.issues.some((item) => item.code === "unconfirmed-node"));
});
test("weak title matches remain unmatched rather than being forced to a lesson", () => {
  const unrelated = { ...activity, nodes: [{ ...activity.nodes[0], title: "Weather instruments", parentId: undefined }] };
  const result = engine.buildCurriculumRelationshipMap(student, unrelated);
  assert.equal(result.relationships[0].status, "unmatched");
  assert.equal(result.relationships[0].candidates.length, 0);
});
test("duplicate IDs and invalid source references are reported", () => {
  const invalid = { ...activity, nodes: [activity.nodes[0], { ...activity.nodes[0], source: source("other","activity",1) }] };
  const result = engine.buildCurriculumRelationshipMap(student, invalid);
  assert.ok(result.issues.some((item) => item.code === "duplicate-node-id"));
});
test("broken parent links and cycles are reported", () => {
  const cyclic = { ...activity, nodes: activity.nodes.map((node) => ({ ...node, parentId: node.id })) };
  const result = engine.buildCurriculumRelationshipMap(student, cyclic);
  assert.ok(result.issues.some((item) => item.code === "parent-cycle"));
});
test("wrong book roles are reported and never represented as a publishable map", () => {
  const result = engine.buildCurriculumRelationshipMap({ ...student, role: "activity" }, student);
  assert.ok(result.issues.some((item) => item.code === "book-role-mismatch"));
  assert.equal(result.publication.publishable, false);
});

test("rejects mismatched book editions and activity links to another student book", () => {
  const wrongEdition = { ...activity, editionId: "2025" };
  const editionResult = engine.buildCurriculumRelationshipMap(student, wrongEdition);
  assert.ok(editionResult.issues.some((item) => item.code === "book-edition-mismatch"));

  const wrongLink = { ...activity, linkedBookId: "different-student-book" };
  const linkResult = engine.buildCurriculumRelationshipMap(student, wrongLink);
  assert.ok(linkResult.issues.some((item) => item.code === "linked-book-mismatch"));
});

test("rejects malformed structural nodes without crashing or matching them", () => {
  const malformed = { ...student, nodes: [
    ...student.nodes,
    { id: "bad", kind: "unknown", title: null, order: "first", source: null, confirmed: true },
  ] };
  const result = engine.buildCurriculumRelationshipMap(malformed, activity);
  assert.ok(result.issues.some((item) => item.code === "invalid-node-shape"));
  assert.equal(result.relationships.every((item) => item.candidates.every((candidate) => candidate.lessonId !== "bad")), true);
});

test("uses safe defaults for null and non-finite matching options", () => {
  assert.doesNotThrow(() => engine.buildCurriculumRelationshipMap(student, activity, null));
  const result = engine.buildCurriculumRelationshipMap(student, activity, {
    minimumSuggestionScore: Number.NaN,
    ambiguityMargin: Number.POSITIVE_INFINITY,
    maximumCandidates: Number.NaN,
  });
  assert.equal(result.relationships.length, 2);
});

test("does not emit candidate links when book roles or editions conflict", () => {
  const wrongRole = engine.buildCurriculumRelationshipMap({ ...student, role: "activity" }, student);
  assert.equal(wrongRole.relationships.length, 0);

  const wrongEdition = engine.buildCurriculumRelationshipMap(student, { ...activity, editionId: "2025" });
  assert.equal(wrongEdition.relationships.length, 0);

  const wrongSourceEdition = {
    ...activity,
    nodes: activity.nodes.map((node, index) => index === 0
      ? { ...node, source: { ...node.source, editionId: "2025" } } : node),
  };
  const sourceEditionResult = engine.buildCurriculumRelationshipMap(student, wrongSourceEdition);
  assert.ok(sourceEditionResult.issues.some((item) => item.code === "invalid-source-range"));
  assert.equal(sourceEditionResult.relationships[0].candidates.length, 0);
});

