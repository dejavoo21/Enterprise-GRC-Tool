BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_esg_targets_workspace_id
  ON esg_targets(workspace_id, id);

CREATE TABLE IF NOT EXISTS esg_target_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  rationale TEXT NOT NULL,
  actor_user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_esg_target_events_target
    FOREIGN KEY (workspace_id, target_id)
    REFERENCES esg_targets(workspace_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT chk_esg_target_events_transition
    CHECK (
      (previous_status = 'planned' AND new_status = 'in_progress') OR
      (previous_status = 'in_progress' AND new_status = 'complete')
    ),
  CONSTRAINT chk_esg_target_events_rationale
    CHECK (char_length(btrim(rationale)) BETWEEN 10 AND 2000)
);

CREATE INDEX IF NOT EXISTS idx_esg_target_events_workspace_target
  ON esg_target_events(workspace_id, target_id, created_at DESC);

COMMIT;
