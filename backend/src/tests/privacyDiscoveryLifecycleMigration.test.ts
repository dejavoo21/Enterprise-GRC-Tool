import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import test from 'node:test'; import { migrationManifest } from '../scripts/migrationManifest.js';
test('privacy discovery lifecycle migration is additive and workspace constrained', () => {
  const migration=migrationManifest.find((item)=>item.id==='20261211-privacy-discovery-lifecycle'); assert.ok(migration); const sql=readFileSync(`sql/migrations/${migration.file}`,'utf8');
  assert.match(sql,/CREATE TABLE IF NOT EXISTS privacy_discovery_lifecycle_events/); assert.match(sql,/FOREIGN KEY \(workspace_id, discovery_id\)/); assert.match(sql,/ON DELETE RESTRICT/);
  assert.match(sql,/data_discovery_records_status_check[\s\S]*CHECK \(status IN \('planned', 'in_progress', 'complete'\)\) NOT VALID/);
  assert.match(sql,/action = 'complete'.*from_status = 'in_progress'.*to_status = 'complete'.*jsonb_array_length\(evidence\) BETWEEN 1 AND 20/s);
  assert.doesNotMatch(sql,/DROP TABLE|TRUNCATE|DELETE FROM data_discovery_records/i);
});
