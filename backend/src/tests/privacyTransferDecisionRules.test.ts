import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { normalizePrivacyTransferDecision, PrivacyTransferDecisionValidationError } from '../services/privacyTransferDecisionRules.js';
import type { DataTransferRecord } from '../types/privacy.js';

const transfer: DataTransferRecord = {
  id: 'transfer-1', workspaceId: 'workspace-a', transferName: 'Support transfer', transferType: 'cross_border', transferMechanism: 'SCC',
  jurisdiction: 'EU to US', sccInPlace: true, bcrInPlace: false, transferRiskRating: 'medium', reviewStatus: 'pending_review',
  reviewDate: '2027-06-30T00:00:00.000Z', createdAt: '2026-12-11T00:00:00.000Z', updatedAt: '2026-12-11T00:00:00.000Z',
};

test('transfer review records explicit approval or rejection with evidence', () => {
  assert.deepEqual(normalizePrivacyTransferDecision(transfer, 'approve', { rationale: 'Reviewed against the recorded transfer evidence.', evidence: ['EVD-1', 'EVD-1', 'EVD-2'] }), {
    reviewStatus: 'approved', rationale: 'Reviewed against the recorded transfer evidence.', evidence: ['EVD-1', 'EVD-2'],
  });
  assert.equal(normalizePrivacyTransferDecision(transfer, 'reject', { rationale: 'Required safeguards are not evidenced.', evidence: ['EVD-3'] }).reviewStatus, 'rejected');
});

test('transfer review is terminal and requires bounded rationale and evidence', () => {
  assert.throws(() => normalizePrivacyTransferDecision({ ...transfer, reviewStatus: 'approved' }, 'reject', { rationale: 'A sufficient rationale is present.', evidence: ['EVD-1'] }), /Only a pending transfer/);
  assert.throws(() => normalizePrivacyTransferDecision(transfer, 'approve', { rationale: 'short', evidence: ['EVD-1'] }), PrivacyTransferDecisionValidationError);
  assert.throws(() => normalizePrivacyTransferDecision(transfer, 'approve', { rationale: 'A sufficient rationale is present.', evidence: [] }), /between 1 and 20/);
});

test('transfer decisions require approval permission, workspace locking, and audit history', () => {
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  assert.match(routes, /transfers\/:id\/decision', requirePermission\('Vendors', 'approve'\)/);
  assert.match(routes, /transfers\/:id\/history', requirePermission\('Vendors', 'view'\)/);
  assert.match(repository, /privacy_transfers WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(repository, /INSERT INTO privacy_transfer_decision_events/);
});
