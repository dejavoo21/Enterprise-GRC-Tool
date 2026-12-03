import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculateDataQualityScore } from '../services/privacyQualityRules.js';

test('data quality score is derived from six recorded dimensions', () => {
  assert.equal(calculateDataQualityScore({ completeness: 80, accuracy: 90, consistency: 70, timeliness: 60, validity: 100, uniqueness: 50 }), 75);
});

test('data quality dimensions are bounded and complete', () => {
  assert.throws(() => calculateDataQualityScore({ completeness: 101, accuracy: 90, consistency: 70, timeliness: 60, validity: 100, uniqueness: 50 }), /0 to 100/);
  assert.throws(() => calculateDataQualityScore({ completeness: 80, accuracy: 90 }), /0 to 100/);
});

test('privacy quality and lineage intake reject unreviewed or empty claims', () => {
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const quality = repository.slice(repository.indexOf('export async function createDataQualityRecord'), repository.indexOf('export async function createDataDiscoveryRecord'));

  assert.match(routes, /Lineage name, source, transformation, processing, storage, sharing, retention, and disposal are required/);
  assert.match(routes, /Object\.hasOwn\(req\.body, 'qualityScore'\)/);
  assert.match(quality, /calculateDataQualityScore\(input\)/);
  assert.doesNotMatch(quality, /input\.qualityScore/);
  assert.match(quality, /'planned'/);
});
