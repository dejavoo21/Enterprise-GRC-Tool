import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('activity surfaces preserve exact Risk Action targets', () => {
  const layout = read('../frontend/src/layouts/MainLayout.tsx');
  const ledger = read('../frontend/src/pages/ActivityLedger.tsx');
  assert.match(layout, /entry\.targetType === 'risk_action'\) return 'issues'/);
  assert.match(layout, /entry\.targetType === 'risk_action'[\s\S]*record=/);
  assert.match(ledger, /entry\.targetType === 'risk_action' \? `\/issues/);
  assert.match(ledger, /entry\.targetType === 'risk_action' \? 'Open Risk Action'/);
});

test('Risk Operations resolves exact actions from guarded workspace state', () => {
  const page = read('../frontend/src/pages/Issues.tsx');
  assert.match(page, /requestedActionId = searchParams\.get\('record'\)/);
  assert.match(page, /setIssuesWorkspaceId\(currentWorkspace\.id\)/);
  assert.match(page, /issuesWorkspaceId === currentWorkspace\.id \? issues\.find\(\(item\) => item\.id === requestedActionId\)/);
  assert.match(page, /setActiveTab\('tracker'\); setSelectedIssueId\(requestedAction\.id\)/);
  assert.match(page, /requested Risk Action is not available in this workspace/);
  assert.match(page, /record:null/);
});

test('overview and overdue drilldowns preserve their selected action', () => {
  const page = read('../frontend/src/pages/Issues.tsx');
  assert.match(page, /onIssue=\{\(issue\) => \{ resetFilters\(\); openOverviewTab\('tracker'\); setSearch/);
  assert.match(page, /onIssue=\{issue => \{resetFilters\(\);openOverviewTab\('tracker'\);setSearch/);
});
