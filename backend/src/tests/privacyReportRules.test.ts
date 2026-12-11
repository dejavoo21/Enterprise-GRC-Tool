import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizePrivacyReportSnapshot, PrivacyReportValidationError } from '../services/privacyReportRules.js';

const validInput = {
  reportType: 'executive_summary' as const,
  title: '  Executive Privacy Summary  ',
  status: 'generated' as const,
  generatedBy: '  privacy.owner@example.com  ',
  summary: ['  Current workspace privacy posture.  ', 'No approval or distribution is implied.'],
};

test('privacy report snapshot normalizes reviewed current-workspace output', () => {
  const normalized = normalizePrivacyReportSnapshot(validInput, new Date('2026-12-03T12:00:00.000Z'));
  assert.equal(normalized.reportType, 'executive_summary');
  assert.equal(normalized.title, 'Executive Privacy Summary');
  assert.equal(normalized.generatedBy, 'privacy.owner@example.com');
  assert.deepEqual(normalized.summary, ['Current workspace privacy posture.', 'No approval or distribution is implied.']);
  assert.equal(normalized.status, 'generated');
  assert.equal(normalized.generatedAt, '2026-12-03T12:00:00.000Z');
});

test('privacy report snapshot rejects caller-owned approval and generation time', () => {
  assert.throws(() => normalizePrivacyReportSnapshot({ ...validInput, status: 'approved' }), PrivacyReportValidationError);
  assert.throws(() => normalizePrivacyReportSnapshot({ ...validInput, status: 'distributed' }), /server owned/);
  assert.throws(() => normalizePrivacyReportSnapshot({ ...validInput, generatedAt: '2026-01-01T00:00:00.000Z' }), /server owned/);
});

test('privacy report snapshot rejects unsupported and unbounded content', () => {
  assert.throws(() => normalizePrivacyReportSnapshot({ ...validInput, reportType: 'custom' as never }), /Unsupported privacy report type/);
  assert.throws(() => normalizePrivacyReportSnapshot({ ...validInput, summary: [] }), /between 1 and 20/);
  assert.throws(() => normalizePrivacyReportSnapshot({ ...validInput, summary: ['x'.repeat(1001)] }), /between 1 and 1000/);
  assert.throws(() => normalizePrivacyReportSnapshot({ ...validInput, title: 'x' }), /between 2 and 200/);
});

test('privacy report route preserves server-owned validation handling', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  assert.doesNotMatch(repository, /export async function createPrivacyReportRecord/);
  assert.match(routes, /error instanceof PrivacyReportValidationError/);
});

test('governed privacy report generation atomically links the canonical Reporting Center record', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const service = readFileSync('src/services/reportingCenterService.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createGovernedPrivacyReportRecord'), repository.indexOf('function buildSummary'));
  assert.match(create, /normalizePrivacyReportSnapshot\(input\.report\)/);
  assert.match(create, /client\.query\('BEGIN'\)/);
  assert.match(create, /INSERT INTO generated_reports/);
  assert.match(create, /INSERT INTO privacy_reports/);
  assert.match(create, /reporting_center_report_id/);
  assert.match(create, /client\.query\('COMMIT'\)/);
  assert.match(create, /client\.query\('ROLLBACK'\)/);
  assert.match(service, /templateKey === 'privacy_pack'/);
  assert.match(routes, /generatePrivacyGovernedReport/);
  assert.match(routes, /targetType: 'executive_report'/);
});

test('privacy report UI distinguishes governed records from legacy snapshots', () => {
  const page = readFileSync('../frontend/src/pages/PrivacyDataGovernance.tsx', 'utf8');
  assert.match(page, /Governed workflow available in Reporting Center/);
  assert.match(page, /Legacy snapshot; governed approval and distribution are unavailable/);
  assert.match(page, /\/reports\?recordType=executive_report&record=/);
});
