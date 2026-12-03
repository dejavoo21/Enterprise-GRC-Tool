import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertAssessmentTransition,
  assertContractTransition,
  assertIndependentDecision,
  assertSupplierCanOffboard,
  assertSupplierTransition,
  calculateContractDates,
  validateSupplierLifecycleReason,
  validateSupplierRecordInput,
} from '../services/supplierContractRules.js';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

test('supplier lifecycle accepts governed transitions and blocks shortcuts', () => {
  assert.doesNotThrow(() => assertSupplierTransition('onboarding', 'pending_approval'));
  assert.doesNotThrow(() => assertSupplierTransition('pending_approval', 'active'));
  assert.throws(() => assertSupplierTransition('onboarding', 'active'), /cannot transition/);
  assert.throws(() => assertSupplierTransition('archived', 'active'), /cannot transition/);
});

test('assessment decisions require review and independent approval', () => {
  assert.doesNotThrow(() => assertAssessmentTransition('submitted', 'under_review'));
  assert.doesNotThrow(() => assertAssessmentTransition('under_review', 'approved_with_conditions'));
  assert.throws(() => assertAssessmentTransition('in_progress', 'approved'), /cannot transition/);
  assert.throws(() => assertIndependentDecision('user-a', 'user-a', 'approved'), /creator cannot/);
  assert.doesNotThrow(() => assertIndependentDecision('user-a', 'user-b', 'approved'));
  assert.doesNotThrow(() => assertIndependentDecision('user-a', 'user-a', 'under_review'));
});

test('contract renewal dates are timezone-safe and transitions are constrained', () => {
  assert.deepEqual(calculateContractDates('2026-12-31', 30, new Date('2026-11-23T20:00:00Z')), {
    daysToExpiry: 38,
    noticeDate: '2026-12-01',
    renewalState: 'scheduled',
  });
  assert.equal(calculateContractDates('2026-12-01', 30, new Date('2026-11-23T20:00:00Z')).renewalState, 'action_required');
  assert.doesNotThrow(() => assertContractTransition('approved', 'active'));
  assert.throws(() => assertContractTransition('draft', 'active'), /cannot transition/);
});

test('supplier offboarding is blocked while operational obligations remain', () => {
  assert.throws(() => assertSupplierCanOffboard(1, 0), /OFFBOARDING|active contracts/i);
  assert.throws(() => assertSupplierCanOffboard(0, 2), /open actions/i);
  assert.doesNotThrow(() => assertSupplierCanOffboard(0, 0));
});

test('supplier lifecycle history requires a substantive bounded rationale', () => {
  assert.match(validateSupplierLifecycleReason('short') || '', /at least 10/);
  assert.match(validateSupplierLifecycleReason('x'.repeat(1001)) || '', /1000/);
  assert.equal(validateSupplierLifecycleReason('Reviewed against the current supplier record.'), null);
});

test('supplier records require bounded typed canonical input', () => {
  const valid = { name: ' Supplier ', category: ' Technology ', owner: ' Risk Office ', riskLevel: 'high', nextReviewDate: '2027-01-31', hasDPA: true, regions: [' UK '], dataTypesProcessed: [' Personal data '] };
  assert.equal(validateSupplierRecordInput(valid), null);
  assert.match(validateSupplierRecordInput({ ...valid, name: ' ' }) || '', /name is required/);
  assert.match(validateSupplierRecordInput({ ...valid, riskLevel: 'severe' }) || '', /low, medium, high or critical/);
  assert.match(validateSupplierRecordInput({ ...valid, nextReviewDate: '2027-02-31' }) || '', /valid ISO date/);
  assert.match(validateSupplierRecordInput({ ...valid, hasDPA: 'yes' }) || '', /true or false/);
  assert.match(validateSupplierRecordInput({ ...valid, regions: 'UK' }) || '', /must be an array/);
  assert.match(validateSupplierRecordInput({ owner: ' ' }, true) || '', /Owner is required/);
  assert.equal(validateSupplierRecordInput({ owner: ' Risk Office ', regions: [' UK '] }, true), null);
});

test('assessment and contract lifecycle decisions lock the current workspace record', async () => {
  const repository = await readFile(path.resolve(process.cwd(), 'src/repositories/tprmRepo.ts'), 'utf8');
  for (const table of ['vendor_risk_assessments', 'vendor_contracts']) {
    assert.match(repository, new RegExp(`SELECT status,created_by FROM ${table} WHERE workspace_id=\\$1 AND id=\\$2 FOR UPDATE`));
  }
  assert.equal((repository.match(/const client = await pool\.connect\(\);/g) || []).length >= 2, true);
  assert.equal((repository.match(/await client\.query\('COMMIT'\);/g) || []).length >= 2, true);
  assert.equal((repository.match(/validateSupplierLifecycleReason\(reason\)/g) || []).length, 2);
  assert.equal((repository.match(/lifecycleReason/g) || []).length >= 4, true);
});

test('supplier lifecycle transitions validate rationale before repository reads', async () => {
  const repository = await readFile(path.resolve(process.cwd(), 'src/repositories/vendorsRepo.ts'), 'utf8');
  const validation = repository.indexOf('validateSupplierLifecycleReason(reason)');
  const read = repository.indexOf('const current = await getVendorById', validation);
  assert.ok(validation >= 0 && read > validation);
  assert.match(repository, /current\.status, lifecycleReason/);
});
