BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_privacy_third_parties_workspace_id
  ON privacy_third_parties(workspace_id, id);

CREATE TABLE IF NOT EXISTS privacy_third_party_assessment_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  third_party_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('start', 'complete')),
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  prior_dpa_status TEXT NOT NULL,
  dpa_status TEXT NOT NULL,
  prior_compliance_rating NUMERIC(10,2) NOT NULL,
  compliance_rating NUMERIC(10,2) NOT NULL,
  prior_contract_clauses JSONB NOT NULL DEFAULT '[]'::jsonb,
  contract_clauses JSONB NOT NULL DEFAULT '[]'::jsonb,
  evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  actor_id TEXT NOT NULL,
  rationale TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_privacy_processor_events_record
    FOREIGN KEY (workspace_id, third_party_id)
    REFERENCES privacy_third_parties(workspace_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT chk_privacy_processor_events_transition
    CHECK (
      (action = 'start' AND from_status = 'planned' AND to_status = 'in_progress') OR
      (action = 'complete' AND from_status = 'in_progress' AND to_status = 'complete')
    ),
  CONSTRAINT chk_privacy_processor_events_dpa
    CHECK (dpa_status IN ('healthy', 'watch', 'critical') AND prior_dpa_status IN ('healthy', 'watch', 'critical')),
  CONSTRAINT chk_privacy_processor_events_rating
    CHECK (compliance_rating BETWEEN 0 AND 100 AND prior_compliance_rating BETWEEN 0 AND 100),
  CONSTRAINT chk_privacy_processor_events_rationale
    CHECK (char_length(btrim(rationale)) BETWEEN 10 AND 2000),
  CONSTRAINT chk_privacy_processor_events_arrays
    CHECK (
      jsonb_typeof(prior_contract_clauses) = 'array' AND
      jsonb_typeof(contract_clauses) = 'array' AND jsonb_array_length(contract_clauses) <= 20 AND
      jsonb_typeof(evidence) = 'array' AND jsonb_array_length(evidence) <= 20
    ),
  CONSTRAINT chk_privacy_processor_events_completion
    CHECK (action <> 'complete' OR jsonb_array_length(evidence) > 0),
  CONSTRAINT chk_privacy_processor_events_healthy_dpa
    CHECK (dpa_status <> 'healthy' OR jsonb_array_length(contract_clauses) > 0)
);

CREATE INDEX IF NOT EXISTS idx_privacy_processor_events_workspace_record_created
  ON privacy_third_party_assessment_events(workspace_id, third_party_id, created_at DESC);

COMMIT;
