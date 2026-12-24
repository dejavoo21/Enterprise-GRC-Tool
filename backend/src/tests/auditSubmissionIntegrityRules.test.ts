import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { matchesAuditEvidenceSubmission, matchesAuditTestSubmission, sameAuditEvidenceReferences } from '../services/auditSubmissionIntegrityRules.js';

const a='aabbccdd-1111-4111-8111-aabbccddeeff';
const b='aabbccdd-2222-4222-8222-aabbccddeeff';
const c='aabbccdd-3333-4333-8333-aabbccddeeff';
const fieldwork={executed_by_user_id:'executor',testing_result:'fail',conclusion:'Control failed its documented sample.',evidence:[a,b]};
const submitted={actor_user_id:'executor',testing_result:'fail',conclusion_snapshot:fieldwork.conclusion,evidence_ids_snapshot:[b,a]};
const request={submitted_by_user_id:'submitter',linked_evidence:[a,b],evidence_reuse_count:2};
const evidenceSubmission={actor_user_id:'submitter',evidence_ids_snapshot:[a,b]};

test('canonical sets compare case-insensitively and independently of row order without altering inputs',()=>{
  const ids=[b,a.toUpperCase()];
  assert.equal(sameAuditEvidenceReferences([a,b],ids,[a,b]),true);
  assert.deepEqual(ids,[b,a.toUpperCase()]);
});

test('missing, empty, malformed, duplicate, or oversized references never match',()=>{
  for(const value of [undefined,null,[],[a,a.toUpperCase()],['not-uuid'],Array(101).fill(a),[a,7],Array(1)])assert.equal(sameAuditEvidenceReferences(value,value),false);
  assert.equal(sameAuditEvidenceReferences([a]),false);
});

test('fieldwork allows the exact submitted result, conclusion and canonical Evidence set',()=>{
  assert.equal(matchesAuditTestSubmission(fieldwork,[b,a],[submitted]),true);
});

test('fieldwork rejects missing, ambiguous or legacy submission snapshots',()=>{
  for(const events of [[],[submitted,submitted],[{...submitted,evidence_ids_snapshot:null}],[{...submitted,conclusion_snapshot:null}]])assert.equal(matchesAuditTestSubmission(fieldwork,[a,b],events),false);
});

test('fieldwork rejects changed result, conclusion, actor or displayed references',()=>{
  for(const row of [{...fieldwork,testing_result:'pass'},{...fieldwork,conclusion:'A different conclusion.'},{...fieldwork,executed_by_user_id:'someone-else'},{...fieldwork,evidence:[a,c]},{...fieldwork,evidence:[a,a]}])assert.equal(matchesAuditTestSubmission(row,[a,b],[submitted]),false);
});

test('fieldwork rejects added, removed, replaced or duplicate canonical links',()=>{
  for(const links of [[a],[a,b,c],[a,c],[a,a]])assert.equal(matchesAuditTestSubmission(fieldwork,links,[submitted]),false);
});

test('fieldwork rejects untested or short ungoverned conclusions even if snapshot matches',()=>{
  assert.equal(matchesAuditTestSubmission({...fieldwork,testing_result:'not_tested'},[a,b],[{...submitted,testing_result:'not_tested'}]),false);
  assert.equal(matchesAuditTestSubmission({...fieldwork,conclusion:'short'},[a,b],[{...submitted,conclusion_snapshot:'short'}]),false);
});

test('Evidence request permits only the exact unique canonical submitted set',()=>{
  assert.equal(matchesAuditEvidenceSubmission(request,[b,a],[evidenceSubmission]),true);
  for(const links of [[],[a],[a,b,c],[a,c],[a,a]])assert.equal(matchesAuditEvidenceSubmission(request,links,[evidenceSubmission]),false);
});

test('Evidence request rejects altered submitter, count, display, or missing and ambiguous event',()=>{
  for(const row of [{...request,submitted_by_user_id:null},{...request,submitted_by_user_id:'other'},{...request,evidence_reuse_count:1},{...request,linked_evidence:[a,c]}])assert.equal(matchesAuditEvidenceSubmission(row,[a,b],[evidenceSubmission]),false);
  for(const events of [[],[evidenceSubmission,evidenceSubmission],[{...evidenceSubmission,evidence_ids_snapshot:null}]])assert.equal(matchesAuditEvidenceSubmission(request,[a,b],events),false);
});

test('repository links decisions to exact same-workspace submission timestamps and checks before writes',()=>{
  const repo=readFileSync(resolve(process.cwd(),'src/repositories/auditManagementRepo.ts'),'utf8');
  for(const [method,join,check,update] of [
    ['decideAuditTestReview','e.created_at=t.completed_at','matchesAuditTestSubmission(current,evidenceIds,submissions)','UPDATE audit_tests SET review_status'],
    ['decideEvidenceRequest','e.created_at=r.submitted_at','matchesAuditEvidenceSubmission(current,evidenceIds,submissions)','UPDATE audit_evidence_requests SET status'],
  ]){
    const start=repo.indexOf('export async function '+method);
    const end=repo.indexOf('export async function',start+30);
    const operation=repo.slice(start,end);
    assert.ok(operation.includes('FOR UPDATE'));
    assert.ok(operation.includes('FOR SHARE'));
    assert.ok(operation.includes('e.workspace_id=$1'));
    assert.ok(operation.includes(join+' LIMIT 2'));
    assert.ok(operation.indexOf(check)>operation.indexOf(join));
    assert.ok(operation.indexOf(check)<operation.indexOf(update));
    assert.ok(operation.includes("client.query('ROLLBACK')"));
  }
});
