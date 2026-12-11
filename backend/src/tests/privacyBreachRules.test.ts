import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PrivacyBreachValidationError, normalizePrivacyBreachIntake, normalizePrivacyBreachTransition } from '../services/privacyBreachRules.js';

const validInput = {
  breachType: '  Accidental disclosure  ',
  discoveryDate: '2026-12-03',
  affectedRecords: 10,
  affectedIndividuals: 4,
  rootCause: '  Incorrect recipient selected during reviewed delivery.  ',
  riskLevel: 'high' as const,
  regulatorNotificationStatus: 'required' as const,
  customerNotificationStatus: 'not_required' as const,
  remediation: '  Recalled the message and began access review.  ',
  status: 'open' as const,
};

test('privacy breach intake normalizes reviewed facts and owns initial state', () => {
  const normalized = normalizePrivacyBreachIntake(validInput);
  assert.equal(normalized.breachType, 'Accidental disclosure');
  assert.equal(normalized.discoveryDate, '2026-12-03T00:00:00.000Z');
  assert.equal(normalized.rootCause, 'Incorrect recipient selected during reviewed delivery.');
  assert.equal(normalized.remediation, 'Recalled the message and began access review.');
  assert.equal(normalized.status, 'open');
});

test('privacy breach intake rejects invented lifecycle and delivery outcomes', () => {
  assert.throws(() => normalizePrivacyBreachIntake({ ...validInput, status: 'closed' }), PrivacyBreachValidationError);
  assert.throws(() => normalizePrivacyBreachIntake({ ...validInput, regulatorNotificationStatus: 'sent' }), /required or not_required/);
  assert.throws(() => normalizePrivacyBreachIntake({ ...validInput, customerNotificationStatus: 'sent' }), /required or not_required/);
});

test('privacy breach intake rejects malformed and unbounded facts', () => {
  assert.throws(() => normalizePrivacyBreachIntake({ ...validInput, discoveryDate: 'not-a-date' }), /valid ISO discovery date/);
  assert.throws(() => normalizePrivacyBreachIntake({ ...validInput, discoveryDate: '12/03/2026' }), /valid ISO discovery date/);
  assert.throws(() => normalizePrivacyBreachIntake({ ...validInput, discoveryDate: '2026-02-30' }), /valid ISO discovery date/);
  assert.throws(() => normalizePrivacyBreachIntake({ ...validInput, affectedRecords: -1 }), /non-negative whole number/);
  assert.throws(() => normalizePrivacyBreachIntake({ ...validInput, affectedIndividuals: 1.5 }), /non-negative whole number/);
  assert.throws(() => normalizePrivacyBreachIntake({ ...validInput, breachType: 'x' }), /between 2 and 200/);
  assert.throws(() => normalizePrivacyBreachIntake({ ...validInput, rootCause: 'short' }), /between 10 and 4000/);
  assert.throws(() => normalizePrivacyBreachIntake({ ...validInput, remediation: 'x'.repeat(4001) }), /between 10 and 4000/);
});

test('privacy breach persistence revalidates intake before database work', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createPrivacyBreachRecord'), repository.indexOf('export async function createRetentionRecord'));
  assert.match(create, /normalizePrivacyBreachIntake\(input\)/);
  assert.doesNotMatch(create, /input\.status|input\.regulatorNotificationStatus|input\.customerNotificationStatus/);
  assert.match(routes, /error instanceof PrivacyBreachValidationError/);
  assert.match(routes, /validation \? 400 : 500/);
});

test('privacy breach lifecycle permits only reviewed forward transitions', () => {
  const investigating = normalizePrivacyBreachTransition(validInput, 'investigate', { rationale: 'Investigation scope reviewed.', evidence: [] });
  assert.equal(investigating.nextStatus, 'investigating');
  const remediating = normalizePrivacyBreachTransition({ ...validInput, status: 'investigating' }, 'remediate', { rationale: 'Remediation plan approved.', evidence: ['EV-001'], regulatorNotificationStatus: 'sent' });
  assert.equal(remediating.nextStatus, 'remediating');
  assert.equal(remediating.regulatorNotificationStatus, 'sent');
  const closed = normalizePrivacyBreachTransition({ ...validInput, status: 'remediating', regulatorNotificationStatus: 'sent' }, 'close', { rationale: 'Closure evidence reviewed.', evidence: ['EV-002'] });
  assert.equal(closed.nextStatus, 'closed');
  assert.throws(() => normalizePrivacyBreachTransition(validInput, 'close', { rationale: 'Invalid direct closure.', evidence: ['EV-001'] }), /cannot close from open/);
});

test('privacy breach closure and recorded notifications require evidence', () => {
  assert.throws(() => normalizePrivacyBreachTransition({ ...validInput, status: 'investigating' }, 'remediate', { rationale: 'Regulator notice reviewed.', regulatorNotificationStatus: 'sent', evidence: [] }), /require at least one evidence/);
  assert.throws(() => normalizePrivacyBreachTransition({ ...validInput, status: 'remediating' }, 'close', { rationale: 'Closure reviewed fully.', evidence: ['EV-001'] }), /must be resolved before closure/);
  assert.throws(() => normalizePrivacyBreachTransition({ ...validInput, status: 'remediating', regulatorNotificationStatus: 'sent' }, 'close', { rationale: 'Closure reviewed fully.', evidence: [] }), /require at least one evidence/);
  assert.throws(() => normalizePrivacyBreachTransition({ ...validInput, status: 'investigating', regulatorNotificationStatus: 'sent' }, 'remediate', { rationale: 'Attempted reversal reviewed.', regulatorNotificationStatus: 'not_required', evidence: ['EV-001'] }), /cannot be reversed/);
});

test('privacy breach transitions are workspace scoped, locked, and auditable', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const transition = repository.slice(repository.indexOf('export async function transitionPrivacyBreachRecord'), repository.indexOf('export async function createRetentionRecord'));
  assert.match(transition, /workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(transition, /normalizePrivacyBreachTransition/);
  assert.match(transition, /privacy_breach_lifecycle_events/);
  assert.match(transition, /BEGIN/);
  assert.match(transition, /COMMIT/);
  assert.match(transition, /ROLLBACK/);
  assert.match(transition, /LIMIT 100/);
});
