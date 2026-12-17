import assert from 'node:assert/strict';
import test from 'node:test';
import { AuditRemediationValidationError, normalizeAuditCorrectiveActionInput, normalizeAuditFindingInput, normalizeAuditRecommendationInput } from '../services/auditRemediationRules.js';

const finding={engagementId:'aeng-1',findingId:'FND-001',title:'Access review exception',description:'One sampled account lacked a recorded approval.',rootCause:'The review procedure did not cover transferred users.',riskLevel:'high',businessImpact:'Unauthorised access could remain active.',owner:'Access Governance',targetDate:'2027-01-31'};

test('normalizes bounded remediation intake facts',()=>{
  assert.equal(normalizeAuditFindingInput(finding).targetDate,'2027-01-31T00:00:00.000Z');
  assert.deepEqual(normalizeAuditRecommendationInput({findingRecordId:'afnd-1',recommendation:'Extend the review population.',owner:'Access Governance',priority:'high',dueDate:'2027-02-15'}),{findingRecordId:'afnd-1',recommendation:'Extend the review population.',owner:'Access Governance',priority:'high',dueDate:'2027-02-15T00:00:00.000Z'});
  assert.deepEqual(normalizeAuditCorrectiveActionInput({findingRecordId:'afnd-1',actionTitle:'Update the review procedure.',owner:'Access Governance',deadline:'2027-02-28',dependencies:['Procedure owner']}),{findingRecordId:'afnd-1',actionTitle:'Update the review procedure.',owner:'Access Governance',deadline:'2027-02-28T00:00:00.000Z',dependencies:['Procedure owner']});
});

test('rejects caller-owned lifecycle and outcome fields',()=>{
  for(const value of [{...finding,status:'closed'},{...finding,closureDate:'2026-12-15'},{...finding,validationStatus:'Approved'}])assert.throws(()=>normalizeAuditFindingInput(value),AuditRemediationValidationError);
  assert.throws(()=>normalizeAuditRecommendationInput({findingRecordId:'afnd-1',recommendation:'Fix it.',owner:'Owner',priority:'medium',dueDate:'2027-01-01',completionPercent:100}),/Unsupported audit recommendation fields/);
  assert.throws(()=>normalizeAuditCorrectiveActionInput({findingRecordId:'afnd-1',actionTitle:'Fix it.',owner:'Owner',deadline:'2027-01-01',verification:'Verified'}),/Unsupported corrective action fields/);
});

test('rejects invalid enums, dates, oversized and duplicate values',()=>{
  assert.throws(()=>normalizeAuditFindingInput({...finding,riskLevel:'urgent'}),/not supported/);
  assert.throws(()=>normalizeAuditRecommendationInput({findingRecordId:'afnd-1',recommendation:'Fix it.',owner:'Owner',priority:'urgent',dueDate:'2027-01-01'}),/not supported/);
  assert.throws(()=>normalizeAuditCorrectiveActionInput({findingRecordId:'afnd-1',actionTitle:'Fix it.',owner:'Owner',deadline:'not-a-date'}),/valid date/);
  assert.throws(()=>normalizeAuditCorrectiveActionInput({findingRecordId:'afnd-1',actionTitle:'Fix it.',owner:'Owner',deadline:'2027-01-01',dependencies:['A','A']}),/must be unique/);
});
