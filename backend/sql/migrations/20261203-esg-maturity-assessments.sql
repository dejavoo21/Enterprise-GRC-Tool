BEGIN;

CREATE TABLE IF NOT EXISTS esg_maturity_assessments (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  level TEXT NOT NULL CHECK (level IN ('initial','developing','defined','managed','leading')),
  score INTEGER NOT NULL CHECK (score BETWEEN 0 AND 100),
  strengths JSONB NOT NULL CHECK (jsonb_typeof(strengths) = 'array' AND jsonb_array_length(strengths) BETWEEN 1 AND 10),
  priorities JSONB NOT NULL CHECK (jsonb_typeof(priorities) = 'array' AND jsonb_array_length(priorities) BETWEEN 1 AND 10),
  rationale TEXT NOT NULL CHECK (char_length(btrim(rationale)) BETWEEN 10 AND 2000),
  assessed_by_user_id TEXT NOT NULL,
  assessed_by_email TEXT NOT NULL CHECK (char_length(btrim(assessed_by_email)) BETWEEN 3 AND 320),
  assessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_esg_maturity_assessments_workspace_time
  ON esg_maturity_assessments(workspace_id, assessed_at DESC, id DESC);

COMMIT;
