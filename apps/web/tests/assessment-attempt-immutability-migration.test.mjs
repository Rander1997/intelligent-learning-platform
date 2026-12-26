import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../db/migrations/0002_assessment_attempt_immutability.sql", import.meta.url),
  "utf8",
);

test("attempt identity, timing and both pinned snapshot copies cannot be changed", () => {
  for (const field of ["tenant_id", "learner_id", "attempt_id", "blueprint_id", "snapshot", "started_at", "expires_at", "created_at"]) {
    assert.match(migration, new RegExp("NEW\\." + field + "\\s+IS DISTINCT FROM OLD\\." + field, "i"));
  }
  assert.match(migration, /\(NEW\.runtime\s*->\s*'snapshot'\)\s+IS DISTINCT FROM\s+\(OLD\.runtime\s*->\s*'snapshot'\)/i);
});

test("every accepted update advances the aggregate revision exactly once", () => {
  assert.match(migration, /NEW\.revision\s*<>\s*OLD\.revision\s*\+\s*1/i);
  assert.match(migration, /USING ERRCODE = '40001'/i);
});

test("submitted or expired attempts cannot be mutated again", () => {
  assert.match(migration, /IF OLD\.status <> 'in-progress' THEN/i);
  assert.match(migration, /NEW\.status = 'submitted'[\s\S]*NEW\.submitted_at IS NULL/i);
  assert.match(migration, /NEW\.status = 'expired' AND OLD\.expires_at IS NULL/i);
});

test("database owns the update timestamp instead of trusting client input", () => {
  assert.match(migration, /NEW\.updated_at := clock_timestamp\(\)/i);
});

test("command receipts are append-only and cannot be rewritten or deleted", () => {
  assert.match(migration, /CREATE TRIGGER assessment_attempt_receipts_immutable/i);
  assert.match(migration, /BEFORE UPDATE OR DELETE ON rander\.assessment_attempt_command_receipts/i);
});
