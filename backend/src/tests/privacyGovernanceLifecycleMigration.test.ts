import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrationManifest } from '../scripts/migrationManifest.js';

test('privacy governance lifecycle migration is additive and workspace constrained', () => {
  const migration = migrationManifest.find((item) => item.id === '20261211-privacy-governance-lifecycle');
  assert.ok(migration);
  const sql = readFileSync(`sql/migrations/${migration.file}`, 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS privacy_governance_lifecycle_events/);
  assert.match(sql, /FOREIGN KEY \(workspace_id, governance_id\)/);
  assert.match(sql, /ON DELETE RESTRICT/);
  assert.match(sql, /data_governance_center_status_check[\s\S]*CHECK \(status IN \('planned', 'in_progress', 'complete'\)\) NOT VALID/);
  assert.match(sql, /action = 'complete'.*from_status = 'in_progress'.*to_status = 'complete'.*jsonb_array_length\(evidence\) BETWEEN 1 AND 20/s);
  assert.match(sql, /data_owner TEXT NOT NULL CHECK/);
  assert.doesNotMatch(sql, /DROP TABLE|TRUNCATE|DELETE FROM data_governance_center/i);
});
