import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const api = await loadTypeScriptModule(new URL("../src/lib/lesson-speech-manifest.ts", import.meta.url));
const lesson = {
  schemaVersion: "universal-lesson/1.0", id: "lesson-1", status: "published", title: "Cell structure",
  curriculum: { subjectId: "science", subjectTitle: "Science", language: "en", textbookIds: ["book-1"] },
  learningObjectives: ["Identify cell parts"], capabilities: ["explanation", "practice"],
  blocks: [
    { id: "b1", type: "explanation", title: "The cell", body: "A cell is the basic unit.", citations: [] },
    { id: "b2", type: "exercise", prompt: "Name the cell part.", responseType: "choice", choices: ["Nucleus", "Cell wall"], answerKey: "Nucleus", citations: [] },
    { id: "b3", type: "worked-example", prompt: "Example", steps: ["Step one"], answer: "Final answer", citations: [] },
  ],
  review: { required: true, reviewedBy: "owner", reviewedAt: "2026-12-27T10:00:00.000Z" },
};
test("collects lesson explanations, worked steps, prompts, and choices", () => {
  const lines = api.collectLessonSpeechLines(lesson);
  const text = lines.map((line) => line.text);
  assert.ok(text.includes("A cell is the basic unit."));
  assert.ok(text.includes("Name the cell part."));
  assert.ok(text.includes("Nucleus"));
  assert.ok(text.includes("Step one"));
  assert.ok(!text.includes("Nucleus") || !text.includes("answerKey"));
});
test("interaction feedback, hints, retries and completion can be registered explicitly", () => {
  const lines = api.collectLessonSpeechLines(lesson, { interactionLines: [
    { contextKey: "question:q1:incorrect", text: "Try reviewing the cell diagram.", locale: "en", voiceProfile: "teacher", role: "incorrect-feedback" },
    { contextKey: "question:q1:hint:1", text: "Look at the center of the cell.", locale: "en", voiceProfile: "teacher", role: "hint" },
    { contextKey: "lesson:complete", text: "Lesson complete.", locale: "en", voiceProfile: "teacher", role: "completion" },
  ]});
  assert.equal(lines.filter((line) => line.role === "incorrect-feedback").length, 1);
  assert.equal(lines.filter((line) => line.role === "hint").length, 1);
});
test("unchanged approved assets retain their stable keys and approval", () => {
  const line = { contextKey: "lesson:1:title", text: "Hello", locale: "en", voiceProfile: "v1", role: "lesson-content" };
  const first = api.reconcileSpeechAssetManifest("lesson-1", [line]);
  const approved = { ...first, entries: [{ ...first.entries[0], status: "approved", audioAssetRef: "audio/a1" }] };
  const next = api.reconcileSpeechAssetManifest("lesson-1", [line], approved);
  assert.equal(next.entries[0].key, approved.entries[0].key);
  assert.equal(next.entries[0].status, "approved");
  assert.equal(next.entries[0].audioAssetRef, "audio/a1");
});
test("edited phrase invalidates prior audio and changes its asset key", () => {
  const before = api.reconcileSpeechAssetManifest("lesson-1", [{ contextKey: "feedback:wrong", text: "Try again", locale: "en", voiceProfile: "v1", role: "retry" }]);
  const approved = { ...before, entries: [{ ...before.entries[0], status: "approved", audioAssetRef: "audio/old" }] };
  const after = api.reconcileSpeechAssetManifest("lesson-1", [{ contextKey: "feedback:wrong", text: "Try once more", locale: "en", voiceProfile: "v1", role: "retry" }], approved);
  assert.notEqual(after.entries[0].key, approved.entries[0].key);
  assert.equal(after.entries[0].status, "pending");
  assert.equal(after.staleEntries[0].status, "stale");
});
test("locale, voice and context keep semantically distinct speech assets separate", () => {
  const lines = [
    { contextKey: "yes", text: "Yes", locale: "en", voiceProfile: "teacher-a", role: "correct-feedback" },
    { contextKey: "yes", text: "Yes", locale: "ar", voiceProfile: "teacher-a", role: "correct-feedback" },
    { contextKey: "yes", text: "Yes", locale: "en", voiceProfile: "teacher-b", role: "correct-feedback" },
    { contextKey: "retry", text: "Yes", locale: "en", voiceProfile: "teacher-a", role: "retry" },
  ];
  const manifest = api.reconcileSpeechAssetManifest("lesson-1", lines);
  assert.equal(new Set(manifest.entries.map((entry) => entry.key)).size, 4);
});
test("runtime plays approved assets only and falls back to text without live synthesis", () => {
  const manifest = api.reconcileSpeechAssetManifest("lesson-1", [{ contextKey: "a", text: "Welcome", locale: "en", voiceProfile: "v1", role: "instruction" }]);
  const pending = api.resolveReleasedSpeechAsset(manifest, manifest.entries[0].key);
  assert.equal(pending.mode, "text-fallback");
  assert.equal(pending.reason, "not-approved");
  const ready = { ...manifest, entries: [{ ...manifest.entries[0], status: "approved", audioAssetRef: "asset/welcome" }] };
  assert.deepEqual(api.resolveReleasedSpeechAsset(ready, ready.entries[0].key), { mode: "play-approved-asset", key: ready.entries[0].key, audioAssetRef: "asset/welcome" });
});

test("changing the semantic role of an identical phrase invalidates the old asset identity", () => {
  const first = api.reconcileSpeechAssetManifest("lesson-1", [
    { contextKey: "answer-feedback", text: "Correct", locale: "en", voiceProfile: "v1", role: "correct-feedback" },
  ]);
  const next = api.reconcileSpeechAssetManifest("lesson-1", [
    { contextKey: "answer-feedback", text: "Correct", locale: "en", voiceProfile: "v1", role: "instruction" },
  ], first);
  assert.notEqual(next.entries[0].key, first.entries[0].key);
  assert.equal(next.entries[0].status, "pending");
  assert.equal(next.staleEntries[0].status, "stale");
});

test("ignores malformed supplemental speech lines instead of crashing the manifest builder", () => {
  const lines = api.collectLessonSpeechLines(lesson, { interactionLines: [
    null,
    { contextKey: "", text: "Bad", locale: "en", voiceProfile: "v1", role: "hint" },
    { contextKey: "good", text: "A valid hint.", locale: "en", voiceProfile: "v1", role: "hint" },
  ] });
  assert.ok(lines.some((line) => line.contextKey === "good"));
  assert.ok(!lines.some((line) => line.contextKey === ""));
});
