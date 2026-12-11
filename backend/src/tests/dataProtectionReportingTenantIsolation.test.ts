import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const routes = readFileSync('src/routes/dataProtectionReports.ts', 'utf8');
const index = readFileSync('src/index.ts', 'utf8');

test('data protection reporting retains authenticated report boundaries', () => {
  assert.match(index, /app\.use\('\/api\/v1\/reports\/data-protection', requireAuth, requireAuthenticatedWorkspace, requireModulePermissions\('Reports', \{ POST: 'view' \}\), dataProtectionReportsRouter\)/);
  assert.match(routes, /router\.post\('\/ai\/ask', requirePermission\('Reports', 'view'\)/);
});

test('data protection evidence reads require the active control workspace', () => {
  assert.equal((routes.match(/AND workspace_id = \$2/g) || []).length, 2);
  assert.equal((routes.match(/e\.workspace_id = c\.workspace_id/g) || []).length, 2);
  assert.equal((routes.match(/\[controlIds, workspaceId\]/g) || []).length, 4);
  assert.doesNotMatch(routes, /INNER JOIN evidence e ON c\.id = e\.control_id\s+WHERE/);
  assert.doesNotMatch(routes, /FROM evidence WHERE control_id = ANY\(\$1\) GROUP BY/);
});

test('data protection risk counts resolve only current-workspace risks', () => {
  assert.equal((routes.match(/INNER JOIN risks r ON r\.id = rcl\.risk_id AND r\.workspace_id = \$2/g) || []).length, 2);
  assert.match(routes, /INNER JOIN risks r ON r\.id = rcl\.risk_id AND r\.workspace_id = c\.workspace_id/);
  assert.doesNotMatch(routes, /FROM risk_control_links WHERE control_id/);
});
