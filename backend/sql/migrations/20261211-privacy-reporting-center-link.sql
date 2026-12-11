-- Link new Privacy report snapshots to the canonical governed Reporting Center.
-- Existing Privacy snapshots remain unchanged and are treated as legacy records.

BEGIN;

ALTER TABLE privacy_reports
  ADD COLUMN IF NOT EXISTS reporting_center_report_id TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_generated_reports_workspace_id
  ON generated_reports (workspace_id, id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'privacy_reports_reporting_center_report_fk'
      AND conrelid = 'privacy_reports'::regclass
  ) THEN
    ALTER TABLE privacy_reports
      ADD CONSTRAINT privacy_reports_reporting_center_report_fk
      FOREIGN KEY (workspace_id, reporting_center_report_id)
      REFERENCES generated_reports (workspace_id, id)
      ON DELETE RESTRICT;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_privacy_reports_reporting_center_report
  ON privacy_reports (workspace_id, reporting_center_report_id)
  WHERE reporting_center_report_id IS NOT NULL;

COMMIT;
