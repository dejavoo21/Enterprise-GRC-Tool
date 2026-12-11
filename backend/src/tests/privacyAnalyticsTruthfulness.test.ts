import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildPrivacyClassificationDistribution } from '../services/privacyClassificationRules.js';

test('Privacy analytics expose current recorded snapshots without fabricated history', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const analytics = repository.slice(repository.indexOf('analytics: {'), repository.indexOf('maturity: {'));
  const page = readFileSync('../frontend/src/pages/PrivacyDataGovernance.tsx', 'utf8');

  assert.doesNotMatch(analytics, /month: '(?:Jan|Feb|Mar|Apr|May|Jun)'/);
  assert.match(analytics, /privacyTrend: \[\s*\{ month: 'Current', score: summary\.complianceScore \}/);
  assert.match(analytics, /consentTrend: \[\s*\{ month: 'Current', value: summary\.consentCoverage \}/);
  assert.match(analytics, /dsarTrend: \[\s*\{ month: 'Current', value: summary\.dsarRequests \}/);
  assert.match(analytics, /retentionTrend: \[\s*\{ month: 'Current', value: summary\.retentionCompliance \}/);
  assert.match(page, /Historical privacy trend is unavailable\. This chart shows the current recorded workspace snapshot only\./);
});

test('Privacy classification distribution is mutually exclusive and reconciles to inventory', () => {
  const records = [
    { classification: 'Personal Data' as const },
    { classification: 'Sensitive Personal Data' as const },
    { classification: 'Protected Health Information' as const },
    { classification: 'Internal' as const },
  ];
  const distribution = buildPrivacyClassificationDistribution(records);

  assert.deepEqual(distribution, [
    { label: 'Personal data', value: 1 },
    { label: 'Sensitive / regulated', value: 2 },
    { label: 'Other', value: 1 },
  ]);
  assert.equal(distribution.reduce((total, item) => total + item.value, 0), records.length);
});
