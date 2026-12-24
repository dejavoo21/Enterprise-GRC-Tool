import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path: string) => readFileSync(path, 'utf8');

test('audit state reads do not seed workspace data', () => {
  assert.doesNotMatch(read('src/services/auditManagementService.ts'), /seedAuditManagementData\(workspaceId\)/);
});

test('audit UI does not create fabricated records', () => {
  const page = read('../frontend/src/pages/AuditReadiness.tsx');
  const modal = read('../frontend/src/components/AuditEntryModal.tsx');
  assert.doesNotMatch(page, /Date\.now|EVID-001|request-note\.docx|New Internal Audit|Control evidence not available/);
  assert.doesNotMatch(modal, /Date\.now|EVID-001|request-note\.docx|New Internal Audit|Control evidence not available/);
  assert.match(page, /AuditEntryModal/);
  assert.match(modal, /Review and save/);
});

test('annual plan metric describes the full audit portfolio', () => {
  const page = read('../frontend/src/pages/AuditReadiness.tsx');
  assert.match(page, /label: 'Annual Audit Plan'[\s\S]*detail: 'Audits in the current portfolio'/);
  assert.doesNotMatch(page, /detail: 'Planned audits in the portfolio'/);
});

test('audit blocker drill-down filters persisted open findings and linked actions', () => {
  const page = read('../frontend/src/pages/AuditReadiness.tsx');
  const landing = read('../frontend/src/pages/RiskWorkspaceLanding.tsx');
  assert.match(page, /typeFilter = searchParams\.get\('type'\) === 'audit-blocker' \? 'audit-blocker' : null/);
  assert.match(page, /blockerMode = Boolean\(typeFilter\)/);
  assert.match(page, /item\.status !== 'closed'/);
  assert.match(page, /blockerFindingIds\.has\(item\.findingRecordId\)/);
  assert.doesNotMatch(page, /Audit readiness does not yet expose a blocker-level record filter/);
  assert.match(landing, /Open findings requiring remediation/);
  assert.doesNotMatch(landing, /blocker filter unavailable/);
});

test('audit workspace uses responsive grids and keyboard-operable action selection', () => {
  const page = read('../frontend/src/pages/AuditReadiness.tsx');
  assert.match(page, /repeat\(auto-fit, minmax\(min\(100%, 420px\), 1fr\)\)/);
  assert.match(page, /aria-label="Search audits"/);
  assert.match(page, /role="button" tabIndex=\{0\}/);
  assert.match(page, /event\.key==='Enter'\|\|event\.key===' '/);
  assert.doesNotMatch(page, /gridTemplateColumns: 'repeat\(4, minmax\(0, 1fr\)\)'/);
});

test('audit workspace rejects stale state and verification outcomes', () => {
  const page = read('../frontend/src/pages/AuditReadiness.tsx');
  assert.match(page, /const \[stateWorkspaceId, setStateWorkspaceId\] = useState\(''\)/);
  assert.match(page, /const stateRequestSequence=useRef\(0\)/);
  assert.match(page, /const requestedWorkspaceId=currentWorkspaceIdRef\.current/);
  assert.match(page, /sequence!==stateRequestSequence\.current\|\|requestedWorkspaceId!==currentWorkspaceIdRef\.current/);
  assert.match(page, /const activeWorkspaceId=workspaceId\|\|''/);
  assert.match(page, /\[activeWorkspaceId, loadState\]/);
  assert.match(page, /setSelectedActionId\(actionFilter\)[\s\S]*\[actionFilter\]/);
  assert.match(page, /setVerificationEvidence\(\[\]\);setVerificationComments\(''\);setEntryKind\(null\);setBusyAction\(null\)/);
  assert.match(page, /const verificationSequence=useRef\(0\)/);
  assert.match(page, /const entrySequence=useRef\(0\)/);
  assert.match(page, /verificationSequence\.current\+=1;verificationLock\.current=false;entrySequence\.current\+=1/);
  assert.match(page, /if\(sequence===verificationSequence\.current&&requestedWorkspaceId===currentWorkspaceIdRef\.current\)await loadState\(\)/);
  assert.match(page, /if\(sequence===verificationSequence\.current&&requestedWorkspaceId===currentWorkspaceIdRef\.current\)setError/);
  assert.match(page, /const reviewedEntryKind=entryKind/);
  assert.match(page, /if\(sequence===entrySequence\.current&&requestedWorkspaceId===currentWorkspaceIdRef\.current\)await loadState\(\)/);
  assert.match(page, /stateWorkspaceId !== activeWorkspaceId/);
});

test('corrective action verification uses an accessible locked detail workflow', () => {
  const page = read('../frontend/src/pages/AuditReadiness.tsx');
  assert.match(page, /ref=\{actionDetailRef\} role="dialog" aria-modal="false" aria-labelledby="audit-action-detail-title"/);
  assert.match(page, /event\.key==='Escape'&&!busyAction&&!verificationLock\.current/);
  assert.match(page, /requestAnimationFrame\(\(\)=>actionTriggerRef\.current\?\.focus\(\)\)/);
  assert.match(page, /const verificationLock=useRef\(false\)/);
  assert.match(page, /if\(verificationLock\.current\)return/);
  assert.match(page, /verificationLock\.current=true/);
  assert.match(page, /if\(sequence===verificationSequence\.current\)\{verificationLock\.current=false/);
  assert.match(page, /if\(busyAction\|\|verificationLock\.current\)return/);
  assert.match(page, /<fieldset disabled=\{busyAction==='verification'\}/);
  assert.match(page, /AuditEvidenceSelector key=\{`\$\{activeWorkspaceId\}-\$\{selectedAction\.id\}`\}/);
  assert.match(page, /htmlFor="audit-verification-comments"[\s\S]*id="audit-verification-comments"/);
  assert.match(page, /disabled=\{busyAction==='verification'\}[\s\S]*closeAction/);
});

test('audit corrective action verification selects canonical workspace evidence', () => {
  const page = read('../frontend/src/pages/AuditReadiness.tsx');
  assert.match(page, /apiCall<ApiResponse<EvidenceItem\[\]>>\('\/api\/v1\/evidence'\)/);
  assert.match(page, /workspaceId !== currentWorkspace\.id/);
  assert.match(page, /type="checkbox" checked=\{value\.includes\(item\.id\)\}/);
  assert.match(page, /Metadata does not prove that a binary attachment is stored/);
  assert.doesNotMatch(page, /Evidence IDs \(comma separated\)/);
});

test('audit independent verification revalidates evidence in the transaction', () => {
  const repository = read('src/repositories/auditManagementRepo.ts');
  const decision = repository.slice(repository.indexOf('export async function decideCorrectiveActionVerification'), repository.indexOf('export async function createEvidenceRequest'));
  assert.match(decision, /SELECT id FROM evidence WHERE workspace_id=\$1 AND id::text=ANY\(\$2::text\[\]\)/);
  assert.match(decision, /evidence\.length!==new Set\(input\.evidenceIds\)\.size/);
  assert.match(decision, /One or more evidence records are unavailable in this workspace/);
  assert.match(decision, /await client\.query\('ROLLBACK'\)/);
});

test('audit verification requests cannot be overwritten while review is pending', () => {
  const repository = read('src/repositories/auditManagementRepo.ts');
  const submission = repository.slice(repository.indexOf('export async function submitCorrectiveActionForVerification'), repository.indexOf('export async function decideCorrectiveActionVerification'));
  assert.match(submission, /FOR UPDATE/);
  assert.match(submission, /assertActionSubmissionStatus\(action\.closure_status\)/);
});

test('audit entry blocks dismissal while saving and reflows narrow forms', () => {
  const modal = read('../frontend/src/components/AuditEntryModal.tsx');
  assert.match(modal, /const submitLock=useRef\(false\)/);
  assert.match(modal, /const submitSequence=useRef\(0\)/);
  assert.match(modal, /submitSequence\.current\+=1;submitLock\.current=false;setSaving\(false\)/);
  assert.match(modal, /const requestClose=\(\)=>\{if\(!saving&&!submitLock\.current\)onClose\(\);\};/);
  assert.match(modal, /<Modal[\s\S]*onClose=\{requestClose\}[\s\S]*accessibleDialog/);
  assert.match(modal, /onClick=\{requestClose\} disabled=\{saving\}/);
  assert.match(modal, /if\(submitLock\.current\)return;/);
  assert.match(modal, /if\(sequence===submitSequence\.current\)onClose\(\)/);
  assert.match(modal, /if\(sequence===submitSequence\.current\)\{submitLock\.current=false;setSaving\(false\);\}/);
  assert.match(modal, /aria-busy=\{saving\}/);
  assert.match(modal, /<fieldset disabled=\{saving\|\|!allowed\}/);
  assert.match(modal, /repeat\(auto-fit,minmax\(220px,1fr\)\)/);
});

test('audit mutation controls enforce effective frontend permissions', () => {
  const page = read('../frontend/src/pages/AuditReadiness.tsx');
  const modal = read('../frontend/src/components/AuditEntryModal.tsx');
  assert.match(page, /hasPermission\('Audits', 'create'\)/);
  assert.match(page, /hasPermission\('Audits', 'edit'\)/);
  assert.match(page, /hasPermission\('Audits', 'approve'\)/);
  assert.match(page, /const requiresEdit=reviewedEntryKind==='workpaper'\|\|reviewedEntryKind==='test';const allowed=requiresEdit\?canEditAudit:canCreateAudit/);
  assert.match(page, /runVerificationAction\('edit'/);
  assert.match(page, /runVerificationAction\('approve'/);
  assert.match(modal, /if\(!allowed\)\{setError/);
  assert.match(modal, /disabled=\{!allowed\|\|!canSave\|\|saving\}/);
});

test('audit workpaper intake uses the existing governed edit boundary', () => {
  const page = read('../frontend/src/pages/AuditReadiness.tsx');
  const modal = read('../frontend/src/components/AuditEntryModal.tsx');
  assert.match(page, /createAuditWorkpaper/);
  assert.match(page, /setEntryKind\('workpaper'\)/);
  assert.match(page, /entryKind==='workpaper'\|\|entryKind==='test'\?canEditAudit:canCreateAudit/);
  assert.match(page, /reviewedEntryKind==='workpaper'\)await createAuditWorkpaper\(payload\)/);
  assert.match(modal, /workpaper:\['engagementId','title','samplingNotes','notes','versionTag'\]/);
  assert.match(modal, /This records workpaper metadata and references only\. It does not upload or store a binary attachment\./);
  assert.doesNotMatch(modal, /attachments|reviewerSignoff/);
  const routes = read('src/routes/audit-readiness.ts');
  assert.match(routes, /normalizeAuditWorkpaperInput\(req\.body\)/);
});

test('audit entry retains rejected writes with an announced error', () => {
  const modal = read('../frontend/src/components/AuditEntryModal.tsx');
  assert.match(modal, /catch\(reason\)\{if\(sequence===submitSequence\.current\)setError\(/);
  assert.match(modal, /role="alert"/);
  assert.match(modal, /onClick=\{\(\)=>void submit\(\)\}/);
});

test('audit evidence requests select canonical workspace evidence metadata', () => {
  const modal = read('../frontend/src/components/AuditEntryModal.tsx');
  assert.match(modal, /apiCall<ApiResponse<EvidenceItem\[\]>>\('\/api\/v1\/evidence'\)/);
  assert.match(modal, /Search existing evidence/);
  assert.match(modal, /selectedEvidence\.includes\(item\.id\)/);
  assert.match(modal, /A metadata record does not prove that a binary attachment is stored/);
  assert.doesNotMatch(modal, /Existing evidence IDs \(optional\)/);
});

test('all audit writes and exports enforce explicit permissions', () => {
  const routes = read('src/routes/audit-readiness.ts');
  const mutations = [...routes.matchAll(/router\.post\([^\n]+/g)].map((match) => match[0]);
  mutations.forEach((route) => assert.match(route, /requirePermission\('Audits','(?:create|edit|approve)'\)/));
  assert.match(routes, /reports\/:reportType', requirePermission\('Audits','export'\)/);
});

test('audit entry routes validate required fields, workspace parents, and report types', () => {
  const routes = read('src/routes/audit-readiness.ts');
  assert.match(routes, /requireFields/);
  assert.match(routes, /invalidParent/);
  assert.match(routes, /listAnnualPlan\(workspaceId\)/);
  assert.match(routes, /listEngagements\(workspaceId\)/);
  assert.match(routes, /normalizeAuditFindingInput\(req\.body\)/);
  assert.match(routes, /normalizeAuditRecommendationInput\(req\.body\)/);
  assert.match(routes, /normalizeAuditCorrectiveActionInput\(req\.body\)/);
  assert.match(routes, /executive-summary.*findings.*corrective-actions.*framework-readiness/s);
  assert.match(routes, /INVALID_REPORT_TYPE/);
});

test('audit child creation atomically validates canonical workspace parents', () => {
  const repository = read('src/repositories/auditManagementRepo.ts');
  const relationships = [
    ['createEngagement', 'createWorkpaper', 'audit_plan_items'],
    ['createWorkpaper', 'createFinding', 'audit_engagements'],
    ['createFinding', 'createRecommendation', 'audit_engagements'],
    ['createRecommendation', 'createCorrectiveAction', 'audit_findings'],
    ['createCorrectiveAction', 'submitCorrectiveActionForVerification', 'audit_findings'],
    ['createEvidenceRequest', 'buildFrameworkReadiness', 'audit_engagements'],
  ] as const;

  relationships.forEach(([start, end, parentTable]) => {
    const operation = repository.slice(repository.indexOf(`export async function ${start}`), repository.indexOf(`export async function ${end}`));
    assert.match(operation, new RegExp(`FROM ${parentTable}`));
    assert.match(operation, /WHERE workspace_id = \$2 AND id = \$3/);
    assert.match(operation, /AuditParentUnavailableError/);
  });
});

test('audit parent races return a bounded unavailable-link response', () => {
  const routes = read('src/routes/audit-readiness.ts');
  assert.match(routes, /error instanceof auditRepo\.AuditParentUnavailableError/);
  assert.match(routes, /INVALID_LINK_TARGET/);
  assert.equal([...routes.matchAll(/createWithValidParent\(res/g)].length, 6);
});

test('legacy readiness endpoints use canonical workspace readiness records', () => {
  const repository = read('src/repositories/auditManagementRepo.ts');
  const service = read('src/services/auditManagementService.ts');

  assert.match(repository, /FROM readiness_areas[\s\S]*WHERE workspace_id = \$1/);
  assert.match(repository, /JOIN readiness_areas ra ON ra\.id = ri\.area_id AND ra\.workspace_id = ri\.workspace_id/);
  assert.match(repository, /WHERE ri\.workspace_id = \$1 AND \(\$2::text IS NULL OR ra\.framework = \$2\)/);
  assert.match(service, /auditRepo\.listReadinessAreas\(workspaceId/);
  assert.match(service, /auditRepo\.listReadinessItems\(workspaceId/);
  assert.doesNotMatch(service, /findings\.slice|index % Math\.max|area\?\.id \|\| 'general'/);
});

test('audit reporting advertises only implemented views without inferred approval', () => {
  const repository = read('src/repositories/auditManagementRepo.ts');
  const routes = read('src/routes/audit-readiness.ts');
  const page = read('../frontend/src/pages/AuditReadiness.tsx');

  assert.match(routes, /executive-summary.*findings.*corrective-actions.*framework-readiness/s);
  assert.match(repository, /availableReports: \['Executive Summary', 'Finding Register', 'Corrective Action Report', 'Framework Readiness'\]/);
  assert.match(repository, /boardPackStatus: 'Not assessed'/);
  assert.match(repository, /certificationStatus: 'Not assessed'/);
  assert.doesNotMatch(repository, /'Board Audit Pack'|'Certification Report'|'Supplier Audit Report'/);
  assert.match(page, /do not prove board approval, certification, distribution, or a saved report snapshot/);
});
