import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrationManifest } from '../scripts/migrationManifest.js';

test('DSAR rejection migration is additive and registered after its dependencies', () => {
  const migration = migrationManifest.find((item) => item.id === '20261211-privacy-dsar-rejection-lifecycle');
  assert.ok(migration);
  assert.equal(migration.destructive, false);
  assert.deepEqual(migration.dependsOn, ['20261203-esg-maturity-assessments', '20261125-privacy-data-governance-schema']);

  const sql = readFileSync(`sql/migrations/${migration.file}`, 'utf8');
  assert.match(sql, /ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMPTZ/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS rejected_by TEXT/);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS rejection_rationale TEXT/);
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS uq_privacy_dsars_workspace_id/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS privacy_dsar_lifecycle_events/);
  assert.match(sql, /FOREIGN KEY \(workspace_id, dsar_id\)/);
  assert.match(sql, /REFERENCES privacy_dsars\(workspace_id, id\)/);
  assert.match(sql, /ON DELETE RESTRICT/);
  assert.match(sql, /action IN \('start', 'complete', 'reject'\)/);
  assert.match(sql, /chk_privacy_dsar_events_transition/);
  assert.match(sql, /chk_privacy_dsar_events_rationale/);
  assert.match(sql, /action = 'reject' AND rationale IS NOT NULL/);
  assert.match(sql, /chk_privacy_dsar_events_evidence/);
  assert.doesNotMatch(sql, /UPDATE privacy_dsars|DELETE FROM privacy_dsars|INSERT INTO privacy_dsars/);
});
