BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_esg_incidents_workspace_id
  ON esg_incidents(workspace_id, id);

CREATE TABLE IF NOT EXISTS esg_incident_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  incident_id TEXT NOT NULL,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  rationale TEXT NOT NULL,
  actor_user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_esg_incident_events_incident
    FOREIGN KEY (workspace_id, incident_id)
    REFERENCES esg_incidents(workspace_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT chk_esg_incident_events_previous_status
    CHECK (previous_status IN ('open','investigating','remediating')),
  CONSTRAINT chk_esg_incident_events_new_status
    CHECK (new_status IN ('investigating','remediating','closed')),
  CONSTRAINT chk_esg_incident_events_rationale
    CHECK (char_length(btrim(rationale)) BETWEEN 10 AND 2000)
);

CREATE INDEX IF NOT EXISTS idx_esg_incident_events_workspace_incident
  ON esg_incident_events(workspace_id, incident_id, created_at DESC);

COMMIT;
