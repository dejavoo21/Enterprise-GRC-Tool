import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertEvidenceRequestDecision,
  assertEvidenceRequestSubmission,
  AuditEvidenceRequestValidationError,
  normalizeAuditEvidenceDecision,
  normalizeAuditEvidenceRequestInput,
  normalizeAuditEvidenceSubmission,
} from '../services/auditEvidenceRequestRules.js';

const evidenceId='11111111-1111-4111-8111-111111111111';
const secondEvidenceId='22222222-2222-4222-8222-222222222222';
const intake={engagementId:'aeng-1',requestTitle:'Provide the quarterly access review',owner:'Access Governance',dueDate:'2027-01-31',linkedEvidence:[evidenceId]};

test('normalizes bounded Evidence request intake facts',()=>{
  assert.deepEqual(normalizeAuditEvidenceRequestInput(intake),{...intake,dueDate:'2027-01-31T00:00:00.000Z'});
  assert.deepEqual(normalizeAuditEvidenceSubmission({evidenceIds:[evidenceId,secondEvidenceId],rationale:'Evidence references are ready for independent review.'}),{evidenceIds:[evidenceId,secondEvidenceId],rationale:'Evidence references are ready for independent review.'});
  assert.deepEqual(normalizeAuditEvidenceDecision({decision:'approved',rationale:'The canonical Evidence metadata supports this request.'}),{decision:'approved',rationale:'The canonical Evidence metadata supports this request.'});
});

test('rejects caller-owned lifecycle and review fields',()=>{
  for(const value of [{...intake,status:'approved'},{...intake,evidenceReuseCount:1},{...intake,reviewedByUserId:'user-1'}])assert.throws(()=>normalizeAuditEvidenceRequestInput(value),AuditEvidenceRequestValidationError);
  assert.throws(()=>normalizeAuditEvidenceSubmission({evidenceIds:[evidenceId],rationale:'Valid rationale',status:'submitted'}),/Unsupported evidence submission fields/);
  assert.throws(()=>normalizeAuditEvidenceDecision({decision:'approved',rationale:'Valid rationale',reviewedAt:'2027-01-01'}),/Unsupported evidence decision fields/);
});

test('requires unique canonical Evidence and bounded rationales',()=>{
  assert.throws(()=>normalizeAuditEvidenceSubmission({evidenceIds:[],rationale:'A sufficiently long rationale.'}),/between 1 and 100/);
  assert.throws(()=>normalizeAuditEvidenceSubmission({evidenceIds:[evidenceId,evidenceId],rationale:'A sufficiently long rationale.'}),/must be unique/);
  assert.throws(()=>normalizeAuditEvidenceSubmission({evidenceIds:['ev-1'],rationale:'A sufficiently long rationale.'}),/canonical UUIDs/);
  assert.throws(()=>normalizeAuditEvidenceSubmission({evidenceIds:[evidenceId],rationale:'short'}),/at least 10/);
  assert.throws(()=>normalizeAuditEvidenceDecision({decision:'accepted',rationale:'A sufficiently long rationale.'}),/approved or rejected/);
});

test('enforces lifecycle state and independent review',()=>{
  assert.doesNotThrow(()=>assertEvidenceRequestSubmission('requested'));
  assert.throws(()=>assertEvidenceRequestSubmission('submitted'),/Only requested Evidence/);
  assert.doesNotThrow(()=>assertEvidenceRequestDecision('submitted','submitter-1','reviewer-1'));
  assert.throws(()=>assertEvidenceRequestDecision('submitted','user-1','user-1'),/different authorised reviewer/);
  assert.throws(()=>assertEvidenceRequestDecision('approved','submitter-1','reviewer-1'),/not awaiting review/);
});

test('Evidence intake and submission canonicalize UUID case and reject case-equivalent duplicates',()=>{
  const id='aabbccdd-1111-4111-8111-aabbccddeeff';
  const rationale='A sufficiently long rationale.';
  assert.deepEqual(normalizeAuditEvidenceRequestInput({...intake,linkedEvidence:[id.toUpperCase()]}).linkedEvidence,[id]);
  assert.deepEqual(normalizeAuditEvidenceSubmission({evidenceIds:[id.toUpperCase()],rationale}).evidenceIds,[id]);
  assert.throws(()=>normalizeAuditEvidenceRequestInput({...intake,linkedEvidence:[id,id.toUpperCase()]}),/must be unique/);
  assert.throws(()=>normalizeAuditEvidenceSubmission({evidenceIds:[id,id.toUpperCase()],rationale}),/must be unique/);
});
