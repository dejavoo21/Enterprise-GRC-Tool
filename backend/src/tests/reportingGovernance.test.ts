import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path: string) => readFileSync(path, 'utf8');

test('reporting center uses explicit action permissions', () => {
  const index = read('src/index.ts');
  const routes = read('src/routes/reportingCenter.ts');
  assert.match(index, /reporting-center', requireAuth, requireAuthenticatedWorkspace, reportingCenterRouter/);
  assert.match(routes, /requirePermission\('Reports', 'view'\)/);
  assert.match(routes, /requirePermission\('Reports', 'configure'\)/);
  assert.match(routes, /requirePermission\('Reports', 'export'\)/);
  assert.match(routes, /requirePermission\('Reports', 'approve'\)/);
});

test('reporting center UI consumes the exact action permissions', () => {
  const page = read('../frontend/src/pages/Reports.tsx');
  assert.match(page, /hasPermission\('Reports', 'configure'\)/);
  assert.match(page, /hasPermission\('Reports', 'export'\)/);
  assert.match(page, /hasPermission\('Reports', 'approve'\)/);
  assert.match(page, /if \(!canConfigureReports\) \{ setError/);
  assert.match(page, /if \(!canExportReports\) \{ setGenerationError/);
  assert.match(page, /if \(!canExportReports\) \{ setPublishError/);
  assert.match(page, /if \(!canApproveReports\) \{ setAttestationError/);
  assert.match(page, /disabled=\{!canConfigureReports/);
  assert.match(page, /disabled=\{!canExportReports/);
  assert.match(page, /disabled=\{!canApproveReports/);
});

test('approval is independent and only approved reports can be distributed', () => {
  const service = read('src/services/reportingCenterService.ts');
  assert.match(service, /report\.generatedByUserId === input\.approverUserId/);
  assert.match(service, /Only an approved report can be distributed/);
  assert.match(service, /External report delivery is not configured/);
  assert.match(service, /attestGeneratedReport/);
  const repo = read('src/repositories/reportingCenterRepo.ts');
  assert.match(repo, /SELECT status, generated_by_user_id FROM generated_reports[^`]+FOR UPDATE/s);
  assert.match(repo, /BEGIN[\s\S]+report_attestations[\s\S]+generated_reports[\s\S]+COMMIT/);
});

test('unconfigured delivery cannot be recorded as sent', () => {
  const routes = read('src/routes/reportingCenter.ts');
  const repo = read('src/repositories/reportingCenterRepo.ts');
  const page = read('../frontend/src/pages/Reports.tsx');
  assert.match(routes, /DELIVERY_UNAVAILABLE/);
  assert.match(repo, /input\.sentAt \|\| null/);
  assert.match(repo, /publishApprovedReportToPortal/);
  assert.doesNotMatch(page, /deliveryMethods: \['portal_access', 'email'\]/);
  assert.match(page, /Publish to Portal/);
});

test('report schedules and attestations require reviewed user input', () => {
  const page = read('../frontend/src/pages/Reports.tsx');
  assert.doesNotMatch(page, /Ready for leadership circulation|Needs section refinement before committee use/);
  assert.doesNotMatch(page, /recipientValue: 'Board Committee'/);
  assert.match(page, /attestationComments\.trim\(\)\.length < 3/);
  assert.match(page, /comments: attestationComments\.trim\(\)/);
  assert.match(page, /scheduleDraft\.recipient\.trim\(\)/);
  assert.match(page, /deliveryMethods: \['portal_access'\]/);
  assert.match(page, /It does not email or externally distribute a report/);
  assert.match(page, /const closeSchedule = \(\) => \{ if \(!working && !mutationLock\.current\) setScheduleTemplateId\(null\); \};/);
  assert.match(page, /const closeAttestation = \(\) => \{[\s\S]*if \(!working && !mutationLock\.current\)[\s\S]*setAttestationDecision\(null\);[\s\S]*setAttestationComments\(''\);/);
  assert.match(page, /const closePublish = \(\) => \{ if \(!working && !mutationLock\.current\) setPublishOpen\(false\); \};/);
  assert.match(page, /onClose=\{closeSchedule\}[\s\S]*onClick=\{closeSchedule\}/);
  assert.match(page, /onClose=\{closeAttestation\}[\s\S]*onClick=\{closeAttestation\}/);
  assert.match(page, /onClose=\{closePublish\}[\s\S]*onClick=\{closePublish\}/);
});

test('report generation requires an explicit reviewed confirmation', () => {
  const page = read('../frontend/src/pages/Reports.tsx');
  assert.match(page, /const \[generationTemplateId, setGenerationTemplateId\] = useState<string \| null>\(null\)/);
  assert.match(page, /title="Generate report pack"/);
  assert.match(page, /Repeated generation creates another retained report and audit event/);
  assert.match(page, /Generated · awaiting independent attestation/);
  assert.match(page, /onClick=\{\(\) => selectedTemplate && openGeneration\(selectedTemplate\.id\)\}/);
  assert.match(page, /onGenerate=\{\(\) => openGeneration\(template\.id\)\}/);
  assert.doesNotMatch(page, /onClick=\{\(\) => selectedTemplate && void handleGenerate/);
  assert.doesNotMatch(page, /onGenerate=\{\(\) => void handleGenerate/);
});

test('reporting mutation dialogs lock reviewed payloads while saving', () => {
  const page = read('../frontend/src/pages/Reports.tsx');
  assert.match(page, /const mutationLock = useRef\(false\)/);
  assert.equal((page.match(/if \(mutationLock\.current\) return;/g) || []).length, 8);
  assert.equal((page.match(/mutationLock\.current = true;/g) || []).length, 5);
  assert.equal((page.match(/mutationLock\.current = false;/g) || []).length, 6);
  assert.equal((page.match(/<fieldset disabled=\{!can(?:Configure|Export|Approve)Reports \|\| Boolean\(working\)\} aria-busy=\{Boolean\(working\)\}/g) || []).length, 4);
});

test('reporting center rejects stale workspace reads and mutation completions', () => {
  const page = read('../frontend/src/pages/Reports.tsx');
  assert.match(page, /const activeWorkspaceId = currentWorkspace\?\.id \|\| ''/);
  assert.match(page, /const \[stateWorkspaceId, setStateWorkspaceId\] = useState\(''\)/);
  assert.match(page, /const sequence = \+\+stateRequestSequence\.current/);
  assert.match(page, /sequence !== stateRequestSequence\.current \|\| requestedWorkspaceId !== currentWorkspaceIdRef\.current/);
  assert.match(page, /setState\(null\);[\s\S]*setSelectedTemplateId\(null\);[\s\S]*setSelectedReportId\(null\);[\s\S]*setScheduleTemplateId\(null\);[\s\S]*setAttestationDecision\(null\);[\s\S]*setPublishOpen\(false\)/);
  assert.match(page, /stateWorkspaceId !== activeWorkspaceId/);
  assert.equal((page.match(/const mutationSequence = \+\+mutationRequestSequence\.current/g) || []).length, 5);
  assert.equal((page.match(/requestedWorkspaceId === currentWorkspaceIdRef\.current/g) || []).length, 17);
  assert.equal((page.match(/mutationSequence === mutationRequestSequence\.current/g) || []).length, 10);
});

test('executive overview rejects stale workspace reads and report actions', () => {
  const page = read('../frontend/src/pages/ExecutiveOverview.tsx');
  assert.match(page, /const \{ currentWorkspace \}=useWorkspace\(\)/);
  assert.match(page, /const loadSequence=useRef\(0\),actionSequence=useRef\(0\),actionLock=useRef\(false\)/);
  assert.match(page, /sequence!==loadSequence\.current\|\|workspaceId!==workspaceIdRef\.current/);
  assert.match(page, /if\(actionLock\.current\)return/);
  assert.match(page, /capturedAudience=audience/);
  assert.match(page, /if\(sequence!==actionSequence\.current\|\|workspaceId!==workspaceIdRef\.current\)return;[\s\S]*downloadBlob\(blob,filename\)/);
  assert.equal((page.match(/if\(sequence===actionSequence\.current\)\{actionLock\.current=false;/g) || []).length, 2);
  assert.match(page, /setActionError\(err instanceof Error\?err\.message:'Board narrative could not be generated\.'\)/);
  assert.match(page, /setActionError\(err instanceof Error\?err\.message:'Board report could not be downloaded\.'\)/);
  assert.match(page, /const canExportReports=hasPermission\('Reports','export'\)/);
  assert.match(page, /if\(!canExportReports\)\{setActionError\('Board report export requires Reports\.export permission\.'\);return;\}/);
  assert.equal((page.match(/disabled=\{actionBusy\|\|!canExportReports\}/g) || []).length, 4);
  assert.equal((page.match(/title=\{!canExportReports\?'Requires Reports\.export permission\.':undefined\}/g) || []).length, 4);
  assert.match(page, /<Button variant="primary" onClick=\{handleGenerateNarrative\} disabled=\{actionBusy\}>/);
});

test('risk reports hand off governed scheduling without claiming automated distribution', () => {
  const riskReports = read('../frontend/src/pages/RiskReportsWorkspace.tsx');
  assert.match(riskReports, /Risk snapshots remain on demand/);
  assert.match(riskReports, /Open Board Reporting Center/);
  assert.match(riskReports, /navigate\('\/reports'\)/);
  assert.doesNotMatch(riskReports, /Scheduling and automated distribution are not implemented/);
});

test('saved report operations reject duplicates and lock reviewed values', () => {
  const history = read('../frontend/src/pages/RiskReportHistory.tsx');
  assert.match(history, /const operationLock=useRef\(false\)/);
  assert.equal((history.match(/if\(operationLock\.current/g) || []).length, 3);
  assert.equal((history.match(/operationLock\.current=true/g) || []).length, 3);
  assert.equal((history.match(/operationLock\.current=false/g) || []).length, 3);
  assert.equal((history.match(/const payload=JSON\.stringify/g) || []).length, 2);
  assert.match(history, /const closeReview=\(\)=>\{if\(!operationLock\.current\)\{onConsumeRequested\?\.\(\);setSelected\(null\);\}\}/);
  assert.match(history, /<fieldset disabled=\{busy\} aria-busy=\{busy\}/);
});

test('saved risk report actions consume the exact backend permissions', () => {
  const history = read('../frontend/src/pages/RiskReportHistory.tsx');
  const routes = read('src/routes/riskIntelligence.ts');
  assert.match(history, /hasPermission\('Risks', 'edit'\)/);
  assert.match(history, /hasPermission\('Risks', 'approve'\)/);
  assert.match(history, /hasPermission\('Risks', 'export'\)/);
  assert.match(history, /const permitted=action==='submit'\?canEditRisk:canApproveRisk/);
  assert.match(history, /!selected\|\|!permitted/);
  assert.match(history, /!selected\|\|!canExportRisk/);
  assert.match(history, /disabled=\{busy\|\|!canExportRisk\}/);
  assert.match(routes, /requirePermission\('Risks',action === 'submit' \? 'edit' : 'approve'\)/);
  assert.match(routes, /reports\/history\/:id\/download', requirePermission\('Risks','export'\)/);
});

test('risk report export rejects duplicate snapshot creation and captures scope', () => {
  const page = read('../frontend/src/pages/Risks.tsx');
  assert.match(page, /const reportLock = useRef\(false\)/);
  assert.match(page, /const reportOperation = useRef\(0\)/);
  assert.equal((page.match(/reportOperation\.current \+= 1/g) || []).length, 1);
  assert.match(page, /if \(reportLock\.current\) return/);
  assert.match(page, /reportLock\.current = true/);
  assert.match(page, /const operation = \+\+reportOperation\.current/);
  assert.match(page, /const capturedReportType = reportType/);
  assert.match(page, /const capturedWorkspaceId = workspaceId/);
  assert.match(page, /const payload = JSON\.stringify\(\{ format, delivery, confirmed: delivery === 'email' \}\)/);
  assert.match(page, /workspaceId: capturedWorkspaceId/);
  assert.match(page, /if \(operation === reportOperation\.current\) \{[\s\S]*reportLock\.current = false;[\s\S]*request === reportRequest\.current/);
});
