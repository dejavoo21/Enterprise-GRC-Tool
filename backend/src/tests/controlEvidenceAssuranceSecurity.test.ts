import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = process.cwd();
const read = (path: string) => readFileSync(resolve(root, path), 'utf8');

test('evidence and control assurance routes enforce explicit permissions', () => {
  const evidenceRoutes = read('src/routes/evidence.ts');
  const controlRoutes = read('src/routes/controls.ts');
  assert.match(evidenceRoutes, /requirePermission\('Evidence', 'view'\)/);
  assert.match(evidenceRoutes, /requirePermission\('Evidence', 'create'\)/);
  assert.match(evidenceRoutes, /requirePermission\('Evidence', 'edit'\)/);
  assert.match(evidenceRoutes, /requirePermission\('Evidence', 'approve'\)/);
  assert.match(controlRoutes, /requirePermission\('Controls', 'view'\)/);
  assert.match(controlRoutes, /requirePermission\('Controls','approve'\)/);
});

test('assurance, lifecycle, and reuse repositories scope every record lookup to workspace', () => {
  const evidenceRepo = read('src/repositories/evidenceRepo.ts');
  const assuranceRepo = read('src/repositories/controlAssuranceRepo.ts');
  assert.match(evidenceRepo, /evidence_lifecycle_events WHERE workspace_id=\$1 AND evidence_id=\$2/);
  assert.match(evidenceRepo, /evidence_usage_links WHERE workspace_id=\$1 AND evidence_id=\$2/);
  assert.match(evidenceRepo, /controls WHERE workspace_id\s*=\s*\$1 AND id\s*=\s*\$2/);
  assert.match(evidenceRepo, /risks WHERE workspace_id\s*=\s*\$1 AND id\s*=\s*\$2/);
  assert.match(assuranceRepo, /control_effectiveness_assessments WHERE workspace_id=\$1 AND control_id=\$2/);
  assert.match(assuranceRepo, /evidence WHERE workspace_id=\$2/);
  assert.match(assuranceRepo, /control_effectiveness_assessments WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(assuranceRepo, /assertAssuranceSubmission\(current\.status,current\.evidence_ids\|\|\[\]\)/);
  assert.match(assuranceRepo, /assertAssuranceDecision\(current\.status,current\.created_by,actorId\)/);
  assert.match(evidenceRepo, /evidence WHERE id=\$1 AND workspace_id=\$2 FOR UPDATE/);
  assert.match(evidenceRepo, /assertEvidenceDecision\(current\.review_status\|\|'draft',current\.created_by,actorId\)/);
});

test('migration defines additive assurance structures and constrained lifecycle values', () => {
  const migration = read('sql/migrations/20261124-control-evidence-assurance.sql');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS evidence_lifecycle_events/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS evidence_usage_links/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS control_effectiveness_assessments/);
  assert.match(migration, /design_rating IN \('not_tested', 'effective', 'partially_effective', 'ineffective'\)/);
  assert.doesNotMatch(migration, /DROP TABLE|DROP COLUMN|TRUNCATE/i);
});
test('control archival uses an accessible reviewed dialog', () => {
  const page = read('../frontend/src/pages/Controls.tsx');
  assert.match(page, /hasPermission\('Controls', 'create'\)/);
  assert.match(page, /hasPermission\('Controls', 'edit'\)/);
  assert.match(page, /hasPermission\('Controls', 'delete'\)/);
  assert.doesNotMatch(page, /window\.(prompt|alert|confirm)/);
  assert.match(page, /title="Archive control"/);
  assert.match(page, /Existing evidence and treatment links remain preserved/);
  assert.match(page, /role="alert"/);
  assert.match(page, /const archiveLock = useRef\(false\)/);
  assert.match(page, /if \(!canArchive \|\| !archiveCandidate \|\| archiveLock\.current\) return/);
  assert.match(page, /const controlId = archiveCandidate\.id/);
  assert.match(page, /archiveLock\.current = false/);
  assert.match(page, /const closeArchive = \(\) => \{ if \(!archiving && !archiveLock\.current\)/);
  assert.match(page, /onClose=\{closeArchive\}/);
  assert.match(page, /onClick=\{closeArchive\} disabled=\{archiving\}>Cancel/);
});

test('control relationships fail closed on target-module permissions', () => {
  const panel = read('../frontend/src/components/ControlDetailPanel.tsx');
  assert.match(panel, /hasPermission\('Evidence', 'view'\)/);
  assert.match(panel, /hasPermission\('Policies', 'view'\)/);
  assert.match(panel, /hasPermission\('Training', 'view'\)/);
  assert.match(panel, /hasPermission\('Controls', 'edit'\)/);
  assert.match(panel, /if \(canViewEvidence\) fetchEvidence\(\); else setEvidence\(\[\]\)/);
  assert.match(panel, /if \(canViewPolicies\) fetchLinkedDocuments\(\); else setLinkedDocuments\(\[\]\)/);
  assert.match(panel, /if \(canViewTraining\) fetchLinkedCourses\(\); else setLinkedCourses\(\[\]\)/);
  assert.match(panel, /Governance document links require Policies\.view permission/);
  assert.match(panel, /Training links require Training\.view permission/);
});

test('control register ignores stale filtered responses', () => {
  const page = read('../frontend/src/pages/Controls.tsx');
  assert.match(page, /const controlRequestSequence = useRef\(0\)/);
  assert.match(page, /const sequence = \+\+controlRequestSequence\.current/);
  assert.match(page, /sequence === controlRequestSequence\.current && workspaceId === currentWorkspaceIdRef\.current\) \{ setControls/);
  assert.match(page, /sequence === controlRequestSequence\.current && workspaceId === currentWorkspaceIdRef\.current\) setError/);
  assert.match(page, /sequence === controlRequestSequence\.current && workspaceId === currentWorkspaceIdRef\.current\) setLoading\(false\)/);
  assert.match(page, /return \(\) => \{ sequenceRef\.current\+\+; \}/);
});

test('control effectiveness mutations serialize captured reviewed values', () => {
  const panel = read('../frontend/src/components/ControlEffectivenessPanel.tsx');
  assert.match(panel, /hasPermission\('Controls', 'edit'\)/);
  assert.match(panel, /hasPermission\('Controls', 'approve'\)/);
  assert.match(panel, /hasPermission\('Evidence', 'view'\)/);
  assert.match(panel, /const mutationLock = useRef\(false\)/);
  assert.match(panel, /if \(!canEdit \|\| mutationLock\.current/);
  assert.match(panel, /if \(mutationLock\.current \|\| \(path === 'decision' \? !canApprove : !canEdit\)\) return/);
  assert.equal((panel.match(/mutationLock\.current = true/g) || []).length, 2);
  assert.equal((panel.match(/mutationLock\.current = false/g) || []).length, 2);
  assert.match(panel, /const capturedControlId = controlId/);
  assert.match(panel, /const assessmentId = item\.id/);
  assert.match(panel, /const payload = JSON\.stringify/);
  assert.match(panel, /<fieldset disabled=\{busy\} aria-busy=\{mutationKey === 'create'\}/);
  assert.match(panel, /role="alert"/);
  assert.match(panel, /disabled=\{busy \|\| !canApprove\}/);
  assert.match(panel, /apiCall<Api<EvidenceItem\[\]>>\('\/api\/v1\/evidence'\)/);
  assert.match(panel, /workspaceId !== currentWorkspace\.id/);
  assert.match(panel, /type="checkbox" checked=\{form\.evidenceIds\.includes\(item\.id\)\}/);
  assert.match(panel, /Metadata does not prove that a binary attachment is stored/);
  assert.doesNotMatch(panel, /Reviewed evidence IDs, comma separated/);
});

test('evidence review decisions serialize the selected record and payload', () => {
  const page = read('../frontend/src/pages/Evidence.tsx');
  assert.match(page, /hasPermission\('Evidence', 'create'\)/);
  assert.match(page, /hasPermission\('Evidence', 'edit'\)/);
  assert.match(page, /hasPermission\('Evidence', 'approve'\)/);
  assert.match(page, /const transitionLock = useRef\(false\)/);
  assert.match(page, /if \(!selectedEvidence \|\| transitionLock\.current \|\| \(path === 'decision' \? !canApprove : !canEdit\)\) return/);
  assert.match(page, /const evidenceId = selectedEvidence\.id/);
  assert.match(page, /const payload = JSON\.stringify\(body \|\| \{\}\)/);
  assert.match(page, /evidence\/\$\{evidenceId\}\/\$\{path\}/);
  assert.match(page, /transitionLock\.current = false/);
  assert.match(page, /const selectEvidence = \(item: EvidenceItem\)/);
  assert.match(page, /const closeSelectedEvidence = \(\)/);
  assert.match(page, /onClose=\{closeSelectedEvidence\}/);
  assert.match(page, /primaryAction=\{canCreate \?/);
  assert.match(page, /disabled=\{transitionBusy \|\| !canEdit\}/);
  assert.equal((page.match(/disabled=\{transitionBusy \|\| !canApprove\}/g) || []).length, 2);
});
