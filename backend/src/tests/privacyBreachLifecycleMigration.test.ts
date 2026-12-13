import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrationManifest } from '../scripts/migrationManifest.js';

test('privacy breach lifecycle migration is additive, workspace scoped, and constrained', () => {
  const migration = migrationManifest.find((item) => item.id === '20261211-privacy-breach-lifecycle');
  assert.ok(migration);
  assert.equal(migration.destructive, false);
  assert.deepEqual(migration.dependsOn, ['20261211-privacy-dsar-rejection-lifecycle']);
  const sql = readFileSync(`sql/migrations/${migration.file}`, 'utf8');
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS uq_privacy_breaches_workspace_id/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS privacy_breach_lifecycle_events/);
  assert.match(sql, /FOREIGN KEY \(workspace_id, breach_id\)/);
  assert.match(sql, /REFERENCES privacy_breaches\(workspace_id, id\)/);
  assert.match(sql, /ON DELETE RESTRICT/);
  assert.match(sql, /chk_privacy_breach_events_transition/);
  assert.match(sql, /chk_privacy_breach_events_notification_status/);
  assert.match(sql, /chk_privacy_breach_events_notification_progress/);
  assert.match(sql, /prior_regulator_notification_status <> 'sent' OR regulator_notification_status = 'sent'/);
  assert.match(sql, /chk_privacy_breach_events_close/);
  assert.doesNotMatch(sql, /UPDATE privacy_breaches|DELETE FROM privacy_breaches|INSERT INTO privacy_breaches/);
});
