-- Add truthful, canonical Audit fieldwork intake without inferring legacy provenance.
BEGIN;

ALTER TABLE audit_tests ADD COLUMN IF NOT EXISTS control_id TEXT;
ALTER TABLE audit_tests ADD COLUMN IF NOT EXISTS control_title TEXT;
ALTER TABLE audit_tests ADD COLUMN IF NOT EXISTS test_objective TEXT;
ALTER TABLE audit_tests ADD COLUMN IF NOT EXISTS test_procedure TEXT;
ALTER TABLE audit_tests ADD COLUMN IF NOT EXISTS test_method TEXT;
ALTER TABLE audit_tests ADD COLUMN IF NOT EXISTS sampling_approach TEXT;
ALTER TABLE audit_tests ADD COLUMN IF NOT EXISTS sample_reference TEXT;
ALTER TABLE audit_tests ADD COLUMN IF NOT EXISTS auditor_user_id TEXT;
ALTER TABLE audit_tests ADD COLUMN IF NOT EXISTS review_status TEXT NOT NULL DEFAULT 'draft';
ALTER TABLE audit_tests ALTER COLUMN reviewer DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_audit_tests_workspace_id_id
  ON audit_tests(workspace_id, id);

DO $$ BEGIN
  ALTER TABLE audit_tests ADD CONSTRAINT audit_tests_result_check
    CHECK (testing_result IN ('not_tested','pass','fail','exception','observation'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE audit_tests ADD CONSTRAINT audit_tests_review_status_check
    CHECK (review_status IN ('draft','in_review','approved','rejected'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE audit_tests ADD CONSTRAINT audit_tests_control_workspace_fk
    FOREIGN KEY (control_id, workspace_id) REFERENCES controls(id, workspace_id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS audit_test_evidence_links (
  workspace_id TEXT NOT NULL,
  audit_test_id TEXT NOT NULL,
  evidence_id UUID NOT NULL,
  linked_by_user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (workspace_id, audit_test_id, evidence_id),
  FOREIGN KEY (workspace_id, audit_test_id)
    REFERENCES audit_tests(workspace_id, id) ON DELETE RESTRICT,
  FOREIGN KEY (workspace_id, evidence_id)
    REFERENCES evidence(workspace_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_audit_test_evidence_links_evidence
  ON audit_test_evidence_links(workspace_id, evidence_id, created_at DESC);

COMMIT;
