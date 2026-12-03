BEGIN;

CREATE TABLE IF NOT EXISTS esg_target_measurements (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  previous_current_value NUMERIC(12,2) NOT NULL,
  current_value NUMERIC(12,2) NOT NULL,
  rationale TEXT NOT NULL CHECK (char_length(btrim(rationale)) BETWEEN 10 AND 2000),
  actor_user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_esg_target_measurements_target
    FOREIGN KEY (workspace_id, target_id)
    REFERENCES esg_targets(workspace_id, id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_esg_target_measurements_workspace_target
  ON esg_target_measurements(workspace_id, target_id, created_at DESC);

COMMIT;
