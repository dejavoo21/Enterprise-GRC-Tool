import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeDataGovernanceDecision, normalizeDataGovernanceIntake, PrivacyGovernanceValidationError } from '../services/privacyGovernanceRules.js';

const validInput = {
  dataDomain: '  Customer information  ',
  dataOwner: '  Privacy Office  ',
  dataSteward: '  Data Governance Team  ',
  dataCustodian: '  Platform Operations  ',
  dataQualityScore: 0,
  lifecycleStage: '  Active use  ',
  glossaryTerm: '  Customer master record  ',
  status: 'planned' as const,
};

test('data-governance intake normalizes ownership without inferring quality', () => {
  const normalized = normalizeDataGovernanceIntake(validInput);
  assert.equal(normalized.dataDomain, 'Customer information');
  assert.equal(normalized.dataOwner, 'Privacy Office');
  assert.equal(normalized.dataSteward, 'Data Governance Team');
  assert.equal(normalized.dataCustodian, 'Platform Operations');
  assert.equal(normalized.lifecycleStage, 'Active use');
  assert.equal(normalized.glossaryTerm, 'Customer master record');
  assert.equal(normalized.dataQualityScore, 0);
  assert.equal(normalized.status, 'planned');
});

test('data-governance intake rejects caller-inferred quality and lifecycle outcomes', () => {
  assert.throws(() => normalizeDataGovernanceIntake({ ...validInput, dataQualityScore: 80 }), PrivacyGovernanceValidationError);
  assert.throws(() => normalizeDataGovernanceIntake({ ...validInput, status: 'complete' }), /begin planned with an unscored/);
});

test('data-governance intake rejects missing and unbounded context', () => {
  assert.throws(() => normalizeDataGovernanceIntake({ ...validInput, dataDomain: 'x' }), /between 2 and 200/);
  assert.throws(() => normalizeDataGovernanceIntake({ ...validInput, dataOwner: '' }), /between 2 and 200/);
  assert.throws(() => normalizeDataGovernanceIntake({ ...validInput, lifecycleStage: 'x'.repeat(101) }), /between 2 and 100/);
  assert.throws(() => normalizeDataGovernanceIntake({ ...validInput, glossaryTerm: 'x'.repeat(501) }), /between 2 and 500/);
});

test('data-governance persistence revalidates intake before database work', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createDataGovernanceRecord'), repository.indexOf('export async function createDataLineageRecord'));
  assert.match(create, /normalizeDataGovernanceIntake\(input\)/);
  assert.doesNotMatch(create, /input\.dataQualityScore|input\.status/);
  assert.match(routes, /error instanceof PrivacyGovernanceValidationError/);
});

const current = { id: 'dgov-1', workspaceId: 'ws-a', ...validInput, dataDomain: 'Customer information', dataOwner: 'Privacy Office', dataSteward: 'Data Governance Team', dataCustodian: 'Platform Operations', lifecycleStage: 'Active use', glossaryTerm: 'Customer master record', createdAt: '2026-12-11T00:00:00.000Z', updatedAt: '2026-12-11T00:00:00.000Z' };

test('governance review starts without changing reviewed assignments', () => {
  const result = normalizeDataGovernanceDecision(current, 'start', { rationale: 'Ownership review has been assigned.', evidence: [] });
  assert.equal(result.status, 'in_progress');
  assert.equal(result.dataOwner, current.dataOwner);
  assert.deepEqual(result.evidence, []);
});

test('governance review completion normalizes assignments and requires evidence', () => {
  const result = normalizeDataGovernanceDecision({ ...current, status: 'in_progress' }, 'complete', {
    dataOwner: '  Privacy Director ', dataSteward: ' Data Steward ', dataCustodian: ' Platform Team ', lifecycleStage: ' Reviewed ', glossaryTerm: ' Customer domain ',
    rationale: 'Assignments were confirmed against the governance register.', evidence: [' GOV-1 '],
  });
  assert.equal(result.status, 'complete');
  assert.equal(result.dataOwner, 'Privacy Director');
  assert.deepEqual(result.evidence, ['GOV-1']);
  assert.throws(() => normalizeDataGovernanceDecision({ ...current, status: 'in_progress' }, 'complete', { ...result, rationale: 'Valid review rationale', evidence: [] }), PrivacyGovernanceValidationError);
});

test('governance review rejects invalid or repeated transitions', () => {
  assert.throws(() => normalizeDataGovernanceDecision(current, 'complete', { rationale: 'Valid review rationale', evidence: ['GOV-1'] }), /in-progress/);
  assert.throws(() => normalizeDataGovernanceDecision({ ...current, status: 'complete' }, 'start', { rationale: 'Valid review rationale', evidence: [] }), /planned/);
  assert.throws(() => normalizeDataGovernanceDecision(current, 'start', { rationale: 'short', evidence: [] }), /between 10 and 2000/);
});

test('governance transitions are permission protected, workspace locked, and auditable', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const transition = repository.slice(repository.indexOf('export async function transitionDataGovernanceRecord'), repository.indexOf('export async function createDataLineageRecord'));
  assert.match(transition, /WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(transition, /normalizeDataGovernanceDecision\(current, action, input\)/);
  assert.match(transition, /INSERT INTO privacy_governance_lifecycle_events/);
  assert.match(transition, /COMMIT/);
  assert.match(routes, /governance\/:id\/transition', requirePermission\('Policies', 'edit'\)/);
  assert.match(routes, /governance\/:id\/history', requirePermission\('Policies', 'view'\)/);
  assert.match(routes, /Human-reviewed ownership and stewardship decision recorded/);
});
