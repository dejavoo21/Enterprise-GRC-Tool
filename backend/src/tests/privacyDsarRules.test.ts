import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { assertDsarLifecycleTransition, isDsarOperationallyOpen, isDsarOperationallyOverdue, isDsarWithinSla, normalizeDsarIntake, normalizeDsarRejection, PrivacyDsarValidationError } from '../services/privacyDsarRules.js';

const validIntake = {
  requestId: '  DSAR-2026-001  ',
  requestType: 'access' as const,
  dataSubject: '  subject@example.com  ',
  submissionDate: '2026-12-03',
  dueDate: '2027-01-03',
  status: 'submitted' as const,
  owner: '  Privacy Office  ',
  evidence: [],
};

test('DSAR intake normalizes reviewed facts and derives current SLA', () => {
  const normalized = normalizeDsarIntake(validIntake, new Date('2026-12-04T00:00:00.000Z'));
  assert.equal(normalized.requestId, 'DSAR-2026-001');
  assert.equal(normalized.dataSubject, 'subject@example.com');
  assert.equal(normalized.owner, 'Privacy Office');
  assert.equal(normalized.submissionDate, '2026-12-03T00:00:00.000Z');
  assert.equal(normalized.dueDate, '2027-01-03T00:00:00.000Z');
  assert.equal(normalized.status, 'submitted');
  assert.equal(normalized.completionDate, null);
  assert.equal(normalized.slaCompliant, true);
  assert.deepEqual(normalized.evidence, []);
});

test('DSAR intake rejects caller-owned lifecycle, evidence, and SLA outcomes', () => {
  assert.throws(() => normalizeDsarIntake({ ...validIntake, status: 'in_progress' }), PrivacyDsarValidationError);
  assert.throws(() => normalizeDsarIntake({ ...validIntake, completionDate: '2026-12-04' }), /without a completion date/);
  assert.throws(() => normalizeDsarIntake({ ...validIntake, slaCompliant: true }), /caller-assessed SLA/);
  assert.throws(() => normalizeDsarIntake({ ...validIntake, evidence: ['EVD-1'] }), /must be empty/);
});

test('DSAR intake rejects malformed, regressing, and unbounded facts', () => {
  assert.throws(() => normalizeDsarIntake({ ...validIntake, requestType: 'complaint' as never }), /Unsupported DSAR request type/);
  assert.throws(() => normalizeDsarIntake({ ...validIntake, submissionDate: '03/12/2026' }), /valid ISO date/);
  assert.throws(() => normalizeDsarIntake({ ...validIntake, dueDate: '2026-12-02' }), /cannot be before/);
  assert.throws(() => normalizeDsarIntake({ ...validIntake, requestId: 'x' }), /between 2 and 200/);
});

test('open DSAR SLA uses an inclusive UTC due-date boundary', () => {
  assert.equal(isDsarWithinSla('2026-12-03T00:00:00.000Z', null, new Date('2026-12-03T23:59:59.999Z')), true);
  assert.equal(isDsarWithinSla('2026-12-03T00:00:00.000Z', null, new Date('2026-12-04T00:00:00.000Z')), false);
});

test('completed DSAR SLA uses the completion timestamp', () => {
  assert.equal(isDsarWithinSla('2026-12-03', '2026-12-03T19:00:00.000Z', new Date('2027-01-01')), true);
  assert.equal(isDsarWithinSla('2026-12-03', '2026-12-04T00:00:00.000Z', new Date('2026-12-01')), false);
});

test('DSAR operational counts exclude terminal records and derive overdue state from the due date', () => {
  const now = new Date('2026-12-04T00:00:00.000Z');
  assert.equal(isDsarOperationallyOpen({ status: 'submitted' }), true);
  assert.equal(isDsarOperationallyOpen({ status: 'completed' }), false);
  assert.equal(isDsarOperationallyOverdue({ status: 'submitted', dueDate: '2026-12-03' }, now), true);
  assert.equal(isDsarOperationallyOverdue({ status: 'in_progress', dueDate: '2026-12-04' }, now), false);
  assert.equal(isDsarOperationallyOverdue({ status: 'overdue', dueDate: '2026-12-10' }, now), true);
  assert.equal(isDsarOperationallyOverdue({ status: 'rejected', dueDate: '2026-12-01' }, now), false);
});

test('Privacy summaries expose DSAR operations without substituting DPIA counts', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const page = readFileSync('../frontend/src/pages/PrivacyDataGovernance.tsx', 'utf8');
  assert.match(repository, /openDsars: dsars\.filter\(isDsarOperationallyOpen\)\.length/);
  assert.match(repository, /overdueDsars: dsars\.filter\(\(item\) => isDsarOperationallyOverdue\(item\)\)\.length/);
  assert.match(repository, /dsarPerformance: `\$\{summary\.openDsars\} open, \$\{summary\.overdueDsars\} overdue`/);
  assert.match(page, /state\.summary\.openDsars.*state\.summary\.overdueDsars/);
  assert.doesNotMatch(page, /label: 'DSAR Queue'.*openDpias/);
});

test('DSAR intake owns lifecycle, completion and SLA outcomes', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const modal = readFileSync('../frontend/src/components/PrivacyRegisterModal.tsx', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createDsarRecord'), repository.indexOf('export async function createPrivacyBreachRecord'));

  assert.match(create, /normalizeDsarIntake\(input\)/);
  assert.match(create, /reviewed\.slaCompliant/);
  assert.doesNotMatch(create, /input\.slaCompliant|input\.completionDate/);
  assert.match(routes, /Object\.hasOwn\(req\.body, 'slaCompliant'\)/);
  assert.match(routes, /error instanceof PrivacyDsarValidationError/);
  assert.doesNotMatch(modal, /slaCompliant:/);
});

test('DSAR lifecycle permits only reviewed forward transitions', () => {
  assert.deepEqual(assertDsarLifecycleTransition('submitted', 'start', []), []);
  assert.deepEqual(assertDsarLifecycleTransition('in_progress', 'complete', ['EV-001', 'https://evidence.example/review']), ['EV-001', 'https://evidence.example/review']);
  assert.throws(() => assertDsarLifecycleTransition('submitted', 'complete', ['EV-001']), /Only in-progress/);
  assert.throws(() => assertDsarLifecycleTransition('completed', 'start', []), /Only submitted/);
});

test('DSAR completion requires bounded unique evidence references', () => {
  assert.throws(() => assertDsarLifecycleTransition('in_progress', 'complete', []), /between 1 and 20/);
  assert.throws(() => assertDsarLifecycleTransition('in_progress', 'complete', ['EV-001', 'EV-001']), /unique/);
  assert.throws(() => assertDsarLifecycleTransition('in_progress', 'complete', ['x'.repeat(501)]), /2 and 500/);
});

test('DSAR rejection requires an eligible request and substantive rationale', () => {
  assert.equal(normalizeDsarRejection('submitted', '  Identity could not be verified.  '), 'Identity could not be verified.');
  assert.equal(normalizeDsarRejection('in_progress', 'Legal exemption applies to the reviewed request.'), 'Legal exemption applies to the reviewed request.');
  assert.throws(() => normalizeDsarRejection('completed', 'A valid reviewed rationale.'), /Only submitted or in-progress/);
  assert.throws(() => normalizeDsarRejection('rejected', 'A valid reviewed rationale.'), /Only submitted or in-progress/);
  assert.throws(() => normalizeDsarRejection('submitted', 'Too short'), /between 10 and 1000/);
  assert.throws(() => normalizeDsarRejection('submitted', 'x'.repeat(1001)), /between 10 and 1000/);
});

test('DSAR transition is row locked and owns completion outcomes', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const transition = repository.slice(repository.indexOf('export async function transitionDsarRecord'), repository.indexOf('export async function createPrivacyBreachRecord'));
  assert.match(transition, /BEGIN/);
  assert.match(transition, /workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(transition, /assertDsarLifecycleTransition/);
  assert.match(transition, /normalizeDsarRejection/);
  assert.match(transition, /privacy_dsar_lifecycle_events/);
  assert.match(transition, /actor_id, rationale, evidence/);
  assert.match(transition, /action === 'reject' \? 'rejected'/);
  assert.match(transition, /completionDate = action === 'complete' \? new Date\(\)\.toISOString\(\) : null/);
  assert.match(transition, /isDsarWithinSla\(String\(current\.due_date\), completionDate\)/);
  assert.match(transition, /COMMIT/);
  assert.match(transition, /ROLLBACK/);
});

test('DSAR history is workspace scoped, bounded, and exposes no foreign request', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const history = repository.slice(repository.indexOf('export async function listDsarLifecycleEvents'), repository.indexOf('export async function createPrivacyBreachRecord'));
  assert.match(history, /SELECT 1 FROM privacy_dsars WHERE workspace_id=\$1 AND id=\$2/);
  assert.match(history, /WHERE workspace_id=\$1 AND dsar_id=\$2/);
  assert.match(history, /ORDER BY created_at DESC, id DESC/);
  assert.match(history, /LIMIT 100/);
  assert.match(history, /DSAR is unavailable in this workspace/);
});
