-- Rander assessment-attempt persistence foundation.
-- PostgreSQL 15+. This migration defines constraints only; it does not provision
-- roles, authentication, row-level security policies, or application endpoints.
BEGIN;

CREATE SCHEMA IF NOT EXISTS rander;

CREATE TABLE IF NOT EXISTS rander.assessment_attempts (
  tenant_id text NOT NULL,
  learner_id text NOT NULL,
  attempt_id text NOT NULL,
  blueprint_id text NOT NULL,
  snapshot jsonb NOT NULL,
  runtime jsonb NOT NULL,
  status text NOT NULL CHECK (status IN ('in-progress', 'submitted', 'expired')),
  revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
  started_at timestamptz NOT NULL,
  expires_at timestamptz,
  submitted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),

  PRIMARY KEY (tenant_id, learner_id, attempt_id),

  CHECK (length(btrim(tenant_id)) > 0),
  CHECK (length(btrim(learner_id)) > 0),
  CHECK (length(btrim(attempt_id)) > 0),
  CHECK (length(btrim(blueprint_id)) > 0),
  CHECK (jsonb_typeof(snapshot) = 'object'),
  CHECK (jsonb_typeof(runtime) = 'object'),
  CHECK (snapshot ->> 'schemaVersion' = 'rander-assessment-attempt/1.0'),
  CHECK (snapshot ->> 'attemptId' = attempt_id),
  CHECK (snapshot ->> 'blueprintId' = blueprint_id),
  CHECK (runtime ->> 'schemaVersion' = 'rander-assessment-runtime/1.0'),
  CHECK (runtime ->> 'attemptId' = attempt_id),
  CHECK (runtime ->> 'status' = status),
  CHECK (runtime ->> 'revision' = revision::text),
  CHECK (expires_at IS NULL OR expires_at > started_at),
  CHECK (
    (status = 'in-progress' AND submitted_at IS NULL AND runtime ->> 'submittedAt' IS NULL)
    OR
    (status = 'submitted' AND submitted_at IS NOT NULL
      AND (runtime ->> 'submittedAt')::timestamptz = submitted_at)
    OR
    (status = 'expired' AND submitted_at IS NULL AND runtime ->> 'submittedAt' IS NULL
      AND expires_at IS NOT NULL AND runtime ->> 'expiredAt' IS NOT NULL
      AND runtime ->> 'expiredAt' >= runtime ->> 'expiresAt')
  )
);

CREATE INDEX IF NOT EXISTS assessment_attempts_learner_status_updated_idx
  ON rander.assessment_attempts (tenant_id, learner_id, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS assessment_attempts_expiry_idx
  ON rander.assessment_attempts (expires_at)
  WHERE status = 'in-progress' AND expires_at IS NOT NULL;

-- A receipt is committed in the same transaction as the state transition.
-- The composite primary key makes retries safe across concurrent app instances.
CREATE TABLE IF NOT EXISTS rander.assessment_attempt_command_receipts (
  tenant_id text NOT NULL,
  learner_id text NOT NULL,
  attempt_id text NOT NULL,
  command_id text NOT NULL,
  request_digest text NOT NULL,
  outcome text NOT NULL CHECK (outcome IN ('applied', 'already-applied', 'conflict', 'rejected')),
  aggregate_revision bigint NOT NULL CHECK (aggregate_revision >= 0),
  response jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),

  PRIMARY KEY (tenant_id, learner_id, attempt_id, command_id),
  FOREIGN KEY (tenant_id, learner_id, attempt_id)
    REFERENCES rander.assessment_attempts (tenant_id, learner_id, attempt_id)
    ON DELETE RESTRICT,
  CHECK (length(btrim(command_id)) BETWEEN 1 AND 200),
  CHECK (length(request_digest) BETWEEN 16 AND 256),
  CHECK (jsonb_typeof(response) = 'object')
);

CREATE INDEX IF NOT EXISTS assessment_attempt_receipts_created_idx
  ON rander.assessment_attempt_command_receipts (tenant_id, learner_id, created_at DESC);

-- Append-only audit metadata. Do not put raw answer text or sensitive learner
-- content in metadata; store digests and bounded operational context instead.
CREATE TABLE IF NOT EXISTS rander.assessment_attempt_events (
  event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id text NOT NULL,
  learner_id text NOT NULL,
  attempt_id text NOT NULL,
  revision bigint NOT NULL CHECK (revision >= 0),
  command_id text,
  event_type text NOT NULL CHECK (event_type IN ('attempt-created', 'answer-saved', 'attempt-submitted', 'attempt-expired')),
  event_digest text NOT NULL,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),

  FOREIGN KEY (tenant_id, learner_id, attempt_id)
    REFERENCES rander.assessment_attempts (tenant_id, learner_id, attempt_id)
    ON DELETE RESTRICT,
  UNIQUE (tenant_id, learner_id, attempt_id, revision),
  CHECK (length(btrim(event_digest)) BETWEEN 16 AND 256),
  CHECK (jsonb_typeof(metadata) = 'object')
);

CREATE INDEX IF NOT EXISTS assessment_attempt_events_timeline_idx
  ON rander.assessment_attempt_events (tenant_id, learner_id, attempt_id, revision);

CREATE OR REPLACE FUNCTION rander.reject_assessment_event_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'assessment attempt events are append-only'
    USING ERRCODE = '55000';
END;
$$;

DROP TRIGGER IF EXISTS assessment_attempt_events_immutable
  ON rander.assessment_attempt_events;
CREATE TRIGGER assessment_attempt_events_immutable
  BEFORE UPDATE OR DELETE ON rander.assessment_attempt_events
  FOR EACH ROW EXECUTE FUNCTION rander.reject_assessment_event_mutation();

COMMIT;
