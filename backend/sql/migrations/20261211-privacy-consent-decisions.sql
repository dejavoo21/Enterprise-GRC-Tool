-- Add evidence-backed consent renewal and withdrawal decisions without rewriting existing consent records.

ALTER TABLE privacy_consents
  DROP CONSTRAINT IF EXISTS privacy_consents_status_check;
ALTER TABLE privacy_consents
  ADD CONSTRAINT privacy_consents_status_check CHECK (status IN ('granted', 'renewed', 'withdrawn', 'expired')) NOT VALID;

CREATE UNIQUE INDEX IF NOT EXISTS privacy_consents_workspace_id_id_uidx
  ON privacy_consents(workspace_id, id);

CREATE TABLE IF NOT EXISTS privacy_consent_decision_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  consent_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('renew', 'withdraw')),
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  prior_expiration_date TIMESTAMPTZ,
  expiration_date TIMESTAMPTZ,
  actor_id TEXT NOT NULL CHECK (length(btrim(actor_id)) BETWEEN 1 AND 200),
  rationale TEXT NOT NULL CHECK (length(btrim(rationale)) BETWEEN 10 AND 1000),
  evidence JSONB NOT NULL CHECK (jsonb_typeof(evidence) = 'array' AND jsonb_array_length(evidence) BETWEEN 1 AND 20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT privacy_consent_decision_transition_check CHECK (
    (action = 'renew' AND from_status IN ('granted', 'renewed', 'expired') AND to_status = 'renewed' AND expiration_date IS NOT NULL)
    OR (action = 'withdraw' AND from_status IN ('granted', 'renewed') AND to_status = 'withdrawn')
  ),
  CONSTRAINT privacy_consent_decision_workspace_fk FOREIGN KEY (workspace_id, consent_id)
    REFERENCES privacy_consents(workspace_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS privacy_consent_decision_lookup_idx
  ON privacy_consent_decision_events(workspace_id, consent_id, created_at DESC);
