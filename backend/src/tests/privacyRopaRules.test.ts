import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeRopaIntake, PrivacyRopaValidationError } from '../services/privacyRopaRules.js';

const validInput = {
  processingActivity: '  Customer account administration  ',
  purpose: '  Provide and support contracted customer services.  ',
  legalBasis: '  Contract performance  ',
  dataCategories: ['  Contact details  ', 'Account identifiers'],
  dataSubjects: ['Customers'],
  recipients: [],
  crossBorderTransfers: [],
  retentionPeriod: '  Contract term plus 7 years  ',
  securityMeasures: ['Access control'],
  controllers: ['  Sochrist Ventures  '],
  processors: [],
  reviewDate: '2027-12-03',
  status: 'planned' as const,
};

test('RoPA intake normalizes reviewed processing facts without fabrication', () => {
  const normalized = normalizeRopaIntake(validInput);
  assert.equal(normalized.processingActivity, 'Customer account administration');
  assert.equal(normalized.purpose, 'Provide and support contracted customer services.');
  assert.deepEqual(normalized.dataCategories, ['Contact details', 'Account identifiers']);
  assert.deepEqual(normalized.recipients, []);
  assert.deepEqual(normalized.crossBorderTransfers, []);
  assert.deepEqual(normalized.controllers, ['Sochrist Ventures']);
  assert.equal(normalized.reviewDate, '2027-12-03T00:00:00.000Z');
  assert.equal(normalized.status, 'planned');
});

test('RoPA intake rejects caller-owned lifecycle and malformed dates', () => {
  assert.throws(() => normalizeRopaIntake({ ...validInput, status: 'complete' }), PrivacyRopaValidationError);
  assert.throws(() => normalizeRopaIntake({ ...validInput, reviewDate: '03/12/2027' }), /valid ISO date/);
  assert.throws(() => normalizeRopaIntake({ ...validInput, reviewDate: '2027-02-30' }), /valid ISO date/);
});

test('RoPA intake rejects unbounded, duplicate, and non-array facts', () => {
  assert.throws(() => normalizeRopaIntake({ ...validInput, purpose: 'x'.repeat(2001) }), /between 2 and 2000/);
  assert.throws(() => normalizeRopaIntake({ ...validInput, recipients: ['Regulator', 'Regulator'] }), /must be unique/);
  assert.throws(() => normalizeRopaIntake({ ...validInput, processors: 'Processor' as never }), /at most 100/);
  assert.throws(() => normalizeRopaIntake({ ...validInput, securityMeasures: ['x'.repeat(501)] }), /between 1 and 500/);
});

test('RoPA persistence revalidates intake before database work', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createRopaRecord'), repository.indexOf('export async function createDpiaRecord'));
  assert.match(create, /normalizeRopaIntake\(input\)/);
  assert.doesNotMatch(create, /input\.processingActivity|input\.reviewDate|new Date/);
  assert.match(routes, /error instanceof PrivacyRopaValidationError/);
});
