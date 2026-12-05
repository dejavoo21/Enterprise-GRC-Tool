# LAFLO Corrective Release Candidate - 5 December 2026

## Baseline And Branch Reconciliation

- Published baseline: `3a25a2db7b5df87a6aeea525b1aa88a6d519efed` (`origin/main` and `origin/codex/enterprise-integration` after the 5 December fetch).
- Original corrective branch base: `890f7d3e7f3898f0a7de2ce97a4145860fcc204e`.
- The original branch was 41 commits ahead of its own remote but had diverged by 512 commits from the published baseline. Its aggregate diff against `3a25a2d` would have removed 10 migrations and changed 338 files, so it is not a release candidate.
- Clean candidate branch: `codex/corrective-release-candidate`, created directly from `3a25a2d`.
- Corrective source head before this coordination record: `903a5925ffa62a091de6d139b430099e25edd5c4`.
- Candidate scope: 24 files, 240 insertions and 37 deletions. No SQL migration, migration manifest, backend route, repository, schema, or production configuration change is included.

## Included Corrective Changes

| Candidate commit | Correction |
| --- | --- |
| `41af389` | Disable incomplete Risk Treatment submissions while preserving the governed completion path. |
| `1126763` | Keep canonical TPRM routes in the Vendor Workspace shell. |
| `8314985` | Disable incomplete Asset creation. |
| `30545c0` | Preserve the canonical Business Continuity entry and keep failed dialogs open. |
| `41421f4` | Restore the canonical direct Regulatory route. |
| `39c6b51` | Require reviewed confirmation before a persisted report snapshot is generated. |
| `623accd` | Require reviewed confirmation before a persisted Continuous Assurance snapshot is generated. |
| `90f46e7` | Keep the legacy Settings route in the Administration workspace shell. |
| `baba22c` | Require reviewed confirmation before Data Quality evaluation persists findings. |
| `43d42c6` | Make Enterprise Relationship empty and no-match states explicit. |
| `d2a5700` | Disable incomplete Review Task creation. |
| `903a592` | Disable incomplete delegated-access requests and reset only after success. |

The 29 remaining commits on the original corrective branch are production read-acceptance or coordination-only records. They are intentionally excluded from the application candidate because they were based on the divergent branch. Their verified findings are retained in Issue #2 and the existing coordination records.

## Offline Validation

- Backend TypeScript build: passed.
- Frontend TypeScript and production Vite build: passed; 246 modules transformed.
- Full frontend ESLint: passed.
- Focused server-free correction and migration-manifest suite: 115/115 passed.
- Migration manifest: complete, ordered, checksum stable, and unchanged by this candidate.
- Whitespace check: passed.
- Scoped secret scan: passed with no candidate matches.
- Dependency installation used the checked-in lockfiles with `npm ci --ignore-scripts`. Audit output reports one high-severity backend dependency finding and four frontend findings (one low, one moderate, one high, one critical); dependency remediation is not included because it requires separate compatibility review.

## Runtime And Release Position

- This candidate is offline validated and CI-ready, but not pushed, merged, deployed, migrated, or production verified.
- The accepted production read checks do not prove write-path or denied-role behavior.
- Production Incident Management remains blocked by a persisted role/permission mismatch: authenticated reads fail closed with `Missing permission Incidents.view`, and the read-only Permission Matrix showed that permission disabled for all inspected governed roles. No bypass, role edit, or root-cause inference is included.
- Authorised diagnosis would require a read-only comparison of the affected user's effective role memberships, workspace scope, persisted role-permission rows, and permission-denial Activity Ledger event. Any permission correction requires separate production-write approval and independent review.

## Risk Assessment

- Release scope risk: low to moderate. Changes are bounded UI guards, route/shell corrections, truthful empty states, and focused tests.
- Regression risk is reduced by replaying onto the exact published baseline instead of releasing the divergent branch.
- Runtime risk remains because authenticated mutation behavior and browser rendering of the corrected candidate have not been production tested.
- Database migration risk: none introduced by this candidate.
