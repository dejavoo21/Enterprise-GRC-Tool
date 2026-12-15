import assert from 'node:assert/strict';
import test from 'node:test';
import { AuditTestValidationError, normalizeAuditTestInput } from '../services/auditTestRules.js';

const valid = {
  engagementId: 'aeng-1', controlId: 'ctrl-1', testObjective: 'Confirm access reviews operate as designed.',
  testProcedure: 'Inspect the approved population and reperform a bounded sample.', testMethod: 'reperformance',
  samplingApproach: 'Risk-based sample of privileged accounts.', sampleReference: 'SAMPLE-01', evidence: ['evid-1'], notes: 'Draft fieldwork scope.',
};

test('normalizes governed audit fieldwork intake without accepting results', () => {
  assert.deepEqual(normalizeAuditTestInput({...valid, testObjective:`  ${valid.testObjective}  `}), valid);
});

test('rejects caller-owned outcome and reviewer fields', () => {
  for (const field of ['testingResult','reviewStatus','reviewer','reviewDate','auditorUserId','controlOwner']) {
    assert.throws(() => normalizeAuditTestInput({...valid,[field]:'spoofed'}), AuditTestValidationError);
  }
});

test('rejects unsupported methods, malformed evidence and unbounded text', () => {
  assert.throws(() => normalizeAuditTestInput({...valid,testMethod:'automated_scan'}), /not supported/);
  assert.throws(() => normalizeAuditTestInput({...valid,evidence:['evid-1','evid-1']}), /must be unique/);
  assert.throws(() => normalizeAuditTestInput({...valid,evidence:'evid-1'}), /Evidence must contain/);
  assert.throws(() => normalizeAuditTestInput({...valid,notes:'x'.repeat(4001)}), /4000 characters or fewer/);
});
