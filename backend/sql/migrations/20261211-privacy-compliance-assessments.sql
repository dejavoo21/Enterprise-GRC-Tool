ALTER TABLE privacy_compliance_programs
  DROP CONSTRAINT IF EXISTS privacy_compliance_programs_scores_check;
ALTER TABLE privacy_compliance_programs
  ADD CONSTRAINT privacy_compliance_programs_scores_check CHECK (
    score BETWEEN 0 AND 100 AND target_score BETWEEN 0 AND 100
    AND gap_count BETWEEN 0 AND 100000
    AND evidence_coverage_percent BETWEEN 0 AND 100
    AND risk_exposure_score BETWEEN 0 AND 100
    AND control_coverage_percent BETWEEN 0 AND 100
    AND readiness_percent BETWEEN 0 AND 100
    AND status IN ('healthy', 'watch', 'critical')
  ) NOT VALID;

CREATE UNIQUE INDEX IF NOT EXISTS privacy_compliance_programs_workspace_id_id_uidx
  ON privacy_compliance_programs(workspace_id, id);

CREATE TABLE IF NOT EXISTS privacy_compliance_assessment_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  compliance_program_id TEXT NOT NULL,
  prior_score NUMERIC(10,2) CHECK (prior_score IS NULL OR prior_score BETWEEN 0 AND 100),
  score NUMERIC(10,2) NOT NULL CHECK (score BETWEEN 0 AND 100),
  target_score NUMERIC(10,2) NOT NULL CHECK (target_score BETWEEN 0 AND 100),
  gap_count INTEGER NOT NULL CHECK (gap_count BETWEEN 0 AND 100000),
  evidence_coverage_percent NUMERIC(10,2) NOT NULL CHECK (evidence_coverage_percent BETWEEN 0 AND 100),
  risk_exposure_score NUMERIC(10,2) NOT NULL CHECK (risk_exposure_score BETWEEN 0 AND 100),
  control_coverage_percent NUMERIC(10,2) NOT NULL CHECK (control_coverage_percent BETWEEN 0 AND 100),
  readiness_percent NUMERIC(10,2) NOT NULL CHECK (readiness_percent BETWEEN 0 AND 100),
  status TEXT NOT NULL CHECK (status IN ('healthy', 'watch', 'critical')),
  actor_id TEXT NOT NULL CHECK (length(btrim(actor_id)) BETWEEN 1 AND 200),
  rationale TEXT NOT NULL CHECK (length(btrim(rationale)) BETWEEN 10 AND 2000),
  evidence JSONB NOT NULL CHECK (jsonb_typeof(evidence) = 'array' AND jsonb_array_length(evidence) BETWEEN 1 AND 20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT privacy_compliance_assessment_workspace_fk FOREIGN KEY (workspace_id, compliance_program_id)
    REFERENCES privacy_compliance_programs(workspace_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS privacy_compliance_assessment_lookup_idx
  ON privacy_compliance_assessment_events(workspace_id, compliance_program_id, created_at DESC);
