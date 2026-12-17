import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read=(path:string)=>readFileSync(resolve(process.cwd(),path),'utf8');
const migration=read('sql/migrations/20261215-audit-evidence-request-review.sql');
const repository=read('src/repositories/auditManagementRepo.ts');
const routes=read('src/routes/audit-readiness.ts');
const page=read('../frontend/src/pages/AuditReadiness.tsx');
const modal=read('../frontend/src/components/AuditEntryModal.tsx');

test('migration adds same-workspace canonical Evidence links and immutable review history',()=>{
  assert.match(migration,/FOREIGN KEY\(workspace_id,request_id\) REFERENCES audit_evidence_requests\(workspace_id,id\) ON DELETE RESTRICT/);
  assert.match(migration,/evidence_id UUID NOT NULL/);
  assert.match(migration,/FOREIGN KEY\(workspace_id,evidence_id\) REFERENCES evidence\(workspace_id,id\) ON DELETE RESTRICT/);
  assert.match(migration,/action TEXT NOT NULL CHECK\(action IN \('created','submitted','approved','rejected'\)\)/);
  assert.match(migration,/BEFORE UPDATE OR DELETE ON audit_evidence_request_review_events/);
  assert.doesNotMatch(migration,/UPDATE audit_evidence_requests/);
});

test('repository validates parents under lock and records review events transactionally',()=>{
  const create=repository.slice(repository.indexOf('export async function createEvidenceRequest'),repository.indexOf('export async function submitEvidenceRequest'));
  const submit=repository.slice(repository.indexOf('export async function submitEvidenceRequest'),repository.indexOf('export async function decideEvidenceRequest'));
  const decision=repository.slice(repository.indexOf('export async function decideEvidenceRequest'),repository.indexOf('export async function listEvidenceRequestReviewHistory'));
  assert.match(create,/FROM evidence WHERE workspace_id=\$1 AND id=ANY\(\$2::uuid\[\]\) FOR KEY SHARE/);
  assert.match(create,/FROM audit_engagements\s+WHERE workspace_id = \$2 AND id = \$3/);
  assert.match(create,/audit_evidence_request_review_events/);
  assert.match(submit,/audit_evidence_requests WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(submit,/FROM evidence WHERE workspace_id=\$1 AND id=ANY\(\$2::uuid\[\]\) FOR KEY SHARE/);
  assert.match(submit,/assertEvidenceRequestSubmission/);
  assert.match(decision,/assertEvidenceRequestDecision/);
  for(const value of [create,submit,decision]){assert.match(value,/BEGIN/);assert.match(value,/COMMIT/);assert.match(value,/ROLLBACK/);}
});

test('routes apply separate permissions to create, submit, review and history',()=>{
  assert.match(routes,/evidence-requests', requirePermission\('Audits','create'\)/);
  assert.match(routes,/evidence-requests\/:id\/history',requirePermission\('Audits','view'\)/);
  assert.match(routes,/evidence-requests\/:id\/submit',requirePermission\('Audits','edit'\)/);
  assert.match(routes,/evidence-requests\/:id\/decision',requirePermission\('Audits','approve'\)/);
  assert.match(routes,/normalizeAuditEvidenceRequestInput\(req\.body\)/);
  assert.match(routes,/normalizeAuditEvidenceSubmission\(req\.body\)/);
  assert.match(routes,/normalizeAuditEvidenceDecision\(req\.body\)/);
});

test('frontend exposes governed actions, independent review and truthful Evidence wording',()=>{
  assert.match(page,/Submit Evidence for review/);
  assert.match(page,/Approve Evidence/);
  assert.match(page,/Request changes/);
  assert.match(page,/selectedEvidenceRequest\.submittedByUserId===user\?\.id/);
  assert.match(page,/canonical Evidence metadata, not an inferred file upload or control-effectiveness result/);
  assert.match(page,/Review history/);
  const submit=modal.slice(modal.indexOf('const submit=async'),modal.indexOf('const engagementSelect'));
  assert.doesNotMatch(submit,/evidenceReuseCount|status:'requested'/);
});
