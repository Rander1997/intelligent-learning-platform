import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../db/migrations/0003_assessment_attempt_integrity.sql", import.meta.url),
  "utf8",
);

test("database requires the embedded runtime snapshot to match the immutable snapshot column", () => {
  assert.match(migration, /runtime\s*->\s*'snapshot'\)\s*=\s*snapshot/i);
  assert.match(migration, /NOT\s+VALID/i);
  assert.match(migration, /runtime\s*\?\s*'snapshot'/i);
});

test("database receipts and audit events require canonical SHA-256 digests", () => {
  assert.match(migration, /request_digest\s*~\s*'\^\[0-9a-f\]\{64\}\
  assert.match(migration, /event_digest\s*~\s*'\^\[0-9a-f\]\{64\}\
  assert.match(migration, /ALTER TABLE rander\.assessment_attempt_command_receipts/i);
  assert.match(migration, /ALTER TABLE rander\.assessment_attempt_events/i);
});
\)\s+NOT\s+VALID/i);
  assert.match(migration, /event_digest\s*~\s*'\^\[0-9a-f\]\{64\}\$'/i);
  assert.match(migration, /ALTER TABLE rander\.assessment_attempt_command_receipts/i);
  assert.match(migration, /ALTER TABLE rander\.assessment_attempt_events/i);
});
\)\s+NOT\s+VALID/i);
  assert.match(migration, /ALTER TABLE rander\.assessment_attempt_command_receipts/i);
  assert.match(migration, /ALTER TABLE rander\.assessment_attempt_events/i);
});
\)\s+NOT\s+VALID/i);
  assert.match(migration, /event_digest\s*~\s*'\^\[0-9a-f\]\{64\}\$'/i);
  assert.match(migration, /ALTER TABLE rander\.assessment_attempt_command_receipts/i);
  assert.match(migration, /ALTER TABLE rander\.assessment_attempt_events/i);
});
