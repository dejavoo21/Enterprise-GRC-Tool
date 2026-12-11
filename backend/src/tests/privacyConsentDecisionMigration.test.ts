import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrationManifest } from '../scripts/migrationManifest.js';

test('privacy consent decision migration is additive and workspace constrained', () => {
  const migration = migrationManifest.find((item) => item.id === '20261211-privacy-consent-decisions');
  assert.ok(migration);
  const sql = readFileSync(`sql/migrations/${migration.file}`, 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS privacy_consent_decision_events/);
  assert.match(sql, /FOREIGN KEY \(workspace_id, consent_id\)/);
  assert.match(sql, /privacy_consents_status_check CHECK .* NOT VALID/);
  assert.match(sql, /ON DELETE RESTRICT/);
  assert.match(sql, /action = 'renew'.*from_status IN \('granted', 'renewed', 'expired'\).*to_status = 'renewed'/s);
  assert.match(sql, /action = 'withdraw'.*from_status IN \('granted', 'renewed'\).*to_status = 'withdrawn'/s);
  assert.doesNotMatch(sql, /DROP TABLE|TRUNCATE|DELETE FROM privacy_consents/i);
});
