import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const page = readFileSync('../frontend/src/pages/PrivacyDataGovernance.tsx', 'utf8');
const routes = readFileSync('src/routes/privacy.ts', 'utf8');

const historyGuards = [
  ["openRopaHistory(item)", "Reports", "view"],
  ["toggleDpiaHistory(item.id)", "Risks", "view"],
  ["openPrivacyRiskHistory(risk)", "Risks", "view"],
  ["openConsentHistory(item)", "Users", "view"],
  ["openDsarHistory(item)", "Users", "view"],
  ["openBreachHistory(item)", "Audits", "view"],
  ["openRetentionHistory(item)", "Policies", "view"],
  ["openTransferHistory(item)", "Vendors", "view"],
  ["openProcessorHistory(item)", "Vendors", "view"],
  ["openGovernanceHistory(item)", "Policies", "view"],
  ["openQualityHistory(item)", "Reports", "view"],
  ["openLineageHistory(item)", "Policies", "view"],
  ["openDiscoveryHistory(item)", "Reports", "view"],
  ["openFrameworkHistory(framework)", "Policies", "view"],
  ["openAuditHistory(item)", "Audits", "view"],
] as const;

function escapePattern(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

test('Privacy history controls match their backend view permissions', () => {
  for (const [handler, resource, action] of historyGuards) {
    const control = new RegExp(
      `onClick=\\{\\(\\) => void ${escapePattern(handler)}\\}[^>]{0,240}disabled=\\{[^}]*!can\\('${resource}', '${action}'\\)`,
    );
    assert.match(page, control, `${handler} must be disabled without ${resource}.${action}`);
  }

  assert.match(
    page,
    /openComplianceHistory\(item\)[^>]{0,300}disabled=\{[^}]*!can\('Reports', 'view'\)[^}]*!can\('Evidence', 'view'\)/,
  );
});

test('Privacy history routes retain the permissions represented by the UI', () => {
  const routeGuards = [
    [/router\.get\('\/dpias\/:id\/history', requirePermission\('Risks', 'view'\)/, 'DPIA'],
    [/router\.get\('\/risks\/:id\/history', requirePermission\('Risks', 'view'\)/, 'Privacy risk'],
    [/router\.get\('\/consents\/:id\/history', requirePermission\('Users', 'view'\)/, 'Consent'],
    [/router\.get\('\/dsars\/:id\/history', requirePermission\('Users', 'view'\)/, 'DSAR'],
    [/router\.get\('\/breaches\/:id\/history', requirePermission\('Audits', 'view'\)/, 'Breach'],
    [/router\.get\('\/retention\/:id\/history', requirePermission\('Policies', 'view'\)/, 'Retention'],
    [/router\.get\('\/transfers\/:id\/history', requirePermission\('Vendors', 'view'\)/, 'Transfer'],
    [/router\.get\('\/third-parties\/:id\/history', requirePermission\('Vendors', 'view'\)/, 'Processor'],
    [/router\.get\('\/governance\/:id\/history', requirePermission\('Policies', 'view'\)/, 'Governance'],
    [/router\.get\('\/lineage\/:id\/history', requirePermission\('Policies', 'view'\)/, 'Lineage'],
    [/router\.get\('\/audits\/:id\/history', requirePermission\('Audits', 'view'\)/, 'Audit'],
  ] as const;

  for (const [pattern, label] of routeGuards) {
    assert.match(routes, pattern, `${label} history route must retain its view guard`);
  }

  assert.match(
    routes,
    /router\.get\('\/compliance-programs\/:id\/history', requirePermission\('Reports', 'view'\), requirePermission\('Evidence', 'view'\)/,
  );
});

test('Privacy framework history rejects stale workspace and closed-dialog responses', () => {
  assert.match(page, /const frameworkHistoryRequestSequence = useRef\(0\)/);
  assert.match(page, /frameworkHistoryRequestSequence\.current\+\+;[\s\S]{0,800}setFrameworkHistoryRecord\(null\)/);
  assert.match(page, /const sequence = \+\+frameworkHistoryRequestSequence\.current;[\s\S]{0,120}const workspaceId = currentWorkspace\.id/);
  assert.match(page, /sequence === frameworkHistoryRequestSequence\.current && workspaceId === currentWorkspaceIdRef\.current/);
  assert.match(page, /const closeFrameworkHistory = \(\) => \{[\s\S]{0,300}frameworkHistoryRequestSequence\.current\+\+/);
  assert.match(page, /isOpen=\{Boolean\(frameworkHistoryRecord\)\} onClose=\{closeFrameworkHistory\}/);
  assert.match(page, /onClick=\{closeFrameworkHistory\}>Close<\/Button>/);
});
