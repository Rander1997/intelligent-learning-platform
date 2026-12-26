-- Harden assessment-attempt aggregates against accidental or unsafe mutation.
-- PostgreSQL 15+. Apply after 0001_assessment_attempt_persistence.sql.
BEGIN;

CREATE OR REPLACE FUNCTION rander.guard_assessment_attempt_update()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id
     OR NEW.learner_id IS DISTINCT FROM OLD.learner_id
     OR NEW.attempt_id IS DISTINCT FROM OLD.attempt_id
     OR NEW.blueprint_id IS DISTINCT FROM OLD.blueprint_id
     OR NEW.snapshot IS DISTINCT FROM OLD.snapshot
     OR NEW.started_at IS DISTINCT FROM OLD.started_at
     OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'assessment attempt identity and snapshot are immutable'
      USING ERRCODE = '55000';
  END IF;

  -- The runtime embeds its own pinned snapshot; protect both copies.
  IF (NEW.runtime -> 'snapshot') IS DISTINCT FROM (OLD.runtime -> 'snapshot') THEN
    RAISE EXCEPTION 'embedded assessment snapshot is immutable'
      USING ERRCODE = '55000';
  END IF;

  IF OLD.status <> 'in-progress' THEN
    RAISE EXCEPTION 'closed assessment attempts cannot be changed'
      USING ERRCODE = '55000';
  END IF;

  IF NEW.revision <> OLD.revision + 1 THEN
    RAISE EXCEPTION 'assessment attempt revision must advance exactly once'
      USING ERRCODE = '40001';
  END IF;

  IF NEW.status NOT IN ('in-progress', 'submitted', 'expired') THEN
    RAISE EXCEPTION 'invalid assessment attempt status'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.status = 'submitted' THEN
    IF NEW.submitted_at IS NULL
       OR NEW.submitted_at < OLD.started_at
       OR (OLD.expires_at IS NOT NULL AND NEW.submitted_at >= OLD.expires_at) THEN
      RAISE EXCEPTION 'submission timestamp is outside the permitted attempt window'
        USING ERRCODE = '23514';
    END IF;
  ELSIF NEW.submitted_at IS NOT NULL THEN
    RAISE EXCEPTION 'only submitted attempts may have submitted_at'
      USING ERRCODE = '23514';
  END IF;

  IF NEW.status = 'expired' AND OLD.expires_at IS NULL THEN
    RAISE EXCEPTION 'attempts without a deadline cannot transition to expired'
      USING ERRCODE = '23514';
  END IF;

  -- Never accept a client-supplied update timestamp as authoritative.
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS assessment_attempts_guard_update
  ON rander.assessment_attempts;
CREATE TRIGGER assessment_attempts_guard_update
  BEFORE UPDATE ON rander.assessment_attempts
  FOR EACH ROW EXECUTE FUNCTION rander.guard_assessment_attempt_update();

CREATE OR REPLACE FUNCTION rander.reject_assessment_receipt_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'assessment attempt command receipts are immutable'
    USING ERRCODE = '55000';
END;
$$;

DROP TRIGGER IF EXISTS assessment_attempt_receipts_immutable
  ON rander.assessment_attempt_command_receipts;
CREATE TRIGGER assessment_attempt_receipts_immutable
  BEFORE UPDATE OR DELETE ON rander.assessment_attempt_command_receipts
  FOR EACH ROW EXECUTE FUNCTION rander.reject_assessment_receipt_mutation();

COMMIT;
