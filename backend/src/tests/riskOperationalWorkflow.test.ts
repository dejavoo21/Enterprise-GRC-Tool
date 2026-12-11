import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { validateRiskTreatment } from '../services/riskTreatmentValidation.js';
import { validateActionStatusChange } from '../services/riskActionWorkflow.js';
import type { RiskTreatmentPlan } from '../types/riskTreatment.js';
import type { DashboardIssueRecord } from '../types/models.js';

const treatment = { title:'Contain exposure', strategy:'mitigate', owner:'Risk Office', dueDate:'2027-01-15', status:'under_review', progressPercent:100, priority:'high', approvalStatus:'approved', effectivenessRating:80, evidenceSummary:'Reviewed evidence supports implementation.', linkedControls:[] } as unknown as RiskTreatmentPlan;

test('treatment completion requires review, evidence summary, effectiveness and approval', () => {
  assert.equal(validateRiskTreatment({status:'completed'}, treatment), null);
  assert.match(validateRiskTreatment({status:'completed'}, {...treatment,status:'in_progress'})!, /under review/i);
  assert.match(validateRiskTreatment({status:'completed',evidenceSummary:''}, treatment)!, /evidence review summary/i);
  assert.match(validateRiskTreatment({status:'completed',effectivenessRating:0}, treatment)!, /effectiveness rating/i);
  assert.match(validateRiskTreatment({status:'completed',approvalStatus:'pending_approval'}, treatment)!, /approval/i);
  assert.match(validateRiskTreatment({status:'completed',approvalStatus:'not_required'}, treatment)!, /independently approved/i);
});

test('treatment approval is separated from ordinary editing and requires independent review', () => {
  const routes=readFileSync('src/routes/riskTreatments.ts','utf8');
  const repository=readFileSync('src/repositories/riskTreatmentRepo.ts','utf8');
  const modal=readFileSync('../frontend/src/components/RiskTreatmentModal.tsx','utf8');
  const workspace=readFileSync('../frontend/src/pages/RiskTreatmentWorkspace.tsx','utf8');
  assert.match(routes,/CONTROLLED_APPROVAL_REQUIRED/);
  assert.match(routes,/REVIEWED_CONTENT_LOCKED/);
  assert.match(routes,/submit-approval'[\s\S]*requirePermission\('Risks','edit'\)/);
  assert.match(routes,/approval-decision'[\s\S]*requirePermission\('Risks','approve'\)/);
  assert.match(repository,/SELECT \* FROM risk_treatment_plans WHERE id=\$1 AND workspace_id=\$2 FOR UPDATE/);
  assert.match(repository,/if \(!previous\.createdBy\)[\s\S]*INDEPENDENT_REVIEW_REQUIRED/);
  assert.match(repository,/previous\.createdBy === actorId/);
  assert.doesNotMatch(modal,/<select value=\{form\.approvalStatus\}/);
  assert.match(workspace,/Submit for approval/);
  assert.match(workspace,/The treatment creator cannot decide their own submission/);
  assert.match(routes,/\/:treatmentId\/complete'[\s\S]*requirePermission\('Risks','edit'\)/);
  assert.match(workspace,/Complete approved plan/);
  assert.match(workspace,/Confirm completion/);
});

test('source-managed action status cannot diverge from its source workflow', () => {
  const action = { sourceManaged:true, status:'In Progress' } as DashboardIssueRecord;
  assert.match(validateActionStatusChange(action,'Completed')!, /authoritative source/i);
  assert.match(validateActionStatusChange(action,'Cancelled')!, /authoritative source/i);
  assert.match(validateActionStatusChange(action,'Awaiting Review')!, /authoritative source/i);
  assert.equal(validateActionStatusChange(action,'In Progress'), null);
  assert.equal(validateActionStatusChange({...action,sourceManaged:false},'Completed'), null);
});

test('treatment evidence mutations reject duplicates and stale workspace context', () => {
  const panel = readFileSync('../frontend/src/pages/TreatmentEvidencePanel.tsx', 'utf8');
  assert.match(panel, /const mutationLock = useRef\(false\)/);
  assert.match(panel, /const mutationSequence = useRef\(0\)/);
  assert.match(panel, /if \(!canEditLinks \|\| mutationLock\.current\) return/);
  assert.match(panel, /mutationLock\.current = true/);
  assert.match(panel, /const request=\+\+generation\.current/);
  assert.match(panel, /const mutation=\+\+mutationSequence\.current/);
  assert.match(panel, /const capturedWorkspaceId=workspaceId/);
  assert.match(panel, /const capturedTreatmentId=treatmentId/);
  assert.match(panel, /const payload=JSON\.stringify\(\{evidenceId:id,linked\}\)/);
  assert.equal((panel.match(/capturedWorkspaceId===workspaceId&&capturedTreatmentId===treatmentId/g) || []).length, 2);
  assert.match(panel, /if\(mutation===mutationSequence\.current\)\{mutationLock\.current=false/);
  assert.match(panel, /\},\[workspaceId,treatmentId,retry,canViewEvidence\]\)/);
  assert.match(panel, /Search available evidence/);
  assert.match(panel, /placeholder="Search by name, type or ID"/);
  assert.match(panel, /const visibleChoices = matchedChoices\.slice\(0,100\)/);
  assert.match(panel, /Showing \{visibleChoices\.length\} of \{matchedChoices\.length\} matching records/);
  assert.match(panel, /visibleChoices\.map\(item=>/);
  assert.match(panel, /const \[unlinkCandidate,setUnlinkCandidate\] = useState<Evidence\|null>\(null\)/);
  assert.match(panel, /onClick=\{\(\)=>setUnlinkCandidate\(item\)\}/);
  assert.match(panel, /<Modal accessibleDialog isOpen=\{Boolean\(unlinkCandidate\)\}/);
  assert.match(panel, /The Evidence record and its review history will remain unchanged/);
  assert.match(panel, /const candidate=unlinkCandidate;if\(candidate\)\{setUnlinkCandidate\(null\);void change\(candidate\.id,false\)/);
  assert.doesNotMatch(panel, /onClick=\{\(\)=>void change\(item\.id,false\)\}/);
});

test('governed risk decisions reject duplicates and stale workspace context', () => {
  const page = readFileSync('../frontend/src/pages/Risks.tsx', 'utf8');
  assert.match(page, /const riskActionLock = useRef\(false\)/);
  assert.match(page, /const riskActionGeneration = useRef\(0\)/);
  assert.match(page, /const riskActionOperation = useRef\(0\)/);
  assert.match(page, /riskActionGeneration\.current \+= 1/);
  assert.equal((page.match(/riskActionOperation\.current \+= 1/g) || []).length, 1);
  assert.match(page, /riskActionLock\.current = false/);
  assert.match(page, /if \(!riskActionTarget \|\| !riskAction \|\| riskActionLock\.current\) return/);
  assert.match(page, /const riskActionIncomplete = riskActionRationale\.trim\(\)\.length < 10/);
  assert.match(page, /minLength=\{10\} maxLength=\{1000\}/);
  assert.match(page, /riskAction === 'transferred' && \(!riskActionOwner\.trim\(\) \|\| !riskActionDueDate\)/);
  assert.match(page, /disabled=\{riskActionSaving \|\| riskActionIncomplete\}/);
  assert.match(page, /Complete all required decision fields before confirming/);
  assert.match(page, /const capturedWorkspaceId = workspaceId/);
  assert.match(page, /const actorRole = role/);
  assert.match(page, /const target = riskActionTarget/);
  assert.match(page, /const action = riskAction/);
  assert.match(page, /const operation = \+\+riskActionOperation\.current/);
  assert.equal((page.match(/generation !== riskActionGeneration\.current/g) || []).length, 2);
  assert.match(page, /if \(operation === riskActionOperation\.current\) \{[\s\S]*riskActionLock\.current = false;[\s\S]*setRiskActionSaving\(false\)/);
});

test('risk intelligence configuration writes reject duplicates and stale workspace context', () => {
  const page = readFileSync('../frontend/src/pages/Risks.tsx', 'utf8');
  assert.match(page, /const intelligenceConfigLock = useRef\(false\)/);
  assert.match(page, /const intelligenceConfigGeneration = useRef\(0\)/);
  assert.match(page, /const intelligenceConfigOperation = useRef\(0\)/);
  assert.match(page, /intelligenceConfigGeneration\.current \+= 1/);
  assert.equal((page.match(/intelligenceConfigOperation\.current \+= 1/g) || []).length, 1);
  assert.match(page, /if \(!canEditRisk \|\| intelligenceConfigLock\.current\) return/);
  assert.equal((page.match(/intelligenceConfigLock\.current = true/g) || []).length, 2);
  assert.equal((page.match(/const operation = \+\+intelligenceConfigOperation\.current/g) || []).length, 2);
  assert.equal((page.match(/generation !== intelligenceConfigGeneration\.current/g) || []).length, 4);
  assert.equal((page.match(/operation === intelligenceConfigOperation\.current/g) || []).length, 2);
  assert.equal((page.match(/intelligenceConfigLock\.current = false/g) || []).length, 3);
  assert.match(page, /updateRiskToleranceProfile\(category, payload\)/);
  assert.match(page, /updateRiskQuantificationWeights\(payload\)/);
  assert.match(page, /type IntelligenceConfigReview =/);
  assert.match(page, /const requestTightenTolerance = \(profile: RiskToleranceProfile\)/);
  assert.match(page, /const requestRebalanceWeights = \(\)/);
  assert.match(page, /const confirmIntelligenceConfig = async \(\)/);
  assert.match(page, /if \(!review \|\| !intelligenceConfigAcknowledged \|\| intelligenceConfigLock\.current\) return/);
  assert.match(page, /Review appetite threshold change/);
  assert.match(page, /Review weight model change/);
  assert.match(page, /Confirm configuration change/);
  assert.match(page, /I reviewed the exact before-and-after values and approve this configuration change/);
  const intelligence = readFileSync('../frontend/src/pages/RiskIntelligenceWorkspace.tsx', 'utf8');
  assert.match(intelligence, /Review tighter threshold/);
  assert.match(intelligence, /Review Weight Model Change/);
  assert.doesNotMatch(intelligence, />Tighten threshold</);
  assert.doesNotMatch(intelligence, />Rebalance Weight Model</);
});

test('risk operations KPI navigation carries the reviewed scope into its destination', () => {
  const overview = readFileSync('../frontend/src/pages/RiskOperationsOverview.tsx', 'utf8');
  const page = readFileSync('../frontend/src/pages/Issues.tsx', 'utf8');
  assert.match(overview, /\{ tab: 'tracker', intent: \{ statusGroup: 'active', priority: 'Critical', sort: 'priority' \} \}/);
  assert.match(overview, /\{ tab: 'overdue' \}/);
  assert.match(overview, /\{ tab: 'reports' \}/);
  assert.match(overview, /Review priority actions/);
  assert.match(overview, /priorityGroup: 'critical-high'/);
  assert.match(overview, /statusGroup: 'active'/);
  assert.match(page, /const openOverviewTab = \(tab: OperationsTab, intent: OverviewNavigationIntent = \{\}\)/);
  assert.match(page, /priorityGroup === 'critical-high'/);
  assert.match(page, /statusGroup === 'active'/);
  assert.match(page, /Priority: Critical and High/);
  assert.match(page, /Status: Active actions/);
  assert.match(page, /Historical periods are not connected/);
  assert.doesNotMatch(page, /<option>Current quarter<\/option>/);
  assert.doesNotMatch(page, /<option>Previous quarter<\/option>/);
  assert.match(page, /priority: intent\.priority \?\? null/);
  assert.match(page, /setSort\(intent\.sort \?\? 'source'\)/);
  assert.match(page, /setSelectedIssueId\(null\)/);
});

test('risk operations type intents open distinct persisted action workspaces', () => {
  const page = readFileSync('../frontend/src/pages/Issues.tsx', 'utf8');
  assert.match(page, /treatment: \{ tab: 'treatments', source: 'Treatment', label: 'Treatment actions' \}/);
  assert.match(page, /control: \{ tab: 'controls', source: 'Control', label: 'Control actions' \}/);
  assert.match(page, /evidence: \{ tab: 'evidence', source: 'Evidence', label: 'Evidence requests' \}/);
  assert.match(page, /'audit-blocker': \{ tab: 'tracker', source: 'Audit Readiness', label: 'Audit blockers' \}/);
  assert.match(page, /readIssueQueryType\(searchParams\.get\('type'\)\)/);
  assert.match(page, /queryType \? ISSUE_QUERY_VIEWS\[queryType\]\.source : explicitSourceFilter \?\? tabSource/);
  assert.match(page, /explicitSourceFilter && !queryType/);
  assert.match(page, /type: null/);
  assert.doesNotMatch(page, /This action source is route-ready/);
});

test('risk treatment submissions capture reviewed context and reject stale duplicates', () => {
  const page = readFileSync('../frontend/src/pages/Risks.tsx', 'utf8');
  assert.match(page, /const treatmentMutationLock = useRef\(false\)/);
  assert.match(page, /const treatmentMutationGeneration = useRef\(0\)/);
  assert.match(page, /const treatmentMutationOperation = useRef\(0\)/);
  assert.match(page, /treatmentMutationGeneration\.current \+= 1/);
  assert.equal((page.match(/treatmentMutationOperation\.current \+= 1/g) || []).length, 1);
  assert.match(page, /if \(!canEditRisk \|\| !treatmentRisk \|\| treatmentMutationLock\.current\) return/);
  assert.match(page, /const operation = \+\+treatmentMutationOperation\.current/);
  assert.match(page, /const riskId = treatmentRisk\.id/);
  assert.match(page, /const treatmentId = editingTreatment\?\.id \?\? null/);
  assert.match(page, /linkedControls: input\.linkedControls\?\.map\(\(control\) => \(\{ \.\.\.control \}\)\)/);
  assert.equal((page.match(/generation !== treatmentMutationGeneration\.current/g) || []).length, 2);
  assert.match(page, /if\(treatmentMutationLock\.current\)return/);
  assert.match(page, /if \(operation === treatmentMutationOperation\.current\) \{[\s\S]*treatmentMutationLock\.current = false;[\s\S]*generation === treatmentMutationGeneration\.current/);
});
