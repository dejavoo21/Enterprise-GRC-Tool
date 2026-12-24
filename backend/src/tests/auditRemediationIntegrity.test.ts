import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read=(path:string)=>readFileSync(resolve(process.cwd(),path),'utf8');
const migration=read('sql/migrations/20261215-audit-remediation-integrity.sql');
const repository=read('src/repositories/auditManagementRepo.ts');
const routes=read('src/routes/audit-readiness.ts');
const modal=read('../frontend/src/components/AuditEntryModal.tsx');

test('migration preserves legacy rows while enforcing the same-workspace remediation chain on new writes',()=>{
  for(const constraint of ['audit_findings_engagement_workspace_fk','audit_recommendations_finding_workspace_fk','audit_actions_finding_workspace_fk','audit_followups_finding_workspace_fk','audit_followups_action_workspace_fk'])assert.match(migration,new RegExp(constraint));
  assert.match(migration,/REFERENCES audit_engagements\(workspace_id,id\) ON DELETE RESTRICT NOT VALID/);
  assert.match(migration,/REFERENCES audit_findings\(workspace_id,id\) ON DELETE RESTRICT NOT VALID/g);
  assert.match(migration,/CHECK\(completion_percent BETWEEN 0 AND 100\) NOT VALID/);
  assert.match(migration,/CHECK\(progress_percent BETWEEN 0 AND 100\) NOT VALID/);
  assert.doesNotMatch(migration,/UPDATE audit_/);
});

test('repositories derive initial lifecycle facts and validate parents atomically',()=>{
  const finding=repository.slice(repository.indexOf('export async function createFinding'),repository.indexOf('export async function createRecommendation'));
  const recommendation=repository.slice(repository.indexOf('export async function createRecommendation'),repository.indexOf('export async function createCorrectiveAction'));
  const action=repository.slice(repository.indexOf('export async function createCorrectiveAction'),repository.indexOf('export async function submitCorrectiveActionForVerification'));
  assert.match(finding,/FROM audit_engagements\s+WHERE workspace_id = \$2 AND id = \$3/);
  assert.match(finding,/input\.targetDate, 'open', 'Pending validation', null/);
  assert.match(recommendation,/FROM audit_findings\s+WHERE workspace_id = \$2 AND id = \$3/);
  assert.match(recommendation,/input\.dueDate, 'open', 0, \[\]/);
  assert.match(action,/FROM audit_findings\s+WHERE workspace_id = \$2 AND id = \$3/);
  assert.match(action,/input\.dependencies, 0, 'Pending verification', 'Open'/);
});

test('routes normalize remediation payloads before repository writes',()=>{
  assert.match(routes,/normalizeAuditFindingInput\(req\.body\)/);
  assert.match(routes,/normalizeAuditRecommendationInput\(req\.body\)/);
  assert.match(routes,/normalizeAuditCorrectiveActionInput\(req\.body\)/);
  assert.match(routes,/INVALID_AUDIT_FINDING/);
  assert.match(routes,/INVALID_AUDIT_RECOMMENDATION/);
  assert.match(routes,/INVALID_AUDIT_ACTION/);
});

test('frontend no longer submits server-owned remediation lifecycle fields',()=>{
  const submit=modal.slice(modal.indexOf('const submit=async'),modal.indexOf('const engagementSelect'));
  for(const field of ["status:'open'","validationStatus:'Pending validation'",'completionPercent:0',"verification:'Pending verification'","closureStatus:'Open'",'evidenceOfClosure'])assert.doesNotMatch(submit,new RegExp(field.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
  assert.match(submit,/kind==='finding'.*riskLevel/);
  assert.match(submit,/kind==='recommendation'.*priority/);
  assert.match(submit,/kind==='action'.*dependencies/);
});
