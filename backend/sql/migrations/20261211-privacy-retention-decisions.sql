BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_privacy_retention_workspace_id ON privacy_retention(workspace_id, id);

CREATE TABLE IF NOT EXISTS privacy_retention_decision_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  retention_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('place_hold','release_hold','record_archive','record_disposal','record_violation','resolve_violation')),
  prior_legal_hold BOOLEAN NOT NULL,
  legal_hold BOOLEAN NOT NULL,
  prior_archive_status TEXT NOT NULL,
  archive_status TEXT NOT NULL,
  prior_disposal_status TEXT NOT NULL,
  disposal_status TEXT NOT NULL,
  prior_violation_status TEXT NOT NULL,
  violation_status TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  rationale TEXT NOT NULL CHECK (char_length(btrim(rationale)) BETWEEN 10 AND 2000),
  evidence JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(evidence)='array' AND jsonb_array_length(evidence) BETWEEN 1 AND 20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_privacy_retention_events_record FOREIGN KEY (workspace_id, retention_id) REFERENCES privacy_retention(workspace_id, id) ON DELETE RESTRICT,
  CONSTRAINT chk_privacy_retention_event_states CHECK (
    archive_status IN ('planned','complete') AND prior_archive_status IN ('planned','complete') AND
    disposal_status IN ('planned','complete') AND prior_disposal_status IN ('planned','complete') AND
    violation_status IN ('healthy','watch','critical') AND prior_violation_status IN ('healthy','watch','critical')
  ),
  CONSTRAINT chk_privacy_retention_event_transition CHECK (
    (action='place_hold' AND prior_legal_hold=FALSE AND legal_hold=TRUE AND prior_archive_status=archive_status AND prior_disposal_status=disposal_status AND prior_violation_status=violation_status) OR
    (action='release_hold' AND prior_legal_hold=TRUE AND legal_hold=FALSE AND prior_archive_status=archive_status AND prior_disposal_status=disposal_status AND prior_violation_status=violation_status) OR
    (action='record_archive' AND prior_legal_hold=legal_hold AND prior_archive_status='planned' AND archive_status='complete' AND prior_disposal_status=disposal_status AND prior_violation_status=violation_status) OR
    (action='record_disposal' AND prior_legal_hold=FALSE AND legal_hold=FALSE AND prior_archive_status=archive_status AND archive_status='complete' AND prior_disposal_status='planned' AND disposal_status='complete' AND prior_violation_status=violation_status) OR
    (action='record_violation' AND prior_legal_hold=legal_hold AND prior_archive_status=archive_status AND prior_disposal_status=disposal_status AND prior_violation_status='healthy' AND violation_status IN ('watch','critical')) OR
    (action='resolve_violation' AND prior_legal_hold=legal_hold AND prior_archive_status=archive_status AND prior_disposal_status=disposal_status AND prior_violation_status IN ('watch','critical') AND violation_status='healthy')
  )
);

CREATE INDEX IF NOT EXISTS idx_privacy_retention_events_workspace_record_created ON privacy_retention_decision_events(workspace_id, retention_id, created_at DESC);

COMMIT;
