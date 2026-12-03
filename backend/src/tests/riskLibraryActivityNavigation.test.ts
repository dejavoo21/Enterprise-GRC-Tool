import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('activity surfaces preserve exact Risk Library template targets', () => {
  const layout = read('../frontend/src/layouts/MainLayout.tsx');
  const ledger = read('../frontend/src/pages/ActivityLedger.tsx');
  assert.match(layout, /entry\.targetType === 'risk_library_template'\) return 'risk-library'/);
  assert.match(layout, /entry\.targetType === 'risk_library_template'[\s\S]*record=/);
  assert.match(ledger, /entry\.targetType === 'risk_library_template' \? `\/risk-library/);
  assert.match(ledger, /entry\.targetType === 'risk_library_template' \? 'Open Risk Library Template'/);
});

test('Risk Library resolves direct targets only from guarded workspace state', () => {
  const page = read('../frontend/src/pages/RiskLibrary.tsx');
  assert.match(page, /requestedTemplateId=searchParams\.get\('record'\)/);
  assert.match(page, /setItemsWorkspaceId\(requestedWorkspaceId\)/);
  assert.match(page, /itemsWorkspaceId===currentWorkspace\.id\?items\.find\(item=>item\.id===requestedTemplateId\)/);
  assert.match(page, /setSelectedId\(requestedTemplate\.id\)/);
  assert.match(page, /requested Risk Library template is not available in this workspace/);
  assert.match(page, /next\.delete\('record'\)/);
});
