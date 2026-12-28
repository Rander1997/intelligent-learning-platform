import test from "node:test";
import assert from "node:assert/strict";
import { IDBFactory } from "fake-indexeddb";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const queueModule = await loadTypeScriptModule(new URL("../src/lib/assessment-attempt-outbox.ts", import.meta.url));
const syncModule = await loadTypeScriptModule(new URL("../src/lib/assessment-attempt-outbox-sync.ts", import.meta.url));
const serverAt = "2026-12-26T12:05:00.000Z";
function setup() {
  const outbox = new queueModule.AssessmentAttemptOutbox(new IDBFactory());
  return { outbox, add: (commandId, expectedRevision) => outbox.enqueue({
    accountScope: "learner-sync", attemptId: "attempt-sync", commandId, commandType: "answer", expectedRevision,
    payload: { questionId: "q-1", value: commandId },
    createdAt: "2026-12-26T12:00:00.000Z",
  }) };
}
function receipt(entry, overrides = {}) {
  return { outcome: "applied", attemptId: entry.attemptId, commandId: entry.commandId,
    acknowledgedRevision: entry.expectedRevision + 1, serverAt, ...overrides };
}

test("flush sends commands sequentially and removes only server-acknowledged entries", async () => {
  const { outbox, add } = setup();
  await add("c1", 0); await add("c2", 1);
  const sent = [];
  const result = await syncModule.flushAssessmentAttemptOutbox({ outbox, accountScope: "learner-sync", attemptId: "attempt-sync",
    send: async (entry) => { sent.push(entry.commandId); return receipt(entry); } });
  assert.deepEqual(sent, ["c1", "c2"]);
  assert.equal(result.status, "flushed");
  assert.equal(result.acknowledged, 2);
  assert.equal(result.remaining, 0);
  await outbox.close();
});

test("network failure retains the same command and stops later sends", async () => {
  const { outbox, add } = setup();
  await add("c1", 0); await add("c2", 1);
  let calls = 0;
  const result = await syncModule.flushAssessmentAttemptOutbox({ outbox, accountScope: "learner-sync", attemptId: "attempt-sync",
    send: async () => { calls += 1; throw new Error("offline"); } });
  assert.equal(calls, 1);
  assert.equal(result.status, "network-error");
  const state = await outbox.snapshot("learner-sync", "attempt-sync");
  assert.deepEqual(state.entries.map((entry) => entry.commandId), ["c1", "c2"]);
  assert.equal(state.entries[0].retryCount, 1);
  await outbox.close();
});

test("server conflict blocks later commands and never silently rebases them", async () => {
  const { outbox, add } = setup();
  await add("c1", 0); await add("c2", 1);
  const result = await syncModule.flushAssessmentAttemptOutbox({ outbox, accountScope: "learner-sync", attemptId: "attempt-sync",
    send: async (entry) => ({ outcome: "conflict", attemptId: entry.attemptId,
      commandId: entry.commandId, reason: "revision mismatch" }) });
  assert.equal(result.status, "blocked");
  const state = await outbox.snapshot("learner-sync", "attempt-sync");
  assert.deepEqual(state.entries.map((entry) => entry.status), ["conflict", "blocked"]);
  await outbox.close();
});

test("malformed server receipt is not treated as a successful save", async () => {
  const { outbox, add } = setup();
  await add("c1", 0);
  const result = await syncModule.flushAssessmentAttemptOutbox({ outbox, accountScope: "learner-sync", attemptId: "attempt-sync",
    send: async (entry) => receipt(entry, { acknowledgedRevision: 99 }) });
  assert.equal(result.status, "invalid-receipt");
  assert.equal((await outbox.snapshot("learner-sync", "attempt-sync")).entries.length, 1);
  await outbox.close();
});

test("empty queues are no-ops and bounded batches leave remaining commands queued", async () => {
  const { outbox, add } = setup();
  const empty = await syncModule.flushAssessmentAttemptOutbox({ outbox, accountScope: "learner-sync", attemptId: "attempt-sync", send: async () => {
    throw new Error("must not send");
  } });
  assert.equal(empty.status, "empty");
  await add("c1", 0); await add("c2", 1);
  const limited = await syncModule.flushAssessmentAttemptOutbox({ outbox, accountScope: "learner-sync", attemptId: "attempt-sync",
    maxCommands: 1, send: async (entry) => receipt(entry) });
  assert.equal(limited.status, "limit-reached");
  assert.equal(limited.acknowledged, 1);
  assert.equal(limited.remaining, 1);
  await outbox.close();
});

test("a malformed conflict receipt is retained instead of deleting or blocking blindly", async () => {
  const { outbox, add } = setup();
  await add("c1", 0);
  const result = await syncModule.flushAssessmentAttemptOutbox({ outbox, accountScope: "learner-sync", attemptId: "attempt-sync",
    send: async (entry) => ({ outcome: "conflict", attemptId: entry.attemptId,
      commandId: entry.commandId, reason: "" }) });
  assert.equal(result.status, "invalid-receipt");
  const state = await outbox.snapshot("learner-sync", "attempt-sync");
  assert.equal(state.entries[0].status, "pending");
  assert.equal(state.entries[0].retryCount, 1);
  await outbox.close();
});


test("a concurrent flush reports busy instead of sending the leased queue head twice", async () => {
  const { outbox, add } = setup();
  await add("c1", 0);
  let entered;
  let release;
  const enteredPromise = new Promise((resolve) => { entered = resolve; });
  const gate = new Promise((resolve) => { release = resolve; });
  let firstCalls = 0;
  let secondCalls = 0;
  const first = syncModule.flushAssessmentAttemptOutbox({
    outbox, accountScope: "learner-sync", attemptId: "attempt-sync",
    send: async (entry) => { firstCalls += 1; entered(); await gate; return receipt(entry); },
  });
  await enteredPromise;
  const second = await syncModule.flushAssessmentAttemptOutbox({
    outbox, accountScope: "learner-sync", attemptId: "attempt-sync",
    send: async (entry) => { secondCalls += 1; return receipt(entry); },
  });
  assert.equal(second.status, "busy");
  assert.equal(secondCalls, 0);
  release();
  const firstResult = await first;
  assert.equal(firstResult.status, "flushed");
  assert.equal(firstCalls, 1);
  await outbox.close();
});


test("a lease reclaimed while a server request is in flight returns busy without losing queued work", async () => {
  const { outbox, add } = setup();
  await add("c1", 0); await add("c2", 1);
  let sends = 0;
  const result = await syncModule.flushAssessmentAttemptOutbox({
    outbox, accountScope: "learner-sync", attemptId: "attempt-sync",
    send: async (entry) => {
      sends += 1;
      const reclaimed = await outbox.claimNext(
        "learner-sync", "attempt-sync", "other-tab",
        new Date(Date.now() + 120_000).toISOString(), 60_000,
      );
      assert.equal(reclaimed?.commandId, "c1");
      return receipt(entry);
    },
  });
  assert.equal(sends, 1);
  assert.equal(result.status, "busy");
  assert.equal(result.acknowledged, 0);
  const state = await outbox.snapshot("learner-sync", "attempt-sync");
  assert.deepEqual(state.entries.map((entry) => entry.commandId), ["c1", "c2"]);
  assert.equal(state.entries[0].leaseOwner, "other-tab");
  await outbox.close();
});


test("a reclaimed lease during a failed request is reported busy without a retry mutation", async () => {
  const { outbox, add } = setup();
  await add("c1", 0);
  const result = await syncModule.flushAssessmentAttemptOutbox({
    outbox, accountScope: "learner-sync", attemptId: "attempt-sync",
    send: async () => {
      await outbox.claimNext("learner-sync", "attempt-sync", "other-tab",
        new Date(Date.now() + 120_000).toISOString(), 60_000);
      throw new Error("late network failure");
    },
  });
  assert.equal(result.status, "busy");
  const state = await outbox.snapshot("learner-sync", "attempt-sync");
  assert.equal(state.entries[0].retryCount, 0);
  assert.equal(state.entries[0].leaseOwner, "other-tab");
  await outbox.close();
});
