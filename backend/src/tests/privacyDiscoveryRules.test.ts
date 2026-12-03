import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeDataDiscoveryIntake, PrivacyDiscoveryValidationError } from '../services/privacyDiscoveryRules.js';

const validInput = {
  repositoryName: '  Customer records platform  ',
  repositoryType: 'application' as const,
  piiLocations: [],
  sensitiveDataLocations: [],
  dataFlowMapping: [],
  owner: '  Privacy Office  ',
  status: 'planned' as const,
};

test('discovery intake normalizes reviewed scope without claiming scan results', () => {
  const normalized = normalizeDataDiscoveryIntake(validInput);
  assert.equal(normalized.repositoryName, 'Customer records platform');
  assert.equal(normalized.owner, 'Privacy Office');
  assert.equal(normalized.repositoryType, 'application');
  assert.deepEqual(normalized.piiLocations, []);
  assert.deepEqual(normalized.sensitiveDataLocations, []);
  assert.deepEqual(normalized.dataFlowMapping, []);
  assert.equal(normalized.status, 'planned');
});

test('discovery intake rejects caller-inferred scan results and lifecycle outcomes', () => {
  assert.throws(() => normalizeDataDiscoveryIntake({ ...validInput, piiLocations: ['Customers table'] }), PrivacyDiscoveryValidationError);
  assert.throws(() => normalizeDataDiscoveryIntake({ ...validInput, sensitiveDataLocations: ['Object storage'] }), /without inferred locations/);
  assert.throws(() => normalizeDataDiscoveryIntake({ ...validInput, dataFlowMapping: ['Application to warehouse'] }), /without inferred locations/);
  assert.throws(() => normalizeDataDiscoveryIntake({ ...validInput, status: 'complete' }), /must begin planned/);
});

test('discovery intake rejects unsupported and unbounded scope values', () => {
  assert.throws(() => normalizeDataDiscoveryIntake({ ...validInput, repositoryType: 'endpoint' as never }), /Unsupported discovery repository type/);
  assert.throws(() => normalizeDataDiscoveryIntake({ ...validInput, repositoryName: 'x' }), /between 2 and 200/);
  assert.throws(() => normalizeDataDiscoveryIntake({ ...validInput, owner: 'x'.repeat(201) }), /between 2 and 200/);
});

test('discovery persistence revalidates intake before database work', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createDataDiscoveryRecord'), repository.indexOf('export async function upsertPrivacyComplianceProgram'));
  assert.match(create, /normalizeDataDiscoveryIntake\(input\)/);
  assert.doesNotMatch(create, /input\.repositoryName|input\.piiLocations|input\.status/);
  assert.match(routes, /error instanceof PrivacyDiscoveryValidationError/);
});
