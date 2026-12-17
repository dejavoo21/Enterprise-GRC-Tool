-- Enforce the canonical same-workspace Audit remediation chain for all new writes.
-- Existing rows are preserved; foreign keys and checks remain NOT VALID until separately reconciled.
BEGIN;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='audit_engagements_workspace_id_id_key') THEN
    ALTER TABLE audit_engagements ADD CONSTRAINT audit_engagements_workspace_id_id_key UNIQUE(workspace_id,id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='audit_findings_workspace_id_id_key') THEN
    ALTER TABLE audit_findings ADD CONSTRAINT audit_findings_workspace_id_id_key UNIQUE(workspace_id,id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='audit_actions_workspace_id_id_key') THEN
    ALTER TABLE audit_corrective_actions ADD CONSTRAINT audit_actions_workspace_id_id_key UNIQUE(workspace_id,id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='audit_findings_engagement_workspace_fk') THEN
    ALTER TABLE audit_findings ADD CONSTRAINT audit_findings_engagement_workspace_fk
      FOREIGN KEY(workspace_id,engagement_id) REFERENCES audit_engagements(workspace_id,id) ON DELETE RESTRICT NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='audit_recommendations_finding_workspace_fk') THEN
    ALTER TABLE audit_recommendations ADD CONSTRAINT audit_recommendations_finding_workspace_fk
      FOREIGN KEY(workspace_id,finding_record_id) REFERENCES audit_findings(workspace_id,id) ON DELETE RESTRICT NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='audit_actions_finding_workspace_fk') THEN
    ALTER TABLE audit_corrective_actions ADD CONSTRAINT audit_actions_finding_workspace_fk
      FOREIGN KEY(workspace_id,finding_record_id) REFERENCES audit_findings(workspace_id,id) ON DELETE RESTRICT NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='audit_followups_finding_workspace_fk') THEN
    ALTER TABLE audit_follow_ups ADD CONSTRAINT audit_followups_finding_workspace_fk
      FOREIGN KEY(workspace_id,finding_record_id) REFERENCES audit_findings(workspace_id,id) ON DELETE RESTRICT NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='audit_followups_action_workspace_fk') THEN
    ALTER TABLE audit_follow_ups ADD CONSTRAINT audit_followups_action_workspace_fk
      FOREIGN KEY(workspace_id,corrective_action_id) REFERENCES audit_corrective_actions(workspace_id,id) ON DELETE RESTRICT NOT VALID;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='audit_findings_lifecycle_check') THEN
    ALTER TABLE audit_findings ADD CONSTRAINT audit_findings_lifecycle_check CHECK(status IN ('open','in_progress','ready_for_validation','closed','overdue')) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='audit_recommendations_progress_check') THEN
    ALTER TABLE audit_recommendations ADD CONSTRAINT audit_recommendations_progress_check CHECK(completion_percent BETWEEN 0 AND 100) NOT VALID;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='audit_actions_progress_check') THEN
    ALTER TABLE audit_corrective_actions ADD CONSTRAINT audit_actions_progress_check CHECK(progress_percent BETWEEN 0 AND 100) NOT VALID;
  END IF;
END $$;

COMMIT;
