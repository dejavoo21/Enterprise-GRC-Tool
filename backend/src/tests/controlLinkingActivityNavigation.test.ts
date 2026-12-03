import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), '..', path), 'utf8');

test('control and document link activity targets canonical source records', () => {
  const routes = read('backend/src/routes/controlLinking.ts');
  const resolver = read('frontend/src/lib/activityTarget.ts');

  assert.equal((routes.match(/entityType: 'control'/g) || []).length, 4);
  assert.equal((routes.match(/entityId: controlId/g) || []).length, 4);
  assert.equal((routes.match(/entityType: 'governance_document'/g) || []).length, 2);
  assert.equal((routes.match(/entityId: documentId/g) || []).length, 2);
  assert.doesNotMatch(routes, /entityType: 'link'/);
  assert.doesNotMatch(routes, /entityId: `\$\{(?:controlId|documentId)\}::/);
  assert.match(routes, /details: \{ controlId, documentId, relationType \}/);
  assert.match(routes, /details: \{ controlId, courseId, relationType \}/);
  assert.match(routes, /details: \{ documentId, courseId, relationType \}/);
  assert.match(resolver, /targetType === 'control'[\s\S]*target\('controls', 'Open Control'/);
  assert.match(resolver, /targetType === 'governance_document'[\s\S]*target\('governance-documents', 'Open Governance Document'/);
});

test('legacy ambiguous link activity remains ledger history', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  assert.doesNotMatch(resolver, /targetType === 'link'/);
});
