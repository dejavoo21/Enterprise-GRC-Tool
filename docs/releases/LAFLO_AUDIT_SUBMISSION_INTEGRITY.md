# Audit fieldwork and Evidence submission integrity — next review candidate

Baseline: PR #7 exact review head `f9459f3befa01e473b79863b26d99c0acc491a25`. Hosted validation 51575293513 passed frontend/build/lint, backend build and migration-file validation, and 1,218 total server-free tests (1,212 passed, six skipped, zero failed). This separate follow-on patch is not included in those numbers.

## Implemented
- Normalize UUID identity at intake and Evidence submission; reject mixed-case duplicate identifiers.
- Before fieldwork submission, verify the displayed Evidence array and locked canonical link rows represent the same nonempty unique exact set.
- Before independent fieldwork or Evidence request approval **or rejection**, require exactly one matching immutable submission event for the same workspace and record, associated with the persisted submission timestamp using database-side timestamp equality. Reject missing or ambiguous events and snapshots, changed actors, results, conclusions, displayed or canonical Evidence references, and inconsistent request link counts.
- Keep existing independent-review and parent record locks, transactional decision history/activity writes, rollback and same-workspace filters. Do not change the existing migration files or reconstruct historical evidence.

A discrepancy fails closed, with the existing validation error pathways. An authorised reconciliation or adoption procedure must resolve historical missing or contradictory snapshots separately; no automatic repair is attempted. Comparison concerns the referenced Evidence IDs, not the contents or version of underlying files. The changes do not automatically raise a Risk record, and do not grant new permissions.

## Verification
23 focused tests passed using isolated Node 24 TypeScript execution (11 prior tests plus 12 new tests, including pure behaviour and source-bound query-order checks). Temporary local module resolution links were used only for test execution and are excluded from this patch. No hosted full build, real PostgreSQL, browser runtime or authenticated acceptance has yet been executed for this follow-on. Next review should run the existing hosted full build/server-free suite and authenticated acceptance when authorised, including independent decision rollback with tampered or missing submission history.

No production merge, migration, deployment or database write authorised.
