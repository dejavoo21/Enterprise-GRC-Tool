import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EsgSupplierValidationError, normalizeSupplierEsgIntake, normalizeSupplierEsgTransition } from '../services/esgSupplierRules.js';

const valid = {
  vendorId: '11111111-1111-4111-8111-111111111111',
  supplierEsgRating: 72,
  supplierCarbonScore: 64,
  humanRightsCompliance: 'healthy' as const,
  sustainabilityPractices: 'watch' as const,
  environmentalPerformance: 'critical' as const,
  supplierRiskLevel: 'medium' as const,
};

test('normalizes reviewed supplier ESG intake with server-owned planning state', () => {
  assert.deepEqual(normalizeSupplierEsgIntake(valid), { ...valid, assessmentStatus: 'planned' });
});

test('rejects false posture and lifecycle outcomes at intake', () => {
  assert.throws(() => normalizeSupplierEsgIntake({ ...valid, humanRightsCompliance: 'complete' as never }), /human-rights status/);
  assert.throws(() => normalizeSupplierEsgIntake({ ...valid, assessmentStatus: 'complete' }), /planned state/);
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

test('supplier assessment lifecycle is forward only with reviewed rationale', () => {
  assert.equal(normalizeSupplierEsgTransition('planned', 'in_progress', 'Assessment evidence collection has started.').status, 'in_progress');
  assert.equal(normalizeSupplierEsgTransition('in_progress', 'complete', 'Assessment evidence and posture were reviewed.').status, 'complete');
  assert.throws(() => normalizeSupplierEsgTransition('planned', 'complete', 'Skip review.'), /cannot move/);
  assert.throws(() => normalizeSupplierEsgTransition('complete', 'in_progress', 'Reopen review.'), /cannot move/);
  assert.throws(() => normalizeSupplierEsgTransition('planned', 'in_progress', 'short'), /10 and 2000/);
});

test('supplier assessment transitions are workspace locked, atomic and permission guarded', () => {
  const repository = readFileSync('src/repositories/esgRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/esg.ts', 'utf8');
  const start = repository.indexOf('export async function transitionSupplierEsgReview');
  const end = repository.indexOf('export async function listEsgIncidents', start);
  const transition = repository.slice(start, end);
  assert.match(transition, /WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(transition, /INSERT INTO esg_supplier_events/);
  assert.match(transition, /await client\.query\('COMMIT'\)/);
  assert.match(routes, /router\.post\('\/suppliers\/:id\/transition', requirePermission\('Vendors', 'assign'\)/);
  assert.match(routes, /router\.get\('\/suppliers\/:id\/history', requirePermission\('Vendors', 'view'\)/);
});

test('supplier lifecycle migration and UI preserve truthful history', () => {
  const migration = readFileSync('sql/migrations/20261203-esg-supplier-lifecycle.sql', 'utf8');
  const page = readFileSync('../frontend/src/pages/EsgManagement.tsx', 'utf8');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS esg_supplier_events/);
  assert.match(migration, /FOREIGN KEY \(workspace_id,supplier_esg_id\)/);
  assert.match(migration, /previous_status='planned' AND new_status='in_progress'/);
  assert.doesNotMatch(migration, /UPDATE\s+esg_suppliers/i);
  assert.match(page, /Review Supplier ESG assessment/);
  assert.match(page, /transitionSupplierEsgReview\(supplier\.id, next, rationale\)/);
  assert.match(page, /fetchSupplierEsgHistory\(supplier\.id\)/);
  assert.match(page, /supplierAcknowledged/);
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
  const validation = readFileSync('src/services/esgValidation.ts', 'utf8');
  const selector = readFileSync('../frontend/src/components/EsgVendorSelector.tsx', 'utf8');
  const supplierForm = modal.slice(modal.indexOf("supplier: { title: 'Add supplier ESG review'"), modal.indexOf("incident: { title: 'Log ESG incident'"));
  assert.match(modal, /EsgVendorSelector/);
  assert.doesNotMatch(modal, /name: 'supplierName'/);
  assert.doesNotMatch(supplierForm, /name: 'assessmentStatus'/);
  assert.match(supplierForm, /options: postureOptions/);
  assert.match(validation, /'\/suppliers': \['vendorId', 'supplierEsgRating', 'supplierCarbonScore', 'humanRightsCompliance', 'sustainabilityPractices', 'environmentalPerformance', 'supplierRiskLevel'\]/);
  assert.match(selector, /\/api\/v1\/vendors/);
  assert.match(selector, /requestSequence/);
  assert.match(selector, /workspaceId !== currentWorkspace\.id/);
  assert.match(selector, /No active suppliers available/);
});
