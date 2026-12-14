# LAFLO Codex Coordination V1

## Scope

V1 is a manually dispatched, owner-only, read-only smoke test. It proves that a GitHub-hosted Codex worker can see three public repository paths. It does not implement unattended issue intake, source edits, branch publication, merges, migrations, deployments, production access, or production-data changes.

## Dispatch Contract

- The workflow must exist on and run from `main`.
- The dispatcher must be `dejavoo21` in `dejavoo21/Enterprise-GRC-Tool`.
- `expected_sha` must be the exact reviewed `main` SHA and must equal `github.sha`.
- `task` is fixed to `coordination-smoke`.
- `task_id` must match `LAFLO-CODEX-SMOKE-YYYYMMDD-XXXXXX` and is single-use.
- GitHub reruns are rejected. A reviewed retry needs a new task ID.
- `cost_approved` records owner acknowledgement only; it is not a technical billing cap.

The workflow uses concurrency keyed by task ID and rejects a prior run with the same display title. It does not accept issue bodies, comments, PR text, shell commands, or arbitrary prompts as task input.

## Authentication And Cost Gates

Before activation, the owner must separately approve and configure either:

1. A repository-scoped `OPENAI_API_KEY` backed by an OpenAI project with an enforced owner-approved usage limit or bounded prepaid balance, or
2. A reviewed GitHub OIDC mapping with a restricted OpenAI service account and equivalent enforced limit.

V1 is currently wired only for `OPENAI_API_KEY`. Secret values must never be written to repository files, issue comments, artifacts, or logs. The reviewed worker versions are `openai/codex-action` commit `7c536bb5d85a1862fb9196883f1e73ac7f857114`, Codex CLI `0.177.4`, model `gpt-5.3-codex`, and low reasoning effort.

The repository is public and V1 uses only the standard Ubuntu runner, which GitHub documents as free for public repositories. Larger or self-managed paid runners are not authorised. OpenAI API usage remains token-billed at the model rates published on the [OpenAI API pricing page](https://platform.openai.com/pricing/). The 12-minute job timeout and small prompt bound runtime but do not enforce a dollar-denominated API cap. An alert-only budget is insufficient; activation requires evidence that the approved maximum spend is technically bounded.

## Public Repository Exposure

The repository and Actions logs are public. The smoke prompt therefore checks filename presence only, uses a strict output schema, and must not read file contents. No output artifact is uploaded. Issue #4 receives only task ID, task name, run status, run URL, and commit SHA. Any broader task requires a separately reviewed access-controlled result channel.

## Activation Gates

1. Review the exact workflow, prompt, schema, validator, and tests.
2. Approve a source push for hosted review.
3. Approve the credential or OIDC configuration and both spending limits.
4. Approve merging the workflow to `main`.
5. Approve one exact-SHA manual smoke dispatch.
6. Review public logs and status reporting before considering any automatic trigger.

Issue comments do not wake Codex in V1. Automatic issue-triggered execution remains out of scope.
