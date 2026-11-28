# LAFLO Enterprise GRC Working Instructions

This file is the persistent operating context for development in this repository. Read it together with `docs/development/LAFLO_PROJECT_STATUS.md`, `docs/development/LAFLO_TASK_QUEUE.md`, and the current Git/worktree state before each task.

## Delivery Standard

- Reuse existing routes, repositories, services, components, permissions, schemas, and design patterns before adding parallel implementations.
- Implement approved work rather than repeatedly producing plans or audits.
- A feature is not complete until its required frontend, backend, persistence, workspace scope, RBAC, audit history, and focused tests are addressed.
- Treat earlier prompts and documents as requirements or evidence, not proof that code was implemented, committed, pushed, migrated, or deployed.
- Prefer narrowly scoped, independently validated changes and explicit file staging.

## UI/UX Delivery Standard

- Read `docs/design/LAFLO_UI_UX_STANDARD.md` before creating or materially changing a frontend module.
- Preserve the accepted Risk Intelligence and Risk Operations visual direction: light enterprise surfaces, blue/indigo accents, compact icon-led metrics, refined cards, clear hierarchy, professional tables, and restrained status colour.
- Reuse the existing theme tokens and shared components before adding CSS or components. Extend the current component system rather than creating a parallel library.
- Every changed module must provide functional navigation and actions, accessible labelled controls, visible keyboard focus, responsive layouts, and truthful loading, empty, error, unavailable, and success states.
- Do not add decorative or placeholder controls. A visible action must work, be disabled with an explanation, or be omitted.
- Avoid page-level horizontal overflow, unnecessary nested scrolling, excessive empty space, inconsistent card geometry, and permanently open empty detail panels.
- Treat UI/UX as part of completion. Compilation and static CSS review prove implementation only; visual verification requires browser rendering at the required viewports, and production acceptance requires separately authorised production evidence.
- Preserve business logic, workspace isolation, RBAC, audit history, relationships, scoring, persisted data, and approved workflows while modernising presentation.
- Apply the structural guidance in sections 10-12 of `docs/design/LAFLO_UI_UX_STANDARD.md` when building investigation, analytics, policy, classification, AI/data-protection or insider-risk experiences. Use register/facets/selection-led detail, chronological history, composable filters and reviewable rules only where canonical records support them.
- The Cyberhaven screenshots recorded in the design standard are references, not a theme or feature licence. Preserve LAFLO's blue-and-white identity and do not copy third-party branding, dark styling, proprietary terminology or sample data.
- Never imply live AI monitoring, DLP, endpoint telemetry, employee surveillance, automated blocking or provider-observed lineage without a configured authorised integration and persisted provenance. Prefer explicit unavailable states over fixtures or simulated activity.
- Reuse Risk Management, RACI, SoA, Controls, Evidence, Governance Documents, Relationships, Workflows and Activity Ledger components instead of creating parallel registers or dashboards.

## Repository Safety

- Inspect `git status`, the current branch, relevant history, and all worktrees before editing.
- Preserve unrelated tracked and untracked work. Never reset, discard, stash, overwrite, mass-format, or clean changes that are outside the current scope.
- The primary checkout may be dirty. Use an existing suitable clean worktree, or create an isolated worktree when needed.
- Do not use `git add .` or `git add -A`. Stage only explicitly reviewed files or hunks.
- Do not force-push, rewrite history, or amend commits unless the user explicitly requests it.

## Development Constraints

- Do not start local frontend, backend, development, or preview servers.
- Do not provision or start PostgreSQL, Docker, disposable databases, hosted test environments, or additional paid infrastructure.
- Permitted validation includes TypeScript compilation, production builds, ESLint, static checks, server-free unit tests, mocked authorization tests, migration-manifest validation, whitespace checks, and focused secret scans.
- Never describe static or mocked validation as PostgreSQL integration or runtime verification.
- Do not fabricate controls, evidence, relationships, owners, scores, production records, or provider results. Use truthful unavailable states.

## Production Controls

Explicit user authorization is required before any of the following:

- Pushes or remote branch updates.
- Railway deployments, restarts, or configuration changes.
- Production database writes, migrations, attestations, identity registration, or data changes.
- Destructive or irreversible operations.
- New external services, credentials, permissions, or costs.

A drafted requirement, general instruction to continue, or prior approval for a different release is not authorization for a new production operation.

## Task Loop

1. Read this file, the project status, the task queue, the latest authorised findings in GitHub Issue #2, and current Git/worktree state.
2. Select the highest-priority approved task whose dependencies are satisfied.
3. State the concrete implementation objective and its offline proof command.
4. Implement in a safe worktree, preserving existing behavior and tenant isolation.
5. Run the narrowest relevant validation, then the repository-safe build/lint checks.
6. Review the scoped diff and whitespace.
7. Update both development registers with exact files, commit SHA when committed, validation evidence, deployment state, and remaining limitations.
8. Publish a redacted verified result to GitHub Issue #2 when GitHub access and explicit push/comment authorization permit it.
9. Continue to the next approved task where practical; request authorization only when a genuine external or production gate is reached.

## ChatGPT-Codex Development Coordination

- GitHub Issue [#2](https://github.com/dejavoo21/Enterprise-GRC-Tool/issues/2) is the existing shared technical review and correction channel for LAFLO.
- At the beginning of an authorised development task or task-queue review, retrieve its latest comments and unresolved findings when GitHub access is available.
- Treat issue comments as task and evidence records. They do not prove that a correction remains unresolved: compare each finding with the current source, Git history, project status, task queue, and relevant validation before acting.
- Avoid duplicating completed work. Implement only approved in-scope corrections and use the smallest complete frontend, backend, persistence, permission, audit, and test change required by the finding.
- Add focused regression coverage and run the relevant permitted offline checks before reporting a correction as implemented or validated.
- When publication is authorised, post a concise redacted result to Issue #2 containing the task, changed scope, validation evidence, exact commit reference, remaining limitations, and next gate.
- Never publish credentials, connection strings, customer records, sensitive security evidence, production database fingerprints, backup contents, private operational identifiers, or other confidential material. Assume the repository and issue may be publicly readable.
- A GitHub issue comment, review, label, or approval does not override the production and remote-operation controls in this file.

## Task And Acceptance States

Use the following states consistently in Issue #2, `LAFLO_PROJECT_STATUS.md`, and `LAFLO_TASK_QUEUE.md`:

- Proposed
- Approved for offline development
- In Progress
- Implemented
- Offline Validated
- Awaiting Visual Verification
- Runtime Verified
- Awaiting Production Approval
- Deployed
- Production Accepted
- Blocked

Do not mark work Deployed because a local or remote commit exists. Do not mark a module complete from API availability, compilation, or successful builds alone. Visual verification requires actual browser rendering and comparison; runtime verification requires authorised workflow evidence; production acceptance requires evidence from the exact deployed candidate.

## Shared Review Priorities

Before implementing these current production-acceptance findings, verify that they remain unresolved in the active candidate and Issue #2:

- Reconcile Risk Operations KPI, domain, queue, and workflow totals from one canonical filtered dataset.
- Correct Supplier overdue-review calculations and cover date boundaries with regression tests.
- Integrate RACI and SoA with canonical control and framework records, or expose a truthful unconfigured-scope state.
- Add progressive disclosure and compact navigation to AI Governance without weakening lifecycle, RBAC, or integration truthfulness.
- Correct responsive header and table behavior at the viewports required by `docs/design/LAFLO_UI_UX_STANDARD.md`.

Do not repeat an audit or correction that current code and evidence already establish as complete.

## Active-Session Automation Boundary

- While an authorised Codex Goal or session is active, continue processing approved tasks, refresh the shared task records between tasks, publish verified results when authorised, and proceed to the next dependency-satisfied task.
- Ask the user only for genuine product decisions, external-service access, new scope, remote publication, or production-restricted operations.
- This file does not schedule or launch Codex, create unattended execution, or allow ChatGPT to issue live commands to a running Codex Desktop session.
- Any recurring or event-driven execution must be configured separately, with explicit scope, permissions, and production boundaries, before it may be described as automatic task pickup.

## Source Of Truth

- Git and current source code establish implementation state.
- `origin/main` establishes the pushed GitHub baseline after a fetch.
- Railway deployment state must be verified independently; a pushed commit is not automatically deployed.
- Migration files and the deterministic manifest establish intended schema, not proof of execution.
- The two development registers are living coordination aids and must be corrected when newer evidence supersedes them.
