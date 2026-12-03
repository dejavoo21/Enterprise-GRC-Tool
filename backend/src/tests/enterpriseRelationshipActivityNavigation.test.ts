import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFile(resolve(process.cwd(), '..', path), 'utf8');

test('enterprise relationship activity opens the guarded canonical explorer', async () => {
  const [targets, app, page, explorer, routes] = await Promise.all([
    read('frontend/src/lib/activityTarget.ts'),
    read('frontend/src/App.tsx'),
    read('frontend/src/pages/EnterpriseRelationshipDetail.tsx'),
    read('frontend/src/components/RelationshipExplorer.tsx'),
    read('backend/src/routes/relationships.ts'),
  ]);
  assert.match(targets, /targetType === 'enterprise_relationship'[\s\S]*target\('relationships', 'Open Relationship'/);
  assert.match(app, /relationships: '\/relationships'/);
  assert.match(page, /getRelationshipContext\(recordId\)/);
  assert.match(page, /initialRelationshipId=\{relationship\.id\}/);
  assert.match(page, /requestSequence\.current/);
  assert.match(explorer, /getRelationships\(requestedContext\.entityType, requestedContext\.entityId, Boolean\(initialRelationshipId\)\)/);
  assert.match(explorer, /void openHistory\(requestedRelationship\)/);
  assert.match(routes, /router\.get\('\/context\/:id',[\s\S]*requireEntityPermission\('view', sourceTypeFromRelationship\)[\s\S]*requireEntityPermission\('view', targetTypeFromRelationship\)/);
});
