ALTER TABLE risk_methodology_mode_events
  ADD COLUMN IF NOT EXISTS rationale TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'risk_methodology_mode_events'::regclass
      AND conname = 'chk_risk_methodology_mode_event_rationale'
  ) THEN
    ALTER TABLE risk_methodology_mode_events
      ADD CONSTRAINT chk_risk_methodology_mode_event_rationale
      CHECK (
        rationale IS NULL
        OR char_length(btrim(rationale)) BETWEEN 10 AND 2000
      );
  END IF;
END $$;
