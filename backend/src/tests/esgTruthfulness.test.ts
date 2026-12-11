import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { validateEsgInput } from '../services/esgValidation.js';

test('ESG entry actions do not create synthetic production records', () => {
  const page = readFileSync(resolve(process.cwd(), '../frontend/src/pages/EsgManagement.tsx'), 'utf8');
  assert.doesNotMatch(page, /Date\.now\(\)\.toString\(\)\.slice/);
  assert.doesNotMatch(page, /Renewable energy coverage|Strategic supplier|ESG compliance deviation/);
  assert.match(page, /const openEntry = \(kind:EsgEntryKind\) => \{ const permission=entryPermission\(kind\);if\(!permission\.allowed\)\{setError\(permission\.message\);return;\}clearRequestedRecord\(\);setEntryKind\(kind\); \}/);
  assert.equal((page.match(/openEntry\('/g) || []).length, 10);
  assert.match(page, /No persisted environmental, social, governance, carbon, supplier, or reporting records are available/);
  assert.match(page, /role="status"/);
});

test('ESG entry uses reviewed accessible forms for every supported record class', () => {
  const modal = readFileSync(resolve(process.cwd(), '../frontend/src/components/EsgEntryModal.tsx'), 'utf8');
  assert.match(modal, /export type EsgEntryKind = 'environmental' \| 'carbon' \| 'social' \| 'governance' \| 'risk' \| 'kpi' \| 'target' \| 'supplier' \| 'incident'/);
  assert.equal((modal.match(/case '/g) || []).length, 9);
  assert.match(modal, /<Modal accessibleDialog/);
  assert.match(modal, /const submitLock = useRef\(false\)/);
  assert.match(modal, /if \(submitLock\.current\) return/);
  assert.match(modal, /submitLock\.current = false/);
  assert.match(modal, /if \(!saving && !submitLock\.current\) onClose\(\)/);
  assert.match(modal, /<fieldset className="esgEntryFields" disabled=\{saving \|\| !allowed\} aria-busy=\{saving\}>/);
  assert.match(modal, /No owner, score, assessment, relationship, or assurance result is inferred/);
  assert.match(modal, /role="alert"/);
  assert.match(modal, /await onSaved/);
});

test('ESG actions consume their owning module permissions', () => {
  const page = readFileSync(resolve(process.cwd(), '../frontend/src/pages/EsgManagement.tsx'), 'utf8');
  const modal = readFileSync(resolve(process.cwd(), '../frontend/src/components/EsgEntryModal.tsx'), 'utf8');
  for (const permission of [
    "Reports', 'create", "Reports', 'edit", "Reports', 'approve", "Reports', 'export",
    "Risks', 'create", "Risks', 'edit", "Risks', 'approve",
    "Vendors', 'assign", "Audits', 'create", "Audits', 'edit",
  ]) assert.match(page, new RegExp(`hasPermission\\('${permission}'\\)`));
  assert.match(page, /const permitted = next === 'accepted' \? canApproveRisk : canEditRisk/);
  assert.match(page, /if \(!canAssignVendor\)/);
  assert.match(page, /if \(!canEditAudit\)/);
  assert.match(page, /if \(!canExportReport\) throw new Error/);
  assert.match(modal, /if \(!allowed\) \{ setError/);
  assert.match(modal, /disabled=\{saving \|\| !allowed\}/);
});

test('ESG reporting remains backed by the persisted report endpoint', () => {
  const page = readFileSync(resolve(process.cwd(), '../frontend/src/pages/EsgManagement.tsx'), 'utf8');
  assert.match(page, /generateEsgReport\(reportType\)/);
  assert.match(page, /handleAction\('report-csrd'/);
  assert.match(page, /handleAction\('report-esg'/);
});

test('ESG state and actions reject stale workspace outcomes', () => {
  const page = readFileSync(resolve(process.cwd(), '../frontend/src/pages/EsgManagement.tsx'), 'utf8');
  assert.match(page, /const activeWorkspaceId = workspaceId \|\| ''/);
  assert.match(page, /const \[stateWorkspaceId, setStateWorkspaceId\] = useState\(''\)/);
  assert.match(page, /const sequence = \+\+stateRequestSequence\.current/);
  assert.match(page, /sequence !== stateRequestSequence\.current \|\| requestedWorkspaceId !== currentWorkspaceIdRef\.current/);
  assert.match(page, /setState\(null\);[\s\S]*setFeedback\(''\);[\s\S]*setEntryKind\(null\);[\s\S]*actionSequence\.current\+\+/);
  assert.match(page, /\[activeWorkspaceId, loadState\]/);
  assert.match(page, /if \(actionLock\.current\) return/);
  assert.match(page, /const requestedWorkspaceId = activeWorkspaceId;[\s\S]*if \(requestedWorkspaceId !== currentWorkspaceIdRef\.current\) return;[\s\S]*if \(requestedWorkspaceId === currentWorkspaceIdRef\.current\) setFeedback\(message\)/);
  assert.match(page, /loading \|\| stateWorkspaceId !== activeWorkspaceId/);
});

test('ESG reads and startup do not create schema or sample business records', () => {
  const repository = readFileSync(resolve(process.cwd(), 'src/repositories/esgRepo.ts'), 'utf8');
  const routes = readFileSync(resolve(process.cwd(), 'src/routes/esg.ts'), 'utf8');
  const startup = readFileSync(resolve(process.cwd(), 'src/index.ts'), 'utf8');
  const migration = readFileSync(resolve(process.cwd(), 'sql/migrations/20261125-esg-management-schema.sql'), 'utf8');
  assert.doesNotMatch(repository, /seedEsgDefaults|ensureEsgSchema|CREATE TABLE/);
  assert.doesNotMatch(startup, /ensureEsgSchema/);
  assert.match(routes, /router\.get\('\/state', requirePermission\('Reports', 'view'\)/);
  assert.equal((migration.match(/CREATE TABLE IF NOT EXISTS esg_/g) || []).length, 14);
  assert.match(migration, /Additive only; no seed or business records/);
});

test('ESG writes require explicit reviewed values and preserve numeric zero', () => {
  assert.deepEqual(validateEsgInput('/risks', {}), [
    'title is required', 'category is required', 'severity is required',
    'owner is required', 'riskScore is required', 'mitigation is required',
  ]);
  assert.deepEqual(validateEsgInput('/risks', {
    title: 'Reviewed risk', category: 'climate', severity: 'low',
    owner: 'Risk owner', riskScore: 0, mitigation: 'Monitor the recorded exposure.',
  }), []);
  assert.match(validateEsgInput('/targets', {
    targetName: 'Target', category: 'reduction', unit: '%', targetValue: 0, currentValue: 0,
    dueDate: 'not-a-date', owner: 'Owner',
  }).join(' '), /dueDate must be a valid date/);
});

test('ESG enterprise-risk links use canonical workspace records', () => {
  const modal = readFileSync(resolve(process.cwd(), '../frontend/src/components/EsgEntryModal.tsx'), 'utf8');
  const selector = readFileSync(resolve(process.cwd(), '../frontend/src/components/EsgRiskLinkSelector.tsx'), 'utf8');
  const page = readFileSync(resolve(process.cwd(), '../frontend/src/pages/EsgManagement.tsx'), 'utf8');
  const routes = readFileSync(resolve(process.cwd(), 'src/routes/esg.ts'), 'utf8');
  assert.doesNotMatch(modal, /Linked enterprise Risk ID/);
  assert.match(modal, /<EsgRiskLinkSelector/);
  assert.match(selector, /apiCall<\{ data: Risk\[\] \}>\('\/api\/v1\/risks'\)/);
  assert.match(selector, /sequence !== requestSequence\.current \|\| workspaceId !== currentWorkspace\.id/);
  assert.match(selector, /contextLabel = 'ESG risk'/);
  assert.match(selector, /No relationship is inferred from the \{contextLabel\} title or score/);
  assert.match(page, /EsgEntryModal key=\{`\$\{activeWorkspaceId\}-\$\{entryKind \|\| 'closed'\}`\}/);
  assert.match(routes, /assertWorkspaceLinks\(workspaceId, \{ risks: req\.body\?\.linkedEnterpriseRiskId \? \[req\.body\.linkedEnterpriseRiskId\] : undefined \}\)/);
  assert.match(routes, /INVALID_WORKSPACE_LINK/);
});

test('ESG analytics do not fabricate history, readiness, or maturity assurance', () => {
  const repository = readFileSync(resolve(process.cwd(), 'src/repositories/esgRepo.ts'), 'utf8');
  const page = readFileSync(resolve(process.cwd(), '../frontend/src/pages/EsgManagement.tsx'), 'utf8');
  const dashboard = readFileSync(resolve(process.cwd(), '../frontend/src/pages/Dashboard.tsx'), 'utf8');
  const analytics = repository.slice(repository.indexOf('analytics: {'), repository.indexOf('maturity: buildMaturity'));
  assert.match(analytics, /esgTrend: \[\]/);
  assert.match(analytics, /carbonTrend: \[\]/);
  assert.doesNotMatch(analytics, /month: 'Jan'/);
  assert.match(repository, /level: 'Not assessed', score: null/);
  assert.doesNotMatch(repository, /average ESG framework readiness|Board readiness tracking/);
  assert.match(page, /Operational composite, not approval/);
  assert.match(page, /Historical ESG trend is unavailable until comparable recorded snapshots exist/);
  assert.match(page, /does not prove approval or readiness/);
  assert.match(dashboard, /operational portfolio indicator/);
  assert.doesNotMatch(dashboard, /board readiness at/);
});
