import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('activity surfaces preserve exact Risk Library template targets', () => {
  const resolver = read('../frontend/src/lib/activityTarget.ts');
  assert.match(resolver, /entry\.targetType === 'risk_library_template'[\s\S]*target\('risk-library', 'Open Risk Library Template', id \? `record=\$\{id\}`/);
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
