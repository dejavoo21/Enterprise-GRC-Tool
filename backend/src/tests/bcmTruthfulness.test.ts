import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('business continuity state reads do not seed tenant records', () => {
  const service = read('src/services/bcmService.ts');
  const repository = read('src/repositories/bcmRepo.ts');
  const stateSource = service.slice(service.indexOf('export async function getBusinessContinuityState'), service.indexOf('export async function createBiaProcess'));
  assert.doesNotMatch(stateSource, /seedBcmDefaults|createBiaProcess|INSERT INTO/);
  assert.doesNotMatch(repository, /seedBcmDefaults|Customer Payment Processing|Quarterly ransomware tabletop/);
});

test('business continuity workspace reads and action results reject stale responses', () => {
  const page = read('../frontend/src/pages/BusinessContinuity.tsx');
  assert.match(page, /const \{ currentWorkspace \} = useWorkspace\(\)/);
  assert.match(page, /const stateRequestSequence = useRef\(0\)/);
  assert.match(page, /requestedWorkspaceId !== currentWorkspaceIdRef\.current/);
  assert.match(page, /if \(stateWorkspaceIdRef\.current !== requestedWorkspaceId\) setState\(null\)/);
  assert.match(page, /\[currentWorkspace\.id, loadState\]/);
  assert.match(page, /stateWorkspaceId !== currentWorkspace\.id/);
  assert.match(page, /setApprovalTarget\(null\)/);
  assert.match(page, /setEntryKind\(null\)/);
  assert.match(page, /setClosureTarget\(null\)/);
  assert.match(page, /setSelectedBia\(null\)/);
  assert.match(page, /return sequence === actionSequence\.current && requestedWorkspaceId === currentWorkspaceIdRef\.current/);
  assert.match(page, /approveBcmRecoveryPlan\(approvalTarget\.id, stepUpToken\);\s*\}, true\)/);
  assert.match(page, /if \(approved\) setApprovalTarget\(null\)/);
});

test('business continuity page uses reviewed entry forms instead of sample writes', () => {
  const page = read('../frontend/src/pages/BusinessContinuity.tsx');
  const modal = read('../frontend/src/components/BcmEntryModal.tsx');
  assert.doesNotMatch(page, /createSample|RSK-003|CTR-016|EVD-018|proc-manual|Date\.now/);
  assert.match(page, /BcmEntryModal/);
  assert.match(modal, /No placeholder relationship will be created/);
});

test('business continuity retains its canonical workspace and incomplete entry guards', () => {
  const shell = read('../frontend/src/lib/platformShell.tsx');
  const modal = read('../frontend/src/components/BcmEntryModal.tsx');
  const complianceStart = shell.indexOf("id: 'compliance'");
  const controlsStart = shell.indexOf("id: 'controls'", complianceStart);
  assert.ok(complianceStart >= 0 && controlsStart > complianceStart);
  assert.match(shell.slice(complianceStart, controlsStart), /key: 'business-continuity'/);
  assert.match(modal, /const canSubmit = \(\(\) => \{/);
  assert.match(modal, /if \(kind === 'corrective'\) return hasText\('exerciseId'\) && hasText\('owner'\)/);
  assert.match(modal, /disabled=\{busy \|\| !canSubmit \|\| !allowed\}/);
  assert.match(modal, /if \(!canSubmit\) \{/);
});

test('business continuity dialogs remain open when persisted mutations fail', () => {
  const page = read('../frontend/src/pages/BusinessContinuity.tsx');
  const entryModal = read('../frontend/src/components/BcmEntryModal.tsx');
  const closureModal = read('../frontend/src/components/BcmCorrectiveActionClosureModal.tsx');
  assert.match(page, /propagateError = false/);
  assert.match(page, /if \(propagateError\) throw err/);
  assert.match(page, /createBcmResilienceScenario\(payload\);\s*\}, true\)/);
  assert.match(page, /closeBcmCorrectiveAction\(closureTarget\.id, evidenceIds, closureNotes\); \}, true\)/);
  assert.match(entryModal, /catch \(cause\) \{ setError/);
  assert.match(closureModal, /catch \(cause\) \{ setError/);
});

test('BCM corrective closure selects canonical workspace evidence', () => {
  const page = read('../frontend/src/pages/BusinessContinuity.tsx');
  const closureModal = read('../frontend/src/components/BcmCorrectiveActionClosureModal.tsx');
  assert.match(closureModal, /apiCall<ApiResponse<EvidenceItem\[\]>>\('\/api\/v1\/evidence'\)/);
  assert.match(closureModal, /workspaceId !== currentWorkspace\.id/);
  assert.match(closureModal, /type="checkbox" checked=\{selectedEvidenceIds\.includes\(item\.id\)\}/);
  assert.match(closureModal, /Metadata does not prove that a binary attachment is stored/);
  assert.doesNotMatch(closureModal, /Evidence IDs \(comma separated\)/);
  assert.match(page, /key=\{`\$\{currentWorkspace\.id\}-\$\{closureTarget\?\.id \|\| 'closed'\}`\}/);
});

test('business continuity mutations retain explicit permissions and workspace validation', () => {
  const routes = read('src/routes/businessContinuity.ts');
  const service = read('src/services/bcmService.ts');
  assert.match(routes, /requirePermission\('Resilience', 'create'\)/);
  assert.match(routes, /recovery-plans\/:id\/approve', requirePermission\('Resilience', 'approve'\)/);
  assert.match(routes, /requirePermission\('Resilience', 'export'\)/);
  assert.match(routes, /corrective-actions\/:id\/close', requirePermission\('Resilience', 'approve'\)/);
  assert.match(service, /assertWorkspaceLinks\(workspaceId/);
});

test('recovery plan decisions revalidate locked lifecycle and reviewer separation', () => {
  const repository = read('src/repositories/bcmRepo.ts');
  const lifecycle = repository.slice(repository.indexOf('export async function submitRecoveryPlan'), repository.indexOf('export async function updateRecoveryPlan'));
  assert.match(lifecycle, /await pool\.connect\(\)/);
  assert.equal((lifecycle.match(/client\.query\('BEGIN'\)/g) || []).length, 2);
  assert.equal((lifecycle.match(/FOR UPDATE/g) || []).length, 2);
  assert.match(lifecycle, /assertRecoveryPlanSubmission\(locked\.status\)/);
  assert.match(lifecycle, /assertIndependentRecoveryPlanApproval\(locked\.status, locked\.createdBy, approvedBy\)/);
  assert.equal((lifecycle.match(/client\.query\('COMMIT'\)/g) || []).length, 2);
});

test('BCM scores remain unavailable without recorded source evidence', () => {
  const repository = read('src/repositories/bcmRepo.ts');
  const service = read('src/services/bcmService.ts');
  const types = read('src/types/resilience.ts');
  const page = read('../frontend/src/pages/BusinessContinuity.tsx');
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(types, /recoveryReadiness: number \| null/);
  assert.match(types, /resilienceScore: number \| null/);
  assert.match(repository, /plans\.length[\s\S]*: null/);
  assert.match(repository, /resilienceComponents[\s\S]*filter\(\(value\): value is number => value !== null\)/);
  assert.match(service, /Operational resilience has not been assessed/);
  assert.match(page, /Not assessed/);
  assert.doesNotMatch(dashboard, /buildFlatTrend\(resilienceScore/);
  assert.match(dashboard, /No recorded resilience assessment/);
});

test('BCM open-risk summary counts only canonical workspace links', () => {
  const repository = read('src/repositories/bcmRepo.ts');
  const summary = repository.slice(repository.indexOf('export async function getBcmSummary'));

  assert.match(summary, /COUNT\(DISTINCT risk\.id\)/);
  assert.match(summary, /jsonb_array_elements_text\(process\.linked_risk_ids\)/);
  assert.match(summary, /risk\.workspace_id = process\.workspace_id/);
  assert.match(summary, /process\.workspace_id = \$1/);
  assert.match(summary, /risk\.status NOT IN \('closed', 'cancelled'\)/);
  assert.doesNotMatch(summary, /FROM risks WHERE workspace_id = \$1 AND status <> 'closed'/);
});

test('completed recovery exercises require explicit dated performance evidence', () => {
  const routes = read('src/routes/businessContinuity.ts');
  const service = read('src/services/bcmService.ts');
  const modal = read('../frontend/src/components/BcmEntryModal.tsx');

  assert.match(routes, /performanceScore must be an explicitly recorded number from 0 to 100/);
  assert.match(service, /Exercise performance score must be explicitly recorded from 0 to 100/);
  assert.match(service, /createExercise\(workspaceId, \{ \.\.\.input, status: 'completed' \}\)/);
  assert.doesNotMatch(modal, /exerciseDate: form\.exerciseDate \? new Date\(form\.exerciseDate\)\.toISOString\(\) : new Date\(\)\.toISOString\(\)/);
  assert.match(modal, /Record the exercise date, scenario and a performance score from 0 to 100/);
});

test('BCM corrective actions are workspace scoped and migration governed', () => {
  const repository = read('src/repositories/bcmRepo.ts');
  const migration = read('sql/migrations/20261124-bcm-corrective-actions.sql');
  assert.match(repository, /bcm_corrective_actions WHERE workspace_id=\$1/);
  const lifecycle = repository.slice(repository.indexOf('export async function updateCorrectiveActionStatus'), repository.indexOf('export async function listCrisisEvents'));
  assert.equal((lifecycle.match(/FOR UPDATE/g) || []).length, 2);
  assert.match(lifecycle, /assertCorrectiveActionTransition\(locked\.status, status\)/);
  assert.match(lifecycle, /assertIndependentCorrectiveClosure\(locked\.status, locked\.createdBy, closedBy, evidenceIds, closureNotes\)/);
  assert.equal((lifecycle.match(/client\.query\('COMMIT'\)/g) || []).length, 2);
  assert.match(migration, /jsonb_array_length\(evidence_ids\) > 0/);
  assert.doesNotMatch(migration, /DROP TABLE|DROP COLUMN|TRUNCATE/i);
});

test('BCM mutation dialogs block dismissal while saving and entry fields reflow', () => {
  const entryModal = read('../frontend/src/components/BcmEntryModal.tsx');
  const closureModal = read('../frontend/src/components/BcmCorrectiveActionClosureModal.tsx');
  for (const modal of [entryModal, closureModal]) {
    assert.match(modal, /const requestClose = \(\) => \{ if \(!busy && !submitLock\.current\) onClose\(\); \}/);
    assert.match(modal, /<Modal accessibleDialog[\s\S]*onClose=\{requestClose\}/);
    assert.match(modal, /onClick=\{requestClose\} disabled=\{busy\}/);
  }
  assert.match(entryModal, /repeat\(auto-fit, minmax\(220px, 1fr\)\)/);
});

test('BCM mutations reject duplicate requests and lock reviewed values', () => {
  const page = read('../frontend/src/pages/BusinessContinuity.tsx');
  const entryModal = read('../frontend/src/components/BcmEntryModal.tsx');
  const closureModal = read('../frontend/src/components/BcmCorrectiveActionClosureModal.tsx');
  for (const modal of [entryModal, closureModal]) {
    assert.match(modal, /const submitLock = useRef\(false\)/);
    assert.match(modal, /submitLock\.current = true/);
    assert.match(modal, /submitLock\.current = false/);
  }
  assert.match(entryModal, /if \(!allowed \|\| submitLock\.current\) return;/);
  assert.match(entryModal, /<fieldset disabled=\{busy \|\| !allowed\} aria-busy=\{busy\}/);
  assert.match(closureModal, /if \(!canApprove \|\| submitLock\.current\) return;/);
  assert.match(closureModal, /<fieldset disabled=\{busy \|\| !canApprove\} aria-busy=\{busy\}/);
  assert.match(page, /const actionLock = useRef\(false\)/);
  assert.match(page, /const actionSequence = useRef\(0\)/);
  assert.equal((page.match(/actionSequence\.current \+= 1/g) || []).length, 1);
  assert.match(page, /if \(actionLock\.current\) return false;/);
  assert.match(page, /actionLock\.current = true/);
  assert.match(page, /const sequence = \+\+actionSequence\.current/);
  assert.match(page, /if \(sequence !== actionSequence\.current \|\| requestedWorkspaceId !== currentWorkspaceIdRef\.current\) return false;/);
  assert.match(page, /if \(sequence === actionSequence\.current\) \{[\s\S]*actionLock\.current = false;[\s\S]*requestedWorkspaceId === currentWorkspaceIdRef\.current/);
});

test('Business Continuity layouts reflow and board reporting exposes its operation lock', () => {
  const page = read('../frontend/src/pages/BusinessContinuity.tsx');
  assert.doesNotMatch(page, /gridTemplateColumns: 'minmax\(0, [^']+\) minmax\([^']+\)'/);
  assert.doesNotMatch(page, /gridTemplateColumns: 'repeat\(3, minmax\(0, 1fr\)\)'/);
  assert.match(page, /repeat\(auto-fit, minmax\(min\(100%, 420px\), 1fr\)\)/);
  assert.match(page, /repeat\(auto-fit, minmax\(min\(100%, 320px\), 1fr\)\)/);
  assert.match(page, /working === 'report-board' \? 'Generating\.\.\.' : 'Generate Board BCM Pack'/);
  assert.match(page, /disabled=\{Boolean\(working\) \|\| !canExport\}[^>]+onClick=\{\(\) => void handleAction\('report-board'/);
});

test('BCM actions consume exact effective permissions', () => {
  const page = read('../frontend/src/pages/BusinessContinuity.tsx');
  const entryModal = read('../frontend/src/components/BcmEntryModal.tsx');
  const closureModal = read('../frontend/src/components/BcmCorrectiveActionClosureModal.tsx');
  assert.match(page, /const canCreate = hasPermission\('Resilience', 'create'\)/);
  assert.match(page, /const canEdit = hasPermission\('Resilience', 'edit'\)/);
  assert.match(page, /const canApprove = hasPermission\('Resilience', 'approve'\)/);
  assert.match(page, /const canExport = hasPermission\('Resilience', 'export'\) && hasPermission\('Reports', 'export'\)/);
  assert.match(page, /if \(\(\['bia', 'service', 'plan', 'exercise', 'corrective'\]/);
  assert.match(page, /if \(!canApprove \|\| !closureTarget\) return;/);
  assert.match(page, /if \(!canExport\) return;/);
  assert.match(page, /if \(!canApprove \|\| !approvalTarget\) return;/);
  assert.match(page, /if \(!canEdit\) return;/);
  assert.match(entryModal, /disabled=\{busy \|\| !canSubmit \|\| !allowed\}/);
  assert.match(closureModal, /disabled=\{busy \|\| !canApprove\}/);
});

test('BCM reports use canonical Reporting Center governance', () => {
  const routes = read('src/routes/businessContinuity.ts');
  const service = read('src/services/bcmService.ts');
  const reporting = read('src/services/reportingCenterService.ts');
  const page = read('../frontend/src/pages/BusinessContinuity.tsx');

  assert.match(routes, /requirePermission\('Resilience', 'export'\), requirePermission\('Reports', 'export'\)/);
  assert.match(service, /generateBusinessContinuityReport/);
  assert.match(service, /listBusinessContinuityReports/);
  assert.doesNotMatch(service.slice(service.indexOf('export async function generateBcmReport')), /bcmRepo\.createBcmReport/);
  assert.match(reporting, /scopeValue: `\$\{BCM_REPORT_SCOPE_PREFIX\}\$\{input\.reportType\}`/);
  assert.match(reporting, /status: 'generated'/);
  assert.match(reporting, /independent Reporting Center review/);
  assert.match(page, /Open Reporting Center/);
  assert.match(page, /Legacy BCM snapshots remain visible for history/);
});
