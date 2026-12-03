import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), '..', path), 'utf8');

test('passkey activity opens only a matching current-user credential', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  const page = read('frontend/src/pages/AdminSecuritySettings.tsx');
  assert.match(resolver, /targetType === 'passkey'[\s\S]*target\('admin-authentication', 'Open Passkey', id \? `passkey=\$\{id\}`/);
  assert.match(page, /requestedPasskeyId = searchParams\.get\('passkey'\)/);
  assert.match(page, /settings\?\.authenticationMethods\.passkeys\.find\(passkey => passkey\.id === requestedPasskeyId\)/);
  assert.match(page, /No other account's credential metadata was opened/);
  assert.match(page, /requestedPasskeyRef\.current\?\.focus\(\)/);
  assert.match(page, /clearPasskeyIntent\(\); requestConfirmation/);
});

test('aggregate session activity opens the account session section without a record ID', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  const page = read('frontend/src/pages/AdminSecuritySettings.tsx');
  assert.match(resolver, /targetType === 'session'.*target\('admin-security-settings', 'Open Active Sessions', 'section=sessions'\)/);
  assert.match(page, /sessionsRequested = searchParams\.get\('section'\) === 'sessions'/);
  assert.match(page, /ledger event does not identify an individual session/);
});
