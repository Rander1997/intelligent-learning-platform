import test from "node:test";
import assert from "node:assert/strict";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";
const engine = await loadTypeScriptModule(new URL("../src/lib/learning-progress-ledger.ts", import.meta.url));
const scope = { learnerId: "student-1", lessonId: "lesson-1", contentScope: "official-curriculum", now: "2026-12-27T12:00:00.000Z" };
const base = { schemaVersion: "learning-progress-event/1.0", eventId: "event-1", sequence: 1,
 learnerId: "student-1", lessonId: "lesson-1", contentScope: "official-curriculum",
 actorId: "student-1", actorRole: "learner", occurredAt: "2026-12-27T11:00:00.000Z",
 recordedAt: "2026-12-27T11:00:01.000Z", eventType: "assessment-attempt-recorded",
 payload: { itemId: "q1", result: "correct", assistance: "none", sourceBlockIds: ["exercise-1"] } };
const add = (ledger, event = base) => engine.appendLearningProgressEvent(ledger, event, scope.now);

test("validates and preserves explicit learning mode and response metadata", () => {
 const ledger = engine.createLearningProgressLedger(scope);
 const enriched = { ...base, payload: { ...base.payload, learningMode: "transfer", responseTimeMs: 4500, selfConfidence: 0.75 } };
 const saved = add(ledger, enriched);
 assert.equal(saved.status, "appended");
 const projected = engine.projectLearningProgressToAdaptiveAttempts(saved.ledger, scope);
 assert.equal(projected.attempts[0].learningMode, "transfer");
 assert.equal(projected.attempts[0].responseTimeMs, 4500);
 assert.equal(projected.attempts[0].selfConfidence, 0.75);
});
test("rejects invented learning modes and out-of-range response metadata", () => {
 const ledger = engine.createLearningProgressLedger(scope);
 assert.equal(add(ledger, { ...base, payload: { ...base.payload, learningMode: "guess" } }).status, "rejected");
 assert.equal(add(ledger, { ...base, payload: { ...base.payload, responseTimeMs: -1 } }).status, "rejected");
 assert.equal(add(ledger, { ...base, payload: { ...base.payload, selfConfidence: 1.5 } }).status, "rejected");
});

test("creates an empty learner- and lesson-scoped ledger", () => {
 const ledger = engine.createLearningProgressLedger(scope);
 assert.equal(ledger.events.length, 0);
 assert.equal(ledger.learnerId, "student-1");
 assert.equal(ledger.contentScope, "official-curriculum");
});
test("appends a valid assessment event and preserves the original snapshot", () => {
 const ledger = engine.createLearningProgressLedger(scope);
 const result = add(ledger);
 assert.equal(result.status, "appended");
 assert.equal(result.ledger.events.length, 1);
 assert.equal(ledger.events.length, 0);
});
test("treats an identical retry as idempotent", () => {
 const ledger = add(engine.createLearningProgressLedger(scope)).ledger;
 const retry = add(ledger);
 assert.equal(retry.status, "duplicate");
 assert.equal(retry.ledger.events.length, 1);
});
test("rejects event ID reuse with a different payload", () => {
 const ledger = add(engine.createLearningProgressLedger(scope)).ledger;
 const conflict = add(ledger, { ...base, payload: { ...base.payload, result: "incorrect" } });
 assert.equal(conflict.status, "rejected");
});
test("rejects cross-learner, cross-lesson and cross-content-scope events", () => {
 const ledger = engine.createLearningProgressLedger(scope);
 for (const event of [
  { ...base, learnerId: "student-2" }, { ...base, lessonId: "lesson-2" },
  { ...base, contentScope: "learner-upload" },
 ]) assert.equal(add(ledger, event).status, "rejected");
});
test("rejects future timestamps, out-of-order sequence and learner-forged diagnoses", () => {
 const ledger = engine.createLearningProgressLedger(scope);
 assert.equal(add(ledger, { ...base, occurredAt: "2026-12-28T00:00:00Z" }).status, "rejected");
 assert.equal(add(ledger, { ...base, sequence: 2 }).status, "rejected");
 assert.equal(add(ledger, { ...base, payload: { ...base.payload, diagnosedError: "concept" } }).status, "rejected");
});
test("requires teacher or system role for unresolved grading", () => {
 const ledger = engine.createLearningProgressLedger(scope);
 assert.equal(add(ledger, { ...base, payload: { ...base.payload, result: "needs-review" } }).status, "rejected");
});
test("requires a teacher identity and an existing target attempt for review decisions", () => {
 const ledger = add(engine.createLearningProgressLedger(scope)).ledger;
 const review = { ...base, eventId: "review-1", sequence: 2, actorId: "teacher-1", actorRole: "teacher",
  eventType: "teacher-review-recorded", payload: { targetEventId: "event-1", decision: "resolved", resolvedResult: "incorrect" } };
 assert.equal(add(ledger, review).status, "appended");
 const orphan = { ...review, eventId: "review-2", sequence: 2, payload: { targetEventId: "missing", decision: "resolved" } };
 assert.equal(add(ledger, orphan).status, "rejected");
});
test("projects only assessment events into adaptive attempts", () => {
 let ledger = add(engine.createLearningProgressLedger(scope)).ledger;
 const hint = { ...base, eventId: "hint-1", sequence: 2, eventType: "hint-used",
  payload: { itemId: "q1", hintId: "hint-a", sourceBlockId: "exercise-1" } };
 ledger = add(ledger, hint).ledger;
 const projection = engine.projectLearningProgressToAdaptiveAttempts(ledger, scope);
 assert.equal(projection.attempts.length, 1);
 assert.equal(projection.attempts[0].itemId, "q1");
 assert.equal(projection.ignoredEventCount, 1);
});
test("teacher review decisions change the projected grading state without deleting evidence", () => {
 let ledger = add(engine.createLearningProgressLedger(scope), { ...base, payload: { ...base.payload, result: "needs-review" }, actorRole: "system" }).ledger;
 const review = { ...base, eventId: "review-1", sequence: 2, actorId: "teacher-1", actorRole: "teacher",
  eventType: "teacher-review-recorded", payload: { targetEventId: "event-1", decision: "resolved", resolvedResult: "incorrect" } };
 ledger = add(ledger, review).ledger;
 const projection = engine.projectLearningProgressToAdaptiveAttempts(ledger, scope);
 assert.equal(projection.attempts[0].result, "incorrect");
});
test("rejects invalid ledger snapshots and sequence gaps", () => {
 const ledger = add(engine.createLearningProgressLedger(scope)).ledger;
 assert.equal(engine.isLearningProgressLedgerSafe(ledger, scope.now), true);
 assert.equal(engine.isLearningProgressLedgerSafe({ ...ledger, events: [{ ...ledger.events[0], sequence: 4 }] }, scope.now), false);
});
test("keeps official curriculum and learner-upload progress in separate ledgers", () => {
 const ledger = engine.createLearningProgressLedger({ ...scope, contentScope: "learner-upload" });
 assert.equal(add(ledger).status, "rejected");
});

test("rejects a resolved review without an explicit teacher-assigned result", () => {
 const ledger = add(engine.createLearningProgressLedger(scope)).ledger;
 const review = { ...base, eventId: "review-1", sequence: 2, actorId: "teacher-1", actorRole: "teacher",
  eventType: "teacher-review-recorded", payload: { targetEventId: "event-1", decision: "resolved" } };
 assert.equal(add(ledger, review).status, "rejected");
});
test("rejects a review event that predates its target attempt", () => {
 const ledger = add(engine.createLearningProgressLedger(scope)).ledger;
 const review = { ...base, eventId: "review-1", sequence: 2, actorId: "teacher-1", actorRole: "teacher",
  occurredAt: "2026-12-27T10:00:00Z", recordedAt: "2026-12-27T10:00:01Z",
  eventType: "teacher-review-recorded", payload: { targetEventId: "event-1", decision: "resolved", resolvedResult: "correct" } };
 assert.equal(add(ledger, review).status, "rejected");
});
test("does not append to a tampered starting ledger", () => {
 const ledger = add(engine.createLearningProgressLedger(scope)).ledger;
 const tampered = { ...ledger, events: [{ ...ledger.events[0], sequence: 9 }] };
 assert.equal(add(tampered, { ...base, eventId: "event-2", sequence: 2 }).status, "rejected");
});

test("refuses to project adaptive evidence from a tampered ledger snapshot", () => {
 const ledger = add(engine.createLearningProgressLedger(scope)).ledger;
 const tampered = { ...ledger, events: [{ ...ledger.events[0], learnerId: "student-2" }] };
 const projection = engine.projectLearningProgressToAdaptiveAttempts(tampered, scope);
 assert.equal(projection.attempts.length, 0);
 assert.ok(projection.issues.length > 0);
});

test("fails closed for null event rows and missing projection scope", () => {
 const ledger = engine.createLearningProgressLedger(scope);
 assert.equal(engine.isLearningProgressLedgerSafe({ ...ledger, events: [null] }, scope.now), false);
 const projection = engine.projectLearningProgressToAdaptiveAttempts(ledger, null);
 assert.equal(projection.attempts.length, 0);
 assert.ok(projection.issues.length > 0);
});
test("rejects a new event whose server recording time moves backwards", () => {
 const ledger = add(engine.createLearningProgressLedger(scope)).ledger;
 const next = { ...base, eventId: "event-2", sequence: 2,
  occurredAt: "2026-12-27T10:30:00Z", recordedAt: "2026-12-27T10:30:01Z" };
 assert.equal(add(ledger, next).status, "rejected");
});
