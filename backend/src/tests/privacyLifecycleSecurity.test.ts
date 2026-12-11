import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('privacy reads are non-mutating and do not seed fabricated defaults', () => {
  const repository = read('src/repositories/privacyRepo.ts');
  assert.doesNotMatch(repository, /seedPrivacyDefaults/);
  const stateSource = repository.slice(repository.indexOf('export async function getPrivacyState'));
  assert.doesNotMatch(stateSource, /INSERT INTO|createDpiaRecord|createDataInventoryRecord/);
});

test('privacy workspace and classification reads reject stale responses', () => {
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  assert.match(page, /const \{ currentWorkspace \} = useWorkspace\(\)/);
  assert.match(page, /const stateRequestSequence = useRef\(0\)/);
  assert.match(page, /const classificationRequestSequence = useRef\(0\)/);
  assert.match(page, /if \(stateWorkspaceIdRef\.current !== requestedWorkspaceId\) setState\(null\)/);
  assert.match(page, /requestedWorkspaceId !== currentWorkspaceIdRef\.current/);
  assert.match(page, /\[currentWorkspace\.id, loadState\]/);
  assert.match(page, /stateWorkspaceId !== currentWorkspace\.id/);
  assert.match(page, /selectedInventoryIdRef\.current === record\.id/);
  assert.match(page, /setSelectedInventory\(null\)/);
  assert.match(page, /setDpiaHistory\(\{\}\)/);
  assert.match(page, /const closeClassification = \(\) => \{\s*classificationRequestSequence\.current\+\+/);
  assert.match(page, /onClose=\{closeClassification\}/);
  assert.match(page, /PrivacyClassificationModal key=\{`\$\{currentWorkspace\.id\}-\$\{selectedInventory\?\.id \|\| 'closed'\}`\}/);
});

test('privacy actions and DPIA decisions reject stale workspace completion', () => {
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  assert.match(page, /const actionSequence = useRef\(0\)/);
  assert.match(page, /actionSequence\.current\+\+;\s*actionLock\.current = false;\s*setWorking\(null\)/);
  assert.match(page, /const handleAction = async <T,>/);
  assert.match(page, /const operation = \+\+actionSequence\.current/);
  assert.match(page, /if \(operation !== actionSequence\.current\) return;\s*onSuccess\?\.\(result\)/);
  assert.match(page, /if \(operation === actionSequence\.current\) \{\s*actionLock\.current = false;\s*setWorking\(null\)/);
  assert.match(page, /const reviewedDpiaId = rejectingDpia\.id/);
  assert.match(page, /const reviewedRationale = rejectionRationale\.trim\(\)/);
  assert.match(page, /\(history\) => setDpiaHistory/);
});

test('DPIA links and lifecycle operations are workspace scoped and permission protected', () => {
  const repository = read('src/repositories/privacyRepo.ts');
  const routes = read('src/routes/privacy.ts');
  assert.match(routes, /evidence: req\.body\?\.linkedEvidenceIds/);
  assert.match(routes, /requirePermission\('Risks', 'edit'\)/);
  assert.match(routes, /requirePermission\('Risks', 'approve'\)/);
  assert.match(repository, /normalizeDpiaDraft\(input\)/);
  assert.match(repository, /privacy_dpia_events WHERE workspace_id=\$1 AND dpia_id=\$2/);
  assert.match(repository, /privacy_dpias WHERE workspace_id=\$1 AND id=\$2/);
});

test('DPIA lifecycle decisions revalidate locked state and append history atomically', () => {
  const repository = read('src/repositories/privacyRepo.ts');
  const lifecycle = repository.slice(repository.indexOf('export async function submitDpia'), repository.indexOf('export async function createPrivacyRiskRecord'));
  assert.match(lifecycle, /await pool\.connect\(\)/);
  assert.equal((lifecycle.match(/client\.query\('BEGIN'\)/g) || []).length, 2);
  assert.equal((lifecycle.match(/FOR UPDATE/g) || []).length, 2);
  assert.match(lifecycle, /assertDpiaSubmission\(locked\.approvalStatus, locked\.linkedEvidenceIds\)/);
  assert.match(lifecycle, /assertDpiaDecision\(locked\.approvalStatus, locked\.createdBy, actorId\)/);
  assert.equal((lifecycle.match(/INSERT INTO privacy_dpia_events/g) || []).length, 2);
  assert.equal((lifecycle.match(/client\.query\('COMMIT'\)/g) || []).length, 2);
  assert.equal((lifecycle.match(/client\.query\('ROLLBACK'\)/g) || []).length, 4);
});

test('DPIA review UI fails closed when creator provenance or reviewer independence is unavailable', async () => {
  const page = await read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  assert.match(page, /const missingCreator = !item\.createdBy/);
  assert.match(page, /const decisionBlocked = missingCreator \|\| isCreator/);
  assert.match(page, /Decision unavailable: creator provenance not recorded/);
  assert.match(page, /Independent review required/);
  assert.match(page, /disabled=\{Boolean\(working\) \|\| decisionBlocked \|\| !can\('Risks', 'approve'\)\}/);
  assert.match(page, /title=\{!can\('Risks', 'approve'\) \? permissionTitle : decisionTitle\}/);
});

test('DPIA cards use explicit actions instead of nested interactive card controls', async () => {
  const page = await read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  const workbench = page.slice(page.indexOf('title="DPIA Workbench"'), page.indexOf('selectedDpia ?'));
  assert.match(workbench, />View details<\/Button>/);
  assert.doesNotMatch(workbench, /<Card role="button"/);
  assert.doesNotMatch(workbench, /tabIndex=\{0\}/);
});

test('privacy report summaries derive from current workspace state', () => {
  const repository = read('src/repositories/privacyRepo.ts');
  const routes = read('src/routes/privacy.ts');
  const reportRules = read('src/services/privacyReportRules.ts');
  assert.match(routes, /const state = await getPrivacyState\(getWorkspaceId\(req\)\)/);
  assert.match(repository, /normalizePrivacyReportSnapshot\(input\.report\)/);
  assert.doesNotMatch(repository, /export async function createPrivacyReportRecord/);
  assert.match(routes, /buildPrivacyReportSummary\(reportType, state\)/);
  assert.match(reportRules, /No distribution or approval is implied/);
  assert.doesNotMatch(routes, /Privacy program posture refreshed/);
});

test('privacy lifecycle migration is additive and constrains approval status', () => {
  const migration = read('sql/migrations/20261124-privacy-dpia-lifecycle.sql');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS privacy_dpia_events/);
  assert.match(migration, /linked_evidence_ids JSONB/);
  assert.match(migration, /approval_status IN \('draft', 'in_review', 'approved', 'rejected'\)/);
  assert.doesNotMatch(migration, /DROP TABLE|DROP COLUMN|TRUNCATE/i);
});

test('DPIA rejection requires rationale in an accessible reviewed dialog', () => {
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  assert.doesNotMatch(page, /window\.(prompt|alert|confirm)/);
  assert.match(page, /title="Reject DPIA"/);
  assert.match(page, /A rejection rationale is required/);
  assert.match(page, /The decision will be retained in DPIA history/);
  assert.match(page, /role="alert"/);
  assert.match(page, /const actionLock = useRef\(false\)/);
  assert.match(page, /const handleAction = [\s\S]*if \(actionLock\.current\) return;[\s\S]*actionLock\.current = true;[\s\S]*actionLock\.current = false;/);
  assert.match(page, /const rejectDpia = [\s\S]*if \(actionLock\.current\) return;[\s\S]*actionLock\.current = true;[\s\S]*actionLock\.current = false;/);
  assert.match(page, /const openDpiaRejection = [\s\S]*if \(working \|\| actionLock\.current\) return;/);
  assert.match(page, /const closeDpiaRejection = [\s\S]*if \(working \|\| actionLock\.current\) return;/);
  assert.match(page, /onClose=\{closeDpiaRejection\}/);
  assert.match(page, /onClick=\{closeDpiaRejection\} disabled=\{Boolean\(working\)\}/);
  assert.match(page, /<fieldset disabled=\{Boolean\(working\)\} aria-busy=\{Boolean\(working\)\}/);
});

test('data inventory and RoPA entry use governed persisted workflows', () => {
  const repository = read('src/repositories/privacyRepo.ts');
  const routes = read('src/routes/privacy.ts');
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  const modal = read('../frontend/src/components/PrivacyRegisterModal.tsx');
  assert.match(routes, /router\.post\('\/data-inventory', requirePermission\('Reports', 'create'\)/);
  assert.match(routes, /router\.post\('\/ropa', requirePermission\('Reports', 'create'\)/);
  assert.match(repository, /normalizeDataInventoryIntake\(input\)/);
  assert.match(repository, /normalizeRopaIntake\(input\)/);
  assert.match(routes, /required\.some\(\(field\) => !String\(req\.body\?\.\[field\]/);
  assert.match(page, /createDataInventoryEntry\(draft\)/);
  assert.match(page, /createRopaEntry\(draft\)/);
  assert.match(page, /setRegisterEntry\('inventory'\)/);
  assert.match(page, /setRegisterEntry\('ropa'\)/);
  assert.match(modal, /Asset ID, name, owner, system, data category, classification, retention requirement, legal basis, scope, and rationale are required/);
  assert.match(modal, /Processing activity, purpose, legal basis, and retention period are required/);
  assert.doesNotMatch(modal, /Math\.random|sample|demo/i);
});

test('DSAR intake is persisted, permission protected and validated', () => {
  const routes = read('src/routes/privacy.ts');
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  const modal = read('../frontend/src/components/PrivacyRegisterModal.tsx');
  assert.match(routes, /router\.post\('\/dsars', requirePermission\('Users', 'edit'\)/);
  assert.match(routes, /validRequestTypes\.includes\(req\.body\.requestType\)/);
  assert.match(routes, /Date\.parse\(req\.body\.dueDate\)/);
  assert.match(page, /createDsarEntry\(draft\)/);
  assert.match(page, /setRegisterEntry\('dsar'\)/);
  assert.match(modal, /status: 'submitted', evidence: \[\]/);
  assert.match(modal, /Request ID, request type, data subject, owner, and due date are required/);
});

test('DSAR lifecycle is permission protected, reviewed and evidence backed', () => {
  const routes = read('src/routes/privacy.ts');
  const api = read('../frontend/src/lib/api.ts');
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  assert.match(routes, /router\.post\('\/dsars\/:id\/transition', requirePermission\('Users', 'edit'\)/);
  assert.match(routes, /transitionDsarRecord\(getWorkspaceId\(req\), req\.params\.id, action, req\.body\?\.evidence, req\.authUser!\.userId, req\.body\?\.rationale\)/);
  assert.match(routes, /targetType: 'privacy_dsar'/);
  assert.match(api, /transitionDsarEntry[\s\S]*apiCall[\s\S]*\/privacy\/dsars\/\$\{encodeURIComponent\(id\)\}\/transition/);
  assert.match(page, /openDsarTransition\(item, item\.status === 'submitted' \? 'start' : 'complete'\)/);
  assert.match(page, /At least one evidence reference is required to complete a DSAR/);
  assert.match(page, /Completion time and SLA outcome are calculated by the server/);
  assert.match(page, /References metadata only; this does not upload or verify a binary attachment/);
  assert.match(page, /I confirm this lifecycle change reflects the reviewed request record/);
  assert.match(page, /Reject Request/);
  assert.match(page, /Rejection rationale must be between 10 and 1000 characters/);
  assert.match(page, /Rejection is terminal and retains the reviewer, time, and rationale/);
  assert.match(page, /This does not notify the data subject/);
  assert.match(routes, /DSAR action must be start, complete, or reject/);
  assert.match(routes, /DSAR rejection recorded with reviewed rationale and actor provenance/);
  assert.match(routes, /router\.get\('\/dsars\/:id\/history', requirePermission\('Users', 'view'\)/);
  assert.match(api, /fetchDsarHistory[\s\S]*\/privacy\/dsars\/\$\{encodeURIComponent\(id\)\}\/history/);
  assert.match(page, /View History/);
  assert.match(page, /No lifecycle events are recorded\. This may be a legacy request created before governed history was enabled/);
  assert.match(page, /dsarHistoryRequestSequence/);
});

test('privacy breach intake records facts without claiming notification delivery', () => {
  const routes = read('src/routes/privacy.ts');
  const repository = read('src/repositories/privacyRepo.ts');
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  const modal = read('../frontend/src/components/PrivacyRegisterModal.tsx');
  assert.match(routes, /router\.post\('\/breaches', requirePermission\('Audits', 'create'\)/);
  assert.match(routes, /Affected counts must be non-negative whole numbers/);
  assert.match(routes, /Notification status must be required or not_required at intake/);
  assert.match(repository, /normalizePrivacyBreachIntake\(input\)/);
  assert.match(page, /createPrivacyBreachEntry\(draft\)/);
  assert.match(page, /setRegisterEntry\('breach'\)/);
  assert.match(modal, /status: 'open'/);
  assert.match(modal, /does not send or confirm a regulator or customer notification/);
  assert.doesNotMatch(modal, /<option value="sent">/);
});

test('retention intake creates a planned schedule without claiming disposal', () => {
  const routes = read('src/routes/privacy.ts');
  const repository = read('src/repositories/privacyRepo.ts');
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  const modal = read('../frontend/src/components/PrivacyRegisterModal.tsx');
  assert.match(routes, /router\.post\('\/retention', requirePermission\('Policies', 'edit'\)/);
  assert.match(routes, /New retention schedules must begin in planned archive and disposal states/);
  assert.match(repository, /normalizeRetentionIntake\(input\)/);
  assert.match(page, /createRetentionEntry\(draft\)/);
  assert.match(page, /setRegisterEntry\('retention'\)/);
  assert.match(modal, /archiveStatus: 'planned', disposalStatus: 'planned'/);
  assert.match(modal, /does not archive, delete, or dispose of data automatically/);
});

test('transfer intake records safeguards without implying legal approval', () => {
  const routes = read('src/routes/privacy.ts');
  const repository = read('src/repositories/privacyRepo.ts');
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  const modal = read('../frontend/src/components/PrivacyRegisterModal.tsx');
  assert.match(routes, /router\.post\('\/transfers', requirePermission\('Vendors', 'assign'\)/);
  assert.match(routes, /Transfer safeguard indicators must be explicit boolean values/);
  assert.match(repository, /normalizeTransferIntake\(input\)/);
  assert.match(page, /createTransferEntry\(draft\)/);
  assert.match(page, /setRegisterEntry\('transfer'\)/);
  assert.match(modal, /does not verify legal adequacy or approve the transfer/);
});

test('consent intake requires evidence without claiming independent verification', () => {
  const repository = read('src/repositories/privacyRepo.ts');
  const routes = read('src/routes/privacy.ts');
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  const modal = read('../frontend/src/components/PrivacyRegisterModal.tsx');
  assert.match(routes, /router\.post\('\/consents', requirePermission\('Users', 'edit'\)/);
  assert.match(routes, /New consent records must begin in granted status/);
  assert.match(repository, /normalizeConsentIntake\(input\)/);
  assert.match(routes, /Consent history is system-managed and must be empty at intake/);
  assert.match(page, /createConsentEntry\(draft\)/);
  assert.match(page, /setRegisterEntry\('consent'\)/);
  assert.match(modal, /status: 'granted', evidence: consent\.evidence\.trim\(\), consentHistory: \[\]/);
  assert.match(modal, /does not upload an attachment or independently verify that consent is valid/);
});

test('consent decisions use reviewed evidence-backed lifecycle and canonical activity', () => {
  const routes = read('src/routes/privacy.ts');
  const api = read('../frontend/src/lib/api.ts');
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  assert.match(routes, /router\.post\('\/consents\/:id\/decision', requirePermission\('Users', 'edit'\)/);
  assert.match(routes, /router\.post\('\/consents\/:id\/withdraw', requirePermission\('Users', 'edit'\)/);
  assert.match(routes, /decideConsentRecord\(getWorkspaceId\(req\), req\.params\.id, action, req\.authUser!\.userId/);
  assert.match(routes, /Consent withdrawn.*Consent renewed/s);
  assert.match(routes, /targetType: 'privacy_consent'/);
  assert.match(api, /decideConsentEntry[\s\S]*\/privacy\/consents\/\$\{encodeURIComponent\(id\)\}\/decision/);
  assert.match(api, /fetchConsentDecisionHistory/);
  assert.match(page, /openConsentDecision\(item, 'withdraw'\)/);
  assert.match(page, /Renew Consent/);
  assert.match(page, /Decision rationale/);
  assert.match(page, /minLength=\{10\} maxLength=\{1000\}/);
  assert.match(page, /I confirm this decision reflects a reviewed consent instruction/);
  assert.match(page, /does not independently verify the data subject decision/);
});

test('processor intake starts unassessed without inferred assurance', () => {
  const routes = read('src/routes/privacy.ts');
  const repository = read('src/repositories/privacyRepo.ts');
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  const modal = read('../frontend/src/components/PrivacyRegisterModal.tsx');
  assert.match(routes, /router\.post\('\/third-parties', requirePermission\('Vendors', 'assign'\)/);
  assert.match(routes, /New processor records must begin unassessed without inferred clauses, incidents, or compliance results/);
  assert.match(repository, /normalizeThirdPartyPrivacyIntake\(input\)/);
  assert.match(page, /createThirdPartyPrivacyEntry\(draft\)/);
  assert.match(page, /setRegisterEntry\('processor'\)/);
  assert.match(modal, /privacyAssessmentStatus: 'planned', dpaStatus: 'watch', complianceRating: 0, privacyIncidentCount: 0, contractClauses: \[\]/);
  assert.match(modal, /No contract clauses, incidents, compliance rating, or completed due diligence are inferred/);
});

test('data governance intake records ownership without inferred quality', () => {
  const routes = read('src/routes/privacy.ts');
  const repository = read('src/repositories/privacyRepo.ts');
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  const modal = read('../frontend/src/components/PrivacyRegisterModal.tsx');
  assert.match(routes, /router\.post\('\/governance', requirePermission\('Policies', 'edit'\)/);
  assert.match(routes, /New governance records must begin planned with an unscored data quality result/);
  assert.match(repository, /normalizeDataGovernanceIntake\(input\)/);
  assert.match(page, /createDataGovernanceEntry\(draft\)/);
  assert.match(page, /setRegisterEntry\('governance'\)/);
  assert.match(modal, /dataQualityScore: 0, status: 'planned'/);
  assert.match(modal, /Data quality remains unscored until measured through an approved assessment/);
});

test('privacy intelligence failures remain explicit and do not imply a posture', () => {
  const page = read('../frontend/src/pages/DataProtection.tsx');
  assert.match(page, /Privacy posture summary is unavailable/);
  assert.match(page, /No privacy posture or recommendation has been inferred/);
  assert.match(page, /role="alert"/);
  assert.match(page, /aria-label="Ask the privacy assistant"/);
  assert.match(page, /const askLock = useRef\(false\)/);
  assert.match(page, /if \(!question\.trim\(\) \|\| askLock\.current\) return/);
  assert.match(page, /const userQuestion = question\.trim\(\);[\s\S]*askLock\.current = true/);
  assert.match(page, /askLock\.current = false/);
  assert.match(page, /disabled=\{askingQuestion\}/);
  assert.match(page, /aria-busy=\{askingQuestion\}/);
  assert.match(page, /No answer was generated/);
  assert.doesNotMatch(page, /console\.error\('Failed to fetch AI summary/);
});

test('data protection report and assistant reject stale workspace responses', () => {
  const page = read('../frontend/src/pages/DataProtection.tsx');
  assert.match(page, /const \{ currentWorkspace \}=useWorkspace\(\)/);
  assert.match(page, /const reportRequestSequence=useRef\(0\)/);
  assert.match(page, /workspaceId===workspaceIdRef\.current/);
  assert.match(page, /<AIAssistantPanel workspaceId=\{currentWorkspace\.id\}\/>/);
  assert.match(page, /const summaryRequestSequence=useRef\(0\),askRequestSequence=useRef\(0\)/);
  assert.match(page, /requestedWorkspaceId!==workspaceIdRef\.current/);
  assert.match(page, /const sequence=\+\+askRequestSequence\.current,requestedWorkspaceId=workspaceId/);
  assert.match(page, /if\(mountedRef\.current&&sequence===askRequestSequence\.current\)\{askLock\.current = false;setAskingQuestion\(false\);\}/);
  assert.match(page, /useEffect\(\(\)=>\(\)=>\{mountedRef\.current=false;\},\[\]\)/);
  assert.match(page, /!mountedRef\.current\|\|sequence!==summaryRequestSequence\.current/);
});

test('privacy audit intake creates a plan without fabricated results', () => {
  const repository = read('src/repositories/privacyRepo.ts');
  const routes = read('src/routes/privacy.ts');
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  const modal = read('../frontend/src/components/PrivacyRegisterModal.tsx');
  assert.match(routes, /router\.post\('\/audits', requirePermission\('Audits', 'create'\)/);
  assert.match(routes, /New privacy audits must begin planned without findings or recommendations/);
  assert.match(repository, /normalizePrivacyAuditIntake\(input\)/);
  assert.match(page, /createPrivacyAuditEntry\(draft\)/);
  assert.match(page, /setRegisterEntry\('audit'\)/);
  assert.match(modal, /status: 'planned', findingsCount: 0, recommendationsCount: 0/);
  assert.match(modal, /does not execute the audit or assert assurance/);
});

test('privacy risk intake begins identified without fabricated scoring or links', () => {
  const repository = read('src/repositories/privacyRepo.ts');
  const routes = read('src/routes/privacy.ts');
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  const modal = read('../frontend/src/components/PrivacyRegisterModal.tsx');
  assert.match(routes, /router\.post\('\/risks', requirePermission\('Risks', 'create'\)/);
  assert.match(routes, /New privacy risks must begin identified, unscored, and without an inferred enterprise-risk link/);
  assert.match(repository, /normalizePrivacyRiskIntake\(input\)/);
  assert.match(page, /createPrivacyRiskEntry\(draft\)/);
  assert.match(page, /setRegisterEntry\('risk'\)/);
  assert.match(modal, /status: 'identified', riskScore: 0, linkedEnterpriseRiskId: null/);
  assert.match(modal, /Proposed mitigation is not evidence of treatment completion/);
});

test('discovery intake registers scope without claiming an automated scan', () => {
  const repository = read('src/repositories/privacyRepo.ts');
  const routes = read('src/routes/privacy.ts');
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  const modal = read('../frontend/src/components/PrivacyRegisterModal.tsx');
  assert.match(routes, /router\.post\('\/discovery', requirePermission\('Reports', 'create'\)/);
  assert.match(routes, /New discovery scopes must begin planned without inferred locations or data flows/);
  assert.match(repository, /normalizeDataDiscoveryIntake\(input\)/);
  assert.match(page, /createDataDiscoveryEntry\(draft\)/);
  assert.match(page, /setRegisterEntry\('discovery'\)/);
  assert.match(page, /Register Discovery Scope/);
  assert.match(modal, /piiLocations: \[\], sensitiveDataLocations: \[\], dataFlowMapping: \[\], status: 'planned'/);
  assert.match(modal, /does not scan the repository or infer PII locations/);
});

test('privacy lineage intake is accessible and records only reviewed flow context', () => {
  const api = read('../frontend/src/lib/api.ts');
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  const modal = read('../frontend/src/components/PrivacyRegisterModal.tsx');
  assert.match(api, /createDataLineageEntry[\s\S]*apiCall[\s\S]*\/privacy\/lineage/);
  assert.match(page, /setRegisterEntry\('lineage'\)/);
  assert.match(page, /Record Lineage/);
  assert.match(page, /onLineage=\{addLineage\}/);
  for (const field of ['lineageName', 'source', 'transformation', 'processing', 'storage', 'sharing', 'retention', 'disposal']) {
    assert.match(modal, new RegExp(`'${field}'`));
  }
  assert.match(modal, /Record reviewed lineage facts only/);
  assert.match(modal, /does not discover, monitor, or infer data movement/);
});

test('privacy quality intake submits bounded dimensions without a caller score', () => {
  const api = read('../frontend/src/lib/api.ts');
  const page = read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  const modal = read('../frontend/src/components/PrivacyRegisterModal.tsx');
  assert.match(api, /createDataQualityEntry[\s\S]*apiCall[\s\S]*\/privacy\/quality/);
  assert.match(page, /setRegisterEntry\('quality'\)/);
  assert.match(page, /Record Quality Assessment/);
  assert.match(page, /onQuality=\{addQuality\}/);
  assert.match(modal, /type="number" min="0" max="100" step="1"/);
  assert.match(modal, /Every quality dimension must be a number from 0 to 100/);
  const qualitySubmission = modal.slice(modal.indexOf("kind === 'quality') await onQuality"), modal.indexOf("kind === 'audit') await onAudit"));
  assert.doesNotMatch(qualitySubmission, /qualityScore/);
  assert.match(modal, /server calculates the aggregate score/);
  assert.match(modal, /planned assessment does not prove remediation completion/);
});

test('privacy entry dialogs prevent dismissal while saving and use responsive DPIA fields', async () => {
  const registerModal = await read('../frontend/src/components/PrivacyRegisterModal.tsx');
  const dpiaModal = await read('../frontend/src/components/PrivacyDpiaModal.tsx');
  for (const modal of [registerModal, dpiaModal]) {
    assert.match(modal, /const requestClose = \(\) => \{ if \(!saving && !submitLock\.current\) onClose\(\); \}/);
    assert.match(modal, /<Modal accessibleDialog[\s\S]*onClose=\{requestClose\}/);
    assert.match(modal, /onClick=\{requestClose\} disabled=\{saving\}/);
  }
  assert.match(dpiaModal, /repeat\(auto-fit, minmax\(220px, 1fr\)\)/);
  assert.match(dpiaModal, /repeat\(auto-fit, minmax\(150px, 1fr\)\)/);
});

test('privacy inventory entry remounts canonical relationship selection per workspace', async () => {
  const page = await read('../frontend/src/pages/PrivacyDataGovernance.tsx');
  const modal = await read('../frontend/src/components/PrivacyRegisterModal.tsx');
  const selector = await read('../frontend/src/components/PrivacyCanonicalLinkSelector.tsx');
  assert.match(page, /<PrivacyRegisterModal key=\{`\$\{currentWorkspace\.id\}-\$\{registerEntry \|\| 'closed'\}`\}/);
  assert.match(modal, /<PrivacyCanonicalLinkSelector active=\{kind === 'inventory'\}/);
  assert.match(selector, /return \(\) => \{ requestSequence\.current \+= 1; \}/);
  assert.match(selector, /Existing selections are retained/);
});

test('DPIA drafts select canonical workspace links across governed modules', async () => {
  const modal = await read('../frontend/src/components/PrivacyDpiaModal.tsx');
  for (const route of ['/api/v1/risks', '/api/v1/controls', '/api/v1/assets', '/api/v1/ai-governance/state', '/api/v1/vendors', '/api/v1/evidence']) assert.match(modal, new RegExp(route.replaceAll('/', '\\/')));
  assert.match(modal, /Promise\.allSettled\(requests\)/);
  assert.match(modal, /Evidence metadata does not prove that a binary attachment is stored/);
  assert.match(modal, /toggleLink\(field,item\.id\)/);
  assert.doesNotMatch(modal, /Comma-separated existing IDs/);
});

test('privacy mutation dialogs lock captured values during persistence', async () => {
  const registerModal = await read('../frontend/src/components/PrivacyRegisterModal.tsx');
  const dpiaModal = await read('../frontend/src/components/PrivacyDpiaModal.tsx');
  const classificationModal = await read('../frontend/src/components/PrivacyClassificationModal.tsx');
  for (const modal of [registerModal, dpiaModal, classificationModal]) {
    assert.match(modal, /const submitLock = useRef\(false\)/);
    assert.match(modal, /if \(submitLock\.current\) return;/);
    assert.match(modal, /submitLock\.current = false/);
    assert.match(modal, /onClose=\{requestClose\}/);
  }
  assert.match(registerModal, /<fieldset disabled=\{saving \|\| !canSubmit\} aria-busy=\{saving\}/);
  assert.match(dpiaModal, /<fieldset disabled=\{saving\} aria-busy=\{saving\}/);
  assert.match(classificationModal, /<fieldset disabled=\{saving\} aria-busy=\{saving\}/);
});
