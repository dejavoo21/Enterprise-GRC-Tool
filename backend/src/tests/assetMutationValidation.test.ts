import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { normalizeAssetBulkUpdateInput, normalizeAssetLifecycleFields, normalizeAssetMutationInput, normalizeAssetSelection } from '../lib/assetMutationValidation.js';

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

test('asset bulk mutation input is exact and bounded', () => {
  assert.deepEqual(normalizeAssetBulkUpdateInput({ assetIds: [' asset-1 '], owner: ' Platform ', status: 'active' }), {
    assetIds: ['asset-1'], owner: 'Platform', location: undefined, classification: undefined, status: 'active', lifecycleStatus: 'active',
  });
  assert.throws(() => normalizeAssetBulkUpdateInput({ assetIds: ['asset-1'] }), /At least one bulk asset change/);
  assert.throws(() => normalizeAssetBulkUpdateInput({ assetIds: ['asset-1'], owner: '   ' }), /owner is required/);
  assert.throws(() => normalizeAssetBulkUpdateInput({ assetIds: ['asset-1'], classification: 'Secret' }), /classification is invalid/);
  assert.throws(() => normalizeAssetBulkUpdateInput({ assetIds: ['asset-1'], owner: 'A', unexpected: true }), /Unsupported bulk asset fields/);
});

test('asset create and update inputs are canonical and bounded', () => {
  assert.deepEqual(normalizeAssetMutationInput({
    name: '  Core service  ', type: 'application', owner: ' Platform ', criticality: 'high', linkedRiskIds: [' risk-1 '],
  }, { mode: 'create' }), {
    name: 'Core service', type: 'application', owner: 'Platform', criticality: 'high', linkedRiskIds: ['risk-1'], status: 'requested', lifecycleStatus: 'requested',
  });
  assert.deepEqual(normalizeAssetMutationInput({ description: ' Updated context ' }, { mode: 'update' }), { description: 'Updated context' });
  assert.throws(() => normalizeAssetMutationInput({}, { mode: 'update' }), /At least one asset change/);
  assert.throws(() => normalizeAssetMutationInput({ type: 'application', owner: 'B', criticality: 'high' }, { mode: 'create' }), /name is required/);
  assert.throws(() => normalizeAssetMutationInput({ name: 'A', type: 'application', criticality: 'high' }, { mode: 'create' }), /owner is required/);
  assert.throws(() => normalizeAssetMutationInput({ name: 'A', type: 'invented', owner: 'B', criticality: 'high' }, { mode: 'create' }), /type is invalid/);
  assert.throws(() => normalizeAssetMutationInput({ name: 'A', type: 'application', owner: 'B', criticality: 'urgent' }, { mode: 'create' }), /criticality is invalid/);
  assert.throws(() => normalizeAssetMutationInput({ unexpected: true }, { mode: 'update' }), /Unsupported asset fields/);
  assert.throws(() => normalizeAssetMutationInput({ vulnerabilities: -1 }, { mode: 'update' }), /integer from 0/);
  assert.throws(() => normalizeAssetMutationInput({ purchaseDate: 'not-a-date' }, { mode: 'update' }), /valid date/);
  assert.throws(() => normalizeAssetMutationInput({ linkedRiskIds: ['risk-1', 'risk-1'] }, { mode: 'update' }), /must not contain duplicates/);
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
