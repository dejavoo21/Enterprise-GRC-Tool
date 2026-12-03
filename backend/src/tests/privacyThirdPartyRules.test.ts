import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeThirdPartyPrivacyIntake, PrivacyThirdPartyValidationError } from '../services/privacyThirdPartyRules.js';

const validInput = {
  vendorName: '  Example processor  ',
  role: 'processor' as const,
  privacyAssessmentStatus: 'planned' as const,
  dataTransferRisk: 'medium' as const,
  dpaStatus: 'watch' as const,
  complianceRating: 0,
  privacyIncidentCount: 0,
  contractClauses: [],
};

test('third-party privacy intake normalizes identity without inferring assurance', () => {
  const normalized = normalizeThirdPartyPrivacyIntake(validInput);
  assert.equal(normalized.vendorName, 'Example processor');
  assert.equal(normalized.role, 'processor');
  assert.equal(normalized.privacyAssessmentStatus, 'planned');
  assert.equal(normalized.dpaStatus, 'watch');
  assert.equal(normalized.complianceRating, 0);
  assert.equal(normalized.privacyIncidentCount, 0);
  assert.deepEqual(normalized.contractClauses, []);
});

test('third-party privacy intake rejects unsupported identity, role and risk', () => {
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, vendorName: 'x' }), PrivacyThirdPartyValidationError);
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, role: 'supplier' as never }), /Unsupported third-party privacy role/);
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, dataTransferRisk: 'approved' as never }), /Unsupported data transfer risk rating/);
});

test('third-party privacy intake rejects caller-inferred assurance', () => {
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, privacyAssessmentStatus: 'complete' }), /begin unassessed/);
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, dpaStatus: 'healthy' }), /begin unassessed/);
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, complianceRating: 90 }), /begin unassessed/);
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, privacyIncidentCount: 1 }), /begin unassessed/);
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, contractClauses: ['DPA'] }), /begin unassessed/);
});

test('third-party privacy persistence revalidates intake before database work', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createThirdPartyPrivacyRecord'), repository.indexOf('export async function createPrivacyControlRecord'));
  assert.match(create, /normalizeThirdPartyPrivacyIntake\(input\)/);
  assert.doesNotMatch(create, /input\.privacyAssessmentStatus|input\.dpaStatus|input\.complianceRating|input\.privacyIncidentCount|input\.contractClauses/);
  assert.match(routes, /error instanceof PrivacyThirdPartyValidationError/);
});
