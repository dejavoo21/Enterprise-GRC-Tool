import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertAssessmentTransition,
  assertContractTransition,
  assertIndependentDecision,
  assertSubprocessorTransition,
  assertSupplierCanOffboard,
  assertSupplierTransition,
  calculateContractDates,
  validateAssessmentRecordInput,
  validateContractRecordInput,
  validateSubprocessorRecordInput,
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

test('assessment records require bounded typed canonical input', () => {
  const valid = { vendorId: 'vendor-a', assessmentType: 'periodic', riskTier: 'high', dueDate: '2027-04-30', inherentRiskScore: 80, residualRiskScore: 45, targetRiskScore: 20, notes: ' Reviewed ', evidenceRequirements: [' SOC 2 '] };
  assert.equal(validateAssessmentRecordInput(valid), null);
  assert.match(validateAssessmentRecordInput({ ...valid, vendorId: ' ' }) || '', /Supplier is required/);
  assert.match(validateAssessmentRecordInput({ ...valid, assessmentType: 'annual' }) || '', /type is invalid/);
  assert.match(validateAssessmentRecordInput({ ...valid, riskTier: 'severe' }) || '', /tier is invalid/);
  assert.match(validateAssessmentRecordInput({ ...valid, dueDate: '2027-02-31' }) || '', /valid ISO date/);
  assert.match(validateAssessmentRecordInput({ ...valid, inherentRiskScore: 101 }) || '', /between 0 and 100/);
  assert.match(validateAssessmentRecordInput({ ...valid, evidenceReferences: 'EVD-1' }) || '', /100 valid entries/);
  assert.match(validateAssessmentRecordInput({ ...valid, configuration: [] }) || '', /invalid structure/);
  assert.equal(validateAssessmentRecordInput({ notes: ' Updated ', targetRiskScore: 10 }, true), null);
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

test('contract records require bounded typed canonical input', () => {
  const valid = { vendorId: 'vendor-a', contractName: ' Master services ', contractType: 'msa', effectiveDate: '2027-01-01', expirationDate: '2027-12-31', renewalType: 'manual', renewalNoticeDays: 30, contractValue: 1000, currency: 'gbp', keyTerms: { notice: '30 days' }, documentUrl: 'https://example.test/contract' };
  assert.equal(validateContractRecordInput(valid), null);
  assert.match(validateContractRecordInput({ ...valid, contractName: ' ' }) || '', /Contract name is required/);
  assert.match(validateContractRecordInput({ ...valid, contractType: 'other' }) || '', /type is invalid/);
  assert.match(validateContractRecordInput({ ...valid, expirationDate: '2027-02-31' }) || '', /valid ISO date/);
  assert.match(validateContractRecordInput({ ...valid, expirationDate: '2026-12-31' }) || '', /before the effective date/);
  assert.match(validateContractRecordInput({ ...valid, renewalNoticeDays: -1 }) || '', /between 0 and 3650/);
  assert.match(validateContractRecordInput({ ...valid, contractValue: Number.POSITIVE_INFINITY }) || '', /non-negative number/);
  assert.match(validateContractRecordInput({ ...valid, keyTerms: [] }) || '', /must be an object/);
  assert.match(validateContractRecordInput({ ...valid, documentUrl: 'file:///contract.pdf' }) || '', /HTTP\(S\)/);
  assert.equal(validateContractRecordInput({ contractName: ' Amendment ', currency: 'usd' }, true), null);
  assert.throws(() => calculateContractDates('2027-02-31', 30), /expiry date is invalid/);
});

test('subprocessor records require bounded typed canonical input', () => {
  const valid = { vendorId: 'vendor-a', name: ' Hosting provider ', dataAccess: 'limited', dataTypes: [' Personal data '], location: ' UK ', riskTier: 'high', status: 'pending_review', contractEndDate: '2027-12-31' };
  assert.equal(validateSubprocessorRecordInput(valid), null);
  assert.match(validateSubprocessorRecordInput({ ...valid, name: ' ' }) || '', /name is required/);
  assert.match(validateSubprocessorRecordInput({ ...valid, dataAccess: 'unrestricted' }) || '', /Data access is invalid/);
  assert.match(validateSubprocessorRecordInput({ ...valid, riskTier: 'severe' }) || '', /Risk tier is invalid/);
  assert.match(validateSubprocessorRecordInput({ ...valid, status: 'deleted' }) || '', /status is invalid/);
  assert.match(validateSubprocessorRecordInput({ ...valid, contractEndDate: '2027-02-31' }) || '', /valid ISO date/);
  assert.match(validateSubprocessorRecordInput({ ...valid, dataTypes: 'Personal data' }) || '', /100 valid entries/);
  assert.equal(validateSubprocessorRecordInput({ location: ' Ireland ', status: 'active' }, true), null);
});

test('subprocessor lifecycle permits reviewed operational transitions only', () => {
  assert.doesNotThrow(() => assertSubprocessorTransition('active', 'pending_review'));
  assert.doesNotThrow(() => assertSubprocessorTransition('active', 'inactive'));
  assert.doesNotThrow(() => assertSubprocessorTransition('pending_review', 'active'));
  assert.doesNotThrow(() => assertSubprocessorTransition('pending_review', 'inactive'));
  assert.doesNotThrow(() => assertSubprocessorTransition('inactive', 'pending_review'));
  assert.throws(() => assertSubprocessorTransition('inactive', 'active'), /cannot move/);
  assert.throws(() => assertSubprocessorTransition('active', 'active'), /cannot move/);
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

test('supplier-domain lifecycle decisions lock the current workspace record', async () => {
  const repository = await readFile(path.resolve(process.cwd(), 'src/repositories/tprmRepo.ts'), 'utf8');
  for (const table of ['vendor_risk_assessments', 'vendor_contracts']) {
    assert.match(repository, new RegExp(`SELECT status,created_by FROM ${table} WHERE workspace_id=\\$1 AND id=\\$2 FOR UPDATE`));
  }
  assert.match(repository, /SELECT \* FROM vendor_subprocessors WHERE id = \$1 AND workspace_id = \$2 FOR UPDATE/);
  assert.equal((repository.match(/const client = await pool\.connect\(\);/g) || []).length >= 2, true);
  assert.equal((repository.match(/await client\.query\('COMMIT'\);/g) || []).length >= 2, true);
  assert.equal((repository.match(/validateSupplierLifecycleReason\((?:reason|input\.reason)\)/g) || []).length, 5);
  assert.equal((repository.match(/lifecycleReason/g) || []).length >= 4, true);
});

test('supplier lifecycle transitions validate rationale before repository reads', async () => {
  const repository = await readFile(path.resolve(process.cwd(), 'src/repositories/vendorsRepo.ts'), 'utf8');
  const validation = repository.indexOf('validateSupplierLifecycleReason(reason)');
  const read = repository.indexOf('const current = await getVendorById', validation);
  assert.ok(validation >= 0 && read > validation);
  assert.match(repository, /current\.status, lifecycleReason/);
});
