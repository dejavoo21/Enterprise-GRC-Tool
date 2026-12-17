import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path:string) => readFileSync(resolve(process.cwd(),path),'utf8');
const migration=read('sql/migrations/20261215-audit-fieldwork-intake.sql');
const repository=read('src/repositories/auditManagementRepo.ts');
const routes=read('src/routes/audit-readiness.ts');
const modal=read('../frontend/src/components/AuditEntryModal.tsx');
const page=read('../frontend/src/pages/AuditReadiness.tsx');

test('migration preserves legacy rows and adds same-workspace canonical links',()=>{
  assert.match(migration,/ADD COLUMN IF NOT EXISTS control_id TEXT/);
  assert.match(migration,/testing_result IN \('not_tested','pass','fail','exception','observation'\)/);
  assert.match(migration,/REFERENCES controls\(id, workspace_id\) ON DELETE RESTRICT/);
  assert.match(migration,/evidence_id UUID NOT NULL/);
  assert.match(migration,/REFERENCES evidence\(workspace_id, id\) ON DELETE RESTRICT/);
  assert.doesNotMatch(migration,/UPDATE audit_tests/);
});

test('repository atomically derives canonical facts and records only not-tested drafts',()=>{
  const operation=repository.slice(repository.indexOf('export async function createAuditTest'),repository.indexOf('export async function listFindings'));
  assert.match(operation,/FROM audit_engagements WHERE workspace_id=\$1 AND id=\$2 FOR KEY SHARE/);
  assert.match(operation,/FROM controls WHERE workspace_id=\$1 AND id=\$2 AND archived_at IS NULL FOR KEY SHARE/);
  assert.match(operation,/FROM evidence WHERE workspace_id=\$1 AND id=ANY\(\$2::uuid\[\]\) FOR KEY SHARE/);
  assert.match(operation,/'not_tested'/);
  assert.match(operation,/NULL,'draft',NULL/);
  assert.match(operation,/audit_test_evidence_links/);
  assert.match(operation,/ROLLBACK/);
});

test('route and UI enforce edit permission and truthful canonical intake',()=>{
  assert.match(routes,/router\.post\('\/tests', requirePermission\('Audits','edit'\)/);
  assert.match(routes,/Draft fieldwork test recorded; no result or review decision has been claimed/);
  assert.match(modal,/GovernanceControlSelect/);
  assert.match(modal,/EvidenceMetadataSelector/);
  assert.match(modal,/draft, not-tested fieldwork record/);
  assert.match(page,/Record Fieldwork Test/);
  assert.match(page,/reviewedEntryKind==='workpaper'\|\|reviewedEntryKind==='test'/);
});
