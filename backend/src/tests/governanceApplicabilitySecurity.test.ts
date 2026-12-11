import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const repositoryUrl = 'src/repositories/governanceApplicabilityRepo.ts';
const routeUrl = 'src/routes/governanceApplicability.ts';
const workflowRouteUrl = 'src/routes/enterpriseWorkflows.ts';
const governanceSummaryUrl = '../frontend/src/components/ControlGovernanceSummary.tsx';
const controlPanelUrl = '../frontend/src/components/ControlDetailPanel.tsx';
const evidencePageUrl = '../frontend/src/pages/Evidence.tsx';
const risksPageUrl = '../frontend/src/pages/Risks.tsx';
const issuesPageUrl = '../frontend/src/pages/Issues.tsx';
const regulatoryPageUrl = '../frontend/src/pages/RegulatoryChangeManagement.tsx';
const aiPageUrl = '../frontend/src/pages/AiGovernance.tsx';
const bcmPageUrl = '../frontend/src/pages/BusinessContinuity.tsx';
const privacyPageUrl = '../frontend/src/pages/PrivacyDataGovernance.tsx';

test('governance persistence predicates all mutable records by workspace', async () => {
  const source = await readFile(repositoryUrl, 'utf8');
  assert.match(source, /controls WHERE workspace_id=\$1 AND id=\$2/);
  assert.match(source, /governance_scopes WHERE workspace_id=\$1 AND id=\$2/);
  assert.match(source, /WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(source, /id::text=ANY\(\$2::text\[\]\)/);
  assert.match(source, /authenticated workspace/);
  assert.match(source, /validateGovernanceScope\(input\)/);
  assert.match(source, /input\.name\.trim\(\)/);
  assert.match(source, /saveRaci[\s\S]+?validateRaciAssignment\(\{\.\.\.input,status:'draft'\}\)[\s\S]+?const normalized=/);
  assert.match(source, /createImportBatch[\s\S]+?validateGovernanceImportBatch\(\{kind,sourceName,rows\}\)[\s\S]+?sourceName!\.trim\(\)/);
});

test('SoA lifecycle changes commit atomically with immutable history', async () => {
  const source = await readFile(repositoryUrl, 'utf8');
  assert.match(source, /export async function createSoa[\s\S]+?BEGIN[\s\S]+?'created'[\s\S]+?COMMIT/);
  assert.match(source, /export async function saveSoaControl[\s\S]+?BEGIN[\s\S]+?FOR UPDATE[\s\S]+?'control_updated'[\s\S]+?COMMIT/);
  assert.match(source, /existing&&existing\.status!=='draft'[\s\S]+?Only draft RACI assignments can be edited/);
  assert.match(source, /document\.status!=='draft'[\s\S]+?Only draft SoA versions can be edited/);
  assert.match(source, /saveSoaControl[\s\S]+?validateSoaControl\(input\)[\s\S]+?const normalized=[\s\S]+?assertRelatedRecords\(workspaceId,normalized\)/);
  assert.match(source, /export async function newSoaVersion[\s\S]+?FOR UPDATE[\s\S]+?'superseded'[\s\S]+?'version_created'[\s\S]+?COMMIT/);
  assert.match(source, /newSoaVersion[\s\S]+?validateSoaVersionJustification\(reason\)[\s\S]+?const versionReason=reason\.trim\(\)/);
  assert.match(source, /change_justification[\s\S]+?versionReason[\s\S]+?actor,versionReason/);
  assert.doesNotMatch(source, /newSoaVersion[\s\S]+?const base=await getSoa/);
});

test('governance mutations and approvals require explicit module permissions', async () => {
  const source = await readFile(routeUrl, 'utf8');
  assert.match(source, /requirePermission\('Controls','create'\)/);
  assert.match(source, /router\.get\('\/controls\/:controlId\/context',requirePermission\('Controls','view'\)/);
  assert.match(source, /requirePermission\('Controls','edit'\)/);
  assert.match(source, /requirePermission\('Controls','approve'\)/);
  assert.match(source, /router\.post\('\/raci\/:id\/return',requirePermission\('Controls','approve'\)/);
  assert.match(source, /router\.post\('\/soa\/:id\/return',requirePermission\('Controls','approve'\)/);
  assert.equal((source.match(/RETURN_ROUTE_REQUIRED/g) || []).length, 2);
  assert.match(source, /requirePermission\('Reports','approve'\)/);
  assert.match(source, /requirePermission\('Reports','export'\)/);
});

test('governance import decisions validate and normalize rationale before persistence', async () => {
  const source = await readFile(repositoryUrl, 'utf8');
  assert.match(source, /decideImportBatch[\s\S]+?validateGovernanceImportDecisionReason\(reason\)[\s\S]+?const decisionReason=reason\.trim\(\)/);
  assert.match(source, /decision_reason=\$5[\s\S]+?decisionReason[\s\S]+?JSON\.stringify\(\{reason:decisionReason\}\)/);
});

test('approved RACI imports revalidate and normalize role assignments during apply', async () => {
  const source = await readFile(repositoryUrl, 'utf8');
  assert.match(source, /applyImportBatch[\s\S]+?normalizeRaciImportRoles\(row\.responsible\)[\s\S]+?validateRaciAssignment\(raciInput\)/);
  assert.match(source, /normalizedResponsible[\s\S]+?normalizedConsulted[\s\S]+?normalizedInformed[\s\S]+?JSON\.stringify\(normalizedResponsible\)/);
});

test('approved SoA imports preserve explicit applicability and revalidate assessments during apply', async () => {
  const source = await readFile(repositoryUrl, 'utf8');
  assert.match(source, /applyImportBatch[\s\S]+?normalizeSoaImportApplicability\(row\.applicable\)[\s\S]+?validateSoaControl\(input/);
});

test('external SoA export remains separately publication-gated and redacted', async () => {
  const source = await readFile(repositoryUrl, 'utf8');
  assert.match(source, /publication_status!=='approved'/);
  assert.match(source, /document\.controls\.map\(redactSoaControl\)/);
  assert.match(source, /assertIndependentApproval\(current\.approved_by\|\|current\.created_by,actor\)/);
  assert.match(source, /approveSoaPublication[\s\S]+?validateSoaPublicationReason\(reason\)[\s\S]+?const publicationReason=reason\.trim\(\)/);
  assert.match(source, /'publication_approved'[\s\S]+?actor,publicationReason/);
});

test('workflow ownership recommendations remain advisory and never replace explicit owners', async () => {
  const source = await readFile(workflowRouteUrl, 'utf8');
  const explicitOwnerCheck = source.indexOf("getWorkspaceMembership(String(req.body?.ownerUserId || '')");
  const recommendation = source.indexOf('resolveResponsibility(req.authUser!.workspaceId');
  const workflowCreation = source.indexOf('workflowRepo.createWorkflow');
  assert.ok(explicitOwnerCheck >= 0 && recommendation > explicitOwnerCheck && workflowCreation > recommendation);
  assert.match(source, /ownershipRecommendation/);
  assert.doesNotMatch(source, /ownerUserId\s*=\s*ownershipRecommendation/);
});

test('specialist views reuse read-only workspace-scoped control governance context', async () => {
  const [route, summary, controlPanel, evidencePage, risksPage, issuesPage, regulatoryPage, aiPage, bcmPage, privacyPage] = await Promise.all([
    readFile(routeUrl, 'utf8'),
    readFile(governanceSummaryUrl, 'utf8'),
    readFile(controlPanelUrl, 'utf8'),
    readFile(evidencePageUrl, 'utf8'),
    readFile(risksPageUrl, 'utf8'),
    readFile(issuesPageUrl, 'utf8'),
    readFile(regulatoryPageUrl, 'utf8'),
    readFile(aiPageUrl, 'utf8'),
    readFile(bcmPageUrl, 'utf8'),
    readFile(privacyPageUrl, 'utf8'),
  ]);

  assert.match(route, /router\.get\('\/controls\/:controlId\/context'/);
  assert.match(route, /getControlGovernanceContext\(getWorkspaceId\(req\),req\.params\.controlId\)/);
  assert.match(summary, /apiCall<ContextResponse>/);
  assert.match(summary, /const \{ currentWorkspace \} = useWorkspace\(\)/);
  assert.match(summary, /const requestKey = `\$\{currentWorkspace\.id\}:\$\{normalizedIds\.join\('\|'\)\}`/);
  assert.match(summary, /if \(!active\) return/);
  assert.match(summary, /result\.key !== requestKey/);
  assert.doesNotMatch(summary, /method:\s*['"](?:POST|PUT|PATCH|DELETE)/);
  assert.match(controlPanel, /ControlGovernanceSummary controlIds=\{\[control\.id\]\}/);
  assert.match(evidencePage, /ControlGovernanceSummary controlIds=\{\[selectedEvidence\.controlId\]\}/);
  assert.match(risksPage, /ControlGovernanceSummary controlIds=\{plan\.linkedControls\.map/);
  assert.match(issuesPage, /ControlGovernanceSummary controlIds=\{selectedIssue\.linkedControlIds\}/);
  assert.match(regulatoryPage, /ControlGovernanceSummary controlIds=\{selectedObligation\.linkedControls\}/);
  assert.doesNotMatch(regulatoryPage, /linkedControls:\s*\['CTRL-|affectedControls:\s*\['CTRL-/);
  assert.match(aiPage, /ControlGovernanceSummary controlIds=\{selectedSystem\.linkedControlIds\}/);
  assert.match(bcmPage, /ControlGovernanceSummary controlIds=\{selectedBia\.linkedControlIds\}/);
  assert.match(privacyPage, /ControlGovernanceSummary controlIds=\{selectedDpia\.linkedControlIds\}/);
  assert.doesNotMatch(aiPage, /linkedControlIds:\s*\['AI-CTRL-/);
  assert.doesNotMatch(bcmPage, /linkedControlIds:\s*\['CTR-/);
  assert.doesNotMatch(summary, /ownerUserId|createRelationship|updateRelationship/);
});

test('control relationship management validates responses and retains actionable failures', async () => {
  const panel = await readFile(controlPanelUrl, 'utf8');
  assert.match(panel, /<Modal accessibleDialog/);
  assert.match(panel, /import \{ API_BASE, apiCall, fetchActivityLog \}/);
  assert.match(panel, /apiCall<\{ data: T; error: null \}>\(url, options\)/);
  assert.doesNotMatch(panel, /fetch\(/);
  assert.match(panel, /documentActionError/);
  assert.match(panel, /courseActionError/);
  assert.match(panel, /role="alert"/);
  assert.match(panel, /const relationLock = useRef\(false\)/);
  assert.equal((panel.match(/relationLock\.current = true/g) || []).length, 4);
  assert.equal((panel.match(/relationLock\.current = false/g) || []).length, 4);
  assert.match(panel, /const payload = JSON\.stringify\(\{ documentId, relationType: selectedDocRelation \}\)/);
  assert.match(panel, /const payload = JSON\.stringify\(\{ courseId, relationType: selectedCourseRelation \}\)/);
  assert.match(panel, /The document link was created; refresh control details before retrying/);
  assert.match(panel, /The training link was created; refresh control details before retrying/);
  assert.match(panel, /onClose=\{closeDocumentLink\}/);
  assert.match(panel, /onClose=\{closeCourseLink\}/);
  assert.equal((panel.match(/disabled=\{Boolean\(relationBusy\)\}/g) || []).length, 6);
  assert.equal((panel.match(/disabled=\{Boolean\(relationBusy\) \|\| !canEditRelations\}/g) || []).length, 2);
  assert.match(panel, /disabled=\{!selectedDocId \|\| Boolean\(relationBusy\) \|\| !canEditRelations \|\| !canViewPolicies\}/);
  assert.match(panel, /disabled=\{!selectedCourseId \|\| Boolean\(relationBusy\) \|\| !canEditRelations \|\| !canViewTraining\}/);
  assert.doesNotMatch(panel, /console\.error\('Failed to (?:link|unlink|fetch linked)/);
});
