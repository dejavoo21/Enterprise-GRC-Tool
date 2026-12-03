import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(__dirname, '../../..');

test('AI system activity opens the exact current-workspace inventory record', async () => {
  const layout = await readFile(path.join(root, 'frontend/src/layouts/MainLayout.tsx'), 'utf8');
  const ledger = await readFile(path.join(root, 'frontend/src/pages/ActivityLedger.tsx'), 'utf8');
  const page = await readFile(path.join(root, 'frontend/src/pages/AiGovernance.tsx'), 'utf8');

  assert.match(layout, /entry\.targetType === 'ai_system'\) return 'ai-governance'/);
  assert.match(layout, /entry\.targetType === 'asset' \|\| entry\.targetType === 'ai_system'/);
  assert.match(ledger, /entry\.targetType === 'ai_system' \? `\/ai-governance/);
  assert.match(ledger, /Open AI System/);
  assert.match(page, /searchParams\.get\('record'\)/);
  assert.match(page, /state\.inventory\.find\(\(system\) => system\.id === routeRecordId\)/);
  assert.match(page, /setActiveSection\('inventory'\)/);
  assert.match(page, /setRouteRecordUnavailable\(!requestedSystem\)/);
  assert.match(page, /requested AI system is not available in this workspace/);
  assert.match(page, /next\.delete\('record'\)/);
  assert.match(page, /selectSystem\(system\)/);
});
