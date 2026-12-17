import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path:string) => readFileSync(resolve(process.cwd(),path),'utf8');
const migration=read('sql/migrations/20261215-audit-fieldwork-review.sql');
const repository=read('src/repositories/auditManagementRepo.ts');
const routes=read('src/routes/audit-readiness.ts');
const page=read('../frontend/src/pages/AuditReadiness.tsx');

test('migration adds same-workspace immutable fieldwork review history without inventing legacy facts',()=>{
  assert.match(migration,/ADD COLUMN IF NOT EXISTS executed_by_user_id TEXT/);
  assert.match(migration,/ADD COLUMN IF NOT EXISTS conclusion TEXT/);
  assert.match(migration,/FOREIGN KEY \(workspace_id, audit_test_id\)/);
  assert.match(migration,/ON DELETE RESTRICT/);
  assert.match(migration,/BEFORE UPDATE OR DELETE/);
  assert.doesNotMatch(migration,/UPDATE audit_tests/);
});

test('repository serializes execution and independent review with locked evidence and immutable events',()=>{
  const operation=repository.slice(repository.indexOf('export async function submitAuditTestForReview'),repository.indexOf('export async function listFindings'));
  assert.match(operation,/SELECT \* FROM audit_tests WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/g);
  assert.match(operation,/audit_test_evidence_links WHERE workspace_id=\$1 AND audit_test_id=\$2 FOR SHARE/);
  assert.match(operation,/assertAuditTestExecution/);
  assert.match(operation,/assertAuditTestDecision/);
  assert.match(operation,/audit_test_review_events/);
  assert.match(operation,/await client\.query\('ROLLBACK'\)/);
});

test('routes enforce view, edit and approve permissions on fieldwork review operations',()=>{
  assert.match(routes,/tests\/:id\/history', requirePermission\('Audits','view'\)/);
  assert.match(routes,/tests\/:id\/submit',requirePermission\('Audits','edit'\)/);
  assert.match(routes,/tests\/:id\/decision',requirePermission\('Audits','approve'\)/);
  assert.match(routes,/req\.authUser!\.userId/);
});

test('frontend exposes truthful permission-aware fieldwork lifecycle and history',()=>{
  assert.match(page,/fetchAuditTestHistory/);
  assert.match(page,/executedByUserId===user\?\.id/);
  assert.match(page,/Legacy fieldwork requires governed adoption before execution/);
  assert.match(page,/does not prove that a binary attachment was stored or accepted/);
  assert.match(page,/Fieldwork history/);
  assert.match(page,/Submit fieldwork result/);
});
