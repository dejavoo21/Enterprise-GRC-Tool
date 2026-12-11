import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('AI Governance state reads do not seed tenant records', () => {
  const service = read('src/services/aiGovernanceService.ts');
  const repository = read('src/repositories/aiGovernanceRepo.ts');
  const stateSource = service.slice(service.indexOf('export async function getAiGovernanceState'), service.indexOf('export async function createAiSystem'));
  assert.doesNotMatch(stateSource, /seedAiGovernanceDefaults|createAiSystem|INSERT INTO/);
  assert.doesNotMatch(repository, /seedAiGovernanceDefaults/);
});

test('AI Governance workspace and model history reads reject stale responses', () => {
  const page = read('../frontend/src/pages/AiGovernance.tsx');
  assert.match(page, /const \{ currentWorkspace \} = useWorkspace\(\)/);
  assert.match(page, /const stateRequestSequence = useRef\(0\)/);
  assert.match(page, /const modelHistoryRequestSequence = useRef\(0\)/);
  assert.match(page, /requestedWorkspaceId !== currentWorkspaceIdRef\.current/);
  assert.match(page, /if \(stateWorkspaceIdRef\.current !== requestedWorkspaceId\) setState\(null\)/);
  assert.match(page, /\[currentWorkspace\.id, loadState\]/);
  assert.match(page, /stateWorkspaceId !== currentWorkspace\.id/);
  assert.match(page, /setSelectedSystem\(null\)/);
  assert.match(page, /setModelHistory\(\{\}\)/);
  assert.match(page, /sequence === modelHistoryRequestSequence\.current && requestedWorkspaceId === currentWorkspaceIdRef\.current/);
  assert.match(page, /return operation === actionSequence\.current && requestedWorkspaceId === currentWorkspaceIdRef\.current/);
  assert.match(page, /if \(operation === actionSequence\.current && requestedWorkspaceId === currentWorkspaceIdRef\.current\) \{\s*setError/);
});

test('AI Governance actions retain operation ownership across workspace changes', () => {
  const page = read('../frontend/src/pages/AiGovernance.tsx');
  assert.match(page, /const actionSequence = useRef\(0\)/);
  assert.match(page, /actionSequence\.current\+\+;\s*actionLock\.current = false;\s*setWorking\(null\)/);
  assert.match(page, /const operation = \+\+actionSequence\.current/);
  assert.match(page, /if \(operation !== actionSequence\.current \|\| requestedWorkspaceId !== currentWorkspaceIdRef\.current\) return false/);
  assert.match(page, /if \(operation === actionSequence\.current\) \{\s*actionLock\.current = false;\s*setWorking\(null\)/);
});

test('AI Governance page does not expose sample-data write actions', () => {
  const page = read('../frontend/src/pages/AiGovernance.tsx');
  assert.doesNotMatch(page, /addSample|AI Due Diligence Copilot|Prompt injection attempt/);
  assert.match(page, /Enter reviewed values from authorised governance evidence/);
  assert.match(page, /does not calculate these values from live AI monitoring or provider telemetry/);
  assert.match(page, /does not claim live AI app usage, sensitive-data movement, endpoint telemetry, automated blocking/);
});

test('AI inventory unifies only persisted provider, assessment, incident and linked-record context', () => {
  const page = read('../frontend/src/pages/AiGovernance.tsx');
  assert.match(page, /Filter AI inventory by provider/);
  assert.match(page, /selectedAssessments/);
  assert.match(page, /selectedIncidents/);
  assert.match(page, /selectedProviders/);
  assert.match(page, /\/risks\?search=/);
  assert.match(page, /\/controls\?search=/);
  assert.match(page, /\/evidence\?search=/);
  assert.match(page, /RACI and SoA context/);
});

test('AI Governance mutations retain explicit module permissions and workspace link validation', () => {
  const routes = read('src/routes/aiGovernance.ts');
  const service = read('src/services/aiGovernanceService.ts');
  assert.match(routes, /requirePermission\('AI', 'create'\)/);
  assert.match(routes, /models\/:id\/decision', requirePermission\('AI', 'approve'\)/);
  assert.match(routes, /inventory\/:id\/decision', requirePermission\('AI', 'approve'\)/);
  assert.match(routes, /assessments\/:id\/decision', requirePermission\('AI', 'approve'\)/);
  assert.match(routes, /controls\/:id\/status', requirePermission\('AI', 'edit'\)/);
  assert.match(routes, /incidents\/:id\/status', requirePermission\('AI', 'edit'\)/);
  assert.match(routes, /requirePermission\('AI', 'export'\)/);
  assert.match(service, /assertWorkspaceLinks\(workspaceId/);
});

test('AI Governance actions consume their exact effective permissions', () => {
  const page = read('../frontend/src/pages/AiGovernance.tsx');
  const modal = read('../frontend/src/components/AiGovernanceEntryModal.tsx');
  for (const permission of ['create', 'edit', 'approve', 'assign', 'configure', 'export']) {
    assert.match(page, new RegExp(`hasPermission\\('AI', '${permission}'\\)`));
  }
  assert.match(page, /const permitted = action === 'submit' \? canEditAi : canApproveAi/);
  assert.match(page, /action === 'approved' \|\| action === 'rejected' \? canApproveAi : canEditAi/);
  assert.match(page, /if \(!canConfigureAi\) throw new Error/);
  assert.match(page, /if \(!canExportAi\) throw new Error/);
  assert.match(page, /if \(!permission\.allowed\) throw new Error\(permission\.message\)/);
  assert.match(modal, /if \(!allowed\) return setError/);
  assert.match(modal, /disabled=\{saving \|\| !allowed\}/);
});

test('AI lifecycle updates remain workspace scoped', () => {
  const repository = read('src/repositories/aiGovernanceRepo.ts');
  assert.match(repository, /type AiLifecycleTable = 'ai_risk_assessments' \| 'ai_controls' \| 'ai_incidents'/);
  assert.match(repository, /SELECT \* FROM \$\{table\} WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(repository, /UPDATE \$\{table\} SET status=\$3,updated_at=NOW\(\) WHERE workspace_id=\$1 AND id=\$2 RETURNING \*/);
  assert.match(repository, /assertAssessmentTransition\(current, next, next === 'approved' \|\| next === 'rejected'\)/);
  assert.match(repository, /transitionAiRecord\('ai_controls', workspaceId, id, status, mapControl, assertControlTransition\)/);
  assert.match(repository, /transitionAiRecord\('ai_incidents', workspaceId, id, status, mapIncident, assertIncidentTransition\)/);
});

test('AI model lifecycle is independently approved and workspace scoped', () => {
  const routes = read('src/routes/aiGovernance.ts');
  const repository = read('src/repositories/aiGovernanceRepo.ts');
  const migration = read('sql/migrations/20261124-ai-model-review-lifecycle.sql');
  assert.match(routes, /models\/:id\/submit.*requirePermission\('AI', 'edit'\)/s);
  assert.match(routes, /models\/:id\/decision.*requirePermission\('AI', 'approve'\)/s);
  assert.match(repository, /ai_model_events WHERE workspace_id=\$1 AND model_id=\$2/);
  assert.match(repository, /assertIndependentModelDecision\(locked\.approvalStatus, locked\.createdBy, actorId\)/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS ai_model_events/);
  assert.doesNotMatch(migration, /DROP TABLE|DROP COLUMN|TRUNCATE/i);
});

test('AI model review revalidates locked evidence and appends history atomically', () => {
  const repository = read('src/repositories/aiGovernanceRepo.ts');
  const lifecycle = repository.slice(repository.indexOf('export async function submitAiModel'), repository.indexOf('export async function updateAiModel'));
  assert.match(lifecycle, /await pool\.connect\(\)/);
  assert.equal((lifecycle.match(/client\.query\('BEGIN'\)/g) || []).length, 2);
  assert.equal((lifecycle.match(/FOR UPDATE/g) || []).length, 2);
  assert.match(lifecycle, /assertModelSubmission\(locked\.approvalStatus, locked\.validationStatus\)/);
  assert.match(lifecycle, /assertIndependentModelDecision\(locked\.approvalStatus, locked\.createdBy, actorId\)/);
  assert.equal((lifecycle.match(/INSERT INTO ai_model_events/g) || []).length, 2);
  assert.equal((lifecycle.match(/client\.query\('COMMIT'\)/g) || []).length, 2);
});

test('AI model rejection requires a governed rationale dialog', () => {
  const page = read('../frontend/src/pages/AiGovernance.tsx');
  assert.doesNotMatch(page, /window\.prompt/);
  assert.match(page, /accessibleDialog/);
  assert.match(page, /Rejection rationale/);
  assert.match(page, /rejectionReason\.trim\(\)\.length < 3/);
  assert.match(page, /decideAiModelRecord\(model\.id, action, action === 'rejected' \? rejectionReason\.trim\(\) : undefined\)/);
});

test('AI vendor and training actions use persisted manual entry without provider claims', () => {
  const page = read('../frontend/src/pages/AiGovernance.tsx');
  const modal = read('../frontend/src/components/AiGovernanceEntryModal.tsx');
  const api = read('../frontend/src/lib/api.ts');
  assert.match(page, /openEntry\('vendor'\)/);
  assert.match(page, /openEntry\('training'\)/);
  assert.match(page, /createAiVendorRecord\(payload as Partial<AiVendorRecord>\)/);
  assert.match(page, /createAiTrainingProgramRecord\(payload as Partial<AiTrainingProgramRecord>\)/);
  assert.match(modal, /does not create or verify a supplier record, contract, security review, or external integration/);
  assert.match(modal, /planned program with zero completion and no learners assigned/);
  assert.match(api, /ai-governance\/vendors/);
  assert.match(api, /ai-governance\/training-programs/);
});

test('AI reports do not imply approval or distribution', () => {
  const service = read('src/services/aiGovernanceService.ts');
  assert.match(service, /Generation does not imply formal approval or distribution/);
  assert.doesNotMatch(service, /status: reportType === 'board_ai_risk_pack' \? 'approved'/);
});

test('AI inventory coverage and model-risk history are not fabricated', () => {
  const service = read('src/services/aiGovernanceService.ts');
  const repository = read('src/repositories/aiGovernanceRepo.ts');
  const routes = read('src/routes/aiGovernance.ts');
  const page = read('../frontend/src/pages/AiGovernance.tsx');

  assert.doesNotMatch(service, /input\.description && input\.purpose \? 88 : 72/);
  assert.doesNotMatch(service, /baseTrend|month: 'Jan'|month: 'Jun'/);
  assert.match(service, /modelRiskTrend: AiGovernanceState\['modelRiskTrend'\] = \[\]/);
  assert.match(service, /inventoryCoverageRecorded = input\.inventoryCoveragePercent !== undefined/);
  assert.match(repository, /systems\.filter\(\(item\) => item\.inventoryCoverageRecorded\)/);
  assert.match(routes, /inventoryCoveragePercent < 0 \|\| req\.body\.inventoryCoveragePercent > 100/);
  assert.match(page, /Inventory coverage not recorded/);
  assert.match(page, /Current assessments are not converted into synthetic history/);
  assert.match(page, /Not assessed/);
});

test('missing AI score evidence remains unavailable across reports and executive views', () => {
  const repository = read('src/repositories/aiGovernanceRepo.ts');
  const service = read('src/services/aiGovernanceService.ts');
  const backendTypes = read('src/types/aiGovernance.ts');
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');
  const operatingSystem = read('../frontend/src/pages/EnterpriseOperatingSystem.tsx');

  assert.match(backendTypes, /aiComplianceScore: number \| null/);
  assert.match(repository, /values\.length \? Math\.round[\s\S]*: null/);
  assert.match(repository, /filter\(\(value\): value is number => value !== null\)/);
  assert.match(service, /Compliance not assessed|Compliance'\) is not assessed|Compliance.*not assessed/s);
  assert.match(service, /EU AI Act readiness has not been assessed/);
  assert.match(service, /ISO\/IEC 42001 readiness has not been assessed/);
  assert.doesNotMatch(service, /euProgram\?\.score \|\| 0|isoProgram\?\.score \|\| 0/);
  assert.doesNotMatch(dashboard, /buildFlatTrend\(aiGovernanceScore/);
  assert.doesNotMatch(dashboard, /aiForecast|AI Governance Forecast/);
  assert.match(dashboard, /AI governance compliance is not assessed/);
  assert.match(dashboard, /No recorded compliance assessment/);
  assert.match(operatingSystem, /executive\.aiExposure === null \? 'Not assessed'/);
});

test('AI entry cannot be dismissed while a record is being saved', () => {
  const modal = read('../frontend/src/components/AiGovernanceEntryModal.tsx');
  assert.match(modal, /const submitLock = useRef\(false\)/);
  assert.match(modal, /const requestClose = \(\) => \{ if \(!saving && !submitLock\.current\) onClose\(\); \}/);
  assert.match(modal, /<Modal accessibleDialog[\s\S]*onClose=\{requestClose\}/);
  assert.match(modal, /onClick=\{requestClose\} disabled=\{saving\}/);
});

test('AI mutation workflows reject duplicate requests and lock reviewed values', () => {
  const modal = read('../frontend/src/components/AiGovernanceEntryModal.tsx');
  assert.match(modal, /if \(submitLock\.current\) return/);
  assert.match(modal, /submitLock\.current = false/);
  const page = read('../frontend/src/pages/AiGovernance.tsx');
  assert.match(modal, /<fieldset disabled=\{saving \|\| !allowed\} aria-busy=\{saving\}/);
  assert.match(page, /const actionLock = useRef\(false\)/);
  assert.match(page, /if \(actionLock\.current\) return false;/);
  assert.match(page, /actionLock\.current = true/);
  assert.match(page, /actionLock\.current = false/);
  assert.match(page, /await loadState\(\);[\s\S]*return operation === actionSequence\.current && requestedWorkspaceId === currentWorkspaceIdRef\.current;[\s\S]*return false;/);
  assert.match(page, /const saved = await handleAction\(`create-\$\{kind\}`[\s\S]*if \(!saved\) throw new Error\('The AI governance record was not saved/);
  assert.match(page, /if \(!canApproveAi\) \{ setError\('AI\.approve permission is required to reject a model\.'\); return; \}/);
  assert.match(page, /if \(working \|\| actionLock\.current \|\| !rejectedModel/);
  assert.match(page, /const rejected = await transitionModel[\s\S]*if \(!rejected\) return;/);
  assert.match(page, /const openModelRejection = [\s\S]*if \(working \|\| actionLock\.current \|\| !canApproveAi\)/);
  assert.match(page, /const closeModelRejection = [\s\S]*if \(working \|\| actionLock\.current\) return;/);
  assert.match(page, /onClose=\{closeModelRejection\}/);
  assert.match(page, /onClick=\{closeModelRejection\} disabled=\{Boolean\(working\)\}/);
  assert.match(page, /disabled=\{Boolean\(working\)\}/);
});

test('AI system entry selects canonical workspace relationships', () => {
  const modal = read('../frontend/src/components/AiGovernanceEntryModal.tsx');
  const selector = read('../frontend/src/components/AiSystemCanonicalLinkSelector.tsx');
  const service = read('src/services/aiGovernanceService.ts');
  const page = read('../frontend/src/pages/AiGovernance.tsx');
  for (const route of ['/api/v1/risks', '/api/v1/controls', '/api/v1/evidence', '/api/v1/vendors']) assert.match(selector, new RegExp(route.replaceAll('/', '\\/')));
  for (const field of ['linkedRiskIds', 'linkedControlIds', 'linkedEvidenceIds', 'linkedVendorIds', 'linkedIncidentIds']) {
    assert.match(selector, new RegExp(field));
    assert.match(service, new RegExp(field));
  }
  assert.match(selector, /Promise\.allSettled/);
  assert.match(selector, /Evidence metadata does not prove binary storage/);
  assert.match(selector, /sequence !== requestSequence\.current \|\| workspaceId !== currentWorkspace\.id/);
  assert.match(modal, /\.\.\.systemLinks/);
  assert.match(page, /incidents=\{stateData\.incidents\}/);
  assert.match(page, /AiGovernanceEntryModal key=\{`\$\{currentWorkspace\.id\}-\$\{entryKind \|\| 'closed'\}`\}/);
  assert.doesNotMatch(modal, /Existing linked Risk IDs/);
});

test('AI Governance layouts reflow and report actions expose their operation lock', () => {
  const page = read('../frontend/src/pages/AiGovernance.tsx');
  assert.doesNotMatch(page, /gridTemplateColumns: 'minmax\(0, 1\.05fr\) minmax\(340px, 0\.95fr\)'/);
  assert.doesNotMatch(page, /gridTemplateColumns: 'repeat\([34], minmax\(0, 1fr\)\)'/);
  assert.match(page, /repeat\(auto-fit, minmax\(min\(100%, 420px\), 1fr\)\)/);
  assert.match(page, /working === 'report-board-ai' \? 'Generating\.\.\.'/);
  assert.match(page, /working === 'report-ai-governance' \? 'Generating\.\.\.'/);
  assert.match(page, /disabled=\{Boolean\(working\) \|\| !canExportAi\}[\s\S]*handleAction\('report-model-risk'/);
});

test('AI governance progressively discloses compact operational sections', () => {
  const page = read('../frontend/src/pages/AiGovernance.tsx');
  const styles = read('../frontend/src/pages/AiGovernance.css');
  assert.match(page, /type AiWorkspaceSection = 'overview' \| 'inventory' \| 'assurance' \| 'controls' \| 'providers' \| 'reports'/);
  assert.match(page, /aria-label="AI governance sections"/);
  for (const section of ['overview', 'inventory', 'assurance', 'controls', 'providers', 'reports']) {
    assert.match(page, new RegExp(`activeSection === '${section}'`));
  }
  assert.match(page, /transitionModel/);
  assert.match(page, /transitionAssessment/);
  assert.match(page, /transitionControl/);
  assert.match(page, /transitionIncident/);
  assert.match(styles, /overflow-x: auto/);
  assert.match(styles, /button:focus-visible/);
  assert.match(styles, /@media \(max-width: 720px\)/);
});
