import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Buffer } from "node:buffer";
import ts from "typescript";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const engine = await loadTypeScriptModule(new URL("../src/lib/learning-attempts.ts", import.meta.url));
const attemptSource = await readFile(new URL("../src/lib/learning-attempts.ts", import.meta.url), "utf8");
const attemptOutput = ts.transpileModule(attemptSource, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const attemptModuleUrl = "data:text/javascript;base64," + Buffer.from(attemptOutput).toString("base64");
const storeSource = await readFile(new URL("../src/lib/local-learning-attempt-store.ts", import.meta.url), "utf8");
const storeOutput = ts.transpileModule(storeSource.replace(
  'from "./learning-attempts"',
  'from "' + attemptModuleUrl + '"',
), {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const store = await import("data:text/javascript;base64," + Buffer.from(storeOutput).toString("base64"));

class MemoryStorage {
  values = new Map();
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

beforeEach(() => { globalThis.window = { localStorage: new MemoryStorage() }; });

function attempt(overrides = {}) {
  return {
    schemaVersion: "learning-attempt/1.0", attemptId: "attempt-1",
    learnerId: "local:learner-1", curriculumId: "iraq-national",
    textbookEditionId: "edition-2026", lessonId: "lesson-1",
    exerciseId: "exercise-1", subjectId: "biology", skillIds: ["cell-structure"],
    response: { kind: "text", value: "The cell membrane controls movement." },
    assistance: { hintLevel: 0, usedWorkedExample: false, revealedAnswer: false },
    assessment: {
      verdict: "correct", score: 1, confidence: 0.96, reviewRequired: false,
      criteria: [{ criterionId: "meaning", outcome: "met", expected: "Explain the role", observed: "Controls movement", sourceRefs: ["book:p12"] }],
    },
    submittedAt: "2026-12-20T10:00:00.000Z", sessionId: "session-1", ...overrides,
  };
}

test("accepts a complete evidence-backed attempt", () => {
  assert.equal(engine.validateLearningAttempt(attempt()), true);
});

test("rejects a correct verdict when criteria are partial or unassessed", () => {
  for (const outcome of ["partially-met", "not-assessed"]) {
    const invalid = attempt({ assessment: { ...attempt().assessment, criteria: [{ criterionId: "meaning", outcome, expected: "Explain", observed: "Partial" }] } });
    assert.equal(engine.validateLearningAttempt(invalid), false);
  }
});

test("rejects low-confidence feedback without a review flag", () => {
  const invalid = attempt({ assessment: { ...attempt().assessment, confidence: 0.6 } });
  assert.equal(engine.validateLearningAttempt(invalid), false);
});

test("assisted correct answers do not count as independent mastery", () => {
  const assisted = attempt({ assistance: { hintLevel: 2, usedWorkedExample: false, revealedAnswer: false } });
  assert.equal(engine.isIndependentAttempt(assisted), false);
  const progress = engine.deriveSkillProgress([assisted], "cell-structure");
  assert.equal(progress.independentCorrect, 0);
  assert.equal(progress.assistedCorrect, 1);
  assert.equal(progress.status, "practicing");
});

test("mastery requires repeated independent success across separate days", () => {
  const attempts = [
    attempt({ attemptId: "a1", submittedAt: "2026-12-20T10:00:00.000Z", sessionId: "s1" }),
    attempt({ attemptId: "a2", submittedAt: "2026-12-21T10:00:00.000Z", sessionId: "s2" }),
    attempt({ attemptId: "a3", submittedAt: "2026-12-21T12:00:00.000Z", sessionId: "s3" }),
  ];
  const progress = engine.deriveSkillProgress(attempts, "cell-structure");
  assert.equal(progress.status, "mastered");
  assert.equal(progress.independentCorrect, 3);
  assert.equal(progress.distinctIndependentStudyDays, 2);
});

test("a recent incorrect attempt prevents mastery", () => {
  const wrong = attempt({
    attemptId: "a4", submittedAt: "2026-12-22T10:00:00.000Z",
    assessment: { verdict: "incorrect", score: 0, confidence: 0.96, reviewRequired: false,
      criteria: [{ criterionId: "meaning", outcome: "not-met", expected: "Explain", observed: "Incorrect explanation" }] },
  });
  const attempts = [
    attempt({ attemptId: "a1", submittedAt: "2026-12-20T10:00:00.000Z" }),
    attempt({ attemptId: "a2", submittedAt: "2026-12-21T10:00:00.000Z" }),
    attempt({ attemptId: "a3", submittedAt: "2026-12-21T12:00:00.000Z" }), wrong,
  ];
  assert.notEqual(engine.deriveSkillProgress(attempts, "cell-structure").status, "mastered");
});

test("the attempt and mastery model is subject-neutral", () => {
  for (const subjectId of ["english", "physics", "chemistry", "biology", "history", "geography"]) {
    const item = attempt({ subjectId, skillIds: [subjectId + "-skill"] });
    assert.equal(engine.deriveSkillProgress([item], subjectId + "-skill").independentCorrect, 1);
  }
});

test("review scheduling returns deterministic intervals", () => {
  const wrong = attempt({ assessment: { verdict: "incorrect", score: 0, confidence: 0.96, reviewRequired: false,
    criteria: [{ criterionId: "meaning", outcome: "not-met", expected: "Explain", observed: "Incorrect" }] } });
  assert.equal(engine.getNextReviewAt(wrong, 5), "2026-12-21T10:00:00.000Z");
  assert.equal(engine.getNextReviewAt(attempt(), 3), "2026-12-27T10:00:00.000Z");
});

test("attempt persistence is idempotent by attemptId", () => {
  const item = attempt();
  assert.equal(store.appendLocalLearningAttempt(item).status, "saved");
  assert.equal(store.appendLocalLearningAttempt(item).status, "already-exists");
  assert.equal(store.loadLocalLearningAttempts().attempts.length, 1);
});

test("invalid submissions cannot overwrite the healthy attempt log", () => {
  const item = attempt();
  store.appendLocalLearningAttempt(item);
  const before = window.localStorage.getItem("rander.learning-attempts.v1");
  assert.throws(() => store.appendLocalLearningAttempt({ ...item, attemptId: "bad", assessment: { ...item.assessment, criteria: [] } }));
  assert.equal(window.localStorage.getItem("rander.learning-attempts.v1"), before);
});

test("malformed attempt history is preserved and blocks unsafe appends", () => {
  window.localStorage.setItem("rander.learning-attempts.v1", "{broken");
  const loaded = store.loadLocalLearningAttempts();
  assert.equal(loaded.recoveryRequired, true);
  assert.equal(store.readLocalLearningAttemptsRecovery(), "{broken");
  assert.throws(() => store.appendLocalLearningAttempt(attempt()), /يحتاج إلى استعادة/);
});


test("restores the last valid backup while preserving a damaged current snapshot", () => {
  const first = attempt({ attemptId: "first" });
  const second = attempt({ attemptId: "second", submittedAt: "2026-12-21T10:00:00.000Z" });
  store.appendLocalLearningAttempt(first);
  store.appendLocalLearningAttempt(second);
  const damaged = "{damaged-current-log";
  window.localStorage.setItem("rander.learning-attempts.v1", damaged);
  assert.equal(store.loadLocalLearningAttempts().recoveryRequired, true);

  const result = store.restoreLocalLearningAttemptsFromBackupSafely();
  assert.equal(result.restored, 1);
  assert.equal(result.preservedCorruptSnapshot, true);
  assert.equal(window.localStorage.getItem("rander.learning-attempts.recovery.v1"), damaged);
  assert.deepEqual(store.loadLocalLearningAttempts().attempts.map((item) => item.attemptId), ["first"]);
});

test("exports current, backup and recovery snapshots in a versioned archive", () => {
  const item = attempt();
  store.appendLocalLearningAttempt(item);
  const archive = JSON.parse(store.exportLocalLearningAttemptsArchive());
  assert.equal(archive.format, "rander-learning-attempts-archive/1.0");
  assert.equal(archive.currentSnapshot, window.localStorage.getItem("rander.learning-attempts.v1"));
  assert.equal(archive.backupSnapshot, null);
  assert.equal(typeof archive.exportedAt, "string");
});


test("does not overwrite a damaged log when its recovery copy cannot be preserved", () => {
  store.appendLocalLearningAttempt(attempt({ attemptId: "first" }));
  store.appendLocalLearningAttempt(attempt({ attemptId: "second", submittedAt: "2026-12-21T10:00:00.000Z" }));
  const damaged = "{cannot-save-recovery";
  window.localStorage.setItem("rander.learning-attempts.v1", damaged);
  const originalSetItem = window.localStorage.setItem.bind(window.localStorage);
  window.localStorage.setItem = (key, value) => {
    if (key === "rander.learning-attempts.recovery.v1") throw new Error("quota");
    originalSetItem(key, value);
  };

  assert.throws(() => store.restoreLocalLearningAttemptsFromBackupSafely(), /حماية البيانات الأصلية/);
  assert.equal(window.localStorage.getItem("rander.learning-attempts.v1"), damaged);
});

test("same attempt ID with changed response or grading is a conflict, never a silent success", () => {
  const original = attempt();
  store.appendLocalLearningAttempt(original);
  assert.throws(
    () => store.appendLocalLearningAttempt({ ...original, response: { ...original.response, value: "A different answer" } }),
    (error) => error.code === "LEARNING_ATTEMPT_IDEMPOTENCY_CONFLICT",
  );
  assert.equal(store.loadLocalLearningAttempts().attempts[0].response.value, original.response.value);
  assert.equal(store.loadLocalLearningAttempts().attempts.length, 1);
});

test("idempotency comparison ignores object property insertion order", () => {
  const original = attempt();
  store.appendLocalLearningAttempt(original);
  const reordered = Object.fromEntries(Object.entries(original).reverse());
  assert.equal(store.appendLocalLearningAttempt(reordered).status, "already-exists");
  assert.equal(store.loadLocalLearningAttempts().attempts.length, 1);
});

test("conflicting retry leaves the last valid backup and current snapshot unchanged", () => {
  const original = attempt();
  store.appendLocalLearningAttempt(original);
  store.appendLocalLearningAttempt(attempt({ attemptId: "attempt-2", submittedAt: "2026-12-21T10:00:00.000Z" }));
  const currentBefore = window.localStorage.getItem("rander.learning-attempts.v1");
  const backupBefore = window.localStorage.getItem("rander.learning-attempts.backup.v1");
  assert.throws(() => store.appendLocalLearningAttempt({
    ...original, assessment: { ...original.assessment, score: 0.5, verdict: "partially-correct",
      criteria: [{ criterionId: "meaning", outcome: "partially-met", expected: "Explain", observed: "Partly explained" }] },
  }), (error) => error.code === "LEARNING_ATTEMPT_IDEMPOTENCY_CONFLICT");
  assert.equal(window.localStorage.getItem("rander.learning-attempts.v1"), currentBefore);
  assert.equal(window.localStorage.getItem("rander.learning-attempts.backup.v1"), backupBefore);
});
