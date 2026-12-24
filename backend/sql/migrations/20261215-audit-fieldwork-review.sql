-- Add governed Audit fieldwork execution and independent review history.
-- Legacy tests retain their recorded facts but are not assigned invented actors or decisions.
BEGIN;

ALTER TABLE audit_tests ADD COLUMN IF NOT EXISTS executed_by_user_id TEXT;
ALTER TABLE audit_tests ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;
ALTER TABLE audit_tests ADD COLUMN IF NOT EXISTS conclusion TEXT;
ALTER TABLE audit_tests ADD COLUMN IF NOT EXISTS review_rationale TEXT;

CREATE TABLE IF NOT EXISTS audit_test_review_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  audit_test_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('created','submitted','approved','rejected')),
  from_status TEXT,
  to_status TEXT NOT NULL CHECK (to_status IN ('draft','in_review','approved','rejected')),
  actor_user_id TEXT NOT NULL,
  testing_result TEXT CHECK (testing_result IS NULL OR testing_result IN ('pass','fail','exception','observation')),
  rationale TEXT NOT NULL CHECK (char_length(rationale) BETWEEN 10 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY (workspace_id, audit_test_id)
    REFERENCES audit_tests(workspace_id, id) ON DELETE RESTRICT,
  CONSTRAINT audit_test_review_transition_check CHECK (
    (action = 'created' AND from_status IS NULL AND to_status = 'draft' AND testing_result IS NULL) OR
    (action = 'submitted' AND from_status IN ('draft','rejected') AND to_status = 'in_review' AND testing_result IS NOT NULL) OR
    (action = 'approved' AND from_status = 'in_review' AND to_status = 'approved') OR
    (action = 'rejected' AND from_status = 'in_review' AND to_status = 'rejected')
  )
);

CREATE INDEX IF NOT EXISTS idx_audit_test_review_events_record
  ON audit_test_review_events(workspace_id, audit_test_id, created_at DESC);

CREATE OR REPLACE FUNCTION prevent_audit_test_review_event_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Audit test review history is immutable';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_test_review_events_immutable ON audit_test_review_events;
CREATE TRIGGER trg_audit_test_review_events_immutable
  BEFORE UPDATE OR DELETE ON audit_test_review_events
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_test_review_event_mutation();

COMMIT;
