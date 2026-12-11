import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrationManifest } from '../scripts/migrationManifest.js';

test('privacy RoPA lifecycle migration is additive and workspace constrained', () => {
  const migration = migrationManifest.find((item) => item.id === '20261211-privacy-ropa-lifecycle');
  assert.ok(migration);
  const sql = readFileSync(`sql/migrations/${migration.file}`, 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS privacy_ropa_lifecycle_events/);
  assert.match(sql, /FOREIGN KEY \(workspace_id, ropa_id\)/);
  assert.match(sql, /privacy_ropa_status_check CHECK .* NOT VALID/);
  assert.match(sql, /ON DELETE RESTRICT/);
  assert.match(sql, /action = 'complete'.*from_status = 'in_progress'.*to_status = 'complete'.*jsonb_array_length\(evidence\) BETWEEN 1 AND 20/s);
  assert.doesNotMatch(sql, /DROP TABLE|TRUNCATE|DELETE FROM privacy_ropa/i);
});
