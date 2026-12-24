'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {MIGRATIONS,TARGET_INDEX_SQL,applies,assess}=require('./audit-recovery-preflight.cjs');
const {inspect,SQL,CATALOG}=require('./reconcile-release-readonly.cjs');
const rules=require(process.env.LAFLO_TEST_RULES_PATH || '../dist/scripts/migrationReconciliation.js');
function fixture(){
 const columns=[];
 const col=(table,column,data_type='text',is_nullable='YES')=>columns.push({table_schema:'public',table_name:table,column_name:column,data_type,is_nullable});
 for(const table of ['evidence','controls','audit_workpapers']){col(table,'id',table==='evidence'?'uuid':'text');col(table,'workspace_id');}
 for(const table of ['audit_tests','audit_evidence_requests','audit_engagements','audit_findings','audit_recommendations','audit_corrective_actions','audit_follow_ups'])col(table,'id');
 col('audit_tests','reviewer','text','NO');
 for(const key of ['created_by_user_id','review_status','submitted_by_user_id','reviewed_by_user_id','review_rationale'])col('audit_workpapers',key);
 for(const key of ['submitted_at','reviewed_at'])col('audit_workpapers',key,'timestamp with time zone');
 for(const key of ['id','workspace_id','workpaper_id','action','from_status','to_status','actor_user_id','rationale'])col('audit_workpaper_review_events',key);
 col('audit_workpaper_review_events','created_at','timestamp with time zone');
 const constraints=[['audit_workpapers','audit_workpapers_review_status_check','c'],['audit_workpaper_review_events','audit_workpaper_review_workspace_fk','f'],['audit_workpaper_review_events','audit_workpaper_review_transition_check','c']].map(([relname,conname,contype])=>({nspname:'public',relname,conname,contype,convalidated:true}));
 const indexes=[{schemaname:'public',tablename:'audit_workpaper_review_events',indexname:'idx_audit_workpaper_review_events_record'},{schemaname:'public',tablename:'audit_workpapers',indexname:'uq_audit_workpapers_workspace_id_id'}];
 const functions=[{nspname:'public',proname:'prevent_audit_workpaper_review_event_mutation'}];
 const triggers=[{nspname:'public',relname:'audit_workpaper_review_events',tgname:'trg_audit_workpaper_review_events_immutable',tgenabled:'O',proname:'prevent_audit_workpaper_review_event_mutation'}];
 const targetIndexes=[['evidence',['workspace_id','id']],['controls',['id','workspace_id']],['audit_workpapers',['workspace_id','id']]].map(([table_name,key_columns])=>({table_name,key_columns,index_name:table_name==='audit_workpapers'?'uq_audit_workpapers_workspace_id_id':'fixture_index',indisunique:true,indisvalid:true,indisready:true,indimmediate:true,unfiltered:true,plain_columns:true}));
 return {catalog:[columns,constraints,indexes,functions,triggers],targetIndexes,col};
}
const evaluate=f=>assess(f.catalog,f.targetIndexes);
test('stopped-prefix targeted checks pass only for matching catalog',()=>{const f=fixture();assert.equal(evaluate(f).status,'TARGETED_CATALOG_CHECKS_PASSED');assert.equal(evaluate(f).blockingCount,0);});
test('95 column and link table detected even without ledger entries',()=>{const f=fixture();f.col('audit_tests','review_status');f.col('audit_test_evidence_links','evidence_id','uuid');const r=evaluate(f);assert.equal(r.status,'HOLD');assert.equal(r.pending[0].unexpectedObjects,2);});
test('95 partial reviewer nullability change detected',()=>{const f=fixture();f.catalog[0].find(c=>c.column_name==='reviewer').is_nullable='YES';assert.equal(evaluate(f).reviewerNullableMismatch,1);});
test('96 partial function or column detected',()=>{const f=fixture();f.catalog[3].push({nspname:'public',proname:'prevent_audit_test_review_event_mutation'});f.col('audit_tests','conclusion');assert.equal(evaluate(f).pending[1].unexpectedObjects,2);});
test('97 cross-schema global constraint name collision detected',()=>{const f=fixture();f.catalog[1].push({nspname:'another',relname:'other',conname:'audit_actions_workspace_id_id_key'});assert.equal(evaluate(f).pending[2].unexpectedObjects,1);});
test('98 partial request review event and 99 snapshot separately detected',()=>{const f=fixture();f.col('audit_evidence_request_review_events','evidence_ids_snapshot','ARRAY');const r=evaluate(f);assert.equal(r.pending[3].unexpectedObjects,1);assert.equal(r.pending[4].unexpectedObjects,1);});
test('canonical UUID mismatch rejected',()=>{const f=fixture();f.catalog[0][0].data_type='text';assert.equal(evaluate(f).canonicalColumnsMismatch,1);});
for(const property of ['indisunique','indisvalid','indisready','indimmediate','unfiltered','plain_columns'])test('canonical index rejects '+property+' false',()=>{const f=fixture();f.targetIndexes[0][property]=false;assert.equal(evaluate(f).canonicalIndexFailures,1);});
test('extra key cannot masquerade as exact FK target',()=>{const f=fixture();f.targetIndexes[0].key_columns.push('other');assert.equal(evaluate(f).canonicalIndexFailures,1);});
test('disabled workpaper immutability trigger blocks',()=>{const f=fixture();f.catalog[4][0].tgenabled='D';assert.equal(evaluate(f).migration94.missingOrDisabledTrigger,1);});
test('misplaced or unvalidated 94 constraints block',()=>{const f=fixture();f.catalog[1][0].relname='other';f.catalog[1][1].convalidated=false;assert.equal(evaluate(f).migration94.missingOrInvalidConstraints,2);});
test('missing base relation blocks',()=>{const f=fixture();f.catalog[0]=f.catalog[0].filter(c=>c.table_name!=='audit_findings');assert.equal(evaluate(f).missingBaseTables,1);});
test('wrong prefix or manifest cannot activate stopped-prefix checks',()=>{const manifest=[...Array.from({length:93},(_,i)=>({id:'m'+i})),...MIGRATIONS.map(id=>({id}))];assert.equal(applies(manifest,94),true);assert.equal(applies(manifest,93),false);manifest[94].id='wrong';assert.equal(applies(manifest,94),false);});
test('malformed catalog input fails closed',()=>{assert.equal(assess([],null).status,'HOLD');});
test('supplemental query stays inside readonly rollback and blocks even if original checkpoint matches',async()=>{
 const f=fixture();f.col('audit_tests','conclusion');
 const manifest=[{id:'20261122-migration-reconciliation-attestations'},...Array.from({length:92},(_,i)=>({id:'m'+i})),...MIGRATIONS.map(id=>({id}))].map(m=>({...m,sha256:'a'.repeat(64),dependsOn:[],destructive:false}));
 const identity='12345678-1234-4123-8123-123456789abc';
 const config={candidate:'e'.repeat(40),plan:rules.fingerprintMigrationPlan(manifest),database:'test-db',identity,expectedApplied:94};
 const fp=rules.fingerprintCatalogEvidence(f.catalog);
 const ledger=manifest.slice(0,94).map(m=>({name:m.id,checksum:m.sha256,status:'applied',execution_metadata:{catalogFingerprintAfter:fp}}));
 const calls=[];
 const client={async query(sql){calls.push(sql);const i=CATALOG.indexOf(sql);if(i>=0)return {rows:f.catalog[i]};if(sql===TARGET_INDEX_SQL)return {rows:f.targetIndexes};if(sql===SQL.target)return {rows:[{database_name:'test-db',read_only:'on'}]};if(sql===SQL.tables)return {rows:[{ledger:true,identity:true,attestations:true}]};if(sql===SQL.identity)return {rows:[{identity_id:identity}]};if(sql===SQL.ledger)return {rows:ledger};if([SQL.begin,SQL.timeout,SQL.lock,SQL.rollback].includes(sql))return {rows:[]};throw new Error('Unexpected SQL');}};
 const result=await inspect(client,manifest,rules,config);assert.equal(result.catalogCheckpoint,'match');assert.ok(result.blockers.includes('AUDIT_RECOVERY_PREFLIGHT'));assert.equal(result.decision,'HOLD');assert.deepEqual(calls.slice(-2),[TARGET_INDEX_SQL,SQL.rollback]);
});
