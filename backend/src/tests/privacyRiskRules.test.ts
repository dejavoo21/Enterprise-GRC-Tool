import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizePrivacyRiskIntake, PrivacyRiskValidationError } from '../services/privacyRiskRules.js';

const validInput = {
  title: '  Unauthorised disclosure of customer records  ',
  category: 'data_leakage' as const,
  severity: 'high' as const,
  status: 'identified' as const,
  owner: '  Privacy Office  ',
  riskScore: 0,
  mitigation: '  Review access controls and evidence before proposing treatment.  ',
  linkedEnterpriseRiskId: null,
};

test('privacy risk intake normalizes reviewed facts without scoring or linkage', () => {
  const normalized = normalizePrivacyRiskIntake(validInput);
  assert.equal(normalized.title, 'Unauthorised disclosure of customer records');
  assert.equal(normalized.owner, 'Privacy Office');
  assert.equal(normalized.mitigation, 'Review access controls and evidence before proposing treatment.');
  assert.equal(normalized.category, 'data_leakage');
  assert.equal(normalized.severity, 'high');
  assert.equal(normalized.status, 'identified');
  assert.equal(normalized.riskScore, 0);
  assert.equal(normalized.linkedEnterpriseRiskId, null);
});

test('privacy risk intake rejects caller-owned scoring, lifecycle, and linkage', () => {
  assert.throws(() => normalizePrivacyRiskIntake({ ...validInput, status: 'assessed' }), PrivacyRiskValidationError);
  assert.throws(() => normalizePrivacyRiskIntake({ ...validInput, riskScore: 10 }), /begin identified, unscored/);
  assert.throws(() => normalizePrivacyRiskIntake({ ...validInput, linkedEnterpriseRiskId: 'risk-1' }), /without an inferred enterprise-risk link/);
});

test('privacy risk intake rejects unsupported and unbounded facts', () => {
  assert.throws(() => normalizePrivacyRiskIntake({ ...validInput, category: 'security' as never }), /Unsupported privacy risk category/);
  assert.throws(() => normalizePrivacyRiskIntake({ ...validInput, severity: 'urgent' as never }), /Unsupported privacy risk severity/);
  assert.throws(() => normalizePrivacyRiskIntake({ ...validInput, title: 'x' }), /between 2 and 200/);
  assert.throws(() => normalizePrivacyRiskIntake({ ...validInput, mitigation: 'x'.repeat(2001) }), /between 2 and 2000/);
});

test('privacy risk persistence revalidates intake before database work', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createPrivacyRiskRecord'), repository.indexOf('export async function createConsentRecord'));
  assert.match(create, /normalizePrivacyRiskIntake\(input\)/);
  assert.doesNotMatch(create, /input\.title|input\.riskScore|input\.linkedEnterpriseRiskId/);
  assert.match(routes, /error instanceof PrivacyRiskValidationError/);
});
