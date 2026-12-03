import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeDataInventoryIntake, PrivacyInventoryValidationError } from '../services/privacyClassificationRules.js';

const validInput = {
  dataAssetId: '  DATA-001  ', dataAssetName: '  Customer master  ', businessOwner: '  Data Office  ',
  custodian: '', location: '', systemName: '  CRM  ', application: '', department: '', country: '', jurisdiction: '',
  dataCategory: '  Customer data  ', sensitivityLevel: '', classification: 'Personal Data' as const,
  retentionRequirement: '  Contract term plus 7 years  ', legalBasis: '  Contract performance  ', status: 'planned' as const,
  classificationScope: '  Customer account records  ', classificationRationale: '  Contains identifiable customer details.  ',
  linkedPolicyIds: ['POL-1'], linkedControlIds: ['CTRL-1'], linkedEvidenceIds: ['EVD-1'],
};

test('inventory intake normalizes reviewed classification facts and links', () => {
  const normalized = normalizeDataInventoryIntake(validInput);
  assert.equal(normalized.dataAssetId, 'DATA-001');
  assert.equal(normalized.dataAssetName, 'Customer master');
  assert.equal(normalized.classification, 'Personal Data');
  assert.equal(normalized.status, 'planned');
  assert.deepEqual(normalized.linkedPolicyIds, ['POL-1']);
  assert.equal(normalized.custodian, '');
});

test('inventory intake rejects caller-owned score and lifecycle', () => {
  assert.throws(() => normalizeDataInventoryIntake({ ...validInput, status: 'complete' }), PrivacyInventoryValidationError);
  assert.throws(() => normalizeDataInventoryIntake({ ...validInput, classificationRiskScore: 5 }), /server-derived classification score/);
  assert.throws(() => normalizeDataInventoryIntake({ ...validInput, classification: 'Secret' as never }), /supported privacy classification/);
});

test('inventory intake rejects unbounded and duplicate relationship facts', () => {
  assert.throws(() => normalizeDataInventoryIntake({ ...validInput, dataAssetName: 'x' }), /between 2 and 200/);
  assert.throws(() => normalizeDataInventoryIntake({ ...validInput, classificationRationale: 'x'.repeat(2001) }), /between 2 and 2000/);
  assert.throws(() => normalizeDataInventoryIntake({ ...validInput, linkedControlIds: ['CTRL-1', 'CTRL-1'] }), /must be unique/);
  assert.throws(() => normalizeDataInventoryIntake({ ...validInput, linkedEvidenceIds: 'EVD-1' as never }), /at most 100 identifiers/);
});

test('inventory persistence derives score and retains atomic creation history', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createDataInventoryRecord'), repository.indexOf('export async function getDataInventoryRecord'));
  assert.match(create, /normalizeDataInventoryIntake\(input\)/);
  assert.match(create, /calculateClassificationRiskScore\(reviewed\.classification\)/);
  assert.match(create, /WITH inserted AS/);
  assert.match(create, /privacy_data_classification_events/);
  assert.doesNotMatch(create, /input\.classificationRiskScore|input\.dataAssetId/);
  assert.match(routes, /error instanceof PrivacyInventoryValidationError/);
});
