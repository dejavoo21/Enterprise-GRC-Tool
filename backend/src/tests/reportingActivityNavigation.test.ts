import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(__dirname, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

test('persisted reporting activity resolves to canonical exact-record routes', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  assert.match(resolver, /targetType === 'executive_report'[\s\S]*recordType=executive_report&record=/);
  assert.match(resolver, /targetType === 'report_schedule'[\s\S]*recordType=report_schedule&record=/);
  assert.match(resolver, /targetType === 'risk_report' && id[\s\S]*tab=reports&report=/);
});

test('saved risk report activity records the canonical archive identifier', () => {
  const routes = read('backend/src/routes/riskIntelligence.ts');
  assert.match(routes, /const reportId = await archiveReport[\s\S]*targetType: 'risk_report', targetId: reportId/);
  assert.match(routes, /router\.get\('\/reports\/:reportType'[\s\S]*targetType: 'risk_report',[\s\S]*targetName: report\.title/);
});

test('reporting center exact targets use guarded active-workspace state', () => {
  const page = read('frontend/src/pages/Reports.tsx');
  assert.match(page, /state\?\.generatedReports\.find\(\(report\) => report\.id === requestedId\)/);
  assert.match(page, /state\?\.schedules\.find\(\(schedule\) => schedule\.id === requestedId\)/);
  assert.match(page, /stateWorkspaceId !== activeWorkspaceId/);
  assert.match(page, /No record from another workspace was opened/);
  assert.match(page, /data-reporting-target/);
  assert.match(page, /scrollIntoView\(\{ block: 'center' \}\)/);
  assert.match(page, /target\?\.focus\(\{ preventScroll: true \}\)/);
});

test('risk report archives open through the existing workspace-scoped review', () => {
  const workspace = read('frontend/src/pages/RiskReportsWorkspace.tsx');
  const history = read('frontend/src/pages/RiskReportHistory.tsx');
  assert.match(workspace, /searchParams\.get\('report'\)/);
  assert.match(workspace, /requestedId=\{requestedReportId\}/);
  assert.match(history, /risk-intelligence\/reports\/history\/\$\{encodeURIComponent\(reportId\)\}/);
  assert.match(history, /requested risk report is unavailable in this workspace or outside your permitted scope/);
  assert.match(history, /onConsumeRequested\?\.\(\)/);
});
