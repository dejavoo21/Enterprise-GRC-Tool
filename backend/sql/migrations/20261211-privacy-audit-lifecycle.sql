BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_privacy_audits_workspace_id ON privacy_audits(workspace_id, id);

CREATE TABLE IF NOT EXISTS privacy_audit_lifecycle_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  audit_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('start','complete')),
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  prior_findings_count INTEGER NOT NULL CHECK (prior_findings_count BETWEEN 0 AND 100000),
  findings_count INTEGER NOT NULL CHECK (findings_count BETWEEN 0 AND 100000),
  prior_recommendations_count INTEGER NOT NULL CHECK (prior_recommendations_count BETWEEN 0 AND 100000),
  recommendations_count INTEGER NOT NULL CHECK (recommendations_count BETWEEN 0 AND 100000),
  actor_id TEXT NOT NULL,
  rationale TEXT NOT NULL CHECK (char_length(btrim(rationale)) BETWEEN 10 AND 2000),
  evidence JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(evidence)='array' AND jsonb_array_length(evidence) <= 20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_privacy_audit_events_record FOREIGN KEY (workspace_id,audit_id) REFERENCES privacy_audits(workspace_id,id) ON DELETE RESTRICT,
  CONSTRAINT chk_privacy_audit_event_transition CHECK ((action='start' AND from_status='planned' AND to_status='in_progress') OR (action='complete' AND from_status='in_progress' AND to_status='complete')),
  CONSTRAINT chk_privacy_audit_completion_evidence CHECK (action <> 'complete' OR jsonb_array_length(evidence) BETWEEN 1 AND 20)
);

CREATE INDEX IF NOT EXISTS idx_privacy_audit_events_workspace_record_created ON privacy_audit_lifecycle_events(workspace_id,audit_id,created_at DESC);

COMMIT;
