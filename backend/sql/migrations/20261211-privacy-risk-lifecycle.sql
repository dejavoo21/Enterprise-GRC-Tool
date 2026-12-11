BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_privacy_risks_workspace_id ON privacy_risks(workspace_id,id);

CREATE TABLE IF NOT EXISTS privacy_risk_lifecycle_events (
  id TEXT PRIMARY KEY, workspace_id TEXT NOT NULL, privacy_risk_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('assess','mitigate','accept','close')),
  from_status TEXT NOT NULL, to_status TEXT NOT NULL,
  prior_risk_score NUMERIC(10,2) NOT NULL CHECK (prior_risk_score BETWEEN 0 AND 100),
  risk_score NUMERIC(10,2) NOT NULL CHECK (risk_score BETWEEN 0 AND 100),
  prior_mitigation TEXT NOT NULL, mitigation TEXT NOT NULL,
  prior_linked_enterprise_risk_id TEXT, linked_enterprise_risk_id TEXT,
  actor_id TEXT NOT NULL, rationale TEXT NOT NULL CHECK (char_length(btrim(rationale)) BETWEEN 10 AND 2000),
  evidence JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(evidence)='array' AND jsonb_array_length(evidence) <= 20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_privacy_risk_events_record FOREIGN KEY (workspace_id,privacy_risk_id) REFERENCES privacy_risks(workspace_id,id) ON DELETE RESTRICT,
  CONSTRAINT chk_privacy_risk_event_transition CHECK (
    (action='assess' AND from_status='identified' AND to_status='assessed') OR
    (action='mitigate' AND from_status='assessed' AND to_status='mitigating') OR
    (action='accept' AND from_status IN ('assessed','mitigating') AND to_status='accepted') OR
    (action='close' AND from_status IN ('mitigating','accepted') AND to_status='closed')
  ),
  CONSTRAINT chk_privacy_risk_close_evidence CHECK (action <> 'close' OR jsonb_array_length(evidence) BETWEEN 1 AND 20)
);

CREATE INDEX IF NOT EXISTS idx_privacy_risk_events_workspace_record_created ON privacy_risk_lifecycle_events(workspace_id,privacy_risk_id,created_at DESC);

COMMIT;
