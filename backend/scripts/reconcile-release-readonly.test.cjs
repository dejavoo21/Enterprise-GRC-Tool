'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { inspect, connectionConfig, SQL, CATALOG } = require('./reconcile-release-readonly.cjs');
const rules = require(process.env.LAFLO_TEST_RULES_PATH || '../dist/scripts/migrationReconciliation.js');
const first = '20261122-migration-reconciliation-attestations';
const manifest = [
  {id:first,sha256:'a'.repeat(64),dependsOn:[],destructive:false},
  {id:'audit-workpaper',sha256:'b'.repeat(64),dependsOn:[first],destructive:false},
  {id:'audit-fieldwork',sha256:'c'.repeat(64),dependsOn:['audit-workpaper'],destructive:false},
];
const catalog = [[],[{convalidated:false}],[],[],[]];
const fingerprint = rules.fingerprintCatalogEvidence(catalog);
const identity = '12345678-1234-4123-8123-123456789abc';
const candidate = 'e'.repeat(40);
const config = {candidate,plan:rules.fingerprintMigrationPlan(manifest),database:'test-db',identity,expectedApplied:2};
const ledger = manifest.slice(0,2).map(m=>({name:m.id,checksum:m.sha256,status:'applied',applied_at:'2026-12-01T00:00:00Z',execution_metadata:{catalogFingerprintAfter:fingerprint}}));
function mock(overrides = {}) {
  const calls = [];
  return {calls, async query(sql,values) {
    calls.push({sql,values});
    if (overrides.failAt===sql) throw new Error('unexpected private connection information');
    const index=CATALOG.indexOf(sql);
    if(index>=0) return {rows:(overrides.catalog||catalog)[index]};
    switch(sql) {
      case SQL.target: return {rows:[overrides.target||{database_name:'test-db',read_only:'on'}]};
      case SQL.tables: return {rows:[overrides.tables||{ledger:true,identity:true,attestations:true}]};
      case SQL.identity: return {rows:overrides.identities||[{identity_id:identity,registered_for_release_sha:candidate}]};
      case SQL.ledger: return {rows:overrides.ledger||ledger};
      case SQL.attestations: return {rows:overrides.attestations||[]};
      case SQL.begin: case SQL.timeout: case SQL.lock: case SQL.rollback: return {rows:[]};
      default: throw new Error('Unknown SQL');
    }
  }};
}
test('fixed SELECT-only transaction, successful comparison still holds production',async()=>{
  const db=mock();
  const r=await inspect(db,manifest,rules,config);
  assert.equal(r.reconciliation,'LEDGER_AND_CATALOG_CHECKS_PASSED');
  assert.equal(r.decision,'HOLD'); assert.equal(r.productionApproval,false);
  assert.equal(r.ledger.effectiveApplied,2);
  assert.equal(r.constraints.catalogNotValidated,1);
  assert.deepEqual(db.calls.map(x=>x.sql),[SQL.begin,SQL.timeout,SQL.lock,SQL.target,SQL.tables,SQL.identity,SQL.ledger,...CATALOG,SQL.rollback]);
  assert.ok(!JSON.stringify(r).includes(identity)); assert.ok(!JSON.stringify(r).includes(fingerprint)); assert.ok(!JSON.stringify(r).includes('test-db'));
});
test('plan mismatch fails before any database queries',async()=>{
  const db=mock();
  await assert.rejects(inspect(db,manifest,rules,{...config,plan:'0'.repeat(64)}),/PLAN_MISMATCH/);
  assert.equal(db.calls.length,0);
});
for(const target of [{database_name:'elsewhere',read_only:'on'},{database_name:'test-db',read_only:'off'}]) {
  test('wrong target or non-read-only transaction fails closed and rolls back',async()=>{
    const db=mock({target});
    await assert.rejects(inspect(db,manifest,rules,config),/TARGET_OR_READ_ONLY_MISMATCH/);
    assert.equal(db.calls.at(-1).sql,SQL.rollback);
    assert.ok(!db.calls.some(x=>x.sql===SQL.ledger));
  });
}
test('ambiguous registered identity blocks before ledger access',async()=>{
  const db=mock({identities:[{identity_id:identity},{identity_id:identity}]});
  await assert.rejects(inspect(db,manifest,rules,config),/REGISTERED_IDENTITY_MISMATCH/);
  assert.ok(!db.calls.some(x=>x.sql===SQL.ledger));
});
test('missing tables blocks without creating anything',async()=>{
  const db=mock({tables:{ledger:true,identity:false,attestations:true}});
  await assert.rejects(inspect(db,manifest,rules,config),/RECONCILIATION_TABLES_MISSING/);
  assert.equal(db.calls.at(-1).sql,SQL.rollback);
});
test('changed catalog checkpoint blocks',async()=>{
  const r=await inspect(mock({catalog:[[],[],[],[],[]]}),manifest,rules,config);
  assert.equal(r.catalogCheckpoint,'mismatch');assert.ok(r.blockers.includes('CATALOG_CHECKPOINT'));
});
test('checksum mismatch, non-applied and unknown records remain blocked',async()=>{
  const r=await inspect(mock({ledger:[ledger[0],{...ledger[1],checksum:'f'.repeat(64),status:'failed'},{...ledger[1],name:'unknown-secret-row'}]}),manifest,rules,config);
  assert.equal(r.ledger.checksumMismatches,2);assert.equal(r.ledger.unknown,1);
  assert.ok(r.blockers.includes('LEDGER_INTEGRITY'));
  assert.ok(!JSON.stringify(r).includes('unknown-secret-row'));
});
test('normalized duplicate does not pass',async()=>{
  const r=await inspect(mock({ledger:[...ledger,{...ledger[1],name:ledger[1].name+'.sql'}]}),manifest,rules,config);
  assert.equal(r.ledger.duplicate,1);assert.ok(r.blockers.includes('APPLIED_PREFIX_MISMATCH'));
});
test('unexpected pending migration remains HOLD',async()=>{
  const r=await inspect(mock({ledger:[...ledger,{...ledger[1],name:manifest[2].id,checksum:manifest[2].sha256}]}),manifest,rules,config);
  assert.equal(r.ledger.pendingRecordsPresent,1);assert.ok(r.blockers.includes('UNEXPECTED_PENDING_LEDGER_ROWS'));
});
test('unknown legacy context cannot become a positive reconciliation',async()=>{
  const r=await inspect(mock({ledger:[{...ledger[0],checksum:null},ledger[1]]}),manifest,rules,config);
  assert.ok(r.blockers.includes('HISTORICAL_ATTESTATION_CONTEXT_REQUIRED'));
});
test('query failure still rolls back; no other catalog query is attempted',async()=>{
  const db=mock({failAt:CATALOG[1]});
  await assert.rejects(inspect(db,manifest,rules,config));
  assert.equal(db.calls.at(-1).sql,SQL.rollback);
  assert.ok(!db.calls.some(x=>x.sql===CATALOG[2]));
});
test('explicit connection options enforce TLS and readonly startup',()=>{
  const o=connectionConfig('postgresql://user:pw@db.example/db?sslmode=verify-full');
  assert.equal(o.ssl.rejectUnauthorized,true);assert.match(o.options,/default_transaction_read_only=on/);
  for(const input of ['','postgresql://u@db.example/db?sslmode=disable','postgresql://u@db.example/db?options=-c%20default_transaction_read_only=off','postgresql://db.example/db','postgresql://u@db.example/db?sslmode=verify-full&host=elsewhere']) assert.throws(()=>connectionConfig(input));
});
test('historical ledger validated with existing approved attestation context, no adoption writes',async()=>{
  const legacyDef={id:'legacy-first',sha256:'d'.repeat(64),dependsOn:[],destructive:false};
  const m=[legacyDef,{...manifest[0],dependsOn:[legacyDef.id]},manifest[1],manifest[2]];
  const cfg={...config,expectedApplied:3,plan:rules.fingerprintMigrationPlan(m),reconciliationVersion:'v6',
    legacyBaseline:'original',baseline:'current',legacyPlan:rules.fingerprintMigrationPlan(m.slice(0,1))};
  const prior='f'.repeat(40);
  const att={migration_id:legacyDef.id,expected_repository_checksum:legacyDef.sha256,database_identity_id:identity,
    baseline_catalog_fingerprint:'a'.repeat(64),baseline_evidence_version:'original',migration_plan_fingerprint:cfg.legacyPlan,
    observed_schema_evidence:{inspectionType:'read_only_catalog'},compatibility_assessment:'compatible',authorising_decision:'approved',
    approval_reference:'fixture',attested_at:'2026-12-01T00:00:00Z',reconciliation_version:'v6',release_candidate_sha:prior};
  const db=mock({ledger:[{name:legacyDef.id,checksum:null,applied_at:'2026-12-01T00:00:00Z'},...ledger],
    attestations:[att],identities:[{identity_id:identity,registered_for_release_sha:prior}]});
  const r=await inspect(db,m,rules,cfg);
  assert.equal(r.reconciliation,'LEDGER_AND_CATALOG_CHECKS_PASSED');
  assert.equal(r.ledger.effectiveApplied,3); assert.deepEqual(db.calls.find(x=>x.sql===SQL.attestations).values,['v6']);
  assert.equal(db.calls.at(-1).sql,SQL.rollback);
});
