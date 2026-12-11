import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeRetentionDecision, normalizeRetentionIntake, PrivacyRetentionValidationError } from '../services/privacyRetentionRules.js';

const validInput = {
  assetName: '  Customer archive  ',
  retentionPeriod: '  Seven years  ',
  legalHold: false,
  deletionSchedule: '  Review and dispose after the statutory period.  ',
  archiveStatus: 'planned' as const,
  disposalStatus: 'planned' as const,
  reviewDate: '2027-12-03',
  violationStatus: 'healthy' as const,
};

test('retention intake normalizes schedule facts and owns initial outcomes', () => {
  const normalized = normalizeRetentionIntake(validInput);
  assert.equal(normalized.assetName, 'Customer archive');
  assert.equal(normalized.retentionPeriod, 'Seven years');
  assert.equal(normalized.deletionSchedule, 'Review and dispose after the statutory period.');
  assert.equal(normalized.reviewDate, '2027-12-03T00:00:00.000Z');
  assert.equal(normalized.archiveStatus, 'planned');
  assert.equal(normalized.disposalStatus, 'planned');
  assert.equal(normalized.violationStatus, 'healthy');
});

test('retention intake rejects caller-owned lifecycle and violation outcomes', () => {
  assert.throws(() => normalizeRetentionIntake({ ...validInput, archiveStatus: 'complete' }), PrivacyRetentionValidationError);
  assert.throws(() => normalizeRetentionIntake({ ...validInput, disposalStatus: 'in_progress' }), /planned archive and disposal/);
  assert.throws(() => normalizeRetentionIntake({ ...validInput, violationStatus: 'critical' }), /without an assessed violation/);
});

test('retention intake rejects malformed and unbounded schedule facts', () => {
  assert.throws(() => normalizeRetentionIntake({ ...validInput, legalHold: undefined }), /explicit boolean/);
  assert.throws(() => normalizeRetentionIntake({ ...validInput, reviewDate: '03/12/2027' }), /valid ISO retention review date/);
  assert.throws(() => normalizeRetentionIntake({ ...validInput, reviewDate: '2027-02-30' }), /valid ISO retention review date/);
  assert.throws(() => normalizeRetentionIntake({ ...validInput, assetName: 'x' }), /between 2 and 200/);
  assert.throws(() => normalizeRetentionIntake({ ...validInput, deletionSchedule: 'x'.repeat(2001) }), /between 2 and 2000/);
});

test('retention persistence revalidates intake before database work', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createRetentionRecord'), repository.indexOf('export async function createTransferRecord'));
  assert.match(create, /normalizeRetentionIntake\(input\)/);
  assert.doesNotMatch(create, /input\.archiveStatus|input\.disposalStatus|input\.violationStatus/);
  assert.match(routes, /error instanceof PrivacyRetentionValidationError/);
});

test('retention decisions enforce holds, archive, disposal and violation state', () => {
  const base = { legalHold: false, archiveStatus: 'planned' as const, disposalStatus: 'planned' as const, violationStatus: 'healthy' as const };
  assert.equal(normalizeRetentionDecision(base, 'place_hold', { rationale: 'Legal request requires preservation.', evidence: ['legal-1'] }).legalHold, true);
  assert.equal(normalizeRetentionDecision(base, 'record_archive', { rationale: 'Archive completion was reviewed.', evidence: ['archive-1'] }).archiveStatus, 'complete');
  assert.equal(normalizeRetentionDecision(base, 'record_violation', { rationale: 'Retention exception requires review.', evidence: ['exception-1'], violationStatus: 'critical' }).violationStatus, 'critical');
  assert.throws(() => normalizeRetentionDecision({ ...base, legalHold: true, archiveStatus: 'complete' }, 'record_disposal', { rationale: 'Disposal was reviewed and confirmed.', evidence: ['dispose-1'] }), /legal hold/);
  assert.throws(() => normalizeRetentionDecision(base, 'record_disposal', { rationale: 'Disposal was reviewed and confirmed.', evidence: ['dispose-1'] }), /Archive must be recorded/);
  assert.equal(normalizeRetentionDecision({ ...base, archiveStatus: 'complete' }, 'record_disposal', { rationale: 'Disposal was reviewed and confirmed.', evidence: ['dispose-1'] }).disposalStatus, 'complete');
});

test('retention decisions require substantive rationale and evidence', () => {
  const base = { legalHold: false, archiveStatus: 'planned' as const, disposalStatus: 'planned' as const, violationStatus: 'healthy' as const };
  assert.throws(() => normalizeRetentionDecision(base, 'place_hold', { rationale: 'short', evidence: ['legal-1'] }), /between 10 and 2000/);
  assert.throws(() => normalizeRetentionDecision(base, 'place_hold', { rationale: 'Legal request requires preservation.', evidence: [] }), /between 1 and 20/);
});

test('retention decision persistence is workspace locked and permission gated', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  assert.match(repository, /privacy_retention WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(repository, /privacy_retention_decision_events/);
  assert.match(routes, /retention\/:id\/decision', requirePermission\('Policies', 'edit'\)/);
  assert.match(routes, /retention\/:id\/history', requirePermission\('Policies', 'view'\)/);
  assert.match(routes, /LAFLO did not execute external archival or deletion/);
});
