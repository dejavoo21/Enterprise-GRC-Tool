import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(__dirname, '../../..');

test('asset activity opens the exact current-workspace asset record', async () => {
  const resolver = await readFile(path.join(root, 'frontend/src/lib/activityTarget.ts'), 'utf8');
  const page = await readFile(path.join(root, 'frontend/src/pages/Assets.tsx'), 'utf8');

  assert.match(resolver, /entry\.targetType === 'asset'[\s\S]*target\('assets', 'Open Asset', id \? `record=\$\{id\}`/);
  assert.match(page, /searchParams\.get\('record'\)/);
  assert.match(page, /API_BASE\}\/\$\{encodeURIComponent\(routeRecordId\)\}/);
  assert.match(page, /setRouteRecordUnavailable\(true\)/);
  assert.match(page, /Requested asset is not available in this workspace/);
  assert.match(page, /next\.delete\('record'\)/);
  assert.match(page, /currentWorkspace\.id, routeRecordId/);
  assert.match(page, /requestedWorkspace !== workspaceRef\.current/);
});
