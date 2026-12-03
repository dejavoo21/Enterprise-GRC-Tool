import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const routes = readFileSync('src/routes/reports.ts', 'utf8');
const index = readFileSync('src/index.ts', 'utf8');

test('legacy reporting routes retain authenticated workspace and module boundaries', () => {
  assert.match(index, /app\.use\('\/api\/v1\/reports', requireAuth, requireAuthenticatedWorkspace, requireModulePermissions\('Reports'\), reportsRouter\)/);
  assert.match(routes, /requirePermission\('Reports', 'export'\)/);
});

test('report overview scopes direct evidence aggregation to the active workspace', () => {
  assert.match(routes, /FROM evidence\s+WHERE workspace_id = \$1\s+`, \[workspaceId\]\)/);
});

test('control coverage uses one workspace-scoped query for JSON and CSV', () => {
  assert.match(routes, /async function getControlCoverage\(workspaceId: string\)/);
  assert.match(routes, /LEFT JOIN evidence e ON c\.id = e\.control_id AND e\.workspace_id = c\.workspace_id/);
  assert.match(routes, /WHERE c\.workspace_id = \$1/);
  assert.match(routes, /`, \[workspaceId\]\);/);
  assert.equal((routes.match(/getControlCoverage\(getWorkspaceId\(req\)\)/g) || []).length, 2);
  assert.doesNotMatch(routes, /LEFT JOIN evidence e ON c\.id = e\.control_id\s+GROUP BY/);
});
