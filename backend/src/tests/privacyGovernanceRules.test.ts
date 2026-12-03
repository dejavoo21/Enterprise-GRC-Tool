import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeDataGovernanceIntake, PrivacyGovernanceValidationError } from '../services/privacyGovernanceRules.js';

const validInput = {
  dataDomain: '  Customer information  ',
  dataOwner: '  Privacy Office  ',
  dataSteward: '  Data Governance Team  ',
  dataCustodian: '  Platform Operations  ',
  dataQualityScore: 0,
  lifecycleStage: '  Active use  ',
  glossaryTerm: '  Customer master record  ',
  status: 'planned' as const,
};

test('data-governance intake normalizes ownership without inferring quality', () => {
  const normalized = normalizeDataGovernanceIntake(validInput);
  assert.equal(normalized.dataDomain, 'Customer information');
  assert.equal(normalized.dataOwner, 'Privacy Office');
  assert.equal(normalized.dataSteward, 'Data Governance Team');
  assert.equal(normalized.dataCustodian, 'Platform Operations');
  assert.equal(normalized.lifecycleStage, 'Active use');
  assert.equal(normalized.glossaryTerm, 'Customer master record');
  assert.equal(normalized.dataQualityScore, 0);
  assert.equal(normalized.status, 'planned');
});

test('data-governance intake rejects caller-inferred quality and lifecycle outcomes', () => {
  assert.throws(() => normalizeDataGovernanceIntake({ ...validInput, dataQualityScore: 80 }), PrivacyGovernanceValidationError);
  assert.throws(() => normalizeDataGovernanceIntake({ ...validInput, status: 'complete' }), /begin planned with an unscored/);
});

test('data-governance intake rejects missing and unbounded context', () => {
  assert.throws(() => normalizeDataGovernanceIntake({ ...validInput, dataDomain: 'x' }), /between 2 and 200/);
  assert.throws(() => normalizeDataGovernanceIntake({ ...validInput, dataOwner: '' }), /between 2 and 200/);
  assert.throws(() => normalizeDataGovernanceIntake({ ...validInput, lifecycleStage: 'x'.repeat(101) }), /between 2 and 100/);
  assert.throws(() => normalizeDataGovernanceIntake({ ...validInput, glossaryTerm: 'x'.repeat(501) }), /between 2 and 500/);
});

test('data-governance persistence revalidates intake before database work', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createDataGovernanceRecord'), repository.indexOf('export async function createDataLineageRecord'));
  assert.match(create, /normalizeDataGovernanceIntake\(input\)/);
  assert.doesNotMatch(create, /input\.dataQualityScore|input\.status/);
  assert.match(routes, /error instanceof PrivacyGovernanceValidationError/);
});
