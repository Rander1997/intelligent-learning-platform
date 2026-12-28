import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const snapshots = await loadTypeScriptModule(new URL("../src/lib/assessment-attempt-snapshot.ts", import.meta.url));
const runtime = await loadTypeScriptModule(new URL("../src/lib/assessment-attempt-runtime.ts", import.meta.url));
const context = { subjectId: "english", curriculumId: "iraq-2026", textbookEditionId: "edition-a", gradeId: "grade-6" };
function question(id = "q-1") {
  return { schemaVersion: "rander-question/1.0", id, version: 1, lifecycle: "approved", ...context,
    lessonId: "unit-1-lesson-1", interaction: "choice", stem: "Choose the correct verb.",
    choices: [{ id: "a", text: "go" }, { id: "b", text: "goes" }],
    scoring: { mode: "exact-choice", correctChoiceId: "b" }, skillIds: ["verb-agreement"],
    learningObjectiveIds: ["objective-a"], difficulty: "developing", cognitiveDemand: "apply",
    sourceRefs: ["book:page:1"], tags: [] };
}
const built = snapshots.createAssessmentAttemptSnapshot({ attemptId: "attempt-1", blueprintId: "blueprint-1",
  seed: "seed", createdAt: "2026-12-26T10:00:00.000Z", context, requestedCount: 1,
  objectiveTargets: { "objective-a": 1 }, selected: [{ question: question(), objectiveId: "objective-a" }] });
assert.equal(built.ok, true);
const initial = runtime.createAssessmentAttemptRuntime({ snapshot: built.snapshot,
  startedAt: "2026-12-26T10:01:00.000Z", expiresAt: "2026-12-26T11:00:00.000Z" }).runtime;

test("autosave stores answer and increments aggregate revision", () => {
  const r = runtime.saveAssessmentAttemptAnswer(initial, { commandId: "m1", expectedRevision: 0,
    questionId: "q-1", value: "b", savedAt: "2026-12-26T10:02:00.000Z" });
  assert.equal(r.status, "applied"); assert.equal(r.runtime.revision, 1);
  assert.equal(r.runtime.answers["q-1"].value, "b");
  assert.deepEqual(runtime.inspectAssessmentAttemptRuntime(r.runtime), []);
});
test("identical retries are idempotent; changed payload with same command ID conflicts", () => {
  const cmd = { commandId: "m1", expectedRevision: 0, questionId: "q-1", value: "b", savedAt: "2026-12-26T10:02:00.000Z" };
  const saved = runtime.saveAssessmentAttemptAnswer(initial, cmd);
  assert.equal(runtime.saveAssessmentAttemptAnswer(saved.runtime, cmd).status, "already-applied");
  assert.equal(runtime.saveAssessmentAttemptAnswer(saved.runtime, { ...cmd, value: "a" }).status, "conflict");
  assert.equal(saved.runtime.answers["q-1"].value, "b");
});
test("stale tab revision cannot overwrite a newer answer", () => {
  const first = runtime.saveAssessmentAttemptAnswer(initial, { commandId: "tab-a", expectedRevision: 0,
    questionId: "q-1", value: "a", savedAt: "2026-12-26T10:02:00.000Z" });
  const stale = runtime.saveAssessmentAttemptAnswer(first.runtime, { commandId: "tab-b", expectedRevision: 0,
    questionId: "q-1", value: "b", savedAt: "2026-12-26T10:02:01.000Z" });
  assert.equal(stale.status, "conflict"); assert.equal(stale.runtime.answers["q-1"].value, "a");
});
test("rejects answers for questions outside the immutable snapshot", () => {
  const r = runtime.saveAssessmentAttemptAnswer(initial, { commandId: "bad", expectedRevision: 0,
    questionId: "missing", value: "x", savedAt: "2026-12-26T10:02:00.000Z" });
  assert.equal(r.status, "rejected"); assert.equal(r.runtime.revision, 0);
});
test("submission freezes answers and an identical retry returns already-applied", () => {
  const saved = runtime.saveAssessmentAttemptAnswer(initial, { commandId: "m1", expectedRevision: 0,
    questionId: "q-1", value: "b", savedAt: "2026-12-26T10:02:00.000Z" });
  const cmd = { commandId: "submit-1", expectedRevision: 1, submittedAt: "2026-12-26T10:03:00.000Z" };
  const submitted = runtime.submitAssessmentAttempt(saved.runtime, cmd);
  assert.equal(submitted.status, "applied"); assert.equal(submitted.runtime.status, "submitted");
  assert.equal(runtime.submitAssessmentAttempt(submitted.runtime, cmd).status, "already-applied");
  assert.equal(runtime.saveAssessmentAttemptAnswer(submitted.runtime, { commandId: "late", expectedRevision: 2,
    questionId: "q-1", value: "a", savedAt: "2026-12-26T10:04:00.000Z" }).status, "rejected");
});
test("submission refuses stale revisions instead of freezing an outdated answer set", () => {
  const saved = runtime.saveAssessmentAttemptAnswer(initial, { commandId: "m1", expectedRevision: 0,
    questionId: "q-1", value: "b", savedAt: "2026-12-26T10:02:00.000Z" });
  const stale = runtime.submitAssessmentAttempt(saved.runtime, { commandId: "submit-stale",
    expectedRevision: 0, submittedAt: "2026-12-26T10:03:00.000Z" });
  assert.equal(stale.status, "conflict"); assert.equal(stale.runtime.status, "in-progress");
});
test("deadline expiry requires trusted time and blocks late saves and submissions", () => {
  assert.equal(runtime.expireAssessmentAttempt(initial, "2026-12-26T10:59:59.000Z").status, "rejected");
  const expired = runtime.expireAssessmentAttempt(initial, "2026-12-26T11:00:00.000Z");
  assert.equal(expired.status, "applied"); assert.equal(expired.runtime.status, "expired");
  assert.equal(runtime.saveAssessmentAttemptAnswer(initial, { commandId: "late", expectedRevision: 0,
    questionId: "q-1", value: "a", savedAt: "2026-12-26T11:00:00.000Z" }).status, "rejected");
  assert.equal(runtime.submitAssessmentAttempt(initial, { commandId: "late-submit", expectedRevision: 0,
    submittedAt: "2026-12-26T11:00:00.000Z" }).status, "rejected");
});
test("learner projection never exposes scoring keys or choice-level feedback", () => {
  const snapshotWithFeedback = snapshots.createAssessmentAttemptSnapshot({ attemptId: "attempt-feedback", blueprintId: "blueprint-1",
    seed: "seed", createdAt: "2026-12-26T10:00:00.000Z", context, requestedCount: 1,
    objectiveTargets: { "objective-a": 1 }, selected: [{ question: {
      ...question(), choices: [{ id: "a", text: "go", feedback: "This distractor is incorrect because ..." },
        { id: "b", text: "goes", feedback: "Correct: subject-verb agreement." }],
    }, objectiveId: "objective-a" }] });
  assert.equal(snapshotWithFeedback.ok, true);
  const attempt = runtime.createAssessmentAttemptRuntime({ snapshot: snapshotWithFeedback.snapshot,
    startedAt: "2026-12-26T10:01:00.000Z" }).runtime;
  const view = runtime.projectLearnerAttemptView(attempt);
  assert.equal(view.questions[0].question.scoring, undefined);
  assert.equal(JSON.stringify(view).includes("correctChoiceId"), false);
  assert.equal(view.questions[0].question.choices[0].feedback, undefined);
  assert.equal(view.questions[0].question.choices[1].feedback, undefined);
  assert.equal(JSON.stringify(view).includes("Correct: subject-verb agreement"), false);
  // Authorized immutable snapshot retains review feedback; only learner projection strips it.
  assert.equal(snapshotWithFeedback.snapshot.items[0].question.choices[1].feedback, "Correct: subject-verb agreement.");
});
test("runtime validator rejects unknown answer IDs and inconsistent terminal states", () => {
  const saved = runtime.saveAssessmentAttemptAnswer(initial, { commandId: "m1", expectedRevision: 0,
    questionId: "q-1", value: "b", savedAt: "2026-12-26T10:02:00.000Z" });
  const unknown = structuredClone(saved.runtime);
  unknown.answers.missing = { value: "x", revision: 1, updatedAt: "2026-12-26T10:02:00.000Z", mutationId: "x" };
  assert.ok(runtime.inspectAssessmentAttemptRuntime(unknown).some((x) => x.code === "unknown-question"));
  const inconsistent = structuredClone(saved.runtime); inconsistent.status = "submitted";
  assert.ok(runtime.inspectAssessmentAttemptRuntime(inconsistent).length > 0);
});

test("runtime validator detects a changed answer after finalization", () => {
  const saved = runtime.saveAssessmentAttemptAnswer(initial, { commandId: "m1", expectedRevision: 0,
    questionId: "q-1", value: "b", savedAt: "2026-12-26T10:02:00.000Z" });
  const submitted = runtime.submitAssessmentAttempt(saved.runtime, { commandId: "submit-1",
    expectedRevision: 1, submittedAt: "2026-12-26T10:03:00.000Z" });
  const tampered = structuredClone(submitted.runtime);
  tampered.answers["q-1"].value = "a";
  assert.ok(runtime.inspectAssessmentAttemptRuntime(tampered).length > 0);
});

test("expiry records its authoritative timestamp and validator checks it", () => {
  const expired = runtime.expireAssessmentAttempt(initial, "2026-12-26T11:00:00.000Z");
  assert.equal(expired.runtime.expiredAt, "2026-12-26T11:00:00.000Z");
  assert.deepEqual(runtime.inspectAssessmentAttemptRuntime(expired.runtime), []);
  const tampered = structuredClone(expired.runtime);
  tampered.expiredAt = "2026-12-26T10:59:00.000Z";
  assert.ok(runtime.inspectAssessmentAttemptRuntime(tampered).length > 0);
});
test("final submission receipt is bound to the frozen revision and timestamp", () => {
  const saved = runtime.saveAssessmentAttemptAnswer(initial, { commandId: "m1", expectedRevision: 0,
    questionId: "q-1", value: "b", savedAt: "2026-12-26T10:02:00.000Z" });
  const submitted = runtime.submitAssessmentAttempt(saved.runtime, { commandId: "submit-1",
    expectedRevision: 1, submittedAt: "2026-12-26T10:03:00.000Z" });
  const tampered = structuredClone(submitted.runtime);
  tampered.commandReceipts["submit-1"] = "forged-receipt";
  assert.ok(runtime.inspectAssessmentAttemptRuntime(tampered).length > 0);
});

test("expiry transition is idempotent for the same trusted server timestamp", () => {
  const timestamp = "2026-12-26T11:00:00.000Z";
  const expired = runtime.expireAssessmentAttempt(initial, timestamp);
  assert.equal(runtime.expireAssessmentAttempt(expired.runtime, timestamp).status, "already-applied");
  const conflicting = runtime.expireAssessmentAttempt(expired.runtime, "2026-12-26T11:00:01.000Z");
  assert.equal(conflicting.status, "conflict");
  assert.equal(conflicting.runtime.expiredAt, timestamp);
});

test("learner projection recursively strips answer-bearing metadata while preserving teaching prompt content", () => {
  const sensitiveQuestion = {
    ...question(),
    generalFeedback: "The correct answer is B.",
    answerExplanation: "Use subject-verb agreement.",
    correctAnswer: "goes",
    acceptedAnswers: ["goes"],
    modelAnswer: "The model response.",
    rubric: { criteria: [{ points: 2, description: "Correct response" }] },
    gradingMetadata: { score: 2, isCorrect: true },
    responseProcessing: { correctChoiceId: "b" },
    hints: ["Try the answer key."],
    nested: { specific_feedback: "B is correct.", solution: "goes", publicLabel: "Grammar" },
    choices: [{ id: "a", text: "go", isCorrect: false, feedback: "Incorrect." },
      { id: "b", text: "goes", correctOptionId: "b", feedback: "Correct." }],
  };
  const builtSensitive = snapshots.createAssessmentAttemptSnapshot({ attemptId: "attempt-sensitive",
    blueprintId: "blueprint-1", seed: "seed", createdAt: "2026-12-26T10:00:00.000Z",
    context, requestedCount: 1, objectiveTargets: { "objective-a": 1 },
    selected: [{ question: sensitiveQuestion, objectiveId: "objective-a" }] });
  assert.equal(builtSensitive.ok, true);
  const attempt = runtime.createAssessmentAttemptRuntime({ snapshot: builtSensitive.snapshot,
    startedAt: "2026-12-26T10:01:00.000Z" }).runtime;
  const view = runtime.projectLearnerAttemptView(attempt);
  const serialized = JSON.stringify(view);
  for (const secret of ["The correct answer is B.", "Use subject-verb agreement.", "The model response.",
    "Incorrect.", "Correct.", "Try the answer key.", "Correct response", "B is correct."]) {
    assert.equal(serialized.includes(secret), false, "unexpected disclosure: " + secret);
  }
  assert.equal(view.questions[0].question.stem, "Choose the correct verb.");
  assert.equal(view.questions[0].question.nested.publicLabel, "Grammar");
  assert.equal(builtSensitive.snapshot.items[0].question.correctAnswer, "goes");
});


test("answer values must be strict JSON data, not host objects or sparse arrays", () => {
  const invalidValues = [new Date("2026-12-26T10:02:00.000Z"), new Map([["answer", "b"]]), new (class CustomAnswer { constructor() { this.value = "b"; } })()];
  const sparse = [];
  sparse.length = 1;
  let getterCalls = 0;
  const accessor = {};
  Object.defineProperty(accessor, "value", { enumerable: true, get() { getterCalls += 1; return "b"; } });
  invalidValues.push(sparse, accessor);
  for (const value of invalidValues) {
    const result = runtime.saveAssessmentAttemptAnswer(initial, {
      commandId: "invalid-" + String(invalidValues.indexOf(value)),
      expectedRevision: 0, questionId: "q-1", value, savedAt: "2026-12-26T10:02:00.000Z",
    });
    assert.equal(result.status, "rejected");
  }
  assert.equal(getterCalls, 0, "validation must not execute untrusted getters");
});

test("command receipts and finalized answer digests use full SHA-256 length", () => {
  const saved = runtime.saveAssessmentAttemptAnswer(initial, {
    commandId: "sha-command", expectedRevision: 0, questionId: "q-1",
    value: { answer: "b", confidence: 3 }, savedAt: "2026-12-26T10:02:00.000Z",
  });
  assert.equal(saved.status, "applied");
  assert.match(saved.runtime.commandReceipts["sha-command"], /^[a-f0-9]{64}$/);
  const submitted = runtime.submitAssessmentAttempt(saved.runtime, {
    commandId: "sha-submit", expectedRevision: 1, submittedAt: "2026-12-26T10:03:00.000Z",
  });
  assert.equal(submitted.status, "applied");
  assert.equal(submitted.runtime.finalAnswerDigest, "019dc017d3402d6c15cf189843c0e78b8c6e4d8d8e60361b4615bba8a03c8aca");
  assert.deepEqual(runtime.inspectAssessmentAttemptRuntime(submitted.runtime), []);
});


test("attempt creation rejects sparse and duplicate immutable snapshot items", () => {
  const sparseSnapshot = structuredClone(built.snapshot);
  delete sparseSnapshot.items[0];
  assert.equal(runtime.createAssessmentAttemptRuntime({
    snapshot: sparseSnapshot, startedAt: "2026-12-26T10:01:00.000Z",
  }).ok, false);

  const duplicateSnapshot = structuredClone(built.snapshot);
  duplicateSnapshot.requestedCount = 2;
  duplicateSnapshot.items.push(structuredClone(duplicateSnapshot.items[0]));
  assert.equal(runtime.createAssessmentAttemptRuntime({
    snapshot: duplicateSnapshot, startedAt: "2026-12-26T10:01:00.000Z",
  }).ok, false);
});
