import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizePrivacyAuditIntake, PrivacyAuditValidationError } from '../services/privacyAuditRules.js';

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
