import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrationManifest } from '../scripts/migrationManifest.js';

test('privacy reporting migration preserves legacy snapshots and enforces same-workspace canonical links', () => {
  const migration = migrationManifest.find((item) => item.id === '20261211-privacy-reporting-center-link');
  assert.ok(migration);
  assert.deepEqual(migration.dependsOn, ['20261211-privacy-lineage-reviews', '20261125-reporting-center-schema']);

  const sql = readFileSync(`sql/migrations/${migration.file}`, 'utf8');
  assert.match(sql, /ADD COLUMN IF NOT EXISTS reporting_center_report_id TEXT/);
  assert.match(sql, /FOREIGN KEY \(workspace_id, reporting_center_report_id\)/);
  assert.match(sql, /REFERENCES generated_reports \(workspace_id, id\)/);
  assert.match(sql, /WHERE reporting_center_report_id IS NOT NULL/);
  assert.doesNotMatch(sql, /DROP TABLE|DROP COLUMN|TRUNCATE|DELETE FROM/i);
});
