import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(__dirname, '../../..');

test('asset activity opens the exact current-workspace asset record', async () => {
  const layout = await readFile(path.join(root, 'frontend/src/layouts/MainLayout.tsx'), 'utf8');
  const ledger = await readFile(path.join(root, 'frontend/src/pages/ActivityLedger.tsx'), 'utf8');
  const page = await readFile(path.join(root, 'frontend/src/pages/Assets.tsx'), 'utf8');

  assert.match(layout, /entry\.targetType === 'asset'\) return 'assets'/);
  assert.match(layout, /entry\.targetType === 'soa_document' \|\| entry\.targetType === 'control' \|\| entry\.targetType === 'asset'/);
  assert.match(ledger, /entry\.targetType === 'asset' \? `\/assets/);
  assert.match(ledger, /Open Asset/);
  assert.match(page, /searchParams\.get\('record'\)/);
  assert.match(page, /API_BASE\}\/\$\{encodeURIComponent\(routeRecordId\)\}/);
  assert.match(page, /setRouteRecordUnavailable\(true\)/);
  assert.match(page, /Requested asset is not available in this workspace/);
  assert.match(page, /next\.delete\('record'\)/);
  assert.match(page, /currentWorkspace\.id, routeRecordId/);
  assert.match(page, /requestedWorkspace !== workspaceRef\.current/);
});
