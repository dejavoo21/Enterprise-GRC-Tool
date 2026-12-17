-- Add governed canonical Evidence submission and independent review to Audit requests.
-- Legacy requests are preserved without invented submitter, reviewer or decision history.
BEGIN;

ALTER TABLE audit_evidence_requests ADD COLUMN IF NOT EXISTS submitted_by_user_id TEXT;
ALTER TABLE audit_evidence_requests ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ;
ALTER TABLE audit_evidence_requests ADD COLUMN IF NOT EXISTS reviewed_by_user_id TEXT;
ALTER TABLE audit_evidence_requests ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
ALTER TABLE audit_evidence_requests ADD COLUMN IF NOT EXISTS review_rationale TEXT;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='audit_evidence_requests_workspace_id_id_key') THEN
    ALTER TABLE audit_evidence_requests ADD CONSTRAINT audit_evidence_requests_workspace_id_id_key UNIQUE(workspace_id,id);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS audit_evidence_request_links(
  workspace_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  evidence_id UUID NOT NULL,
  linked_by_user_id TEXT NOT NULL,
  linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(workspace_id,request_id,evidence_id),
  FOREIGN KEY(workspace_id,request_id) REFERENCES audit_evidence_requests(workspace_id,id) ON DELETE RESTRICT,
  FOREIGN KEY(workspace_id,evidence_id) REFERENCES evidence(workspace_id,id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS audit_evidence_request_review_events(
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  request_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN ('created','submitted','approved','rejected')),
  from_status TEXT,
  to_status TEXT NOT NULL CHECK(to_status IN ('requested','submitted','approved')),
  actor_user_id TEXT NOT NULL,
  rationale TEXT NOT NULL CHECK(char_length(rationale) BETWEEN 10 AND 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  FOREIGN KEY(workspace_id,request_id) REFERENCES audit_evidence_requests(workspace_id,id) ON DELETE RESTRICT,
  CONSTRAINT audit_evidence_request_transition_check CHECK(
    (action='created' AND from_status IS NULL AND to_status='requested') OR
    (action='submitted' AND from_status='requested' AND to_status='submitted') OR
    (action='approved' AND from_status='submitted' AND to_status='approved') OR
    (action='rejected' AND from_status='submitted' AND to_status='requested')
  )
);

CREATE INDEX IF NOT EXISTS idx_audit_evidence_request_events_record ON audit_evidence_request_review_events(workspace_id,request_id,created_at DESC);

CREATE OR REPLACE FUNCTION prevent_audit_evidence_request_event_mutation() RETURNS TRIGGER AS $$
BEGIN RAISE EXCEPTION 'Audit Evidence request review history is immutable'; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_audit_evidence_request_events_immutable ON audit_evidence_request_review_events;
CREATE TRIGGER trg_audit_evidence_request_events_immutable BEFORE UPDATE OR DELETE ON audit_evidence_request_review_events FOR EACH ROW EXECUTE FUNCTION prevent_audit_evidence_request_event_mutation();

COMMIT;
