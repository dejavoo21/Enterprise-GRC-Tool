# Read-only release reconciliation utility (offline candidate)
Source baseline before integration: `900e267730793ed65e910bc81a692d8284cf9055`. Review only; no remote branch or production release operation authorised.

The utility is deliberately separate from the migration runner. It issues fixed, bounded queries in a single repeatable-read READ ONLY transaction, validates the connected database name and existing registered identity, compares the ledger against the repository's migration reconciliation validators, and hashes the same five ordered catalog queries as the runner. It never adopts a record, creates a ledger, changes a constraint, runs a migration, starts the application, or prints database identity, metadata rows, raw live catalog hashes or credentials. It always reports a production HOLD even when its narrower ledger/catalog checks pass.

## Offline proof
On an existing checkout, after applying the reviewed patch, build the backend normally (do not start it):
```sh
cd backend
npm run build
node --test scripts/reconcile-release-readonly.test.cjs
# The existing hosted TypeScript test glob also discovers src/tests/reconcileReleaseReadOnly.test.ts.
```

The isolated patch construction ran 14/14 tests against the exact candidate's migrationReconciliation.ts using Node 24's TypeScript stripping; the full repository build requires the real checkout. No PostgreSQL test or live reconciliation was executed.

## Later authorised read-only invocation
Use only an existing, verified database connection and locally approved identity/ledger context. Do not transmit credentials via GitHub, chat, shell history or logs. The dedicated URL must use verified TLS; no new public database endpoint or insecure certificate option is authorised. If existing verified access is unavailable, stop. Run only after verifying the intended review checkout and building its exact compiled helpers.

Set the following in the existing secure process environment (do not assign production values in this document):
- LAFLO_RECONCILE_READ_ONLY=true
- LAFLO_RECONCILE_CANDIDATE (the exact separately accepted review head containing this utility)
- LAFLO_RECONCILE_PLAN=0fc7585f82f83096257b07d3509e43cc9fd43a2ed8151663e6120e814b480779
- LAFLO_RECONCILE_EXPECTED_APPLIED=94
- LAFLO_RECONCILE_DATABASE_URL (existing connection, TLS verified, no connection options except verify-full)
- LAFLO_RECONCILE_EXPECTED_DATABASE (approved database name)
- LAFLO_RECONCILE_EXPECTED_IDENTITY (existing approved UUID)
- LAFLO_RECONCILE_VERSION, LAFLO_RECONCILE_LEGACY_BASELINE, LAFLO_RECONCILE_BASELINE, LAFLO_RECONCILE_LEGACY_PLAN (exact previously approved reconciliation context; never substitute a new approval)

Never use an earlier baseline SHA to run an integrated utility. Bind the candidate to the exact accepted checkout SHA and revalidate its plan before use. The script is executed from the backend directory with `node scripts/reconcile-release-readonly.cjs`. A blocked check returns exit 2; a zero status means ledger/catalog comparison only. It does not certify PostgreSQL migration compatibility, legacy business-row constraint exceptions, backup restoration, runtime acceptance or release approval. Keep all identity and detailed catalog evidence in the restricted operator environment. No migration runner flags should be set.

The script deliberately holds when prior attestation context is missing or stale, when a historical adoption is required, or when any identity, checksum, catalog checkpoint, prefix or recovery state mismatch arises. Do not repair automatically. Existing migration 94 and pending 95–99 are untouched.
