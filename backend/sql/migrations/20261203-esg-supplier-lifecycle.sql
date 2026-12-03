BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_esg_suppliers_workspace_id ON esg_suppliers(workspace_id,id);

CREATE TABLE IF NOT EXISTS esg_supplier_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  supplier_esg_id TEXT NOT NULL,
  previous_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  rationale TEXT NOT NULL CHECK (char_length(btrim(rationale)) BETWEEN 10 AND 2000),
  actor_user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_esg_supplier_events_review FOREIGN KEY (workspace_id,supplier_esg_id)
    REFERENCES esg_suppliers(workspace_id,id) ON DELETE RESTRICT,
  CONSTRAINT chk_esg_supplier_events_transition CHECK (
    (previous_status='planned' AND new_status='in_progress') OR
    (previous_status='in_progress' AND new_status='complete')
  )
);

CREATE INDEX IF NOT EXISTS idx_esg_supplier_events_workspace_review
  ON esg_supplier_events(workspace_id,supplier_esg_id,created_at DESC);

COMMIT;
