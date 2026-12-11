ALTER TABLE data_discovery_records
  DROP CONSTRAINT IF EXISTS data_discovery_records_status_check;
ALTER TABLE data_discovery_records
  ADD CONSTRAINT data_discovery_records_status_check
  CHECK (status IN ('planned', 'in_progress', 'complete')) NOT VALID;

CREATE UNIQUE INDEX IF NOT EXISTS data_discovery_records_workspace_id_id_uidx
  ON data_discovery_records(workspace_id, id);

CREATE TABLE IF NOT EXISTS privacy_discovery_lifecycle_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  discovery_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('start', 'complete')),
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  pii_locations JSONB NOT NULL CHECK (jsonb_typeof(pii_locations) = 'array' AND jsonb_array_length(pii_locations) <= 100),
  sensitive_data_locations JSONB NOT NULL CHECK (jsonb_typeof(sensitive_data_locations) = 'array' AND jsonb_array_length(sensitive_data_locations) <= 100),
  data_flow_mapping JSONB NOT NULL CHECK (jsonb_typeof(data_flow_mapping) = 'array' AND jsonb_array_length(data_flow_mapping) <= 100),
  actor_id TEXT NOT NULL CHECK (length(btrim(actor_id)) BETWEEN 1 AND 200),
  rationale TEXT NOT NULL CHECK (length(btrim(rationale)) BETWEEN 10 AND 2000),
  evidence JSONB NOT NULL CHECK (jsonb_typeof(evidence) = 'array' AND jsonb_array_length(evidence) <= 20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT privacy_discovery_lifecycle_transition_check CHECK (
    (action = 'start' AND from_status = 'planned' AND to_status = 'in_progress' AND jsonb_array_length(evidence) = 0)
    OR (action = 'complete' AND from_status = 'in_progress' AND to_status = 'complete' AND jsonb_array_length(evidence) BETWEEN 1 AND 20)
  ),
  CONSTRAINT privacy_discovery_lifecycle_workspace_fk FOREIGN KEY (workspace_id, discovery_id)
    REFERENCES data_discovery_records(workspace_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS privacy_discovery_lifecycle_lookup_idx
  ON privacy_discovery_lifecycle_events(workspace_id, discovery_id, created_at DESC);
