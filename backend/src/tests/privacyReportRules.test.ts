import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildPrivacyReportSummary, normalizePrivacyReportSnapshot, PrivacyReportValidationError } from '../services/privacyReportRules.js';
import type { PrivacySummary } from '../types/privacy.js';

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

const summary = (overrides: Partial<PrivacySummary> = {}): PrivacySummary => ({
  complianceScore: null,
  openPrivacyRisks: 2,
  piiAssets: 0,
  sensitiveDataAssets: 0,
  dsarRequests: 3,
  openDsars: 1,
  overdueDsars: 0,
  openDpias: 1,
  dataBreaches: 0,
  thirdPartyProcessors: 0,
  consentCoverage: null,
  retentionCompliance: null,
  privacyAuditStatus: null,
  ...overrides,
});

test('privacy report summary distinguishes unassessed metrics from measured zero', () => {
  const unassessed = buildPrivacyReportSummary('executive_summary', { summary: summary(), compliancePrograms: [] });
  assert.match(unassessed[0], /Privacy compliance is not assessed/);
  assert.match(unassessed[2], /retention compliance is not assessed/);
  assert.doesNotMatch(unassessed.join(' '), /null%/);

  const measuredZero = buildPrivacyReportSummary('executive_summary', {
    summary: summary({ complianceScore: 0, retentionCompliance: 0 }),
    compliancePrograms: [{}],
  });
  assert.match(measuredZero[0], /^0% privacy compliance/);
  assert.match(measuredZero[2], /0% retention compliance/);
});

test('privacy report route preserves server-owned validation handling', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  assert.doesNotMatch(repository, /export async function createPrivacyReportRecord/);
  assert.match(routes, /error instanceof PrivacyReportValidationError/);
  assert.match(routes, /buildPrivacyReportSummary\(reportType, state\)/);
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
