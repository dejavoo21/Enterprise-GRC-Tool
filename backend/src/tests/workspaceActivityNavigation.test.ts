import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('workspace activity opens only an accessible canonical workspace record', () => {
  const resolver = read('../frontend/src/lib/activityTarget.ts');
  const page = read('../frontend/src/pages/WorkspaceManagement.tsx');
  assert.match(resolver, /entry\.targetType === 'workspace'[\s\S]*target\('workspace-management', 'Open Workspace', id \? `record=\$\{id\}`/);
  assert.match(page, /requestedWorkspaceId = searchParams\.get\('record'\) \|\| ''/);
  assert.match(page, /workspaces\.find\(workspace => workspace\.id === requestedWorkspaceId\)/);
  assert.match(page, /data-workspace-record=\{workspace\.id\}/);
  assert.match(page, /requested workspace is unavailable or outside your permitted scope/);
  assert.match(page, /No information from another workspace was opened/);
  assert.match(page, /next\.delete\('record'\)/);
});
