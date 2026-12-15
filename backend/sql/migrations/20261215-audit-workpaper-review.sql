-- Add governed, independently reviewed Audit workpaper lifecycle provenance.
-- Existing workpapers remain draft without invented creator or approval facts.
BEGIN;

ALTER TABLE audit_workpapers ADD COLUMN IF NOT EXISTS created_by_user_id TEXT;
ALTER TABLE audit_workpapers ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'draft';
ALTER TABLE audit_workpapers ADD COLUMN IF NOT EXISTS submitted_by_user_id TEXT;
ALTER TABLE audit_workpapers ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;
ALTER TABLE audit_workpapers ADD COLUMN IF NOT EXISTS reviewed_by_user_id TEXT;
ALTER TABLE audit_workpapers ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE audit_workpapers ADD COLUMN IF NOT EXISTS review_rationale TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_audit_workpapers_workspace_id_id
  ON audit_workpapers(workspace_id, id);

DO $$ BEGIN
  ALTER TABLE audit_workpapers ADD CONSTRAINT audit_workpapers_review_status_check
    CHECK (review_status IN ('draft','in_review','approved','rejected'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS audit_workpaper_review_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  workpaper_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('created','submitted','approved','rejected')),
  from_status TEXT,
  to_status TEXT NOT NULL CHECK (to_status IN ('draft','in_review','approved','rejected')),
  actor_user_id TEXT NOT NULL,
  rationale TEXT NOT NULL CHECK (char_length(rationale) BETWEEN 10 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT audit_workpaper_review_workspace_fk
    FOREIGN KEY (workspace_id, workpaper_id)
    REFERENCES audit_workpapers(workspace_id, id) ON DELETE RESTRICT,
  CONSTRAINT audit_workpaper_review_transition_check CHECK (
    (action = 'created' AND from_status IS NULL AND to_status = 'draft') OR
    (action = 'submitted' AND from_status IN ('draft','rejected') AND to_status = 'in_review') OR
    (action = 'approved' AND from_status = 'in_review' AND to_status = 'approved') OR
    (action = 'rejected' AND from_status = 'in_review' AND to_status = 'rejected')
  )
);

CREATE INDEX IF NOT EXISTS idx_audit_workpaper_review_events_record
  ON audit_workpaper_review_events(workspace_id, workpaper_id, created_at DESC);

CREATE OR REPLACE FUNCTION prevent_audit_workpaper_review_event_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Audit workpaper review history is immutable';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_workpaper_review_events_immutable ON audit_workpaper_review_events;
CREATE TRIGGER trg_audit_workpaper_review_events_immutable
  BEFORE UPDATE OR DELETE ON audit_workpaper_review_events
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_workpaper_review_event_mutation();

COMMIT;
