ALTER TABLE data_quality_records
  DROP CONSTRAINT IF EXISTS data_quality_records_status_check;
ALTER TABLE data_quality_records
  ADD CONSTRAINT data_quality_records_status_check CHECK (status IN ('planned', 'in_progress', 'complete')) NOT VALID;

ALTER TABLE data_quality_records
  DROP CONSTRAINT IF EXISTS data_quality_records_dimensions_check;
ALTER TABLE data_quality_records
  ADD CONSTRAINT data_quality_records_dimensions_check CHECK (
    completeness BETWEEN 0 AND 100 AND accuracy BETWEEN 0 AND 100 AND consistency BETWEEN 0 AND 100
    AND timeliness BETWEEN 0 AND 100 AND validity BETWEEN 0 AND 100 AND uniqueness BETWEEN 0 AND 100
    AND quality_score BETWEEN 0 AND 100
  ) NOT VALID;

CREATE UNIQUE INDEX IF NOT EXISTS data_quality_records_workspace_id_id_uidx
  ON data_quality_records(workspace_id, id);

CREATE TABLE IF NOT EXISTS privacy_quality_lifecycle_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  quality_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('start', 'complete')),
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  prior_quality_score NUMERIC(10,2) NOT NULL CHECK (prior_quality_score BETWEEN 0 AND 100),
  quality_score NUMERIC(10,2) NOT NULL CHECK (quality_score BETWEEN 0 AND 100),
  completeness NUMERIC(10,2) NOT NULL CHECK (completeness BETWEEN 0 AND 100),
  accuracy NUMERIC(10,2) NOT NULL CHECK (accuracy BETWEEN 0 AND 100),
  consistency NUMERIC(10,2) NOT NULL CHECK (consistency BETWEEN 0 AND 100),
  timeliness NUMERIC(10,2) NOT NULL CHECK (timeliness BETWEEN 0 AND 100),
  validity NUMERIC(10,2) NOT NULL CHECK (validity BETWEEN 0 AND 100),
  uniqueness NUMERIC(10,2) NOT NULL CHECK (uniqueness BETWEEN 0 AND 100),
  remediation_action TEXT NOT NULL CHECK (length(btrim(remediation_action)) BETWEEN 1 AND 2000),
  actor_id TEXT NOT NULL CHECK (length(btrim(actor_id)) BETWEEN 1 AND 200),
  rationale TEXT NOT NULL CHECK (length(btrim(rationale)) BETWEEN 10 AND 2000),
  evidence JSONB NOT NULL CHECK (jsonb_typeof(evidence) = 'array' AND jsonb_array_length(evidence) <= 20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT privacy_quality_lifecycle_transition_check CHECK (
    (action = 'start' AND from_status = 'planned' AND to_status = 'in_progress' AND jsonb_array_length(evidence) = 0)
    OR (action = 'complete' AND from_status = 'in_progress' AND to_status = 'complete'
      AND length(btrim(remediation_action)) BETWEEN 2 AND 2000
      AND jsonb_array_length(evidence) BETWEEN 1 AND 20)
  ),
  CONSTRAINT privacy_quality_lifecycle_workspace_fk FOREIGN KEY (workspace_id, quality_id)
    REFERENCES data_quality_records(workspace_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS privacy_quality_lifecycle_lookup_idx
  ON privacy_quality_lifecycle_events(workspace_id, quality_id, created_at DESC);
