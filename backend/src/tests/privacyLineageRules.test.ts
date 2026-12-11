import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeDataLineageIntake, normalizeDataLineageReview, PrivacyLineageValidationError } from '../services/privacyLineageRules.js';

const context = { lineageName: ' Customer flow ', source: ' CRM ', transformation: ' Normalise fields ', processing: ' Service processing ', storage: ' Primary database ', sharing: ' Approved processor ', retention: ' Seven years ', disposal: ' Governed deletion ' };

test('lineage intake normalizes complete reviewed flow context', () => {
  const result = normalizeDataLineageIntake(context);
  assert.equal(result.lineageName, 'Customer flow');
  assert.equal(result.source, 'CRM');
  assert.equal(result.disposal, 'Governed deletion');
});

test('lineage review requires bounded context, rationale, and evidence', () => {
  const result = normalizeDataLineageReview({ ...context, rationale: 'Flow context was checked against approved records.', evidence: [' LIN-1 ', 'LIN-1'] });
  assert.equal(result.processing, 'Service processing');
  assert.deepEqual(result.evidence, ['LIN-1']);
  assert.throws(() => normalizeDataLineageReview({ ...context, rationale: 'short', evidence: ['LIN-1'] }), PrivacyLineageValidationError);
  assert.throws(() => normalizeDataLineageReview({ ...context, rationale: 'Flow context was checked against approved records.', evidence: [] }), /between one and 20/);
  assert.throws(() => normalizeDataLineageReview({ ...context, storage: '', rationale: 'Flow context was checked against approved records.', evidence: ['LIN-1'] }), /Storage must be between/);
});

test('lineage persistence is permission protected, workspace locked, and auditable', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const review = repository.slice(repository.indexOf('export async function reviewDataLineageRecord'), repository.indexOf('export async function createDataQualityRecord'));
  assert.match(review, /data_lineage WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(review, /normalizeDataLineageReview\(input\)/);
  assert.match(review, /prior_context/);
  assert.match(review, /INSERT INTO privacy_lineage_review_events/);
  assert.match(routes, /lineage\/:id\/review', requirePermission\('Policies', 'edit'\)/);
  assert.match(routes, /lineage\/:id\/history', requirePermission\('Policies', 'view'\)/);
  assert.match(routes, /did not observe, scan, or verify provider data movement/);
});
