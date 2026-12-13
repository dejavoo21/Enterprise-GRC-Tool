import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizeDataDiscoveryDecision, normalizeDataDiscoveryIntake, PrivacyDiscoveryValidationError } from '../services/privacyDiscoveryRules.js';
import type { DataDiscoveryRecord } from '../types/privacy.js';

const validInput = {
  repositoryName: '  Customer records platform  ',
  repositoryType: 'application' as const,
  piiLocations: [],
  sensitiveDataLocations: [],
  dataFlowMapping: [],
  owner: '  Privacy Office  ',
  status: 'planned' as const,
};

test('discovery intake normalizes reviewed scope without claiming scan results', () => {
  const normalized = normalizeDataDiscoveryIntake(validInput);
  assert.equal(normalized.repositoryName, 'Customer records platform');
  assert.equal(normalized.owner, 'Privacy Office');
  assert.equal(normalized.repositoryType, 'application');
  assert.deepEqual(normalized.piiLocations, []);
  assert.deepEqual(normalized.sensitiveDataLocations, []);
  assert.deepEqual(normalized.dataFlowMapping, []);
  assert.equal(normalized.status, 'planned');
});

test('discovery intake rejects caller-inferred scan results and lifecycle outcomes', () => {
  assert.throws(() => normalizeDataDiscoveryIntake({ ...validInput, piiLocations: ['Customers table'] }), PrivacyDiscoveryValidationError);
  assert.throws(() => normalizeDataDiscoveryIntake({ ...validInput, sensitiveDataLocations: ['Object storage'] }), /without inferred locations/);
  assert.throws(() => normalizeDataDiscoveryIntake({ ...validInput, dataFlowMapping: ['Application to warehouse'] }), /without inferred locations/);
  assert.throws(() => normalizeDataDiscoveryIntake({ ...validInput, status: 'complete' }), /must begin planned/);
});

test('discovery intake rejects unsupported and unbounded scope values', () => {
  assert.throws(() => normalizeDataDiscoveryIntake({ ...validInput, repositoryType: 'endpoint' as never }), /Unsupported discovery repository type/);
  assert.throws(() => normalizeDataDiscoveryIntake({ ...validInput, repositoryName: 'x' }), /between 2 and 200/);
  assert.throws(() => normalizeDataDiscoveryIntake({ ...validInput, owner: 'x'.repeat(201) }), /between 2 and 200/);
});

test('discovery persistence revalidates intake before database work', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createDataDiscoveryRecord'), repository.indexOf('export async function transitionDataDiscoveryRecord'));
  assert.match(create, /normalizeDataDiscoveryIntake\(input\)/);
  assert.doesNotMatch(create, /input\.repositoryName|input\.piiLocations|input\.status/);
  assert.match(routes, /error instanceof PrivacyDiscoveryValidationError/);
});

const planned: DataDiscoveryRecord = { id: 'discover-1', workspaceId: 'workspace-a', ...validInput, repositoryName: 'Customer records platform', owner: 'Privacy Office', createdAt: '2026-12-11T00:00:00.000Z', updatedAt: '2026-12-11T00:00:00.000Z' };

test('discovery review follows a manual evidence-backed lifecycle', () => {
  const started = normalizeDataDiscoveryDecision(planned, 'start', { rationale: 'Manual review scope and owner confirmed.', evidence: [] });
  assert.throws(() => normalizeDataDiscoveryDecision(planned, 'start', { rationale: 'Manual review scope and owner confirmed.', evidence: ['EVD-1'] }), /cannot record completion evidence/);
  assert.equal(started.status, 'in_progress');
  const completed = normalizeDataDiscoveryDecision({ ...planned, status: 'in_progress' }, 'complete', { rationale: 'Manual repository review completed.', piiLocations: ['Customer table'], sensitiveDataLocations: ['Restricted archive'], dataFlowMapping: ['CRM to warehouse'], evidence: ['EVD-1'] });
  assert.equal(completed.status, 'complete'); assert.deepEqual(completed.piiLocations, ['Customer table']);
});

test('discovery review rejects skips, unbounded findings, and unsupported completion', () => {
  assert.throws(() => normalizeDataDiscoveryDecision(planned, 'complete', { rationale: 'Manual repository review completed.', evidence: ['EVD-1'] }), /Unsupported discovery review transition/);
  assert.throws(() => normalizeDataDiscoveryDecision({ ...planned, status: 'in_progress' }, 'complete', { rationale: 'Manual repository review completed.', piiLocations: [], sensitiveDataLocations: [], dataFlowMapping: [], evidence: [] }), /requires at least one evidence/);
  assert.throws(() => normalizeDataDiscoveryDecision({ ...planned, status: 'in_progress' }, 'complete', { rationale: 'Manual repository review completed.', piiLocations: ['x'], sensitiveDataLocations: [], dataFlowMapping: [], evidence: ['EVD-1'] }), /bounded reviewed entries/);
  assert.throws(() => normalizeDataDiscoveryDecision({ ...planned, status: 'in_progress' }, 'complete', { rationale: 'Manual repository review completed.', piiLocations: [], sensitiveDataLocations: [], dataFlowMapping: [], evidence: Array.from({ length: 21 }, (_, index) => `EVD-${index}`) }), /no more than 20/);
});

test('discovery transitions are permission protected, workspace locked, and auditable', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8'); const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  assert.match(routes, /discovery\/:id\/transition', requirePermission\('Reports', 'edit'\)/); assert.match(routes, /discovery\/:id\/history', requirePermission\('Reports', 'view'\)/);
  assert.match(repository, /data_discovery_records WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/); assert.match(repository, /INSERT INTO privacy_discovery_lifecycle_events/);
});
