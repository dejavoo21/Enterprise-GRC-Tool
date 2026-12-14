import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { normalizeAssetLifecycleFields, normalizeAssetSelection } from '../lib/assetMutationValidation.js';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('asset lifecycle fields remain synchronized', () => {
  assert.deepEqual(normalizeAssetLifecycleFields({}, { defaultStatus: 'requested' }), {
    status: 'requested',
    lifecycleStatus: 'requested',
  });
  assert.deepEqual(normalizeAssetLifecycleFields({ status: 'active' }), {
    status: 'active',
    lifecycleStatus: 'active',
  });
  assert.throws(
    () => normalizeAssetLifecycleFields({ status: 'active', lifecycleStatus: 'retired' }),
    /must match/,
  );
  assert.throws(() => normalizeAssetLifecycleFields({ status: 'invented' }), /invalid/);
});

test('asset bulk selection is bounded, unique and normalized', () => {
  assert.deepEqual(normalizeAssetSelection([' asset-1 ', 'asset-2']), ['asset-1', 'asset-2']);
  assert.throws(() => normalizeAssetSelection([]), /Select at least one asset/);
  assert.throws(() => normalizeAssetSelection(['asset-1', 'asset-1']), /must not contain duplicates/);
  assert.throws(() => normalizeAssetSelection(Array.from({ length: 201 }, (_, index) => `asset-${index}`)), /No more than 200/);
});

test('asset bulk persistence is exact-workspace, locked and atomic', () => {
  const repository = read('src/repositories/assetsRepo.ts');
  const operation = repository.slice(repository.indexOf('export async function bulkUpdateAssets'));
  assert.match(operation, /SELECT id FROM assets WHERE workspace_id=\$1 AND id=ANY\(\$2::text\[\]\) FOR UPDATE/);
  assert.match(operation, /selected\.rows\.length !== input\.assetIds\.length/);
  assert.match(operation, /await client\.query\('BEGIN'\)/);
  assert.match(operation, /await client\.query\('COMMIT'\)/);
  assert.match(operation, /await client\.query\('ROLLBACK'\)/);
  assert.doesNotMatch(operation, /for \(const assetId/);
});
