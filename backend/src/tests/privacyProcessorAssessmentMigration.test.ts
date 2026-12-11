import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrationManifest } from '../scripts/migrationManifest.js';

test('processor assessment migration is additive, workspace scoped, and constrained', () => {
  const migration = migrationManifest.find((item) => item.id === '20261211-privacy-processor-assessments');
  assert.ok(migration);
  assert.equal(migration.destructive, false);
  assert.deepEqual(migration.dependsOn, ['20261211-privacy-breach-lifecycle']);
  const sql = readFileSync(`sql/migrations/${migration.file}`, 'utf8');
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS uq_privacy_third_parties_workspace_id/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS privacy_third_party_assessment_events/);
  assert.match(sql, /FOREIGN KEY \(workspace_id, third_party_id\)/);
  assert.match(sql, /REFERENCES privacy_third_parties\(workspace_id, id\)/);
  assert.match(sql, /ON DELETE RESTRICT/);
  assert.match(sql, /chk_privacy_processor_events_transition/);
  assert.match(sql, /chk_privacy_processor_events_completion/);
  assert.match(sql, /chk_privacy_processor_events_healthy_dpa/);
  assert.doesNotMatch(sql, /UPDATE privacy_third_parties|DELETE FROM privacy_third_parties|INSERT INTO privacy_third_parties/);
});
