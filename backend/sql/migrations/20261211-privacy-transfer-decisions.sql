ALTER TABLE privacy_transfers
  ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'pending_review';

ALTER TABLE privacy_transfers
  DROP CONSTRAINT IF EXISTS privacy_transfers_review_status_check;
ALTER TABLE privacy_transfers
  ADD CONSTRAINT privacy_transfers_review_status_check
  CHECK (review_status IN ('pending_review', 'approved', 'rejected'));

CREATE UNIQUE INDEX IF NOT EXISTS privacy_transfers_workspace_id_id_uidx
  ON privacy_transfers(workspace_id, id);

CREATE TABLE IF NOT EXISTS privacy_transfer_decision_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  transfer_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('approve', 'reject')),
  from_status TEXT NOT NULL CHECK (from_status = 'pending_review'),
  to_status TEXT NOT NULL CHECK (to_status IN ('approved', 'rejected')),
  actor_id TEXT NOT NULL CHECK (length(btrim(actor_id)) BETWEEN 1 AND 200),
  rationale TEXT NOT NULL CHECK (length(btrim(rationale)) BETWEEN 10 AND 2000),
  evidence JSONB NOT NULL CHECK (
    jsonb_typeof(evidence) = 'array'
    AND jsonb_array_length(evidence) BETWEEN 1 AND 20
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT privacy_transfer_decision_events_transition_check CHECK (
    (action = 'approve' AND to_status = 'approved')
    OR (action = 'reject' AND to_status = 'rejected')
  ),
  CONSTRAINT privacy_transfer_decision_events_workspace_fk FOREIGN KEY (workspace_id, transfer_id)
    REFERENCES privacy_transfers(workspace_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS privacy_transfer_decision_events_lookup_idx
  ON privacy_transfer_decision_events(workspace_id, transfer_id, created_at DESC);
