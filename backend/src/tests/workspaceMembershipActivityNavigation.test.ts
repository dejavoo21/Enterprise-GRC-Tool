import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), '..', path), 'utf8');

test('workspace membership activity reuses guarded workspace navigation', () => {
  const middleware = read('backend/src/middleware/authMiddleware.ts');
  const resolver = read('frontend/src/lib/activityTarget.ts');
  const page = read('frontend/src/pages/WorkspaceManagement.tsx');

  assert.match(middleware, /targetType: 'workspace_membership',[\s\S]*targetId: payload\.workspaceId/);
  assert.match(resolver, /targetType === 'workspace_membership'[\s\S]*target\('workspace-management', 'Open Workspace Access', id \? `record=\$\{id\}`/);
  assert.match(page, /requestedWorkspaceId = searchParams\.get\('record'\) \|\| ''/);
  assert.match(page, /workspaces\.find\(workspace => workspace\.id === requestedWorkspaceId\)/);
  assert.match(page, /No information from another workspace was opened/);
});

test('aggregate session activity opens the sessions section without inventing a record identifier', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  assert.match(resolver, /targetType === 'session'.*target\('admin-security-settings', 'Open Active Sessions', 'section=sessions'\)/);
});
