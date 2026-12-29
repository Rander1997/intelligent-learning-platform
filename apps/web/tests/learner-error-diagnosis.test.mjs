import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const diagnosis = await loadTypeScriptModule(new URL("../src/lib/learner-error-diagnosis.ts", import.meta.url));

function caseOf(overrides = {}) {
  return {
    schemaVersion: "learner-error-diagnosis/1.0",
    attemptId: "attempt-42",
    subjectId: "mathematics",
    skillId: "linear-equations",
    status: "confirmed",
    primaryCategory: "procedural",
    explanation: "The learner reverses the operation when isolating the variable.",
    confidence: 0.94,
    evidence: [{
      evidenceId: "step-2",
      observed: "Subtracts 4 from the coefficient instead of both sides.",
      expected: "Apply the inverse operation to both sides.",
      sourceRef: "lesson-3-example-2",
      criterionId: "inverse-operation",
    }],
    alternatives: [],
    intervention: {
      kind: "worked-example",
      learningTarget: "Apply inverse operations to both sides of an equation.",
      instruction: "Complete one parallel example and explain why the same operation is applied to both sides.",
      successSignal: "The learner independently solves a new equation and justifies each transformation.",
      maxHintLevel: 2,
      requireIndependentRetry: true,
    },
    reviewRequired: false,
    ...overrides,
  };
}

test("accepts a confirmed diagnosis only when evidence and actionable intervention exist", () => {
  const value = caseOf();
  assert.equal(diagnosis.validateLearnerErrorDiagnosis(value), true);
  assert.deepEqual(diagnosis.inspectLearnerErrorDiagnosis(value), []);
  assert.equal(diagnosis.canAutoAssignIntervention(value), true);
});

test("does not auto-diagnose when evidence is missing", () => {
  const value = caseOf({ status: "tentative", evidence: [], confidence: 0.4, reviewRequired: true });
  assert.ok(diagnosis.inspectLearnerErrorDiagnosis(value).some((issue) => issue.code === "missing-evidence"));
  assert.equal(diagnosis.canAutoAssignIntervention(value), false);
});



test("confirmed diagnoses require source-linked evidence", () => {
  const value = caseOf({ evidence: [{ ...caseOf().evidence[0], sourceRef: undefined }] });
  assert.ok(diagnosis.inspectLearnerErrorDiagnosis(value).some((issue) => issue.code === "missing-source-reference"));
  assert.equal(diagnosis.canAutoAssignIntervention(value), false);
});

test("requires review for low-confidence diagnosis", () => {
  const value = caseOf({ status: "tentative", confidence: 0.62, reviewRequired: false });
  assert.ok(diagnosis.inspectLearnerErrorDiagnosis(value).some((issue) => issue.code === "confidence-review-required"));
  assert.equal(diagnosis.canAutoAssignIntervention(value), false);
});

test("does not confirm a diagnosis when competing explanations exist", () => {
  const value = caseOf({
    alternatives: [{ category: "reading", explanation: "The learner may have misread the instruction.", evidenceIds: ["step-2"] }],
  });
  assert.ok(diagnosis.inspectLearnerErrorDiagnosis(value).some((issue) => issue.code === "unsupported-confirmation"));
  assert.equal(diagnosis.canAutoAssignIntervention(value), false);
});

test("rejects alternative explanations that cite evidence not present in the attempt", () => {
  const value = caseOf({
    status: "tentative",
    confidence: 0.7,
    reviewRequired: true,
    alternatives: [{ category: "conceptual", explanation: "May not understand equality.", evidenceIds: ["missing-step"] }],
  });
  assert.ok(diagnosis.inspectLearnerErrorDiagnosis(value).some((issue) => issue.code === "unsupported-alternative"));
});

test("requires an independent retry after maximum hinting", () => {
  const value = caseOf({ intervention: { ...caseOf().intervention, maxHintLevel: 3, requireIndependentRetry: false } });
  assert.ok(diagnosis.inspectLearnerErrorDiagnosis(value).some((issue) => issue.code === "intervention-over-scaffolded"));
});

test("withdraws hints only after an independently correct attempt", () => {
  assert.equal(diagnosis.getNextScaffoldLevel({ currentLevel: 2, attemptCorrect: true, independent: true }), 1);
  assert.equal(diagnosis.getNextScaffoldLevel({ currentLevel: 2, attemptCorrect: true, independent: false }), 2);
  assert.equal(diagnosis.getNextScaffoldLevel({ currentLevel: 2, attemptCorrect: false, independent: false }), 3);
  assert.equal(diagnosis.getNextScaffoldLevel({ currentLevel: 0, attemptCorrect: false, independent: true }), 1);
});



test("malformed scaffold runtime inputs fail to maximum support", () => {
  assert.equal(diagnosis.getNextScaffoldLevel({ currentLevel: 9, attemptCorrect: true, independent: true }), 3);
  assert.equal(diagnosis.getNextScaffoldLevel({ currentLevel: Number.NaN, attemptCorrect: true, independent: true }), 3);
  assert.equal(diagnosis.getNextScaffoldLevel({ currentLevel: 1, attemptCorrect: "yes", independent: true }), 3);
  assert.equal(diagnosis.getNextScaffoldLevel(null), 3);
});

test("maps error categories to intervention patterns without claiming diagnosis", () => {
  assert.equal(diagnosis.getInterventionKind("representation"), "representation-switch");
  assert.equal(diagnosis.getInterventionKind("recall"), "retrieval-practice");
  assert.equal(diagnosis.getInterventionKind("other"), "teacher-review");
});

test("tentative diagnoses may ask a clarifying question but cannot trigger remedial practice", () => {
  const tentativePractice = caseOf({
    status: "tentative",
    confidence: 0.9,
    intervention: { ...caseOf().intervention, kind: "targeted-practice" },
  });
  assert.equal(diagnosis.canAutoAssignIntervention(tentativePractice), false);
  const clarification = caseOf({
    status: "tentative",
    confidence: 0.9,
    intervention: { ...caseOf().intervention, kind: "clarifying-question" },
  });
  assert.equal(diagnosis.canAutoAssignIntervention(clarification), true);
});

test("keeps the diagnosis contract open to non-mathematics subjects", () => {
  const cases = [
    { subjectId: "english", skillId: "past-simple-irregular-verbs", primaryCategory: "language" },
    { subjectId: "physics", skillId: "force-units", primaryCategory: "units" },
    { subjectId: "biology", skillId: "photosynthesis", primaryCategory: "conceptual" },
    { subjectId: "history", skillId: "source-evidence", primaryCategory: "reading" },
    { subjectId: "geography", skillId: "map-scale", primaryCategory: "representation" },
    { subjectId: "chemistry", skillId: "balancing-equations", primaryCategory: "procedural" },
  ];
  for (const item of cases) {
    const value = caseOf({
      ...item,
      explanation: "A subject-engine supplied diagnosis linked to the observed work.",
      intervention: {
        ...caseOf().intervention,
        kind: "clarifying-question",
        learningTarget: "Check the specific skill with a fresh prompt.",
      },
    });
    assert.equal(diagnosis.validateLearnerErrorDiagnosis(value), true, item.subjectId);
    assert.deepEqual(diagnosis.inspectLearnerErrorDiagnosis(value), [], item.subjectId);
  }
});
