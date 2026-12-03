import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('activity resolver opens exact Audit action and evidence-request records', () => {
  const resolver = read('../frontend/src/lib/activityTarget.ts');
  assert.match(resolver, /entry\.targetType === 'audit_action'[\s\S]*Open Audit Corrective Action[\s\S]*action=\$\{id\}/);
  assert.match(resolver, /entry\.targetType === 'audit_evidence_request'[\s\S]*Open Audit Evidence Request[\s\S]*request=\$\{id\}/);
});

test('Audit workspace validates direct action and request intent against loaded workspace state', () => {
  const page = read('../frontend/src/pages/AuditReadiness.tsx');
  assert.match(page, /actionFilter = searchParams\.get\('action'\)/);
  assert.match(page, /requestFilter = searchParams\.get\('request'\)/);
  assert.match(page, /state\?\.correctiveActions\.find\(item=>item\.id===selectedActionId\)/);
  assert.match(page, /state\?\.evidenceRequests\.find\(item=>item\.id===requestFilter\)/);
  assert.match(page, /actionFilter && !selectedAction[\s\S]*Corrective action unavailable/);
  assert.match(page, /requestFilter \? <EmptyStatePanel title="Evidence request unavailable"/);
  assert.match(page, /stateWorkspaceId !== activeWorkspaceId/);
});

test('unimplemented Audit activity types remain truthful static history', () => {
  const resolver = read('../frontend/src/lib/activityTarget.ts');
  for (const type of ['audit_plan_item', 'audit_engagement', 'audit_workpaper', 'audit_finding', 'audit_recommendation']) {
    assert.doesNotMatch(resolver, new RegExp(`entry\\.targetType === '${type}'`));
  }
});
