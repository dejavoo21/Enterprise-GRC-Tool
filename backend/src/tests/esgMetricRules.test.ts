import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EsgMetricValidationError, normalizeGovernanceMetricIntake, normalizeSocialMetricIntake } from '../services/esgMetricRules.js';

const common = { metricName: '  Recorded metric  ', currentValue: 0, targetValue: 80, unit: '  percent  ', owner: '  ESG Office  ', status: 'watch' as const, trend: 'flat' as const };

test('social and governance metric intake normalize reviewed facts and preserve zero', () => {
  const social = normalizeSocialMetricIntake({ ...common, category: 'engagement', businessUnit: '  Operations  ' });
  const governance = normalizeGovernanceMetricIntake({ ...common, category: 'ethics' });
  assert.equal(social.metricName, 'Recorded metric');
  assert.equal(social.businessUnit, 'Operations');
  assert.equal(social.currentValue, 0);
  assert.equal(governance.owner, 'ESG Office');
  assert.equal(governance.category, 'ethics');
});

test('social and governance metric intake reject identity and malformed values', () => {
  assert.throws(() => normalizeSocialMetricIntake({ ...common, category: 'engagement', businessUnit: 'Operations', id: 'SOC-1' }), EsgMetricValidationError);
  assert.throws(() => normalizeSocialMetricIntake({ ...common, category: 'privacy' as never, businessUnit: 'Operations' }), /Unsupported social metric category/);
  assert.throws(() => normalizeGovernanceMetricIntake({ ...common, category: 'security' as never }), /Unsupported governance metric category/);
  assert.throws(() => normalizeGovernanceMetricIntake({ ...common, category: 'ethics', currentValue: -1 }), /non-negative finite number/);
  assert.throws(() => normalizeGovernanceMetricIntake({ ...common, category: 'ethics', status: 'approved' as never }), /Unsupported ESG metric status/);
});

test('metric repositories persist reviewed values with server-owned identities', () => {
  const repository = readFileSync('src/repositories/esgRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/esg.ts', 'utf8');
  const social = repository.slice(repository.indexOf('export async function createSocialMetric'), repository.indexOf('export async function listGovernanceMetrics'));
  const governance = repository.slice(repository.indexOf('export async function createGovernanceMetric'), repository.indexOf('export async function listEsgRisks'));
  assert.match(social, /normalizeSocialMetricIntake\(input\)/);
  assert.match(governance, /normalizeGovernanceMetricIntake\(input\)/);
  assert.doesNotMatch(social, /input\.(id|metricName|category|status|trend)/);
  assert.doesNotMatch(governance, /input\.(id|metricName|category|status|trend)/);
  assert.match(routes, /error instanceof EsgMetricValidationError/);
});
