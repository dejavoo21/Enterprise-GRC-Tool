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
  assert.match(sql, /CREATE TABLE IF NOT EXISTS privacy_dsar_lifecycle_events/);
  assert.match(sql, /REFERENCES privacy_dsars\(id\) ON DELETE CASCADE/);
  assert.match(sql, /action IN \('start', 'complete', 'reject'\)/);
  assert.doesNotMatch(sql, /UPDATE privacy_dsars|DELETE FROM privacy_dsars|INSERT INTO privacy_dsars/);
});
