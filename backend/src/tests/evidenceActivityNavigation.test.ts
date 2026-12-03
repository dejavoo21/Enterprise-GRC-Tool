import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('activity surfaces preserve exact evidence targets', () => {
  const resolver = read('../frontend/src/lib/activityTarget.ts');
  assert.match(resolver, /entry\.targetType === 'evidence'[\s\S]*target\('evidence', 'Open Evidence', id \? `record=\$\{id\}`/);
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
