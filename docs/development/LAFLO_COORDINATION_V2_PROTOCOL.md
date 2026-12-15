# Coordination agent: offline review patch (15 December 2026)

Baseline: published draft PR #5, exact SHA 7a94bd6f7f5bdc12a2dcdff4f2bfad1a26505fb7.
No workflow activation, credentials, spend, remote publication, deployment or migration. This is a review patch, not an operating service.

## Changes and evidence
- Extend the existing manual smoke runner, not the release validation workflow.
- Gate reporting on accepted validated unique tasks and first attempts; check the reporting ID again; publish a bot-attributed canonical marker.
- Capture the structured final answer transiently on the runner, validate exact keys, constants and boolean semantics; publish fixed execution and smoke outcomes only, remove raw output. A successful execution can still be BLOCKED.
- Check exact action identities and SHA pins in tests.
- Reusable pure intake/state protocol and disabled per-repository project registry; two synthetic projects exercise isolation.
- Node test exercises actual reporting script using a fake GitHub client and simulated task intake through independent review. YAML parses locally. No live hosted Codex execution or real GitHub event delivery has been tested. GitHub checkout via shell could not be established; source files were fetched using exact-SHA GitHub connector instead. Full repository CI and actionlint must be run after integration.

## Real two-way design
1. Project-specific GitHub issue is durable task ledger and public-safe channel. ChatGPT produces a strict command, not arbitrary prompts. The existing scheduled supervisor consumes only new verified outcomes and emits the next scoped task under an approved policy; no second polling agent.
2. After separate approval to enable unattended execution, a trusted created issue-comment event on the default branch invokes a small validation job. Authenticate actor by immutable account ID, verify repository/issue/ref, reject edited comments, bots, PR comments, replay, unknown commands and stale SHAs. The supplied protocol is a pure foundation, not a connected event adapter. A fixed command uses /coordination followed by JSON with only taskId, task and sha. A comment is not approval. Obtain approval from a protected owner-controlled policy, not issue text. The first live test must show that the actual ChatGPT connector identity can cause a workflow; GitHub-token-originated comments generally do not trigger workflows.
3. Atomically claim a task using an authenticated durable adapter, key repository/taskId, store the authenticated comment ID, pinned source SHA, execution run ID/attempt, timestamps and state. Use a per-project concurrency group; serialize ledger writes, reject replay and re-read immediately before worker start. Use immutable IDs; never infer state from arbitrary existing comments. No automatic retries in v1; after a failure require a new task ID and scoped approval. Set a total per-policy run limit, expiry, enforced external spending ceiling, and timeout before enabling. This atomic persistent adapter, actual connector identity verification and trigger are pending.
4. Codex receives a trusted allowlisted prompt and read-only permissions. Report redacted fixed fields only, correlate actual Actions run ID/job result and exact SHA; no raw model text into issues. A public repo's logs remain public: inspect first smoke logs before wider work. For real development work, use a separate write-capable worker only after branch policy and permission review; isolate generated changes in a dedicated branch. Never auto-merge, migrate, deploy, restart, write production data or change secrets.
5. Independent ChatGPT review checks actual commit and CI metadata; follow-up is another scoped task, not a self-triggered bot comment. Workflow-originated reports are never intake. A bounded standing owner approval for routine tasks may authorize the coordinator to issue task-specific approvals automatically within the pre-approved scope/budget/expiry; new branch writes, new credentials, spend outside the envelope, main, deployments, migrations and production remain explicit gates.

States: Proposed -> Approved for offline development -> Running -> Offline Validated or Blocked -> Review Ready -> Awaiting Approval. The simulator exercises approval, correlated result, independent review and next gate; proposal is represented by the unaccepted command. A live persistent ledger and webhook/dispatch adapter are not implemented. The project registry disables all execution by default.

## Activation order
1. Integrate patch into draft branch only with explicit publication approval; CI, actionlint, independent review, verify exact pinned inputs.
2. Approve a suitably scoped API credential or OIDC and technically enforced bounded usage; no secret values in chat or GitHub. Verify actual account and billing. GitHub standard public runners generally have no Actions minute charge; API calls may be billed.
3. Approve default-branch workflow-only merge separately; ensure no unrelated code changes and verify hosting auto-deploy implications before merge.
4. Approve a single exact-SHA manual smoke; inspect run, semantic outcome and public logs. A PASS here is manual execution only.
5. Review and implement durable adapter/automatic event workflow, connector identity and budget/kill switch; enable only after separate approval. Test safe two-way loop with one synthetic task, duplicate and forbidden operation. No source or production mutation.
6. Extend to one additional explicitly registered repository after validating project isolation. No assumed names, credentials, issue numbers or permissions.
