BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_esg_risks_workspace_id
  ON esg_risks(workspace_id, id);

CREATE TABLE IF NOT EXISTS esg_risk_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  risk_id TEXT NOT NULL,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  rationale TEXT NOT NULL,
  actor_user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_esg_risk_events_risk
    FOREIGN KEY (workspace_id, risk_id)
    REFERENCES esg_risks(workspace_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT chk_esg_risk_events_previous_status
    CHECK (previous_status IN ('identified','assessed','mitigating','accepted')),
  CONSTRAINT chk_esg_risk_events_new_status
    CHECK (new_status IN ('assessed','mitigating','accepted','closed')),
  CONSTRAINT chk_esg_risk_events_transition
    CHECK (
      (previous_status = 'identified' AND new_status = 'assessed') OR
      (previous_status = 'assessed' AND new_status IN ('mitigating','accepted')) OR
      (previous_status IN ('mitigating','accepted') AND new_status = 'closed')
    ),
  CONSTRAINT chk_esg_risk_events_rationale
    CHECK (char_length(btrim(rationale)) BETWEEN 10 AND 2000)
);

CREATE INDEX IF NOT EXISTS idx_esg_risk_events_workspace_risk
  ON esg_risk_events(workspace_id, risk_id, created_at DESC);

COMMIT;
