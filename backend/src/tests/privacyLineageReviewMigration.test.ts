import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { migrationManifest } from '../scripts/migrationManifest.js';

test('privacy lineage review migration is additive and workspace constrained', () => {
  const migration = migrationManifest.find((item) => item.id === '20261211-privacy-lineage-reviews');
  assert.ok(migration);
  const sql = readFileSync(`sql/migrations/${migration.file}`, 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS privacy_lineage_review_events/);
  assert.match(sql, /prior_context JSONB NOT NULL/);
  assert.match(sql, /FOREIGN KEY \(workspace_id, lineage_id\)/);
  assert.match(sql, /ON DELETE RESTRICT/);
  assert.match(sql, /jsonb_array_length\(evidence\) BETWEEN 1 AND 20/);
  assert.doesNotMatch(sql, /DROP TABLE|TRUNCATE|DELETE FROM data_lineage/i);
});
