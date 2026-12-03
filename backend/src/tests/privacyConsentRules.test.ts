import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { validateConsentWithdrawal } from '../services/privacyConsentRules.js';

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
