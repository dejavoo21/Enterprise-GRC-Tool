import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizePrivacyAuditDecision, normalizePrivacyAuditIntake, PrivacyAuditValidationError } from '../services/privacyAuditRules.js';

const validInput = {
  auditName: '  Annual privacy programme review  ',
  auditType: 'privacy' as const,
  status: 'planned' as const,
  findingsCount: 0,
  recommendationsCount: 0,
  owner: '  Internal Audit  ',
  dueDate: '2027-03-31',
};

test('privacy audit intake normalizes a reviewed plan without assurance results', () => {
  const normalized = normalizePrivacyAuditIntake(validInput);
  assert.equal(normalized.auditName, 'Annual privacy programme review');
  assert.equal(normalized.owner, 'Internal Audit');
  assert.equal(normalized.auditType, 'privacy');
  assert.equal(normalized.dueDate, '2027-03-31T00:00:00.000Z');
  assert.equal(normalized.status, 'planned');
  assert.equal(normalized.findingsCount, 0);
  assert.equal(normalized.recommendationsCount, 0);
});

test('privacy audit intake rejects caller-owned execution and result claims', () => {
  assert.throws(() => normalizePrivacyAuditIntake({ ...validInput, status: 'in_progress' }), PrivacyAuditValidationError);
  assert.throws(() => normalizePrivacyAuditIntake({ ...validInput, findingsCount: 1 }), /without findings or recommendations/);
  assert.throws(() => normalizePrivacyAuditIntake({ ...validInput, recommendationsCount: 1 }), /without findings or recommendations/);
});

test('privacy audit intake rejects unsupported, malformed, and unbounded facts', () => {
  assert.throws(() => normalizePrivacyAuditIntake({ ...validInput, auditType: 'security' as never }), /Unsupported privacy audit type/);
  assert.throws(() => normalizePrivacyAuditIntake({ ...validInput, auditName: 'x' }), /between 2 and 200/);
  assert.throws(() => normalizePrivacyAuditIntake({ ...validInput, owner: 'x'.repeat(201) }), /between 2 and 200/);
  assert.throws(() => normalizePrivacyAuditIntake({ ...validInput, dueDate: '31/03/2027' }), /valid ISO audit due date/);
  assert.throws(() => normalizePrivacyAuditIntake({ ...validInput, dueDate: '2027-02-30' }), /valid ISO audit due date/);
});

test('privacy audit persistence revalidates intake before database work', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createPrivacyAuditRecord'), repository.indexOf('export async function createPrivacyReportRecord'));
  assert.match(create, /normalizePrivacyAuditIntake\(input\)/);
  assert.doesNotMatch(create, /input\.auditName|input\.findingsCount|new Date/);
  assert.match(routes, /error instanceof PrivacyAuditValidationError/);
});

test('privacy audit lifecycle is forward only and completion is evidence backed', () => {
  const planned = { ...validInput, id: 'audit-1', workspaceId: 'workspace-a', createdAt: '', updatedAt: '' };
  const started = normalizePrivacyAuditDecision(planned, 'start', { findingsCount: 1, recommendationsCount: 2, rationale: 'Audit fieldwork has formally started.', evidence: [] });
  assert.equal(started.nextStatus, 'in_progress');
  const current = { ...planned, status: 'in_progress' as const, findingsCount: 1, recommendationsCount: 2 };
  assert.equal(normalizePrivacyAuditDecision(current, 'complete', { findingsCount: 3, recommendationsCount: 4, rationale: 'Reviewed audit work is complete.', evidence: ['report-1'] }).nextStatus, 'complete');
  assert.throws(() => normalizePrivacyAuditDecision(planned, 'complete', { findingsCount: 0, recommendationsCount: 0, rationale: 'Reviewed audit work is complete.', evidence: ['report-1'] }), /cannot complete from planned/);
  assert.throws(() => normalizePrivacyAuditDecision(current, 'complete', { findingsCount: 0, recommendationsCount: 0, rationale: 'Reviewed audit work is complete.', evidence: [] }), /between 1 and 20/);
});

test('privacy audit transition persistence is workspace locked and permission gated', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  assert.match(repository, /privacy_audits WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(repository, /privacy_audit_lifecycle_events/);
  assert.match(routes, /audits\/:id\/transition', requirePermission\('Audits', 'edit'\)/);
  assert.match(routes, /audits\/:id\/history', requirePermission\('Audits', 'view'\)/);
  assert.match(routes, /does not imply independent assurance/);
});
