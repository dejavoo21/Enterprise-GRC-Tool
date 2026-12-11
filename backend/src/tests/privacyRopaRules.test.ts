import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeRopaDecision, normalizeRopaIntake, PrivacyRopaValidationError } from '../services/privacyRopaRules.js';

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

const current = { id: 'ropa-1', workspaceId: 'ws-a', ...validInput, processingActivity: 'Customer account administration', purpose: 'Provide services', legalBasis: 'Contract', retentionPeriod: 'Seven years', reviewDate: '2027-12-03T00:00:00.000Z', createdAt: '2026-12-11T00:00:00.000Z', updatedAt: '2026-12-11T00:00:00.000Z' };

test('RoPA review follows a forward evidence-backed lifecycle', () => {
  const started = normalizeRopaDecision(current, 'start', { rationale: 'Privacy Office accepted the review assignment.', evidence: [] });
  assert.equal(started.status, 'in_progress');
  assert.deepEqual(started.evidence, []);
  const completed = normalizeRopaDecision({ ...current, status: 'in_progress' }, 'complete', { rationale: 'Processing facts were reviewed against current records.', evidence: [' ROPA-EVIDENCE-1 '] });
  assert.equal(completed.status, 'complete');
  assert.deepEqual(completed.evidence, ['ROPA-EVIDENCE-1']);
});

test('RoPA review rejects invalid transitions and unsupported evidence', () => {
  assert.throws(() => normalizeRopaDecision(current, 'complete', { rationale: 'Valid review rationale.', evidence: ['EV-1'] }), /in-progress/);
  assert.throws(() => normalizeRopaDecision({ ...current, status: 'complete' }, 'start', { rationale: 'Valid review rationale.', evidence: [] }), /planned/);
  assert.throws(() => normalizeRopaDecision(current, 'start', { rationale: 'Valid review rationale.', evidence: ['EV-1'] }), /does not accept completion evidence/);
  assert.throws(() => normalizeRopaDecision({ ...current, status: 'in_progress' }, 'complete', { rationale: 'Valid review rationale.', evidence: [] }), /At least one/);
  assert.throws(() => normalizeRopaDecision(current, 'start', { rationale: 'short', evidence: [] }), /between 10 and 2000/);
});

test('RoPA transitions are permission protected, workspace locked, and auditable', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const transition = repository.slice(repository.indexOf('export async function transitionRopaRecord'), repository.indexOf('export async function createDpiaRecord'));
  assert.match(transition, /WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(transition, /normalizeRopaDecision\(current, action, input\)/);
  assert.match(transition, /INSERT INTO privacy_ropa_lifecycle_events/);
  assert.match(transition, /COMMIT/);
  assert.match(routes, /ropa\/:id\/transition', requirePermission\('Reports', 'edit'\)/);
  assert.match(routes, /ropa\/:id\/history', requirePermission\('Reports', 'view'\)/);
  assert.match(routes, /does not independently verify legal compliance/);
});

test('RoPA review UI exposes eligible actions, guarded history, and truthful evidence guidance', () => {
  const page = readFileSync('../frontend/src/pages/PrivacyDataGovernance.tsx', 'utf8');
  const api = readFileSync('../frontend/src/lib/api.ts', 'utf8');
  assert.match(page, /item\.status === 'planned' \|\| item\.status === 'in_progress'/);
  assert.match(page, /title=\{ropaTransition\?\.action === 'complete' \? 'Complete RoPA review' : 'Start RoPA review'\}/);
  assert.match(page, /does not independently establish legal compliance/);
  assert.match(page, /No review events are recorded\. This may be a legacy record/);
  assert.match(page, /ropaHistoryRequestSequence\.current/);
  assert.match(api, /privacy\/ropa\/\$\{encodeURIComponent\(id\)\}\/transition/);
  assert.match(api, /privacy\/ropa\/\$\{encodeURIComponent\(id\)\}\/history/);
});
