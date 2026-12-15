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
  assert.match(page, /updateQueryFilters\(searchParams,\{action:id,recordType:null,record:null,request:null\}\)/);
  assert.match(page, /updateQueryFilters\(searchParams,\{action:null\}\)/);
});

test('remaining Audit activity types resolve through exact guarded record intent', () => {
  const resolver = read('../frontend/src/lib/activityTarget.ts');
  for (const type of ['audit_plan_item', 'audit_engagement', 'audit_workpaper', 'audit_test', 'audit_finding', 'audit_recommendation']) {
    assert.match(resolver, new RegExp(`entry\\.targetType === '${type}'[\\s\\S]*recordType=${type}&record=`));
  }
  const page = read('../frontend/src/pages/AuditReadiness.tsx');
  assert.match(page, /directAuditRecordTypes\.includes/);
  assert.match(page, /state\.annualPlan\.find/);
  assert.match(page, /state\.engagements\.find/);
  assert.match(page, /state\.workpapers\.find/);
  assert.match(page, /state\.tests\.find/);
  assert.match(page, /state\.findings\.find/);
  assert.match(page, /state\.recommendations\.find/);
  assert.match(page, /The requested audit record is not available/);
  assert.match(page, /Audit Execution Records/);
});
