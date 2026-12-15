# LAFLO Workflow Scope Correction And Migrations 78-93 Decision

**Prepared:** 15 December 2026
**Published baseline:** `e66a8d08a37db31d9118d3b7d805a7a38be0e693`
**Published review candidate:** `f12398ee9d0c8f5b2fab4a2164496e57a6028a6e` (hosted run `49502419032` passed)
**Functional corrections included:** `c6e29b440f2ee78e6226da257196067f9f97f59f`, `e559141d`, `70e1e311`, `941e6244`
**Production database evidence:** coordination records report effective migration coverage through entry 77; this was not re-read from production for this packet.

## Release Position

> **Current status, 15 December 2026:** The owner-approved v5 reconciliation package was persisted, migrations 78-93 were applied and verified, GitHub `main` was fast-forwarded to `f12398ee9d0c8f5b2fab4a2164496e57a6028a6e`, and the linked Railway backend and frontend deployments reached `SUCCESS`. The pre-execution No-Go position and stop/recovery evidence below are retained as historical decision evidence; they are not the current migration state. Eight intentional `NOT VALID` constraints still require separately governed legacy-data reconciliation before validation, and restore remains unrehearsed under the recorded owner risk acceptance.

The P1 workflow-template activation finding is corrected offline. Active template creation and later status activation now derive the caller's effective visible source domains, acquire the same transaction-scoped workspace/name advisory lock, lock active same-name definitions, and reject the operation before any indirect update when an active definition belongs to a source domain the caller cannot view. A visible same-domain version can still be superseded under the existing workspace/name versioning contract. The follow-up independent review finding is also corrected: template mutation and its mandatory central Activity Ledger entry now commit or roll back together, the repository forces authoritative workspace and authenticated actor attribution, and denied conflicts no longer disclose that the inaccessible sibling belongs to another source domain. No schema or migration changed for these corrections.

**Historical pre-execution position:** Production promotion remained **No-Go** until independent review closed, a fresh production preflight and backup decision was completed, migrations 78-93 were separately authorised and executed, and targeted PostgreSQL and authenticated acceptance began. This statement records the decision gate that applied before the completed release; it is not current authorisation or current deployment status.

## Pending Migration Set

All sixteen entries are registered as non-destructive in the deterministic 93-entry manifest. That classification does not remove lock, constraint, compatibility, or partial-release risk.

| Entry | Migration | Purpose |
| ---: | --- | --- |
| 78 | `20261211-privacy-dsar-rejection-lifecycle` | Add governed DSAR rejection provenance and immutable lifecycle events. |
| 79 | `20261211-privacy-breach-lifecycle` | Add breach transitions, notification decisions, evidence references, and lifecycle history. |
| 80 | `20261211-privacy-processor-assessments` | Add processor-assessment decisions, DPA posture, evidence, and history. |
| 81 | `20261211-privacy-retention-decisions` | Add retention hold, archive, disposal, violation decisions, and history. |
| 82 | `20261211-privacy-audit-lifecycle` | Add privacy-audit execution, reviewed outcomes, evidence, and history. |
| 83 | `20261211-privacy-risk-lifecycle` | Add privacy-risk assessment, treatment, canonical Risk linkage, and history. |
| 84 | `20261211-privacy-transfer-decisions` | Add governed transfer decisions and evidence without asserting legal adequacy. |
| 85 | `20261211-privacy-discovery-lifecycle` | Add human-reviewed discovery execution and findings without claiming automated scanning. |
| 86 | `20261211-privacy-quality-lifecycle` | Add governed quality reassessment, derived scoring, completion evidence, and history. |
| 87 | `20261211-privacy-governance-lifecycle` | Add data-domain ownership review and history. |
| 88 | `20261211-privacy-lineage-reviews` | Add data-lineage review snapshots and history. |
| 89 | `20261211-privacy-reporting-center-link` | Link Privacy snapshots to canonical Reporting Center records. |
| 90 | `20261211-privacy-ropa-lifecycle` | Add evidence-backed RoPA review transitions and history. |
| 91 | `20261211-privacy-consent-decisions` | Add consent renewal and withdrawal decisions with evidence-backed history. |
| 92 | `20261211-privacy-compliance-assessments` | Add evidence-backed Privacy compliance assessments without asserting certification. |
| 93 | `20261211-privacy-framework-adoption` | Add canonical framework adoption and independently reviewed lifecycle decisions. |

## Required Preflight And Backup Controls

1. Reconfirm the exact Git candidate, 93-entry manifest fingerprint, production database identity, database name, registered reconciliation evidence, and a contiguous effective ledger prefix through entry 77. Do not infer this from this document.
2. Run bounded read-only catalog checks for objects touched by entries 78-93, incompatible existing columns/constraints/indexes, invalid indexes, unvalidated constraints, duplicate keys, nullability conflicts, and data that would violate new checks. Return aggregate counts only.
3. Establish a fresh custom-format `pg_dump` immediately before migration, validate it with `pg_restore --list`, and record UTC timestamp, size, SHA-256, restricted local location, and restore commands. The recorded 3 December backup predates this release and is not sufficient evidence of current recoverability.
4. Confirm free local disk space and PostgreSQL client/server compatibility. Do not upload the archive to GitHub or Railway.
5. Confirm an accountable migration operator, release approver, backup custodian, recovery decision owner, application-verification owner, and a quiet maintenance window. Suspend writes for the bounded migration/deployment interval.
6. The existing backup history has no completed restore rehearsal. Either provide current restore-test evidence or obtain an explicit owner decision accepting that residual risk for this exact release.

## Controlled Sequencing And Stop Conditions

The repository runner requires explicit execution and production approvals, expected database name and identity, exact 40-character release SHA, approved reconciliation bindings, and a valid manifest. It takes the global `laflo-risk-migrations` advisory lock and runs each migration in its own transaction.

Recommended sequence:

1. Freeze the exact candidate and pass hosted frontend/backend CI.
2. Complete the fresh backup and read-only preflight above.
3. Execute entries 78-93 with `MIGRATION_STATEMENT_TIMEOUT_MS=30000` and `MIGRATION_LOCK_TIMEOUT_MS=5000` while application writes are quiesced.
4. Verify all sixteen ledger rows, exact checksums, contiguous 93-entry history, required catalog objects, zero invalid indexes, zero unexpectedly unvalidated constraints, and the final catalog checkpoint.
5. Only after database verification, fast-forward `main` and deploy the exact backend and frontend candidate using their existing Railway service contexts.
6. Verify backend health, frontend availability, deployed identity, then perform targeted authenticated acceptance.

Stop before or during migration on any backup, identity, manifest, ledger, attestation, catalog, duplicate/nullability, lock-timeout, statement-timeout, SQL, checksum, or checkpoint mismatch. Stop deployment on hosted-CI failure, remote divergence, migration incompleteness, build-context mismatch, unhealthy service, or deployed-SHA mismatch.

## Partial-Failure And Recovery Position

- A failed current migration is rolled back; earlier migrations committed in the same run remain applied and recorded. The runner is designed to re-read the exact ledger and resume only from a valid contiguous prefix.
- Do not delete ledger rows, edit checksums, rerun SQL manually, apply later entries out of order, or perform an automatic destructive rollback.
- Keep application writes stopped after a partial migration until the committed prefix and old-application compatibility are assessed. Although the manifest marks these migrations non-destructive, new constraints can still affect old write paths.
- Retry only after identifying the failure, repeating bounded identity/ledger/catalog checks, and confirming the same exact candidate and migration plan.
- Use restore only under a separately approved recovery decision when forward recovery is unsafe. The existing restore procedure has not been rehearsed, so recovery time and restore success remain unverified.

## Runtime And Dependency Evidence

- Backend and frontend builds pass with the repository's Node 20 toolchain. GitHub validation uses Node 20; backend and frontend Docker/Nixpacks definitions also select Node 20.
- Exact Node minor versions are not pinned, and Railway build definitions use `npm install` rather than `npm ci`; hosted CI on the exact final candidate remains the reproducibility gate.
- On 15 December 2026, `npm audit` and `npm audit --omit=dev` reported zero low, moderate, high, or critical findings for both backend and frontend lockfiles. This supersedes the older release note that reported dev-tooling findings; it does not replace future exact-candidate audit and build evidence.
- Backend TypeScript, frontend production build, frontend ESLint, 93-entry manifest validation, and the complete eligible 229-file server-free suite pass for the final local correction (1,121 tests: 1,115 passed, six intentional environment-dependent skips, zero failures). Backend ESLint remains unavailable because the backend package defines no lint script.

## Targeted Acceptance After Separate Authorisation

1. With `Settings.configure` plus `Risks.view` but without `Policies.view`, attempt active creation and activation for a same-name Risk template while a Policy version is active. Expect a bounded rejection and no Policy or Risk template mutation.
2. With both relevant source domains visible, confirm legitimate same-domain version activation and the documented workspace/name supersession contract.
3. Repeat direct-role and delegated-permission cases; verify denied source domains remain hidden in state and template configuration.
4. Verify foreign-workspace and missing template IDs fail closed without revealing record existence.
5. Run concurrent active creation/status activation against PostgreSQL and confirm advisory-lock serialization, bounded lock-timeout behavior, one active result, and no deadlock or split state.
6. Verify successful activity history and rejected-operation audit behavior without exposing hidden template metadata.
   Successful template creation/status changes must have exactly one matching central ledger entry in the same transaction; forced ledger failure must leave no template mutation.
   Each successful same-name supersession must identify every displaced template ID and its active-to-inactive transition in that event, without returning inaccessible sibling details to the client.
7. Exercise Privacy workflows backed by migrations 78-93 with authorised and denied roles, canonical relationships, evidence requirements, lifecycle history, and workspace-switch races.

## Remaining Decisions

- Exact-SHA review publication and hosted CI.
- Fresh read-only production preflight and backup execution.
- Named owner assignments and explicit acceptance or rejection of the unrehearsed-restore residual risk.
- Separate authorisation for migrations 78-93, `main` promotion, and the two Railway deployments.
- Separate authorisation for any production write-path acceptance records.

## Read-Only Production Preflight - 15 December 2026

The authorised inspection used Railway project `Enterprise-GRC-Tool`, environment `production`, and service `Postgres-mkXL`. Every query ran in an explicit read-only transaction with a 30-second statement timeout, 5-second lock timeout, stop-on-error behavior, and a final rollback. No business-record values were retrieved and no database, Railway, GitHub, or application state changed.

- Database `railway` reported PostgreSQL 17.12 and `transaction_read_only=on`.
- The single active database identity remains `ce4eedf5-a1e5-4004-8664-a5b15f8e0e96`.
- The physical ledger contains 13 historical rows without modern checksums plus 63 modern applied/attested rows. Reconciliation evidence accounts for the missing historical Risk Library entry through the already-executed forward repair, establishing effective coverage through manifest entry 77. Entries 78-93 are absent.
- The deterministic repository validator passed all 93 ordered migration files and checksums after a clean backend TypeScript build.
- All 17 required source/parent tables exist. None of the 15 new lifecycle tables, eight new columns, 32 named indexes, or named target constraints already exists.
- All 16 `(workspace_id,id)` unique-index inputs have zero duplicate groups and zero null key rows. Catalog checks found zero invalid indexes and zero unvalidated constraints before this migration set.
- Four legacy rows exist in each of `data_discovery_records`, `data_quality_records`, `data_governance_center`, and `privacy_ropa` with statuses outside the new governed status sets. The migrations intentionally add these checks as `NOT VALID`, so these rows do not block DDL and remain preserved, but historical rows will not be fully constraint-validated until separately reconciled. Quality-dimension, consent-status, compliance-score, and framework-status violation counts are zero.
- The persisted v3 reconciliation package contains 14 historical attestations bound to the registered baseline release and one Audit schema-adoption attestation bound to candidate `624b7e7275cff800570b9e72ddc679f482554f4d`. The current reviewed candidate is `f12398ee9d0c8f5b2fab4a2164496e57a6028a6e`; the runner's fail-closed candidate binding therefore requires an explicitly approved, versioned replacement Audit adoption attestation before migration execution.

**Classification:** schema/data preconditions for migrations 78-93 are compatible with the documented legacy-status limitation. Migration execution remains **No-Go** until a fresh backup decision, named operational owners/window, restore-risk decision, replacement candidate-bound attestation approval and persistence, and separate migration/main/deployment authorisation are complete.

### Candidate-Bound Attestation Persistence

The owner explicitly approved package `production-reconciliation-2026-12-15-f12398e-v4`, SHA-256 `60cb377ea7aa1c593081d07c9895f3a7072c33a72a6504ba80346564a3a6ef6b`, under approval reference `LAFLO-CODEX-THREAD-019cc218-AUDIT-SCHEMA-ADOPTION-F12398E-20261215-V4`. On 15 December 2026, exactly 15 records were inserted into `risk_schema_migration_attestations` in one transaction after revalidating the package checksum, active database identity and catalog fingerprint. A separate read-only transaction confirmed exact package equality, 15 retained records in each v1-v4 reconciliation version, and an unchanged 76-row physical migration ledger whose latest row remains dated 3 December 2026. No migration, ledger write, backup, GitHub update, deployment, restart, configuration change or unrelated record modification occurred.

The candidate-bound attestation blocker is closed. Migration execution remains **No-Go** pending the fresh backup, accountable owner/window and restore-risk decisions, plus separate explicit authorisation for migrations 78-93, `main` promotion and Railway deployment.

### Authorised Release Attempt Stop - 15 December 2026

A fresh custom-format backup completed before the migration attempt at `2026-12-15T09:16:44Z`. The archive is 3,135,623 bytes, contains 1,273 listed archive entries and has SHA-256 `490c6e39562155dc4df0772c155adfefcc0d68f39e898bec653396509ac2bf0b`. The archive, checksum, listing and restore instructions remain in the restricted local production-backup folder. No restore was performed; the owner explicitly accepted that residual risk for this release.

The controlled runner stopped before applying entry 78 because v4's Audit catalog evidence fingerprint did not match the runner's exact fingerprint. Diagnosis found the preflight helper had applied stable-key canonicalisation, while `fingerprintCatalogEvidence` intentionally hashes `JSON.stringify` of the five ordered catalog result sets. The runner-correct current fingerprint is `47d2186e9622cc47ead590591ecf27248c38f13707515ed63ae8848f909b108d`. A read-only check confirmed the ledger remains at 76 physical rows, latest 3 December 2026, with zero entries from migrations 78-93. No GitHub or Railway deployment action began.

A separately versioned 15-record v5 package was prepared locally for candidate `f12398ee9d0c8f5b2fab4a2164496e57a6028a6e`: `production-reconciliation-2026-12-15-f12398e-v5`, SHA-256 `17285e567f23a11f0c60ab2a8c9722c29e777932e883b12d312821efce3f2b4a`, proposed approval reference `LAFLO-CODEX-THREAD-019cc218-AUDIT-SCHEMA-ADOPTION-F12398E-20261215-V5`. The exact repository reconciliation functions return zero legacy or modern errors and effective history 77. V4 remains preserved as immutable failed evidence. V5 has not been persisted, and no retry is authorised until the owner approves this exact replacement package and resumes the stopped release sequence.

### Controlled Release Completion - 15 December 2026

The owner approved v5 and resumption. Exactly 15 v5 records were persisted and independently re-read with an exact package match; v1-v4 remain preserved. The controlled runner then applied migrations 78-93 in manifest order. Post-migration read-only verification confirmed 16 exact new ledger rows/checksums/statuses, 92 physical ledger rows representing an effective 93-entry history, all 15 lifecycle tables, zero invalid indexes and exactly the eight intentionally `NOT VALID` legacy-data constraints documented by the migration set.

GitHub `main` was a normal fast-forward from `e66a8d08a37db31d9118d3b7d805a7a38be0e693` to exact candidate `f12398ee9d0c8f5b2fab4a2164496e57a6028a6e`; hosted Enterprise release validation run `49502419032` passed. The linked Railway source deployments reached SUCCESS at the exact SHA: backend `2c89d1b4-7d50-4296-9e30-c4353f2b3980` and frontend `3a851fb8-1acb-4621-b258-179b785ef7b8`. Backend `/health` and the frontend root returned HTTP 200.

A redundant direct CLI backend upload, deployment `b3995a86-0a3b-48cf-a2ca-d35f491dedbe`, failed because `--path-as-root` removed the service's configured `backend` snapshot path. It never became active and was not retried under the stop-on-failure rule. The already-triggered linked backend and frontend deployments were independently confirmed active, successful and bound to the approved SHA. Authenticated workflow/browser acceptance remains separate from these build, schema and HTTP health results.
