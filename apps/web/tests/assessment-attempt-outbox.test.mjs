import test from "node:test";
import assert from "node:assert/strict";
import { IDBFactory } from "fake-indexeddb";
import { loadTypeScriptModule } from "./helpers/load-typescript.mjs";

const outboxModule = await loadTypeScriptModule(
  new URL("../src/lib/assessment-attempt-outbox.ts", import.meta.url),
);
const now = "2026-12-26T12:00:00.000Z";
function makeQueue() {
  return new outboxModule.AssessmentAttemptOutbox(new IDBFactory());
}
function command(overrides = {}) {
  return {
    accountScope: "learner-a", attemptId: "attempt-a",
    commandId: "command-a",
    commandType: "answer",
    expectedRevision: 0,
    payload: { questionId: "q-1", value: "choice-b" },
    createdAt: now,
    ...overrides,
  };
}

test("enqueue is durable, ordered, and exact retries are idempotent", async () => {
  const queue = makeQueue();
  const first = await queue.enqueue(command());
  assert.equal(first.status, "queued");
  const retry = await queue.enqueue(command({ payload: { value: "choice-b", questionId: "q-1" } }));
  assert.equal(retry.status, "already-queued");
  assert.equal(retry.entry.sequence, first.entry.sequence);
  const second = await queue.enqueue(command({ commandId: "command-b", expectedRevision: 1,
    payload: { questionId: "q-2", value: "answer" } }));
  assert.equal(second.status, "queued");
  const snapshot = await queue.snapshot("learner-a", "attempt-a");
  assert.deepEqual(snapshot.entries.map((entry) => entry.commandId), ["command-a", "command-b"]);
  assert.equal(snapshot.pendingCount, 2);
  await queue.close();
});

test("reusing a command ID with changed content is an idempotency conflict", async () => {
  const queue = makeQueue();
  await queue.enqueue(command());
  const conflict = await queue.enqueue(command({ payload: { questionId: "q-1", value: "changed" } }));
  assert.equal(conflict.status, "idempotency-conflict");
  const snapshot = await queue.snapshot("learner-a", "attempt-a");
  assert.equal(snapshot.entries.length, 1);
  assert.equal(snapshot.entries[0].payload.value, "choice-b");
  await queue.close();
});

test("only the queue head can be dispatched and acknowledgement advances exactly one revision", async () => {
  const queue = makeQueue();
  await queue.enqueue(command());
  await queue.enqueue(command({ commandId: "command-b", expectedRevision: 1 }));
  assert.equal((await queue.next("learner-a", "attempt-a")).commandId, "command-a");
  await assert.rejects(() => queue.acknowledge("learner-a", "attempt-a", "command-a", 2));
  assert.equal((await queue.snapshot("learner-a", "attempt-a")).entries.length, 2);
  assert.equal(await queue.acknowledge("learner-a", "attempt-a", "command-a", 1), true);
  assert.equal((await queue.next("learner-a", "attempt-a")).commandId, "command-b");
  await queue.close();
});

test("revision conflict blocks the conflicting command and every later command", async () => {
  const queue = makeQueue();
  await queue.enqueue(command());
  await queue.enqueue(command({ commandId: "command-b", expectedRevision: 1 }));
  await queue.enqueue(command({ commandId: "command-c", expectedRevision: 2 }));
  await queue.markConflict("learner-a", "attempt-a", "command-b", "revision conflict");
  const snapshot = await queue.snapshot("learner-a", "attempt-a");
  assert.deepEqual(snapshot.entries.map((entry) => entry.status), ["pending", "conflict", "blocked"]);
  assert.equal(snapshot.blocked, true);
  assert.equal((await queue.next("learner-a", "attempt-a")).commandId, "command-a");
  await queue.acknowledge("learner-a", "attempt-a", "command-a", 1);
  assert.equal(await queue.next("learner-a", "attempt-a"), null);
  await queue.close();
});

test("transient failures increment retry metadata without deleting the command", async () => {
  const queue = makeQueue();
  await queue.enqueue(command());
  await queue.markRetry("learner-a", "attempt-a", "command-a", "network unavailable");
  const snapshot = await queue.snapshot("learner-a", "attempt-a");
  assert.equal(snapshot.entries[0].retryCount, 1);
  assert.equal(snapshot.entries[0].lastError, "network unavailable");
  assert.equal(snapshot.pendingCount, 1);
  await queue.close();
});

test("rejects malformed, oversized, unsafe and non-UTC commands", async () => {
  const queue = makeQueue();
  await assert.rejects(() => queue.enqueue(command({ expectedRevision: -1 })));
  await assert.rejects(() => queue.enqueue(command({ createdAt: "yesterday" })));
  await assert.rejects(() => queue.enqueue(command({ payload: { value: Number.POSITIVE_INFINITY } })));
  await assert.rejects(() => queue.enqueue(command({ payload: { value: "x".repeat(270_000) } })));
  await queue.close();
});

test("outbox rejects dates, maps, class instances, sparse arrays and accessor properties", async () => {
  const queue = makeQueue();
  const sparse = [];
  sparse.length = 1;
  let getterCalls = 0;
  const accessor = {};
  Object.defineProperty(accessor, "value", { enumerable: true, get() { getterCalls += 1; return "answer"; } });
  const invalidPayloads = [
    { value: new Date(now) },
    { value: new Map([["answer", "b"]]) },
    { value: new (class CustomPayload { constructor() { this.value = "b"; } })() },
    { value: sparse },
    { value: accessor },
  ];
  for (const payload of invalidPayloads) {
    await assert.rejects(() => queue.enqueue(command({ commandId: "invalid-" + invalidPayloads.indexOf(payload), payload })));
  }
  assert.equal(getterCalls, 0, "validation must not execute untrusted getters");
  await queue.close();
});

test("different attempts have isolated queues and preserve independent ordering", async () => {
  const queue = makeQueue();
  await queue.enqueue(command());
  await queue.enqueue(command({ attemptId: "attempt-b", commandId: "other" }));
  assert.equal((await queue.snapshot("learner-a", "attempt-a")).entries.length, 1);
  assert.equal((await queue.snapshot("learner-a", "attempt-b")).entries.length, 1);
  await queue.close();
});

test("storage persistence is reported as advisory and unsupported APIs degrade safely", async () => {
  const unsupported = await outboxModule.inspectAssessmentOutboxStorage(undefined);
  assert.deepEqual(unsupported, { persistent: null, usage: null, quota: null });
  assert.equal(await outboxModule.requestAssessmentOutboxPersistence(undefined), false);
  const fakeStorage = {
    persisted: async () => true,
    estimate: async () => ({ usage: 100, quota: 1000 }),
    persist: async () => false,
  };
  assert.deepEqual(await outboxModule.inspectAssessmentOutboxStorage(fakeStorage),
    { persistent: true, usage: 100, quota: 1000 });
  assert.equal(await outboxModule.requestAssessmentOutboxPersistence(fakeStorage), false);
});

test("local queues are isolated between accounts sharing the same device and attempt ID", async () => {
  const queue = makeQueue();
  await queue.enqueue(command({ accountScope: "learner-a", commandId: "same-command" }));
  await queue.enqueue(command({ accountScope: "learner-b", commandId: "same-command" }));
  assert.equal((await queue.snapshot("learner-a", "attempt-a")).entries.length, 1);
  assert.equal((await queue.snapshot("learner-b", "attempt-a")).entries.length, 1);
  assert.equal((await queue.snapshot("learner-a", "attempt-a")).entries[0].accountScope, "learner-a");
  await queue.close();
});


test("queue-head leases serialize claims across tabs and recover after lease expiry", async () => {
  const factory = new IDBFactory();
  const firstTab = new outboxModule.AssessmentAttemptOutbox(factory);
  const secondTab = new outboxModule.AssessmentAttemptOutbox(factory);
  await firstTab.enqueue(command());
  const now = "2026-12-26T12:00:00.000Z";
  const claims = await Promise.all([
    firstTab.claimNext("learner-a", "attempt-a", "tab-a", now, 10_000),
    secondTab.claimNext("learner-a", "attempt-a", "tab-b", now, 10_000),
  ]);
  assert.equal(claims.filter(Boolean).length, 1);
  const owner = claims[0] ? "tab-a" : "tab-b";
  const other = owner === "tab-a" ? "tab-b" : "tab-a";
  await assert.rejects(() => firstTab.acknowledge("learner-a", "attempt-a", "command-a", 1, other));
  const recovered = await secondTab.claimNext("learner-a", "attempt-a", other,
    "2026-12-26T12:00:10.001Z", 10_000);
  assert.equal(recovered?.leaseOwner, other);
  assert.equal(await secondTab.acknowledge("learner-a", "attempt-a", "command-a", 1, other), true);
  await firstTab.close();
  await secondTab.close();
});
