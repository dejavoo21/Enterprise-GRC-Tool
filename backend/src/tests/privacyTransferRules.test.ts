import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeTransferIntake, PrivacyTransferValidationError } from '../services/privacyTransferRules.js';

const validInput = {
  transferName: '  Customer support transfer  ',
  transferType: 'cross_border' as const,
  transferMechanism: '  Standard contractual clauses  ',
  jurisdiction: '  European Union to United States  ',
  sccInPlace: true,
  bcrInPlace: false,
  transferRiskRating: 'medium' as const,
  reviewDate: '2027-06-30',
};

test('transfer intake normalizes reviewed facts without inferring approval', () => {
  const normalized = normalizeTransferIntake(validInput);
  assert.equal(normalized.transferName, 'Customer support transfer');
  assert.equal(normalized.transferMechanism, 'Standard contractual clauses');
  assert.equal(normalized.jurisdiction, 'European Union to United States');
  assert.equal(normalized.reviewDate, '2027-06-30T00:00:00.000Z');
  assert.equal(normalized.sccInPlace, true);
  assert.equal(normalized.bcrInPlace, false);
});

test('transfer intake rejects unsupported types, risk and implicit safeguards', () => {
  assert.throws(() => normalizeTransferIntake({ ...validInput, transferType: 'domestic' as never }), PrivacyTransferValidationError);
  assert.throws(() => normalizeTransferIntake({ ...validInput, transferRiskRating: 'approved' as never }), /Unsupported transfer risk rating/);
  assert.throws(() => normalizeTransferIntake({ ...validInput, sccInPlace: undefined }), /explicit boolean/);
  assert.throws(() => normalizeTransferIntake({ ...validInput, bcrInPlace: undefined }), /explicit boolean/);
});

test('transfer intake rejects malformed and unbounded context', () => {
  assert.throws(() => normalizeTransferIntake({ ...validInput, reviewDate: '06/30/2027' }), /valid ISO transfer review date/);
  assert.throws(() => normalizeTransferIntake({ ...validInput, reviewDate: '2027-02-30' }), /valid ISO transfer review date/);
  assert.throws(() => normalizeTransferIntake({ ...validInput, transferName: 'x' }), /between 2 and 200/);
  assert.throws(() => normalizeTransferIntake({ ...validInput, transferMechanism: 'x'.repeat(1001) }), /between 2 and 1000/);
  assert.throws(() => normalizeTransferIntake({ ...validInput, jurisdiction: '' }), /between 2 and 200/);
});

test('transfer persistence revalidates intake before database work', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createTransferRecord'), repository.indexOf('export async function createThirdPartyPrivacyRecord'));
  assert.match(create, /normalizeTransferIntake\(input\)/);
  assert.doesNotMatch(create, /input\.transferType|input\.sccInPlace|input\.bcrInPlace|input\.transferRiskRating/);
  assert.match(routes, /error instanceof PrivacyTransferValidationError/);
});
