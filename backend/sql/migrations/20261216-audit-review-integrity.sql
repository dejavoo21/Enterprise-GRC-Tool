-- Preserve immutable submission payloads for governed Audit review reconstruction.
-- Existing events remain unchanged and are not assigned invented snapshots.
BEGIN;

ALTER TABLE audit_test_review_events
  ADD COLUMN IF NOT EXISTS conclusion_snapshot TEXT,
  ADD COLUMN IF NOT EXISTS evidence_ids_snapshot UUID[];

ALTER TABLE audit_evidence_request_review_events
  ADD COLUMN IF NOT EXISTS evidence_ids_snapshot UUID[];

DO $$ BEGIN
  ALTER TABLE audit_test_review_events
    ADD CONSTRAINT audit_test_event_submission_snapshot_check CHECK (
      action <> 'submitted' OR (
        conclusion_snapshot IS NOT NULL AND
        char_length(conclusion_snapshot) BETWEEN 10 AND 4000 AND
        evidence_ids_snapshot IS NOT NULL AND
        cardinality(evidence_ids_snapshot) > 0
      )
    ) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE audit_evidence_request_review_events
    ADD CONSTRAINT audit_evidence_event_submission_snapshot_check CHECK (
      action <> 'submitted' OR (
        evidence_ids_snapshot IS NOT NULL AND
        cardinality(evidence_ids_snapshot) > 0
      )
    ) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

COMMIT;
