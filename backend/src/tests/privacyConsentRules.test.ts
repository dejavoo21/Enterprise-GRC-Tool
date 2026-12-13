import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { deriveEffectiveConsentStatus, normalizeConsentDecision, normalizeConsentIntake, PrivacyConsentValidationError, validateConsentWithdrawal } from '../services/privacyConsentRules.js';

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
  const create = repository.slice(repository.indexOf('export async function createConsentRecord'), repository.indexOf('export async function decideConsentRecord'));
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

test('consent decisions require evidence and valid forward transitions', () => {
  const record = { status: 'granted' as const, dateCollected: '2026-12-03T00:00:00.000Z', expirationDate: '2027-12-03T00:00:00.000Z' };
  const withdrawn = normalizeConsentDecision(record, 'withdraw', { rationale: 'The data subject withdrew consent.', evidence: ['EVD-1002'] });
  assert.equal(withdrawn.nextStatus, 'withdrawn');
  const renewed = normalizeConsentDecision(record, 'renew', { expirationDate: '2028-12-03', rationale: 'The renewed instruction was reviewed.', evidence: ['EVD-1003'] }, new Date('2027-01-01T00:00:00.000Z'));
  assert.equal(renewed.nextStatus, 'renewed');
  assert.equal(renewed.expirationDate, '2028-12-03T00:00:00.000Z');
  assert.throws(() => normalizeConsentDecision(record, 'renew', { expirationDate: '2027-06-03', rationale: 'The renewed instruction was reviewed.', evidence: ['EVD-1003'] }, new Date('2027-01-01T00:00:00.000Z')), /must extend/);
  assert.throws(() => normalizeConsentDecision({ ...record, status: 'withdrawn' }, 'renew', { expirationDate: '2028-12-03', rationale: 'A repeated decision was requested.', evidence: ['EVD-1'] }), /Only granted, renewed, or expired/);
  assert.throws(() => normalizeConsentDecision(record, 'withdraw', { rationale: 'The data subject withdrew consent.', evidence: [] }), /between 1 and 20/);
});

test('consent expiry is derived from recorded dates without overriding terminal decisions', () => {
  const now = new Date('2027-01-01T00:00:00.000Z');
  assert.equal(deriveEffectiveConsentStatus('granted', '2026-12-31T23:59:59.000Z', now), 'expired');
  assert.equal(deriveEffectiveConsentStatus('renewed', '2027-01-02T00:00:00.000Z', now), 'renewed');
  assert.equal(deriveEffectiveConsentStatus('withdrawn', '2026-12-01T00:00:00.000Z', now), 'withdrawn');
  assert.equal(deriveEffectiveConsentStatus('granted', null, now), 'granted');
});

test('consent decisions are row locked, workspace scoped and retain immutable history', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const decision = repository.slice(repository.indexOf('export async function decideConsentRecord'), repository.indexOf('export async function createDsarRecord'));
  assert.match(decision, /BEGIN/);
  assert.match(decision, /privacy_consents WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(decision, /normalizeConsentDecision\(current, action, input\)/);
  assert.match(decision, /withdrawal_date=\$5::timestamptz/);
  assert.doesNotMatch(decision, /withdrawal_date=CASE/);
  assert.match(decision, /privacy_consent_decision_events/);
  assert.match(decision, /WHERE workspace_id=\$1 AND consent_id=\$2/);
  assert.match(decision, /COMMIT/);
  assert.match(decision, /ROLLBACK/);
});
