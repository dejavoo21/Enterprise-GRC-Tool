'use strict';

// Source-specific preflight for the stopped Audit release (94 applied, 95-99 pending).
// Never include these supplemental query rows in the runner's catalog fingerprint.
const MIGRATIONS = Object.freeze([
  '20261215-audit-workpaper-review',
  '20261215-audit-fieldwork-intake',
  '20261215-audit-fieldwork-review',
  '20261215-audit-remediation-integrity',
  '20261215-audit-evidence-request-review',
  '20261216-audit-review-integrity',
]);
const TARGET_INDEX_SQL = `SELECT c.relname AS table_name, idx.relname AS index_name,
  i.indisunique, i.indisvalid, i.indisready, i.indimmediate, i.indpred IS NULL AS unfiltered,
  i.indexprs IS NULL AS plain_columns,
  ARRAY(SELECT a.attname::text FROM unnest(i.indkey) WITH ORDINALITY AS k(attnum, ordinality)
    JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum=k.attnum
    WHERE k.ordinality<=i.indnkeyatts ORDER BY k.ordinality) AS key_columns
  FROM pg_index i JOIN pg_class c ON c.oid=i.indrelid
  JOIN pg_class idx ON idx.oid=i.indexrelid JOIN pg_namespace ns ON ns.oid=c.relnamespace
  WHERE ns.nspname='public' AND c.relname IN ('evidence','controls','audit_workpapers')
  ORDER BY c.relname,idx.relname`;

const pending = [
 { number:95, columns:{audit_tests:['control_id','control_title','test_objective','test_procedure','test_method','sampling_approach','sample_reference','auditor_user_id','review_status']},
   tables:['audit_test_evidence_links'], indexes:['uq_audit_tests_workspace_id_id','idx_audit_test_evidence_links_evidence'],
   constraints:['audit_tests_result_check','audit_tests_review_status_check','audit_tests_control_workspace_fk'] },
 { number:96, columns:{audit_tests:['executed_by_user_id','completed_at','conclusion','review_rationale']},
   tables:['audit_test_review_events'], indexes:['idx_audit_test_review_events_record'], constraints:['audit_test_review_transition_check'],
   functions:['prevent_audit_test_review_event_mutation'], triggers:['trg_audit_test_review_events_immutable'] },
 { number:97, constraints:['audit_engagements_workspace_id_id_key','audit_findings_workspace_id_id_key','audit_actions_workspace_id_id_key',
   'audit_findings_engagement_workspace_fk','audit_recommendations_finding_workspace_fk','audit_actions_finding_workspace_fk',
   'audit_followups_finding_workspace_fk','audit_followups_action_workspace_fk','audit_findings_lifecycle_check',
   'audit_recommendations_progress_check','audit_actions_progress_check'] },
 { number:98, columns:{audit_evidence_requests:['submitted_by_user_id','submitted_at','reviewed_by_user_id','reviewed_at','review_rationale']},
   tables:['audit_evidence_request_links','audit_evidence_request_review_events'], indexes:['idx_audit_evidence_request_events_record'],
   constraints:['audit_evidence_requests_workspace_id_id_key','audit_evidence_request_transition_check'],
   functions:['prevent_audit_evidence_request_event_mutation'], triggers:['trg_audit_evidence_request_events_immutable'] },
 { number:99, columns:{audit_test_review_events:['conclusion_snapshot','evidence_ids_snapshot'],audit_evidence_request_review_events:['evidence_ids_snapshot']},
   constraints:['audit_test_event_submission_snapshot_check','audit_evidence_event_submission_snapshot_check'] },
];
const required94 = {
 audit_workpapers:{created_by_user_id:'text',review_status:'text',submitted_by_user_id:'text',submitted_at:'timestamp with time zone',reviewed_by_user_id:'text',reviewed_at:'timestamp with time zone',review_rationale:'text'},
 audit_workpaper_review_events:{id:'text',workspace_id:'text',workpaper_id:'text',action:'text',from_status:'text',to_status:'text',actor_user_id:'text',rationale:'text',created_at:'timestamp with time zone'},
};
const canonical = {
 evidence:{id:'uuid',workspace_id:'text'},
 controls:{id:'text',workspace_id:'text'},
 audit_workpapers:{id:'text',workspace_id:'text'},
};
function applies(manifest,expectedApplied) {
 return expectedApplied === 94 && MIGRATIONS.every((id,i)=>manifest[93+i]?.id===id);
}
function assess(catalog, targetIndexes) {
 if (!Array.isArray(catalog) || catalog.length!==5 || !catalog.every(Array.isArray) || !Array.isArray(targetIndexes)) return {status:'HOLD',reason:'CATALOG_INPUT_INVALID'};
 const [columns,constraints,indexes,functions,triggers]=catalog;
 const column=(table,name)=>columns.find(c=>c.table_schema==='public'&&c.table_name===table&&c.column_name===name);
 const hasTable=table=>columns.some(c=>c.table_schema==='public'&&c.table_name===table);
 const hasColumn=(table,name)=>Boolean(column(table,name));
 const hasIndex=name=>indexes.some(i=>i.schemaname==='public'&&i.indexname===name);
 // Some migration guards check conname globally; detect collisions in every inspected schema.
 const hasConstraint=name=>constraints.some(c=>c.conname===name);
 const hasFunction=name=>functions.some(f=>f.nspname==='public'&&f.proname===name);
 const hasTrigger=name=>triggers.some(t=>t.nspname==='public'&&t.tgname===name);
 const mismatch=(expected)=>Object.entries(expected).reduce((sum,[table,cols])=>sum+Object.entries(cols).filter(([name,type])=>column(table,name)?.data_type!==type).length,0);
 const validKey=(table,keys,name)=>targetIndexes.some(i=>i.table_name===table&&(!name||i.index_name===name)&&i.indisunique===true&&i.indisvalid===true&&i.indisready===true&&i.indimmediate===true&&i.unfiltered===true&&i.plain_columns===true&&Array.isArray(i.key_columns)&&i.key_columns.join(',')===keys.join(','));
 const canonicalColumnsMismatch=mismatch(canonical);
 const canonicalIndexFailures=[['evidence',['workspace_id','id']],['controls',['id','workspace_id']],['audit_workpapers',['workspace_id','id'],'uq_audit_workpapers_workspace_id_id']].filter(([table,keys,name])=>!validKey(table,keys,name)).length;
 const missing94Columns=mismatch(required94);
 const missing94Constraints=[['audit_workpapers','audit_workpapers_review_status_check','c'],['audit_workpaper_review_events','audit_workpaper_review_workspace_fk','f'],['audit_workpaper_review_events','audit_workpaper_review_transition_check','c']]
   .filter(([table,name,type])=>!constraints.some(c=>c.nspname==='public'&&c.relname===table&&c.conname===name&&c.contype===type&&c.convalidated===true)).length;
 const missing94Index=Number(!hasIndex('uq_audit_workpapers_workspace_id_id'))+Number(!indexes.some(i=>i.schemaname==='public'&&i.tablename==='audit_workpaper_review_events'&&i.indexname==='idx_audit_workpaper_review_events_record'));
 const missing94Function=Number(!hasFunction('prevent_audit_workpaper_review_event_mutation'));
 const missing94Trigger=Number(!triggers.some(t=>t.nspname==='public'&&t.relname==='audit_workpaper_review_events'&&t.tgname==='trg_audit_workpaper_review_events_immutable'&&['O','A'].includes(t.tgenabled)&&t.proname==='prevent_audit_workpaper_review_event_mutation'));
 const groups=pending.map(p=>({migration:p.number,unexpectedObjects:
   Object.entries(p.columns||{}).reduce((n,[table,cols])=>n+cols.filter(c=>hasColumn(table,c)).length,0)
   +(p.tables||[]).filter(hasTable).length+(p.indexes||[]).filter(hasIndex).length
   +(p.constraints||[]).filter(hasConstraint).length+(p.functions||[]).filter(hasFunction).length+(p.triggers||[]).filter(hasTrigger).length}));
 const reviewerNullableMismatch=Number(column('audit_tests','reviewer')?.is_nullable!=='NO');
 const requiredBaseTables=['audit_tests','audit_evidence_requests','audit_engagements','audit_findings','audit_recommendations','audit_corrective_actions','audit_follow_ups'];
 const missingBaseTables=requiredBaseTables.filter(t=>!hasTable(t)).length;
 const blockingCount=reviewerNullableMismatch+canonicalColumnsMismatch+canonicalIndexFailures+missing94Columns+missing94Constraints+missing94Index+missing94Function+missing94Trigger+missingBaseTables+groups.reduce((n,g)=>n+g.unexpectedObjects,0);
 return {status:blockingCount?'HOLD':'TARGETED_CATALOG_CHECKS_PASSED',canonicalColumnsMismatch,canonicalIndexFailures,
   migration94:{missingOrMismatchedColumns:missing94Columns,missingOrInvalidConstraints:missing94Constraints,missingIndex:missing94Index,missingFunction:missing94Function,missingOrDisabledTrigger:missing94Trigger},
   missingBaseTables,reviewerNullableMismatch,pending:groups,blockingCount};
}
module.exports={MIGRATIONS,TARGET_INDEX_SQL,applies,assess};
