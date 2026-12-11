-- Add a governed review lifecycle to existing RoPA records without changing their recorded processing facts.

ALTER TABLE privacy_ropa
  DROP CONSTRAINT IF EXISTS privacy_ropa_status_check;
ALTER TABLE privacy_ropa
  ADD CONSTRAINT privacy_ropa_status_check CHECK (status IN ('planned', 'in_progress', 'complete')) NOT VALID;

CREATE UNIQUE INDEX IF NOT EXISTS privacy_ropa_workspace_id_id_uidx
  ON privacy_ropa(workspace_id, id);

CREATE TABLE IF NOT EXISTS privacy_ropa_lifecycle_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  ropa_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('start', 'complete')),
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  actor_id TEXT NOT NULL CHECK (length(btrim(actor_id)) BETWEEN 1 AND 200),
  rationale TEXT NOT NULL CHECK (length(btrim(rationale)) BETWEEN 10 AND 2000),
  evidence JSONB NOT NULL CHECK (jsonb_typeof(evidence) = 'array' AND jsonb_array_length(evidence) <= 20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT privacy_ropa_lifecycle_transition_check CHECK (
    (action = 'start' AND from_status = 'planned' AND to_status = 'in_progress' AND jsonb_array_length(evidence) = 0)
    OR (action = 'complete' AND from_status = 'in_progress' AND to_status = 'complete' AND jsonb_array_length(evidence) BETWEEN 1 AND 20)
  ),
  CONSTRAINT privacy_ropa_lifecycle_workspace_fk FOREIGN KEY (workspace_id, ropa_id)
    REFERENCES privacy_ropa(workspace_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS privacy_ropa_lifecycle_lookup_idx
  ON privacy_ropa_lifecycle_events(workspace_id, ropa_id, created_at DESC);
