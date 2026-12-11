ALTER TABLE data_governance_center
  DROP CONSTRAINT IF EXISTS data_governance_center_status_check;
ALTER TABLE data_governance_center
  ADD CONSTRAINT data_governance_center_status_check CHECK (status IN ('planned', 'in_progress', 'complete')) NOT VALID;

CREATE UNIQUE INDEX IF NOT EXISTS data_governance_center_workspace_id_id_uidx
  ON data_governance_center(workspace_id, id);

CREATE TABLE IF NOT EXISTS privacy_governance_lifecycle_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  governance_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('start', 'complete')),
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  data_owner TEXT NOT NULL CHECK (length(btrim(data_owner)) BETWEEN 2 AND 200),
  data_steward TEXT NOT NULL CHECK (length(btrim(data_steward)) BETWEEN 2 AND 200),
  data_custodian TEXT NOT NULL CHECK (length(btrim(data_custodian)) BETWEEN 2 AND 200),
  lifecycle_stage TEXT NOT NULL CHECK (length(btrim(lifecycle_stage)) BETWEEN 2 AND 100),
  glossary_term TEXT NOT NULL CHECK (length(btrim(glossary_term)) BETWEEN 2 AND 500),
  actor_id TEXT NOT NULL CHECK (length(btrim(actor_id)) BETWEEN 1 AND 200),
  rationale TEXT NOT NULL CHECK (length(btrim(rationale)) BETWEEN 10 AND 2000),
  evidence JSONB NOT NULL CHECK (jsonb_typeof(evidence) = 'array' AND jsonb_array_length(evidence) <= 20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT privacy_governance_lifecycle_transition_check CHECK (
    (action = 'start' AND from_status = 'planned' AND to_status = 'in_progress' AND jsonb_array_length(evidence) = 0)
    OR (action = 'complete' AND from_status = 'in_progress' AND to_status = 'complete' AND jsonb_array_length(evidence) BETWEEN 1 AND 20)
  ),
  CONSTRAINT privacy_governance_lifecycle_workspace_fk FOREIGN KEY (workspace_id, governance_id)
    REFERENCES data_governance_center(workspace_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS privacy_governance_lifecycle_lookup_idx
  ON privacy_governance_lifecycle_events(workspace_id, governance_id, created_at DESC);
