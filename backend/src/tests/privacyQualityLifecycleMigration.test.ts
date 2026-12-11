import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import test from 'node:test'; import { migrationManifest } from '../scripts/migrationManifest.js';
test('privacy quality lifecycle migration is additive and workspace constrained', () => {
  const migration=migrationManifest.find((item)=>item.id==='20261211-privacy-quality-lifecycle'); assert.ok(migration); const sql=readFileSync(`sql/migrations/${migration.file}`,'utf8');
  assert.match(sql,/CREATE TABLE IF NOT EXISTS privacy_quality_lifecycle_events/); assert.match(sql,/FOREIGN KEY \(workspace_id, quality_id\)/); assert.match(sql,/ON DELETE RESTRICT/);
  assert.match(sql,/data_quality_records_status_check[\s\S]*CHECK \(status IN \('planned', 'in_progress', 'complete'\)\) NOT VALID/);
  assert.match(sql,/data_quality_records_dimensions_check[\s\S]*quality_score BETWEEN 0 AND 100[\s\S]*\) NOT VALID/);
  assert.match(sql,/action = 'complete'.*from_status = 'in_progress'.*to_status = 'complete'.*jsonb_array_length\(evidence\) BETWEEN 1 AND 20/s); assert.match(sql,/quality_score BETWEEN 0 AND 100/);
  assert.doesNotMatch(sql,/DROP TABLE|TRUNCATE|DELETE FROM data_quality_records/i);
});
