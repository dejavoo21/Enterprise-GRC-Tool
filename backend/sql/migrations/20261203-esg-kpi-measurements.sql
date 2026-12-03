BEGIN;

CREATE UNIQUE INDEX IF NOT EXISTS uq_esg_kpis_workspace_id
  ON esg_kpis(workspace_id, id);

CREATE TABLE IF NOT EXISTS esg_kpi_measurements (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  kpi_id TEXT NOT NULL,
  previous_actual_value NUMERIC(12,2) NOT NULL,
  actual_value NUMERIC(12,2) NOT NULL,
  previous_variance NUMERIC(12,2) NOT NULL,
  variance NUMERIC(12,2) NOT NULL,
  previous_trend TEXT NOT NULL CHECK (previous_trend IN ('up','down','flat')),
  trend TEXT NOT NULL CHECK (trend IN ('up','down','flat')),
  previous_status TEXT NOT NULL CHECK (previous_status IN ('healthy','watch','critical')),
  status TEXT NOT NULL CHECK (status IN ('healthy','watch','critical')),
  rationale TEXT NOT NULL CHECK (char_length(btrim(rationale)) BETWEEN 10 AND 2000),
  actor_user_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_esg_kpi_measurements_kpi
    FOREIGN KEY (workspace_id, kpi_id)
    REFERENCES esg_kpis(workspace_id, id)
    ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_esg_kpi_measurements_workspace_kpi
  ON esg_kpi_measurements(workspace_id, kpi_id, created_at DESC);

COMMIT;
