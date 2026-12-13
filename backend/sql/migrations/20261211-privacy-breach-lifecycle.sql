BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_privacy_breaches_workspace_id
  ON privacy_breaches(workspace_id, id);

CREATE TABLE IF NOT EXISTS privacy_breach_lifecycle_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  breach_id TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('investigate', 'remediate', 'close')),
  from_status TEXT NOT NULL,
  to_status TEXT NOT NULL,
  prior_regulator_notification_status TEXT NOT NULL,
  regulator_notification_status TEXT NOT NULL,
  prior_customer_notification_status TEXT NOT NULL,
  customer_notification_status TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  rationale TEXT NOT NULL,
  evidence JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_privacy_breach_events_breach
    FOREIGN KEY (workspace_id, breach_id)
    REFERENCES privacy_breaches(workspace_id, id)
    ON DELETE RESTRICT,
  CONSTRAINT chk_privacy_breach_events_transition
    CHECK (
      (action = 'investigate' AND from_status = 'open' AND to_status = 'investigating') OR
      (action = 'remediate' AND from_status = 'investigating' AND to_status = 'remediating') OR
      (action = 'close' AND from_status = 'remediating' AND to_status = 'closed')
    ),
  CONSTRAINT chk_privacy_breach_events_notification_status
    CHECK (
      prior_regulator_notification_status IN ('required', 'sent', 'not_required') AND
      regulator_notification_status IN ('required', 'sent', 'not_required') AND
      prior_customer_notification_status IN ('required', 'sent', 'not_required') AND
      customer_notification_status IN ('required', 'sent', 'not_required')
    ),
  CONSTRAINT chk_privacy_breach_events_notification_progress
    CHECK (
      (prior_regulator_notification_status <> 'sent' OR regulator_notification_status = 'sent') AND
      (prior_customer_notification_status <> 'sent' OR customer_notification_status = 'sent') AND
      ((regulator_notification_status <> 'sent' AND customer_notification_status <> 'sent') OR
       jsonb_array_length(evidence) > 0)
    ),
  CONSTRAINT chk_privacy_breach_events_rationale
    CHECK (char_length(btrim(rationale)) BETWEEN 10 AND 2000),
  CONSTRAINT chk_privacy_breach_events_evidence
    CHECK (jsonb_typeof(evidence) = 'array' AND jsonb_array_length(evidence) <= 20),
  CONSTRAINT chk_privacy_breach_events_close
    CHECK (
      action <> 'close' OR
      (regulator_notification_status <> 'required' AND
       customer_notification_status <> 'required' AND
       jsonb_array_length(evidence) > 0)
    )
);

CREATE INDEX IF NOT EXISTS idx_privacy_breach_events_workspace_breach_created
  ON privacy_breach_lifecycle_events(workspace_id, breach_id, created_at DESC);

COMMIT;
