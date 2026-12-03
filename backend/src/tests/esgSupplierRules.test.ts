import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EsgSupplierValidationError, normalizeSupplierEsgIntake } from '../services/esgSupplierRules.js';

const valid = {
  vendorId: '11111111-1111-4111-8111-111111111111',
  supplierEsgRating: 72,
  supplierCarbonScore: 64,
  humanRightsCompliance: 'healthy' as const,
  sustainabilityPractices: 'watch' as const,
  environmentalPerformance: 'in_progress' as const,
  assessmentStatus: 'complete' as const,
  supplierRiskLevel: 'medium' as const,
};

test('normalizes reviewed supplier ESG intake', () => {
  assert.deepEqual(normalizeSupplierEsgIntake(valid), valid);
});

test('rejects caller-controlled supplier names and identities', () => {
  assert.throws(() => normalizeSupplierEsgIntake({ ...valid, supplierName: 'Unlinked supplier' }), EsgSupplierValidationError);
  assert.throws(() => normalizeSupplierEsgIntake({ ...valid, id: 'caller-id' }), EsgSupplierValidationError);
});

test('requires a canonical UUID and bounded scores', () => {
  assert.throws(() => normalizeSupplierEsgIntake({ ...valid, vendorId: 'vendor-elsewhere' }), /canonical supplier/);
  assert.throws(() => normalizeSupplierEsgIntake({ ...valid, supplierEsgRating: 101 }), /0 to 100/);
  assert.throws(() => normalizeSupplierEsgIntake({ ...valid, supplierCarbonScore: Number.NaN }), /0 to 100/);
});

test('repository derives supplier identity and name inside the workspace-scoped insert', () => {
  const repository = readFileSync('src/repositories/esgRepo.ts', 'utf8');
  const start = repository.indexOf('export async function createSupplierEsgRecord');
  const end = repository.indexOf('export async function listEsgIncidents', start);
  const source = repository.slice(start, end);
  assert.match(source, /SELECT \$1,\$2,v\.id,v\.name/);
  assert.match(source, /v\.workspace_id=\$2 AND v\.id=\$3::uuid AND v\.archived_at IS NULL/);
  assert.match(source, /WorkspaceLinkValidationError/);
  assert.doesNotMatch(source, /input\.supplierName/);
});

test('migration adds a nullable relationship without inferred historical updates', () => {
  const migration = readFileSync('sql/migrations/20261203-esg-supplier-vendor-link.sql', 'utf8');
  assert.match(migration, /ADD COLUMN IF NOT EXISTS vendor_id UUID/);
  assert.match(migration, /FOREIGN KEY \(workspace_id, vendor_id\)/);
  assert.match(migration, /REFERENCES vendors\(workspace_id, id\)/);
  assert.doesNotMatch(migration, /UPDATE\s+esg_suppliers/i);
  assert.doesNotMatch(migration, /vendor_id UUID NOT NULL/i);
});

test('browser requires the canonical supplier selector and guards stale workspace responses', () => {
  const modal = readFileSync('../frontend/src/components/EsgEntryModal.tsx', 'utf8');
  const selector = readFileSync('../frontend/src/components/EsgVendorSelector.tsx', 'utf8');
  assert.match(modal, /EsgVendorSelector/);
  assert.doesNotMatch(modal, /name: 'supplierName'/);
  assert.match(selector, /\/api\/v1\/vendors/);
  assert.match(selector, /requestSequence/);
  assert.match(selector, /workspaceId !== currentWorkspace\.id/);
  assert.match(selector, /No active suppliers available/);
});
