import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeThirdPartyPrivacyAssessment, normalizeThirdPartyPrivacyIntake, PrivacyThirdPartyValidationError } from '../services/privacyThirdPartyRules.js';

const validInput = {
  vendorName: '  Example processor  ',
  role: 'processor' as const,
  privacyAssessmentStatus: 'planned' as const,
  dataTransferRisk: 'medium' as const,
  dpaStatus: 'watch' as const,
  complianceRating: 0,
  privacyIncidentCount: 0,
  contractClauses: [],
};

test('third-party privacy intake normalizes identity without inferring assurance', () => {
  const normalized = normalizeThirdPartyPrivacyIntake(validInput);
  assert.equal(normalized.vendorName, 'Example processor');
  assert.equal(normalized.role, 'processor');
  assert.equal(normalized.privacyAssessmentStatus, 'planned');
  assert.equal(normalized.dpaStatus, 'watch');
  assert.equal(normalized.complianceRating, 0);
  assert.equal(normalized.privacyIncidentCount, 0);
  assert.deepEqual(normalized.contractClauses, []);
});

test('third-party privacy intake rejects unsupported identity, role and risk', () => {
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, vendorName: 'x' }), PrivacyThirdPartyValidationError);
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, role: 'supplier' as never }), /Unsupported third-party privacy role/);
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, dataTransferRisk: 'approved' as never }), /Unsupported data transfer risk rating/);
});

test('third-party privacy intake rejects caller-inferred assurance', () => {
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, privacyAssessmentStatus: 'complete' }), /begin unassessed/);
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, dpaStatus: 'healthy' }), /begin unassessed/);
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, complianceRating: 90 }), /begin unassessed/);
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, privacyIncidentCount: 1 }), /begin unassessed/);
  assert.throws(() => normalizeThirdPartyPrivacyIntake({ ...validInput, contractClauses: ['DPA'] }), /begin unassessed/);
});

test('third-party privacy persistence revalidates intake before database work', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createThirdPartyPrivacyRecord'), repository.indexOf('export async function createPrivacyControlRecord'));
  assert.match(create, /normalizeThirdPartyPrivacyIntake\(input\)/);
  assert.doesNotMatch(create, /input\.privacyAssessmentStatus|input\.dpaStatus|input\.complianceRating|input\.privacyIncidentCount|input\.contractClauses/);
  assert.match(routes, /error instanceof PrivacyThirdPartyValidationError/);
});

test('processor assessments follow reviewed forward lifecycle', () => {
  const started = normalizeThirdPartyPrivacyAssessment('planned', 'start', { rationale: 'Assessment scope has been reviewed.' });
  assert.equal(started.nextStatus, 'in_progress');
  const completed = normalizeThirdPartyPrivacyAssessment('in_progress', 'complete', {
    rationale: 'Assessment evidence and contract were reviewed.',
    dpaStatus: 'healthy',
    complianceRating: 88,
    contractClauses: ['DPA-12'],
    evidence: ['EV-001'],
  });
  assert.equal(completed.nextStatus, 'complete');
  assert.equal(completed.complianceRating, 88);
  assert.throws(() => normalizeThirdPartyPrivacyAssessment('planned', 'complete', { rationale: 'Invalid direct completion.' }), /cannot complete from planned/);
});

test('completed processor assessments require evidence and reviewed DPA clauses', () => {
  assert.throws(() => normalizeThirdPartyPrivacyAssessment('in_progress', 'complete', { rationale: 'Reviewed without evidence.', dpaStatus: 'watch', evidence: [] }), /between 1 and 20/);
  assert.throws(() => normalizeThirdPartyPrivacyAssessment('in_progress', 'complete', { rationale: 'Healthy DPA was reviewed.', dpaStatus: 'healthy', evidence: ['EV-001'], contractClauses: [] }), /requires at least one reviewed contract clause/);
  assert.throws(() => normalizeThirdPartyPrivacyAssessment('planned', 'start', { rationale: 'Healthy DPA posture was proposed.', dpaStatus: 'healthy', contractClauses: [] }), /requires at least one reviewed contract clause/);
  assert.throws(() => normalizeThirdPartyPrivacyAssessment('in_progress', 'complete', { rationale: 'Invalid rating reviewed.', dpaStatus: 'watch', complianceRating: 101, evidence: ['EV-001'] }), /between 0 and 100/);
});

test('processor assessment persistence is workspace locked and auditable', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const transition = repository.slice(repository.indexOf('export async function transitionThirdPartyPrivacyAssessment'), repository.indexOf('export async function createPrivacyControlRecord'));
  assert.match(transition, /workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(transition, /normalizeThirdPartyPrivacyAssessment/);
  assert.match(transition, /privacy_third_party_assessment_events/);
  assert.match(transition, /BEGIN/);
  assert.match(transition, /COMMIT/);
  assert.match(transition, /ROLLBACK/);
  assert.match(transition, /LIMIT 100/);
  assert.doesNotMatch(transition, /privacy_incident_count=/);
});
