-- Enforce the same pinned snapshot in both aggregate representations and
-- require fixed-width SHA-256 digests for durable command/audit identity.
-- PostgreSQL 15+. Apply after 0002_assessment_attempt_immutability.sql.
BEGIN;

ALTER TABLE rander.assessment_attempts
  ADD CONSTRAINT assessment_attempt_runtime_snapshot_matches
  CHECK (runtime ? 'snapshot' AND (runtime -> 'snapshot') = snapshot) NOT VALID;

ALTER TABLE rander.assessment_attempt_command_receipts
  ADD CONSTRAINT assessment_attempt_receipt_sha256_digest
  CHECK (request_digest ~ '^[0-9a-f]{64}

ALTER TABLE rander.assessment_attempt_events
  ADD CONSTRAINT assessment_attempt_event_sha256_digest
  CHECK (event_digest ~ '^[0-9a-f]{64}

COMMIT;
) NOT VALID;

ALTER TABLE rander.assessment_attempt_events
  ADD CONSTRAINT assessment_attempt_event_sha256_digest
  CHECK (event_digest ~ '^[0-9a-f]{64}$');

COMMIT;
) NOT VALID;

COMMIT;
) NOT VALID;

ALTER TABLE rander.assessment_attempt_events
  ADD CONSTRAINT assessment_attempt_event_sha256_digest
  CHECK (event_digest ~ '^[0-9a-f]{64}$');

COMMIT;
