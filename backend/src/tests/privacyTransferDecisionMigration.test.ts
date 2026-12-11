import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import test from 'node:test'; import { migrationManifest } from '../scripts/migrationManifest.js';
test('privacy transfer decision migration is additive and workspace constrained', () => {
  const migration=migrationManifest.find((item)=>item.id==='20261211-privacy-transfer-decisions'); assert.ok(migration);
  const sql=readFileSync(`sql/migrations/${migration.file}`,'utf8');
  assert.match(sql,/CREATE TABLE IF NOT EXISTS privacy_transfer_decision_events/); assert.match(sql,/FOREIGN KEY \(workspace_id, transfer_id\)/); assert.match(sql,/ON DELETE RESTRICT/);
  assert.match(sql,/action = 'approve' AND to_status = 'approved'/); assert.match(sql,/jsonb_array_length\(evidence\) BETWEEN 1 AND 20/);
  assert.doesNotMatch(sql,/DROP TABLE|TRUNCATE|DELETE FROM privacy_transfers/i);
});
