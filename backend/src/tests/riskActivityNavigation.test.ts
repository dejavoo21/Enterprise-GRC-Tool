import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('activity surfaces preserve exact risk targets', () => {
  const layout = read('../frontend/src/layouts/MainLayout.tsx');
  const ledger = read('../frontend/src/pages/ActivityLedger.tsx');
  assert.match(layout, /entry\.targetType === 'risk'[\s\S]*record=/);
  assert.match(ledger, /entry\.targetType === 'risk' \? `\/risks/);
  assert.match(ledger, /entry\.targetType === 'risk' \? 'Open Risk'/);
});

test('risk workspace resolves exact targets only from guarded workspace state', () => {
  const page = read('../frontend/src/pages/Risks.tsx');
  assert.match(page, /requestedRiskId = searchParams\.get\('record'\)/);
  assert.match(page, /stateWorkspaceId === workspaceId \? state\.risks\.find\(risk => risk\.id === requestedRiskId\)/);
  assert.match(page, /setStateWorkspaceId\(requestedWorkspaceId \|\| ''\)/);
  assert.match(page, /setActiveTabState\('register'\)/);
  assert.match(page, /setSelectedRisk\(requestedRisk\)/);
  assert.match(page, /requested Risk is not available in this workspace/);
  assert.match(page, /next\.delete\('record'\)/);
});
