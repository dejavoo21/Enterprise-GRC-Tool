CREATE UNIQUE INDEX IF NOT EXISTS data_lineage_workspace_id_id_uidx
  ON data_lineage(workspace_id, id);

CREATE TABLE IF NOT EXISTS privacy_lineage_review_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  lineage_id TEXT NOT NULL,
  prior_context JSONB NOT NULL CHECK (jsonb_typeof(prior_context) = 'object'),
  lineage_name TEXT NOT NULL CHECK (length(btrim(lineage_name)) BETWEEN 2 AND 200),
  source TEXT NOT NULL CHECK (length(btrim(source)) BETWEEN 2 AND 2000),
  transformation TEXT NOT NULL CHECK (length(btrim(transformation)) BETWEEN 2 AND 2000),
  processing TEXT NOT NULL CHECK (length(btrim(processing)) BETWEEN 2 AND 2000),
  storage TEXT NOT NULL CHECK (length(btrim(storage)) BETWEEN 2 AND 2000),
  sharing TEXT NOT NULL CHECK (length(btrim(sharing)) BETWEEN 2 AND 2000),
  retention TEXT NOT NULL CHECK (length(btrim(retention)) BETWEEN 2 AND 2000),
  disposal TEXT NOT NULL CHECK (length(btrim(disposal)) BETWEEN 2 AND 2000),
  actor_id TEXT NOT NULL CHECK (length(btrim(actor_id)) BETWEEN 1 AND 200),
  rationale TEXT NOT NULL CHECK (length(btrim(rationale)) BETWEEN 10 AND 2000),
  evidence JSONB NOT NULL CHECK (jsonb_typeof(evidence) = 'array' AND jsonb_array_length(evidence) BETWEEN 1 AND 20),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT privacy_lineage_review_workspace_fk FOREIGN KEY (workspace_id, lineage_id)
    REFERENCES data_lineage(workspace_id, id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS privacy_lineage_review_lookup_idx
  ON privacy_lineage_review_events(workspace_id, lineage_id, created_at DESC);
