BEGIN;

ALTER TABLE privacy_dsars
  ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejected_by TEXT,
  ADD COLUMN IF NOT EXISTS rejection_rationale TEXT;

CREATE TABLE IF NOT EXISTS privacy_dsar_lifecycle_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  dsar_id TEXT NOT NULL REFERENCES privacy_dsars(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('start', 'complete', 'reject')),
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  rationale TEXT,
  evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_privacy_dsar_lifecycle_events_workspace_dsar_created
  ON privacy_dsar_lifecycle_events(workspace_id, dsar_id, created_at DESC);

COMMIT;
