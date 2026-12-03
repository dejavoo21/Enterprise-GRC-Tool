import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('activity surfaces preserve exact Risk Action targets', () => {
  const layout = read('../frontend/src/layouts/MainLayout.tsx');
  const ledger = read('../frontend/src/pages/ActivityLedger.tsx');
  const resolver = read('../frontend/src/lib/activityTarget.ts');
  const operations = read('../frontend/src/pages/RiskOperationalActivity.tsx');
  const executive = read('../frontend/src/pages/ExecutiveOverview.tsx');
  assert.match(layout, /resolveActivityTarget\(entry\)/);
  assert.match(ledger, /resolveActivityTarget\(selected\)/);
  assert.match(resolver, /entry\.targetType === 'risk_action'[\s\S]*tab=tracker&record=/);
  assert.match(resolver, /'Open Risk Action'/);
  assert.match(operations, /resolveActivityTarget\(entry\)/);
  assert.match(operations, /navigate\(activityTarget\.path\)/);
  assert.match(operations, /Recent operational activity is unavailable\. No empty-state conclusion has been made\./);
  assert.match(operations, /setRevision\(value=>value\+1\)/);
  assert.match(executive, /resolveActivityTarget\(activity\)/);
  assert.match(executive, /navigate\(activityTarget\.path\)/);
  assert.match(resolver, /entry\.targetType === 'risk_action'[\s\S]*target\('issues', 'Open Risk Action', id \? `tab=tracker&record=\$\{id\}`/);
  assert.match(resolver, /entry\.targetType === 'risk_treatment'[\s\S]*Open Treatment Effectiveness/);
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
