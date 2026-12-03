import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeConsentIntake, PrivacyConsentValidationError, validateConsentWithdrawal } from '../services/privacyConsentRules.js';

const validIntake = {
  consentType: '  Marketing communication  ',
  purpose: '  Send product updates requested by the data subject.  ',
  dataSubject: '  subject@example.com  ',
  collectionMethod: '  Web preference centre  ',
  dateCollected: '2026-12-03',
  expirationDate: '2027-12-03',
  withdrawalDate: null,
  status: 'granted' as const,
  evidence: '  EVD-1001  ',
  consentHistory: [],
};

test('consent intake normalizes reviewed facts without asserting verification', () => {
  const normalized = normalizeConsentIntake(validIntake);
  assert.equal(normalized.consentType, 'Marketing communication');
  assert.equal(normalized.purpose, 'Send product updates requested by the data subject.');
  assert.equal(normalized.dataSubject, 'subject@example.com');
  assert.equal(normalized.collectionMethod, 'Web preference centre');
  assert.equal(normalized.dateCollected, '2026-12-03T00:00:00.000Z');
  assert.equal(normalized.expirationDate, '2027-12-03T00:00:00.000Z');
  assert.equal(normalized.evidence, 'EVD-1001');
  assert.deepEqual(normalized.consentHistory, []);
});

test('consent intake rejects caller-owned lifecycle and history', () => {
  assert.throws(() => normalizeConsentIntake({ ...validIntake, status: 'renewed' }), PrivacyConsentValidationError);
  assert.throws(() => normalizeConsentIntake({ ...validIntake, withdrawalDate: '2026-12-04' }), /without a withdrawal date/);
  assert.throws(() => normalizeConsentIntake({ ...validIntake, consentHistory: ['granted'] }), /system-managed/);
});

test('consent intake rejects malformed, regressing, and unbounded facts', () => {
  assert.throws(() => normalizeConsentIntake({ ...validIntake, dateCollected: '03/12/2026' }), /valid ISO date/);
  assert.throws(() => normalizeConsentIntake({ ...validIntake, expirationDate: '2026-12-02' }), /cannot be before/);
  assert.throws(() => normalizeConsentIntake({ ...validIntake, evidence: 'x' }), /between 2 and 2000/);
  assert.throws(() => normalizeConsentIntake({ ...validIntake, purpose: 'x'.repeat(2001) }), /between 2 and 2000/);
});

test('consent persistence revalidates intake before database work', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createConsentRecord'), repository.indexOf('export async function withdrawConsentRecord'));
  assert.match(create, /normalizeConsentIntake\(input\)/);
  assert.doesNotMatch(create, /input\.dateCollected|input\.status|new Date/);
  assert.match(routes, /error instanceof PrivacyConsentValidationError/);
});

test('consent withdrawal accepts only active consent with a bounded rationale', () => {
  assert.equal(validateConsentWithdrawal('granted', 'The data subject withdrew consent.'), 'The data subject withdrew consent.');
  assert.equal(validateConsentWithdrawal('renewed', '  A reviewed withdrawal instruction was received.  '), 'A reviewed withdrawal instruction was received.');
  assert.throws(() => validateConsentWithdrawal('withdrawn', 'A repeated withdrawal instruction.'), /Only granted or renewed/);
  assert.throws(() => validateConsentWithdrawal('expired', 'A reviewed withdrawal instruction.'), /Only granted or renewed/);
  assert.throws(() => validateConsentWithdrawal('granted', 'short'), /between 10 and 1000/);
  assert.throws(() => validateConsentWithdrawal('granted', { reason: 'not text' }), /between 10 and 1000/);
});

test('consent withdrawal is row locked, workspace scoped and retains history', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const withdrawal = repository.slice(repository.indexOf('export async function withdrawConsentRecord'), repository.indexOf('export async function createDsarRecord'));
  assert.match(withdrawal, /BEGIN/);
  assert.match(withdrawal, /privacy_consents WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(withdrawal, /validateConsentWithdrawal/);
  assert.match(withdrawal, /status='withdrawn', withdrawal_date=\$3/);
  assert.match(withdrawal, /consent_history=consent_history \|\| \$4::jsonb/);
  assert.match(withdrawal, /COMMIT/);
  assert.match(withdrawal, /ROLLBACK/);
});
