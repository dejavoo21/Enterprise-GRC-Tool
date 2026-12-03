import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildEsgReportSummary, EsgReportValidationError, normalizeEsgReportSnapshot } from '../services/esgReportRules.js';
import type { EsgState } from '../types/esg.js';

test('normalizes a generated report and owns server fields', () => {
  const result = normalizeEsgReportSnapshot({ reportType: 'carbon_report', generatedBy: 'owner@example.com', summary: ['2 carbon records total 40 tonnes CO2e.'] });
  assert.equal(result.title, 'Carbon Accounting Report');
  assert.equal(result.status, 'generated');
  assert.throws(() => normalizeEsgReportSnapshot({ reportType: 'carbon_report', title: 'Caller title', generatedBy: 'owner@example.com', summary: ['Fact'] }), EsgReportValidationError);
});

test('rejects unknown types and malformed summaries', () => {
  assert.throws(() => normalizeEsgReportSnapshot({ reportType: 'invented' as never, generatedBy: 'owner@example.com', summary: ['Fact'] }), /Unsupported/);
  assert.throws(() => normalizeEsgReportSnapshot({ reportType: 'esg_report', generatedBy: 'owner@example.com', summary: [] }), /1 to 20/);
});

test('builds factual summary counts from current workspace state', () => {
  const state = { carbonRecords: [{ tonnesCo2e: 15 }, { tonnesCo2e: 25 }], targets: [{}, {}], summary: { carbonFootprint: 40 } } as EsgState;
  assert.deepEqual(buildEsgReportSummary('carbon_report', state), ['2 carbon records total 40 tonnes CO2e.', '2 sustainability targets are recorded.']);
});

test('route rejects unknown parameters and derives summaries from current state', () => {
  const route = readFileSync('src/routes/esg.ts', 'utf8');
  const start = route.indexOf("router.post('/reports/:reportType'");
  const source = route.slice(start, route.indexOf('\nexport default router', start));
  assert.match(source, /ESG_REPORT_TYPES\.includes/);
  assert.match(source, /await getEsgState/);
  assert.match(source, /buildEsgReportSummary\(reportType, state\)/);
  assert.doesNotMatch(source, /Scope 1-3 emissions consolidated/);
});

test('repository owns identity, title, status and generation time', () => {
  const repository = readFileSync('src/repositories/esgRepo.ts', 'utf8');
  const start = repository.indexOf('export async function createEsgReport');
  const source = repository.slice(start, repository.indexOf('\nfunction buildSummary', start));
  assert.match(source, /normalizeEsgReportSnapshot/);
  assert.match(source, /generateId\('esgrpt'\)/);
  assert.doesNotMatch(source, /input\.(title|status|generatedAt)/);
});

test('ESG snapshots hand governed reporting off to the canonical Reporting Center', () => {
  const page = readFileSync('../frontend/src/pages/EsgManagement.tsx', 'utf8');
  assert.match(page, /Governed approval, scheduling and distribution remain in the canonical Reporting Center/);
  assert.match(page, /onClick=\{\(\) => navigate\('\/reports'\)\}[^>]*>Open Reporting Center/);
  assert.match(page, /Internal ESG snapshot only\. This record does not prove review, approval or distribution/);
  assert.match(page, /report\.status === 'generated' \? 'Generated snapshot' : 'Legacy status unverified'/);
  assert.doesNotMatch(page, /report\.status === 'approved' \? 'success'/);
});
