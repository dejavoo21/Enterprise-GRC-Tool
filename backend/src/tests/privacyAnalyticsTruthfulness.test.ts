import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { assessedAverage, assessedPercentage } from '../services/privacyAnalyticsRules.js';
import { buildPrivacyClassificationDistribution } from '../services/privacyClassificationRules.js';

test('Privacy analytics expose current recorded snapshots without fabricated history', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const analytics = repository.slice(repository.indexOf('analytics: {'), repository.indexOf('maturity: {'));
  const page = readFileSync('../frontend/src/pages/PrivacyDataGovernance.tsx', 'utf8');
  const dashboard = readFileSync('../frontend/src/pages/Dashboard.tsx', 'utf8');

  assert.doesNotMatch(analytics, /month: '(?:Jan|Feb|Mar|Apr|May|Jun)'/);
  assert.match(analytics, /privacyTrend: summary\.complianceScore === null \? \[\] : \[/);
  assert.match(analytics, /consentTrend: summary\.consentCoverage === null \? \[\] : \[/);
  assert.match(analytics, /dsarTrend: \[\s*\{ month: 'Current', value: summary\.dsarRequests \}/);
  assert.match(analytics, /retentionTrend: summary\.retentionCompliance === null \? \[\] : \[/);
  assert.match(page, /Historical privacy trend is unavailable\. This chart shows the current recorded workspace snapshot only\./);
  assert.match(page, /No current privacy score is recorded\. Historical trend is unavailable\./);
  assert.match(page, /No privacy compliance assessments are recorded\. Readiness remains not assessed/);
  assert.match(dashboard, /Retention compliance not assessed/);
  assert.doesNotMatch(dashboard, /summary\.retentionCompliance \|\| 0/);
});

test('Privacy compliance programs expose only the governed repository write boundary', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');

  assert.doesNotMatch(repository, /upsertPrivacyComplianceProgram/);
  assert.match(repository, /recordPrivacyComplianceAssessment/);
  assert.match(repository, /INSERT INTO privacy_compliance_assessment_events/);
  assert.match(routes, /compliance-programs\/assess/);
});

test('Privacy percentages distinguish unassessed evidence from a measured zero', () => {
  assert.equal(assessedPercentage(0, 0), null);
  assert.equal(assessedPercentage(0, 4), 0);
  assert.equal(assessedPercentage(1, 2), 50);
  assert.equal(assessedAverage([]), null);
  assert.equal(assessedAverage([0]), 0);
  assert.equal(assessedAverage([80, 100]), 90);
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
