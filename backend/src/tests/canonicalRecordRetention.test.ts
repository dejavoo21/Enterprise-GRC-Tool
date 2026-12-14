import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('canonical GRC repositories expose no physical record deletion path', () => {
  const repositories = {
    assets: read('src/repositories/assetsRepo.ts'),
    controls: read('src/repositories/controlsRepo.ts'),
    evidence: read('src/repositories/evidenceRepo.ts'),
    risks: read('src/repositories/risksRepo.ts'),
    vendors: read('src/repositories/vendorsRepo.ts'),
  };

  assert.doesNotMatch(repositories.assets, /export async function deleteAsset|DELETE FROM assets\b/i);
  assert.doesNotMatch(repositories.controls, /export async function deleteControl|DELETE FROM controls\b/i);
  assert.doesNotMatch(repositories.evidence, /export async function deleteEvidence|DELETE FROM evidence\b/i);
  assert.doesNotMatch(repositories.risks, /export async function deleteRisk|DELETE FROM risks\b/i);
  assert.doesNotMatch(repositories.vendors, /export async function deleteVendor|DELETE FROM vendors\b/i);
});

test('governed retention paths remain available', () => {
  const controls = read('src/repositories/controlsRepo.ts');
  const vendors = read('src/repositories/vendorsRepo.ts');
  const controlRoutes = read('src/routes/controls.ts');
  const vendorRoutes = read('src/routes/vendors.ts');

  assert.match(controls, /export async function archiveControl/);
  assert.match(controlRoutes, /router\.post\('\/:id\/archive'/);
  assert.match(vendors, /export async function transitionVendor/);
  assert.match(vendorRoutes, /transitionVendor/);
});
