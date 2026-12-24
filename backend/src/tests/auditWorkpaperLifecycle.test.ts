import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const migration = read('sql/migrations/20261215-audit-workpaper-review.sql');
const repository = read('src/repositories/auditManagementRepo.ts');
const routes = read('src/routes/audit-readiness.ts');
const page = read('../frontend/src/pages/AuditReadiness.tsx');

test('migration adds workspace-scoped immutable workpaper review history', () => {
  assert.match(migration, /review_status TEXT NOT NULL DEFAULT 'draft'/);
  assert.match(migration, /FOREIGN KEY \(workspace_id, workpaper_id\)/);
  assert.match(migration, /ON DELETE RESTRICT/);
  assert.match(migration, /BEFORE UPDATE OR DELETE/);
  assert.match(migration, /Existing workpapers remain draft without invented creator or approval facts/);
});

test('repository serializes lifecycle transitions and records immutable events', () => {
  assert.match(repository, /SELECT \* FROM audit_workpapers WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/g);
  assert.match(repository, /assertWorkpaperSubmission\(current\.review_status,current\.created_by_user_id\)/);
  assert.match(repository, /assertWorkpaperDecision\(current\.review_status,current\.submitted_by_user_id,actorUserId\)/);
  assert.match(repository, /audit_workpaper_review_events/);
  assert.match(repository, /await client\.query\('ROLLBACK'\)/);
});

test('routes enforce view, edit and approve permissions on workpaper review operations', () => {
  assert.match(routes, /workpapers\/:id\/history', requirePermission\('Audits','view'\)/);
  assert.match(routes, /workpapers\/:id\/submit', requirePermission\('Audits','edit'\)/);
  assert.match(routes, /workpapers\/:id\/decision', requirePermission\('Audits','approve'\)/);
  assert.match(routes, /req\.authUser!\.userId/);
});

test('frontend exposes permission-aware lifecycle actions and immutable history', () => {
  assert.match(page, /fetchAuditWorkpaperHistory/);
  assert.match(page, /submittedByUserId===user\?\.id/);
  assert.match(page, /Requires Audits\.approve permission/);
  assert.match(page, /Review history/);
  assert.match(page, /Approval requires a different authorised reviewer/);
});
