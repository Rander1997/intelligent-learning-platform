import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../db/migrations/0001_assessment_attempt_persistence.sql", import.meta.url),
  "utf8",
);

test("attempt identity is scoped by tenant, learner and immutable attempt ID", () => {
  assert.match(migration, /PRIMARY KEY\s*\(tenant_id, learner_id, attempt_id\)/i);
  assert.match(migration, /snapshot ->> 'attemptId' = attempt_id/i);
  assert.match(migration, /snapshot ->> 'blueprintId' = blueprint_id/i);
});

test("runtime revision and status are tied to relational concurrency fields", () => {
  assert.match(migration, /runtime ->> 'status' = status/i);
  assert.match(migration, /runtime ->> 'revision' = revision::text/i);
  assert.match(migration, /revision bigint NOT NULL DEFAULT 0 CHECK \(revision >= 0\)/i);
});

test("command receipts enforce one idempotency record per attempt command", () => {
  assert.match(migration, /PRIMARY KEY\s*\(tenant_id, learner_id, attempt_id, command_id\)/i);
  assert.match(migration, /request_digest text NOT NULL/i);
  assert.match(migration, /outcome text NOT NULL CHECK/i);
  assert.match(migration, /FOREIGN KEY \(tenant_id, learner_id, attempt_id\)/i);
});

test("audit events are revision-unique and immutable", () => {
  assert.match(migration, /UNIQUE \(tenant_id, learner_id, attempt_id, revision\)/i);
  assert.match(migration, /CREATE TRIGGER assessment_attempt_events_immutable/i);
  assert.match(migration, /BEFORE UPDATE OR DELETE ON rander\.assessment_attempt_events/i);
});

test("active deadlines and learner attempt history have supporting indexes", () => {
  assert.match(migration, /assessment_attempts_learner_status_updated_idx/i);
  assert.match(migration, /assessment_attempts_expiry_idx/i);
  assert.match(migration, /WHERE status = 'in-progress' AND expires_at IS NOT NULL/i);
});

test("expired attempts require a recorded expiry timestamp", () => {
  assert.match(migration, /status = 'expired'[\s\S]*runtime ->> 'expiredAt' IS NOT NULL/i);
});
