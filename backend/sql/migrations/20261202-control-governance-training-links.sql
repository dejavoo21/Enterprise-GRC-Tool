CREATE UNIQUE INDEX IF NOT EXISTS uq_governance_documents_id_workspace
  ON governance_documents (id, workspace_id);

CREATE TABLE IF NOT EXISTS control_governance_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  control_id TEXT NOT NULL,
  document_id TEXT NOT NULL,
  relation_type TEXT NOT NULL DEFAULT 'supports'
    CONSTRAINT chk_control_gov_docs_relation
      CHECK (relation_type IN ('supports', 'implements', 'references')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (workspace_id, control_id, document_id),
  CONSTRAINT fk_control_gov_docs_control_workspace
    FOREIGN KEY (control_id, workspace_id)
    REFERENCES controls(id, workspace_id) ON DELETE CASCADE,
  CONSTRAINT fk_control_gov_docs_document_workspace
    FOREIGN KEY (document_id, workspace_id)
    REFERENCES governance_documents(id, workspace_id) ON DELETE CASCADE
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'control_governance_documents'::regclass
      AND conname = 'chk_control_gov_docs_relation'
  ) THEN
    ALTER TABLE control_governance_documents
      ADD CONSTRAINT chk_control_gov_docs_relation
      CHECK (relation_type IN ('supports', 'implements', 'references'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'control_governance_documents'::regclass
      AND conname = 'fk_control_gov_docs_control_workspace'
  ) THEN
    ALTER TABLE control_governance_documents
      ADD CONSTRAINT fk_control_gov_docs_control_workspace
      FOREIGN KEY (control_id, workspace_id)
      REFERENCES controls(id, workspace_id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'control_governance_documents'::regclass
      AND conname = 'fk_control_gov_docs_document_workspace'
  ) THEN
    ALTER TABLE control_governance_documents
      ADD CONSTRAINT fk_control_gov_docs_document_workspace
      FOREIGN KEY (document_id, workspace_id)
      REFERENCES governance_documents(id, workspace_id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_control_gov_docs_workspace_control
  ON control_governance_documents (workspace_id, control_id);
CREATE INDEX IF NOT EXISTS idx_control_gov_docs_workspace_document
  ON control_governance_documents (workspace_id, document_id);

CREATE TABLE IF NOT EXISTS control_training_courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  control_id TEXT NOT NULL,
  course_id TEXT NOT NULL REFERENCES training_courses(id) ON DELETE CASCADE,
  relation_type TEXT NOT NULL DEFAULT 'reinforces'
    CONSTRAINT chk_control_training_relation
      CHECK (relation_type IN ('reinforces', 'introduces', 'advanced')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (workspace_id, control_id, course_id),
  CONSTRAINT fk_control_training_control_workspace
    FOREIGN KEY (control_id, workspace_id)
    REFERENCES controls(id, workspace_id) ON DELETE CASCADE
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'control_training_courses'::regclass
      AND conname = 'chk_control_training_relation'
  ) THEN
    ALTER TABLE control_training_courses
      ADD CONSTRAINT chk_control_training_relation
      CHECK (relation_type IN ('reinforces', 'introduces', 'advanced'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'control_training_courses'::regclass
      AND conname = 'fk_control_training_control_workspace'
  ) THEN
    ALTER TABLE control_training_courses
      ADD CONSTRAINT fk_control_training_control_workspace
      FOREIGN KEY (control_id, workspace_id)
      REFERENCES controls(id, workspace_id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_control_training_workspace_control
  ON control_training_courses (workspace_id, control_id);
CREATE INDEX IF NOT EXISTS idx_control_training_workspace_course
  ON control_training_courses (workspace_id, course_id);

CREATE TABLE IF NOT EXISTS governance_document_training_courses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  document_id TEXT NOT NULL,
  course_id TEXT NOT NULL REFERENCES training_courses(id) ON DELETE CASCADE,
  relation_type TEXT NOT NULL DEFAULT 'enforces'
    CONSTRAINT chk_gov_doc_training_relation
      CHECK (relation_type IN ('enforces', 'explains')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (workspace_id, document_id, course_id),
  CONSTRAINT fk_gov_doc_training_document_workspace
    FOREIGN KEY (document_id, workspace_id)
    REFERENCES governance_documents(id, workspace_id) ON DELETE CASCADE
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'governance_document_training_courses'::regclass
      AND conname = 'chk_gov_doc_training_relation'
  ) THEN
    ALTER TABLE governance_document_training_courses
      ADD CONSTRAINT chk_gov_doc_training_relation
      CHECK (relation_type IN ('enforces', 'explains'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'governance_document_training_courses'::regclass
      AND conname = 'fk_gov_doc_training_document_workspace'
  ) THEN
    ALTER TABLE governance_document_training_courses
      ADD CONSTRAINT fk_gov_doc_training_document_workspace
      FOREIGN KEY (document_id, workspace_id)
      REFERENCES governance_documents(id, workspace_id) ON DELETE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_gov_doc_training_workspace_document
  ON governance_document_training_courses (workspace_id, document_id);
CREATE INDEX IF NOT EXISTS idx_gov_doc_training_workspace_course
  ON governance_document_training_courses (workspace_id, course_id);
