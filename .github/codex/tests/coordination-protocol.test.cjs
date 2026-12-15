const test = require('node:test');
const assert = require('node:assert/strict');
const {STATES,admit,start,finish,review,next} = require('../coordination-protocol.cjs');
const {validateResult,paths} = require('../validate-coordination-result.cjs');
const {validateCoordinationDispatch} = require('../validate-coordination-dispatch.cjs');
const fs = require('node:fs');
const path = require('node:path');
const project = {repo:'fixture/pilot',issue:4,trustedActorId:42,mode:'read-only-smoke',enabled:true,approvedSha:'a'.repeat(40)};
const task = {taskId:'PILOT-SMOKE-001',task:'coordination-smoke',sha:project.approvedSha};
const event = {name:'issue_comment',action:'created',isPR:false,repo:project.repo,issue:4,actorId:42,actorType:'User',commentId:100,ref:'refs/heads/main',sha:task.sha,body:'/coordination '+JSON.stringify(task)};
const approval = {enabled:true,repo:project.repo,taskId:task.taskId,sha:task.sha,costBoundVerified:true,scope:'read-only-smoke'};
const input = {event,project,approval,ledger:{}};
const accepted = admit(input);
const running = start(accepted,101);
const result = {repo:project.repo,sha:task.sha,taskId:task.taskId,runId:101,execution:'success',smoke:'PASS'};
const smoke = {status:'PASS',verified_filename_presence:Object.fromEntries(paths.map(p=>[p,true])),runner:'GitHub Actions read-only smoke test',next:'Human review of the run and security gates before enabling further tasks'};
test('simulated full cycle, GitHub intake -> Codex mock -> result -> independent review -> next approval',()=>{
  const ledger = {[accepted.key]:accepted};
  ledger[accepted.key] = start(ledger[accepted.key],101);
  assert.equal(validateResult(smoke),'PASS');
  ledger[accepted.key] = finish(ledger[accepted.key],result);
  assert.equal(ledger[accepted.key].state,STATES.VALIDATED);
  ledger[accepted.key] = next(review(ledger[accepted.key],true));
  assert.equal(ledger[accepted.key].state,STATES.GATE);
  assert.throws(()=>admit({...input,ledger}),/Duplicate/);
});
for (const [field,value] of Object.entries({actorId:99,actorType:'Bot',action:'edited',isPR:true,repo:'other/project',issue:2,ref:'refs/heads/feature',sha:'b'.repeat(40),body:'/coordination run arbitrary command',commentId:0})) {
  test('reject intake '+field,()=>assert.throws(()=>admit({...input,event:{...event,[field]:value}})));
}
test('disabled project and unapproved spending fail',()=>{
  assert.throws(()=>admit({...input,project:{...project,enabled:false}}));
  assert.throws(()=>admit({...input,approval:{...approval,costBoundVerified:false}}));
  assert.throws(()=>admit({...input,approval:null}));
});
test('duplicate comment and project concurrency rejected',()=>{
  const ledger = {[accepted.key]:running};
  assert.throws(()=>admit({...input,ledger}));
  const t={...task,taskId:'PILOT-SMOKE-002'};
  const e={...event,body:'/coordination '+JSON.stringify(t)};
  const a={...approval,taskId:t.taskId};
  assert.throws(()=>admit({...input,event:e,approval:a,ledger}),/Duplicate/);
  assert.throws(()=>admit({...input,event:{...e,commentId:101},approval:a,ledger}),/busy/);
});
test('multi-project isolation and approval cannot transfer',()=>{
  const p={...project,repo:'fixture/second',issue:8,trustedActorId:43};
  const e={...event,repo:p.repo,issue:8,actorId:43,commentId:200};
  const ledger = {[accepted.key]:running};
  assert.throws(()=>admit({...input,project:p,event:e,ledger}));
  assert.equal(admit({...input,project:p,event:e,approval:{...approval,repo:p.repo},ledger}).repo,p.repo);
});
test('not rerunnable and stale result rejected',()=>{
  assert.throws(()=>start(running,102));
  assert.throws(()=>finish(running,{...result,sha:'b'.repeat(40)}));
  assert.throws(()=>finish(running,{...result,runId:999}));
  assert.throws(()=>finish(finish(running,result),result));
});
test('blocked and execution failure never progress',()=>{
  for(const r of [{...result,smoke:'BLOCKED'},{...result,execution:'failure',smoke:'UNVERIFIED'}]){
    const blocked=finish(running,r);
    assert.equal(blocked.state,STATES.BLOCKED);
    assert.throws(()=>review(blocked,true));
  }
  assert.throws(()=>finish(running,{...result,execution:'failure'}));
  assert.throws(()=>review(finish(running,result),false));
});
test('semantic smoke PASS iff all expected paths exist',()=>{
  assert.equal(validateResult(smoke),'PASS');
  const missing={...smoke,verified_filename_presence:{...smoke.verified_filename_presence,[paths[0]]:false}};
  assert.equal(validateResult(missing),'INVALID');
  assert.equal(validateResult({...missing,status:'BLOCKED'}),'BLOCKED');
  assert.equal(validateResult({...smoke,status:'BLOCKED'}),'INVALID');
  assert.equal(validateResult({...smoke,leak:'secret'}),'INVALID');
  assert.equal(validateResult(null),'INVALID');
});
test('deployment config remains disabled',()=>{
  const cfg=require('../coordination-projects.json');
  assert.equal(cfg.executionEnabled,false);
  assert.ok(cfg.projects.every(p=>p.enabled===false && p.approvedSha===null));
});
test('workflow exact pins, no automatic triggers, accepted report and semantic output',()=>{
  const yml=fs.readFileSync(path.join(__dirname,'../../workflows/laflo-codex-coordination.yml'),'utf8');
  assert.deepEqual([...yml.matchAll(/^\s*uses:\s*(\S+)/gm)].map(x=>x[1]), [
    'actions/checkout@fbc6f3992d24b796d5a048ff273f7fcc4a7b6c09','actions/github-script@f28e40c7f34bde8b3046d885e986cb6290c5673b','openai/codex-action@7c536bb5d85a1862fb9196883f1e73ac7f857114','actions/github-script@f28e40c7f34bde8b3046d885e986cb6290c5673b']);
  assert.doesNotMatch(yml,/issue_comment:|schedule:|pull_request_target:/);
  assert.match(yml,/needs\.codex\.outputs\.accepted == 'true'/);
  assert.equal((yml.match(/github\.run_attempt == '1'/g)||[]).length,2);
  assert.match(yml,/Validate semantic smoke outcome/);
});
test('original validator preserves exact scope and rejects rerun',()=>{
  const d={actor:'dejavoo21',repository:'dejavoo21/Enterprise-GRC-Tool',eventName:'workflow_dispatch',ref:'refs/heads/main',task:'coordination-smoke',taskId:'LAFLO-CODEX-SMOKE-20261215-A1B2C3',sha:task.sha,expectedSha:task.sha,costApproved:'true',runAttempt:'1'};
  assert.deepEqual(validateCoordinationDispatch(d),[]);
  assert.notEqual(validateCoordinationDispatch({...d,runAttempt:'2'}).length,0);
});
const vm = require('node:vm');
const workflow = fs.readFileSync(path.join(__dirname,'../../workflows/laflo-codex-coordination.yml'),'utf8');
const reporter = workflow.split('      - name: Report status-only result to Issue 4')[1].split('          script: |\n')[1].split('\n').map(line=>line.replace(/^            /,'')).join('\n');
async function report(env, comments=[]) {
  const sent=[], failed=[];
  const context={repo:{owner:'dejavoo21',repo:'Enterprise-GRC-Tool'},serverUrl:'https://github.com',runId:123,sha:'a'.repeat(40)};
  const github={paginate:async()=>comments,rest:{issues:{listComments(){},createComment:async p=>sent.push(p.body)}}};
  await vm.runInNewContext('(async()=>{'+reporter+'})()', {process:{env},context,github,core:{setFailed:s=>failed.push(s)}});
  return {sent,failed};
}
const env={TASK_ID:'LAFLO-CODEX-SMOKE-20261215-A1B2C3',RUN_RESULT:'success',SMOKE_STATUS:'PASS'};
test('actual reporter refuses malformed ID and never echoes it',async()=>{
  const r=await report({...env,TASK_ID:'bad\nunsafe'});
  assert.equal(r.sent.length,0);assert.equal(r.failed.length,1);assert.doesNotMatch(r.failed[0],/unsafe/);
});
test('actual reporter distinguishes PASS, BLOCKED, failed, and missing outcome',async()=>{
  for(const [execution,smoke,expected] of [['success','PASS','PASS'],['success','BLOCKED','BLOCKED'],['failure','PASS','UNVERIFIED'],['success','arbitrary model data','UNVERIFIED']]){
    const r=await report({...env,RUN_RESULT:execution,SMOKE_STATUS:smoke});
    assert.equal(r.sent.length,1);assert.match(r.sent[0],new RegExp('Smoke: '+expected));assert.doesNotMatch(r.sent[0],/arbitrary model data/);
  }
});
test('actual reporter deduplicates canonical bot report, ignores impersonator',async()=>{
  const first=await report(env);
  assert.equal((await report(env,[{user:{login:'github-actions[bot]'},body:first.sent[0]}])).sent.length,0);
  assert.equal((await report(env,[{user:{login:'untrusted'},body:first.sent[0]}])).sent.length,1);
});
