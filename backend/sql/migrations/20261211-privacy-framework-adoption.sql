-- Add governed workspace adoption and independent lifecycle decisions for canonical Privacy frameworks.
-- Existing framework rows and statuses are preserved without invented approval provenance.
BEGIN;

ALTER TABLE privacy_frameworks ADD COLUMN IF NOT EXISTS created_by TEXT;
ALTER TABLE privacy_frameworks ADD COLUMN IF NOT EXISTS approved_by TEXT;
ALTER TABLE privacy_frameworks ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS uq_privacy_frameworks_workspace_id_id
  ON privacy_frameworks(workspace_id, id);

DO $$ BEGIN
  ALTER TABLE privacy_frameworks ADD CONSTRAINT privacy_frameworks_governed_status_check
    CHECK (status IN ('planned','active','retired')) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS privacy_framework_lifecycle_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  privacy_framework_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('adopted','activate','retire','reactivate')),
  from_status TEXT,
  to_status TEXT NOT NULL CHECK (to_status IN ('planned','active','retired')),
  actor_id TEXT NOT NULL,
  rationale TEXT NOT NULL CHECK (char_length(rationale) BETWEEN 10 AND 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT privacy_framework_lifecycle_workspace_fk
    FOREIGN KEY (workspace_id, privacy_framework_id)
    REFERENCES privacy_frameworks(workspace_id, id) ON DELETE RESTRICT,
  CONSTRAINT privacy_framework_lifecycle_transition_check CHECK (
    (action = 'adopted' AND from_status IS NULL AND to_status = 'planned') OR
    (action = 'activate' AND from_status = 'planned' AND to_status = 'active') OR
    (action = 'retire' AND from_status = 'active' AND to_status = 'retired') OR
    (action = 'reactivate' AND from_status = 'retired' AND to_status = 'active')
  )
);

CREATE INDEX IF NOT EXISTS idx_privacy_framework_lifecycle_record
  ON privacy_framework_lifecycle_events(workspace_id, privacy_framework_id, created_at DESC);

COMMIT;
