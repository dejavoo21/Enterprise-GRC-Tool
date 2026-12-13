BEGIN;

ALTER TABLE privacy_dsars
  ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejected_by TEXT,
  ADD COLUMN IF NOT EXISTS rejection_rationale TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS uq_privacy_dsars_workspace_id
  ON privacy_dsars(workspace_id, id);

CREATE TABLE IF NOT EXISTS privacy_dsar_lifecycle_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  dsar_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('start', 'complete', 'reject')),
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  rationale TEXT,
  evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_privacy_dsar_events_request
    FOREIGN KEY (workspace_id, dsar_id)
    REFERENCES privacy_dsars(workspace_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT chk_privacy_dsar_events_transition
    CHECK (
      (action = 'start' AND from_status = 'submitted' AND to_status = 'in_progress') OR
      (action = 'complete' AND from_status = 'in_progress' AND to_status = 'completed') OR
      (action = 'reject' AND from_status IN ('submitted', 'in_progress') AND to_status = 'rejected')
    ),
  CONSTRAINT chk_privacy_dsar_events_rationale
    CHECK (
      (action = 'reject' AND rationale IS NOT NULL AND char_length(btrim(rationale)) BETWEEN 10 AND 1000) OR
      (action <> 'reject' AND rationale IS NULL)
    ),
  CONSTRAINT chk_privacy_dsar_events_evidence
    CHECK (
      jsonb_typeof(evidence) = 'array' AND
      ((action = 'complete' AND jsonb_array_length(evidence) BETWEEN 1 AND 20) OR
       (action <> 'complete' AND jsonb_array_length(evidence) = 0))
    )
);

CREATE INDEX IF NOT EXISTS idx_privacy_dsar_lifecycle_events_workspace_dsar_created
  ON privacy_dsar_lifecycle_events(workspace_id, dsar_id, created_at DESC);

COMMIT;
