import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('activity surfaces preserve exact evidence targets', () => {
  const layout = read('../frontend/src/layouts/MainLayout.tsx');
  const ledger = read('../frontend/src/pages/ActivityLedger.tsx');
  assert.match(layout, /entry\.targetType === 'evidence'[\s\S]*record=/);
  assert.match(ledger, /entry\.targetType === 'evidence' \? `\/evidence/);
  assert.match(ledger, /entry\.targetType === 'evidence' \? 'Open Evidence'/);
});

test('evidence register resolves only loaded workspace records and suppresses stale detail responses', () => {
  const page = read('../frontend/src/pages/Evidence.tsx');
  assert.match(page, /requestedEvidenceId = searchParams\.get\('record'\)/);
  assert.match(page, /evidence\.find\(item => item\.id === requestedEvidenceId\)/);
  assert.match(page, /requested evidence record is unavailable in the current workspace/);
  assert.match(page, /params\.delete\('record'\)/);
  assert.match(page, /sequence===sequenceRef\.current&&requestedWorkspaceId===workspaceIdRef\.current/);
  assert.match(page, /return\(\)=>\{sequenceRef\.current\+\+;\}/);
});
