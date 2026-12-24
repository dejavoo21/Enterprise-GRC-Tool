'use strict';

// A deliberately separate reader. Never import db.ts or migrate-risk.ts.
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const auditPreflight = require('./audit-recovery-preflight.cjs');

const ATTESTATION_ID = '20261122-migration-reconciliation-attestations';
const SQL = Object.freeze({
  begin: 'BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY',
  timeout: "SET LOCAL statement_timeout = '10000ms'",
  lock: "SET LOCAL lock_timeout = '2000ms'",
  target: "SELECT current_database() AS database_name,current_setting('transaction_read_only') AS read_only",
  tables: "SELECT to_regclass('public.risk_schema_migrations') IS NOT NULL AS ledger,to_regclass('public.risk_database_identity') IS NOT NULL AS identity,to_regclass('public.risk_schema_migration_attestations') IS NOT NULL AS attestations",
  identity: "SELECT identity_id::text,registered_for_release_sha FROM public.risk_database_identity WHERE status='active' ORDER BY registered_at",
  ledger: 'SELECT name,applied_at,checksum,status,execution_metadata FROM public.risk_schema_migrations ORDER BY applied_at,name',
  attestations: 'SELECT migration_id,expected_repository_checksum,database_identity_id,baseline_catalog_fingerprint,baseline_evidence_version,migration_plan_fingerprint,observed_schema_evidence,compatibility_assessment,authorising_decision,approval_reference,attested_at,reconciliation_version,release_candidate_sha,required_repair_migration_id FROM public.risk_schema_migration_attestations WHERE reconciliation_version=$1 ORDER BY migration_id',
  rollback: 'ROLLBACK',
});
const CATALOG = Object.freeze([
  "SELECT table_schema,table_name,column_name,data_type,udt_name,is_nullable,column_default,ordinal_position FROM information_schema.columns WHERE table_schema NOT LIKE 'pg_%' AND table_schema<>'information_schema' ORDER BY table_schema,table_name,ordinal_position",
  "SELECT n.nspname,c.relname,con.conname,con.contype,con.convalidated,pg_get_constraintdef(con.oid,true) FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname<>'information_schema' ORDER BY n.nspname,c.relname,con.conname",
  "SELECT schemaname,tablename,indexname,indexdef FROM pg_indexes WHERE schemaname NOT LIKE 'pg_%' AND schemaname<>'information_schema' ORDER BY schemaname,tablename,indexname",
  "SELECT n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),pg_get_function_result(p.oid),l.lanname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_language l ON l.oid=p.prolang WHERE n.nspname NOT LIKE 'pg_%' AND n.nspname<>'information_schema' ORDER BY n.nspname,p.proname,3",
  "SELECT n.nspname,c.relname,t.tgname,t.tgenabled,p.proname FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_proc p ON p.oid=t.tgfoid WHERE NOT t.tgisinternal AND n.nspname NOT LIKE 'pg_%' AND n.nspname<>'information_schema' ORDER BY n.nspname,c.relname,t.tgname",
]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA = /^[0-9a-f]{40}$/i;
const HASH = /^[0-9a-f]{64}$/i;
const codeError = code => Object.assign(new Error(code), { safeCode: code });
function assertInputs(config) {
  if (!SHA.test(config.candidate || '') || !HASH.test(config.plan || '')) throw codeError('EXPECTED_CANDIDATE_OR_PLAN_REQUIRED');
  if (!config.database || !UUID.test(config.identity || '')) throw codeError('EXPECTED_DATABASE_AND_IDENTITY_REQUIRED');
  if (!Number.isInteger(config.expectedApplied) || config.expectedApplied < 1) throw codeError('EXPECTED_APPLIED_PREFIX_REQUIRED');
}
function mapAttestation(r, rules) {
  return {
    migrationId: String(r.migration_id), expectedRepositoryChecksum: String(r.expected_repository_checksum),
    databaseIdentityId: String(r.database_identity_id), baselineCatalogFingerprint: String(r.baseline_catalog_fingerprint),
    baselineEvidenceVersion: String(r.baseline_evidence_version), migrationPlanFingerprint: String(r.migration_plan_fingerprint),
    observedSchemaEvidence: r.observed_schema_evidence, compatibilityAssessment: r.compatibility_assessment,
    authorisingDecision: r.authorising_decision, approvalReference: String(r.approval_reference || ''),
    attestedAt: rules.normalizeAttestationTimestamp(r.attested_at), reconciliationVersion: String(r.reconciliation_version),
    releaseCandidateSha: String(r.release_candidate_sha), requiredRepairMigrationId: r.required_repair_migration_id || undefined,
  };
}

// Only fixed parameterized catalog/ledger statements; no caller-supplied SQL.
async function inspect(client, manifest, rules, config) {
  assertInputs(config);
  if (rules.fingerprintMigrationPlan(manifest) !== config.plan) throw codeError('PLAN_MISMATCH');
  if (config.expectedApplied > manifest.length) throw codeError('INVALID_EXPECTED_PREFIX');
  const blockers = new Set();
  const result = {
    candidate: config.candidate, plan: config.plan, manifestEntries: manifest.length,
    expectedApplied: config.expectedApplied, transactionReadOnly: false, targetMatches: false,
    catalogCheckpoint: 'unverified', ledger: {}, constraints: {}, blockers: [],
    decision: 'HOLD', productionApproval: false,
  };
  let began = false;
  const read = async (sql, values) => (await client.query(sql, values)).rows;
  try {
    await client.query(SQL.begin); began = true;
    await client.query(SQL.timeout); await client.query(SQL.lock);
    const [target] = await read(SQL.target);
    result.transactionReadOnly = target?.read_only === 'on';
    result.targetMatches = target?.database_name === config.database;
    if (!result.transactionReadOnly || !result.targetMatches) throw codeError('TARGET_OR_READ_ONLY_MISMATCH');
    const [tables] = await read(SQL.tables);
    if (!tables?.ledger || !tables?.identity || !tables?.attestations) throw codeError('RECONCILIATION_TABLES_MISSING');
    const identities = await read(SQL.identity);
    const identityError = rules.validateDatabaseIdentity(config.identity, identities.map(x => x.identity_id), true);
    if (identityError) throw codeError('REGISTERED_IDENTITY_MISMATCH');
    result.registeredIdentityMatches = true;
    const rows = await read(SQL.ledger);
    const definitions = new Map(manifest.map((m, index) => [m.id, { ...m, index }]));
    const normalized = rows.map(row => rules.normalizeMigrationId(String(row.name)));
    const unknown = normalized.filter(id => !definitions.has(id)).length;
    const duplicate = normalized.length - new Set(normalized).size;
    const modern = rows.filter(row => Boolean(row.checksum)).sort((a,b) =>
      (definitions.get(rules.normalizeMigrationId(a.name))?.index ?? -1) - (definitions.get(rules.normalizeMigrationId(b.name))?.index ?? -1));
    const legacy = rows.filter(row => !row.checksum);
    const checksumMismatches = modern.filter(row => definitions.get(rules.normalizeMigrationId(row.name))?.sha256 !== row.checksum).length;
    const invalidStatuses = modern.filter(row => !['applied','attested'].includes(row.status)).length;
    Object.assign(result.ledger, { physicalRows: rows.length, modernRows: modern.length, legacyRows: legacy.length, unknown, duplicate, checksumMismatches, invalidStatuses,
      pendingRecordsPresent: normalized.filter(id => (definitions.get(id)?.index ?? -1) >= config.expectedApplied).length });
    if (unknown || duplicate || checksumMismatches || invalidStatuses) blockers.add('LEDGER_INTEGRITY');
    if (result.ledger.pendingRecordsPresent) blockers.add('UNEXPECTED_PENDING_LEDGER_ROWS');
    if (rules.validateReconciliationRecoveryState({ identityTableExists: tables.identity, attestationTableExists: tables.attestations,
      reconciliationLedgerApplied: modern.some(row => rules.normalizeMigrationId(row.name) === ATTESTATION_ID) })) blockers.add('RECOVERY_STATE_MISMATCH');
    const catalog = [];
    for (const query of CATALOG) catalog.push(await read(query));
    const current = rules.fingerprintCatalogEvidence(catalog);
    if (auditPreflight.applies(manifest, config.expectedApplied)) {
      result.auditRecoveryPreflight = auditPreflight.assess(catalog, await read(auditPreflight.TARGET_INDEX_SQL));
      if (result.auditRecoveryPreflight.status !== 'TARGETED_CATALOG_CHECKS_PASSED') blockers.add('AUDIT_RECOVERY_PREFLIGHT');
    } else { result.auditRecoveryPreflight = { status: 'NOT_APPLICABLE_TO_SELECTED_PREFIX' }; }
    const last = modern.at(-1);
    let metadata = last?.execution_metadata || {};
    if (typeof metadata === 'string') metadata = JSON.parse(metadata);
    result.catalogCheckpoint = !metadata.catalogFingerprintAfter ? 'missing' : rules.validateCatalogCheckpoint(current, metadata.catalogFingerprintAfter) ? 'mismatch' : 'match';
    if (result.catalogCheckpoint !== 'match') blockers.add('CATALOG_CHECKPOINT');
    // Count only validation metadata; never disclose live catalog rows or hashes.
    result.constraints.catalogNotValidated = catalog[1].filter(row => row.convalidated === false).length;
    let effective = [];
    if (legacy.length) {
      if (!config.reconciliationVersion || !config.legacyBaseline || !config.baseline || !HASH.test(config.legacyPlan || '')) {
        blockers.add('HISTORICAL_ATTESTATION_CONTEXT_REQUIRED');
      } else {
        const attRows = await read(SQL.attestations, [config.reconciliationVersion]);
        const attestations = attRows.map(row => mapAttestation(row, rules));
        const attestationIds = attestations.map(a => a.migrationId);
        if (new Set(attestationIds).size !== attestationIds.length) blockers.add('DUPLICATE_ATTESTATIONS');
        const highestLegacy = Math.max(...legacy.map(row => definitions.get(rules.normalizeMigrationId(row.name))?.index ?? -1));
        const context = { databaseIdentityId: config.identity, currentCatalogFingerprint: current,
          baselineEvidenceVersion: config.legacyBaseline, migrationPlanFingerprint: config.legacyPlan,
          releaseCandidateSha: identities[0].registered_for_release_sha, reconciliationVersion: config.reconciliationVersion,
          requireBaselineCatalogMatch: false };
        const l = rules.validateLegacyLedgerReconciliation(legacy.map(r => ({ name: r.name, appliedAt: new Date(r.applied_at).toISOString() })),
          attestations.filter(a => (definitions.get(a.migrationId)?.index ?? Infinity) <= highestLegacy), manifest, context);
        result.ledger.legacyValidationErrors = l.errors.length;
        if (l.errors.length) blockers.add('LEGACY_ATTESTATION_VALIDATION');
        effective = l.effectiveHistory.map(x => x.migrationId);
        if (modern.length) {
          const m = rules.validateModernLedgerReconciliation(effective, modern.map(r => ({ name: r.name, appliedAt: new Date(r.applied_at).toISOString(), checksum: r.checksum, status: r.status })),
            attestations, manifest, { ...context, baselineEvidenceVersion: config.baseline, migrationPlanFingerprint: config.plan, releaseCandidateSha: config.candidate, requireBaselineCatalogMatch: true });
          result.ledger.modernValidationErrors = m.errors.length;
          result.ledger.adoptionRequired = m.adoptionRequired.length;
          if (m.errors.length || m.adoptionRequired.length) blockers.add('MODERN_ATTESTATION_VALIDATION');
          effective = m.effectiveHistory.map(x => x.migrationId);
        }
      }
    } else {
      effective = modern.map(row => rules.normalizeMigrationId(row.name));
      if (modern.some(row => row.status !== 'applied')) blockers.add('UNEXPECTED_ATTESTED_STATUS');
    }
    result.ledger.effectiveApplied = effective.length;
    if (effective.length !== config.expectedApplied || effective.some((id,index) => id !== manifest[index]?.id)) blockers.add('APPLIED_PREFIX_MISMATCH');
    result.ledger.expectedLastApplied = manifest[config.expectedApplied - 1].id;
    result.ledger.expectedLastChecksumMatches = modern.some(r => rules.normalizeMigrationId(r.name) === result.ledger.expectedLastApplied && r.checksum === manifest[config.expectedApplied - 1].sha256 && r.status === 'applied');
    if (!result.ledger.expectedLastChecksumMatches) blockers.add('LAST_APPLIED_CHECKSUM_MISSING_OR_MISMATCH');
    result.blockers = [...blockers];
    result.reconciliation = blockers.size ? 'HOLD' : 'LEDGER_AND_CATALOG_CHECKS_PASSED';
    return result; // decision stays HOLD; no compatibility, restore or production approval claimed.
  } finally {
    if (began) await client.query(SQL.rollback);
  }
}

function connectionConfig(raw) {
  let u;
  try { u = new URL(raw); } catch { throw codeError('EXPLICIT_DATABASE_URL_REQUIRED'); }
  if (!['postgres:','postgresql:'].includes(u.protocol) || !u.hostname || !u.username || !u.pathname.slice(1)) throw codeError('EXPLICIT_DATABASE_URL_REQUIRED');
  // Reject connection-string parameters that could override TLS, startup settings or target selection.
  if ([...u.searchParams.keys()].some(key => key !== 'sslmode') || (u.searchParams.has('sslmode') && u.searchParams.get('sslmode') !== 'verify-full')) throw codeError('UNSAFE_CONNECTION_OPTIONS');
  if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0' || process.env.PGSSLMODE === 'disable') throw codeError('UNSAFE_TLS_ENVIRONMENT');
  u.search = '';
  return { connectionString: u.toString(), ssl: { rejectUnauthorized: true }, connectionTimeoutMillis: 5000, query_timeout: 15000,
    application_name:'laflo-release-readonly', options:'-c default_transaction_read_only=on -c statement_timeout=10000 -c lock_timeout=2000' };
}

async function main() {
  const env = process.env;
  const config = {
    candidate: env.LAFLO_RECONCILE_CANDIDATE, plan: env.LAFLO_RECONCILE_PLAN,
    database: env.LAFLO_RECONCILE_EXPECTED_DATABASE, identity: env.LAFLO_RECONCILE_EXPECTED_IDENTITY,
    expectedApplied: Number(env.LAFLO_RECONCILE_EXPECTED_APPLIED),
    reconciliationVersion: env.LAFLO_RECONCILE_VERSION, legacyBaseline: env.LAFLO_RECONCILE_LEGACY_BASELINE,
    baseline: env.LAFLO_RECONCILE_BASELINE, legacyPlan: env.LAFLO_RECONCILE_LEGACY_PLAN,
  };
  assertInputs(config);
  if (env.LAFLO_RECONCILE_READ_ONLY !== 'true') throw codeError('READ_ONLY_OPT_IN_REQUIRED');
  let head;
  try { head = execFileSync('git',['rev-parse','HEAD'], {cwd:path.resolve(__dirname,'..'),encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim(); }
  catch { throw codeError('CHECKOUT_IDENTITY_UNAVAILABLE'); }
  if (head !== config.candidate) throw codeError('CHECKOUT_CANDIDATE_MISMATCH');
  const { migrationManifest: manifest } = require('../dist/scripts/migrationManifest.js');
  const rules = require('../dist/scripts/migrationReconciliation.js');
  const { validateMigrationManifest } = require('../dist/scripts/migrationValidation.js');
  if (rules.fingerprintMigrationPlan(manifest) !== config.plan) throw codeError('PLAN_MISMATCH');
  const validation = await validateMigrationManifest(manifest, path.resolve(__dirname,'../sql/migrations'));
  if (validation.errors.length) throw codeError('MANIFEST_FILE_VALIDATION_FAILED');
  const options = connectionConfig(env.LAFLO_RECONCILE_DATABASE_URL);
  const { Client } = require('pg');
  const client = new Client(options);
  let connected = false;
  try {
    await client.connect(); connected = true;
    const report = await inspect(client, manifest, rules, config);
    console.log(JSON.stringify(report, null, 2));
    if (report.reconciliation !== 'LEDGER_AND_CATALOG_CHECKS_PASSED') process.exitCode = 2;
  } finally { if (connected) await client.end(); }
}
module.exports = { inspect, assertInputs, connectionConfig, SQL, CATALOG };
if (require.main === module) main().catch(error => {
  console.log(JSON.stringify({ decision:'HOLD', productionApproval:false, error: error.safeCode || 'INSPECTION_FAILED_REVIEW_LOCALLY' }));
  process.exitCode = 2;
});
