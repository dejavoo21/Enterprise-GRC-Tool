import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { calculateDataQualityScore, normalizeDataQualityDecision, PrivacyQualityValidationError } from '../services/privacyQualityRules.js';
import type { DataQualityRecord } from '../types/privacy.js';

test('data quality score is derived from six recorded dimensions', () => {
  assert.equal(calculateDataQualityScore({ completeness: 80, accuracy: 90, consistency: 70, timeliness: 60, validity: 100, uniqueness: 50 }), 75);
});

const quality: DataQualityRecord = { id: 'quality-1', workspaceId: 'workspace-a', datasetName: 'Customer data', completeness: 80, accuracy: 90, consistency: 70, timeliness: 60, validity: 100, uniqueness: 50, qualityScore: 75, remediationAction: 'Improve timeliness', status: 'planned', createdAt: '2026-12-11T00:00:00.000Z', updatedAt: '2026-12-11T00:00:00.000Z' };

test('quality review follows a forward evidence-backed lifecycle and derives score', () => {
  assert.equal(normalizeDataQualityDecision(quality, 'start', { rationale: 'Review ownership and assessment scope confirmed.', evidence: [] }).status, 'in_progress');
  assert.throws(() => normalizeDataQualityDecision(quality, 'start', { rationale: 'Review ownership and assessment scope confirmed.', evidence: ['EVD-1'] }), /cannot record completion evidence/);
  const completed = normalizeDataQualityDecision({ ...quality, status: 'in_progress' }, 'complete', { completeness: 90, accuracy: 90, consistency: 90, timeliness: 90, validity: 90, uniqueness: 90, remediationAction: 'Continue monitored remediation', rationale: 'Reviewed reassessment completed with supporting evidence.', evidence: ['EVD-1'] });
  assert.equal(completed.status, 'complete'); assert.equal(completed.qualityScore, 90);
});

test('quality completion rejects skipped state, invalid dimensions and missing evidence', () => {
  assert.throws(() => normalizeDataQualityDecision(quality, 'complete', { rationale: 'Reviewed reassessment completed.', evidence: ['EVD-1'] }), /Unsupported data quality review transition/);
  assert.throws(() => normalizeDataQualityDecision({ ...quality, status: 'in_progress' }, 'complete', { completeness: 101, accuracy: 90, consistency: 90, timeliness: 90, validity: 90, uniqueness: 90, remediationAction: 'Continue remediation', rationale: 'Reviewed reassessment completed.', evidence: ['EVD-1'] }), /0 to 100/);
  assert.throws(() => normalizeDataQualityDecision({ ...quality, status: 'in_progress' }, 'complete', { completeness: 90, accuracy: 90, consistency: 90, timeliness: 90, validity: 90, uniqueness: 90, remediationAction: 'Continue remediation', rationale: 'Reviewed reassessment completed.', evidence: [] }), PrivacyQualityValidationError);
});

test('quality transitions are permission protected, workspace locked, and auditable', () => {
  const routes = readFileSync('src/routes/privacy.ts', 'utf8'); const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  assert.match(routes, /quality\/:id\/transition', requirePermission\('Reports', 'edit'\)/); assert.match(routes, /quality\/:id\/history', requirePermission\('Reports', 'view'\)/);
  assert.match(repository, /data_quality_records WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/); assert.match(repository, /INSERT INTO privacy_quality_lifecycle_events/);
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
