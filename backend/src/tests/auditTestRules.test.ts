import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertAuditTestDecision,
  assertAuditTestExecution,
  AuditTestValidationError,
  normalizeAuditTestDecision,
  normalizeAuditTestExecution,
  normalizeAuditTestInput,
} from '../services/auditTestRules.js';

const evidenceId = '11111111-1111-4111-8111-111111111111';
const valid = {
  engagementId: 'aeng-1', controlId: 'ctrl-1', testObjective: 'Confirm access reviews operate as designed.',
  testProcedure: 'Inspect the approved population and reperform a bounded sample.', testMethod: 'reperformance',
  samplingApproach: 'Risk-based sample of privileged accounts.', sampleReference: 'SAMPLE-01', evidence: [evidenceId], notes: 'Draft fieldwork scope.',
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
  assert.throws(() => normalizeAuditTestInput({...valid,evidence:[evidenceId,evidenceId]}), /must be unique/);
  assert.throws(() => normalizeAuditTestInput({...valid,evidence:'evid-1'}), /Evidence must contain/);
  assert.throws(() => normalizeAuditTestInput({...valid,evidence:['evid-1']}), /canonical UUIDs/);
  assert.throws(() => normalizeAuditTestInput({...valid,notes:'x'.repeat(4001)}), /4000 characters or fewer/);
});

test('requires canonical evidence at intake', () => {
  assert.throws(() => normalizeAuditTestInput({...valid,evidence:[]}), /between 1 and 100/);
});

test('normalizes bounded execution and review decisions', () => {
  assert.deepEqual(normalizeAuditTestExecution({testingResult:'pass',conclusion:'Control operated for the reviewed sample.',rationale:'Reperformed the documented sample.'}), {
    testingResult:'pass', conclusion:'Control operated for the reviewed sample.', rationale:'Reperformed the documented sample.',
  });
  assert.deepEqual(normalizeAuditTestDecision({decision:'approved',rationale:'Independent review completed.'}), {
    decision:'approved', rationale:'Independent review completed.',
  });
  assert.throws(() => normalizeAuditTestExecution({testingResult:'not_tested',conclusion:'No conclusion recorded.',rationale:'Not a valid execution result.'}), /not supported/);
  assert.throws(() => normalizeAuditTestExecution({testingResult:'pass',conclusion:'Recorded conclusion.',rationale:'short'}), /at least 10/);
  assert.throws(() => normalizeAuditTestDecision({decision:'approved',rationale:'Independent review completed.',reviewer:'spoofed'}), /Unsupported decision fields/);
});

test('execution conclusions enforce the persisted 10-character boundary after trimming', () => {
  const execute = (conclusion: string) => normalizeAuditTestExecution({
    testingResult: 'pass',
    conclusion,
    rationale: 'Reperformed the documented sample.',
  });
  for (const conclusion of ['', 'x', '123456789', ' 123456789 ']) {
    assert.throws(() => execute(conclusion), /Conclusion (is required|must be at least 10 characters)/);
  }
  assert.equal(execute('1234567890').conclusion, '1234567890');
  assert.equal(execute(' 1234567890 ').conclusion, '1234567890');
});

test('blocks legacy adoption, invalid transitions and self-review', () => {
  assert.throws(() => assertAuditTestExecution('draft',null,'auditor-1'), /governed adoption/);
  assert.throws(() => assertAuditTestExecution('approved','ctrl-1','auditor-1'), /draft or rejected/);
  assert.doesNotThrow(() => assertAuditTestExecution('rejected','ctrl-1','auditor-1'));
  assert.throws(() => assertAuditTestDecision('draft','executor-1','reviewer-1'), /not awaiting review/);
  assert.throws(() => assertAuditTestDecision('in_review','executor-1','executor-1'), /different authorised reviewer/);
  assert.doesNotThrow(() => assertAuditTestDecision('in_review','executor-1','reviewer-1'));
});

test('fieldwork canonicalizes UUID case and rejects case-equivalent duplicates', () => {
  const id='aabbccdd-1111-4111-8111-aabbccddeeff';
  assert.deepEqual(normalizeAuditTestInput({...valid,evidence:[id.toUpperCase()]}).evidence,[id]);
  assert.throws(()=>normalizeAuditTestInput({...valid,evidence:[id,id.toUpperCase()]}),/must be unique/);
});
