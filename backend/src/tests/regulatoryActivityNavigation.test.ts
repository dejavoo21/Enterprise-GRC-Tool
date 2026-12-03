import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(__dirname, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

test('all emitted regulatory records resolve to canonical exact-record routes', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  const routes = read('backend/src/routes/regulatory.ts');
  for (const type of ['regulation_requirement', 'obligation', 'regulatory_change']) {
    assert.match(routes, new RegExp(`targetType: '${type}'`));
    assert.ok(resolver.includes(`entry.targetType === '${type}'`));
    assert.ok(resolver.includes(`recordType=${type}&record=`));
  }
  assert.match(resolver, /entry\.targetType === 'regulatory_task'[\s\S]*task=/);
});

test('regulatory deep links resolve only from guarded active-workspace state', () => {
  const page = read('frontend/src/pages/RegulatoryChangeManagement.tsx');
  assert.match(page, /requestedType = searchParams\.get\('recordType'\)/);
  assert.match(page, /state\?\.requirements\.find\(\(item\) => item\.id === requestedId\)/);
  assert.match(page, /state\?\.obligations\.find\(\(item\) => item\.id === requestedId\)/);
  assert.match(page, /state\?\.changes\.find\(\(item\) => item\.id === requestedId\)/);
  assert.match(page, /stateWorkspaceId !== currentWorkspace\.id/);
  assert.match(page, /No record from another workspace was opened/);
});

test('requested records remain visible and stale route intent is consumed', () => {
  const page = read('frontend/src/pages/RegulatoryChangeManagement.tsx');
  assert.match(page, /visibleRequirements[\s\S]*requestedRequirement/);
  assert.match(page, /visibleObligations[\s\S]*requestedObligation/);
  assert.match(page, /visibleChanges[\s\S]*requestedChange/);
  for (const type of ['regulation_requirement', 'obligation', 'regulatory_change']) {
    assert.ok(page.includes(`targetProps('${type}'`));
  }
  assert.match(page, /scrollIntoView\(\{ block: 'center' \}\)/);
  assert.match(page, /target\?\.focus\(\{ preventScroll: true \}\)/);
  assert.match(page, /next\.delete\('recordType'\)/);
  assert.match(page, /next\.delete\('record'\)/);
  assert.match(page, /const openEntry = \(kind: RegulatoryEntryKind\)/);
  assert.match(page, /const selectObligation = \(item: RegulatoryObligation\)/);
});
