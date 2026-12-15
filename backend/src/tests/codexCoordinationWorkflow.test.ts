import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const root = resolve(__dirname, '../../..');
const workflow = readFileSync(resolve(root, '.github/workflows/laflo-codex-coordination.yml'), 'utf8');
const prompt = readFileSync(resolve(root, '.github/codex/prompts/coordination-readonly.md'), 'utf8');
const schema = JSON.parse(readFileSync(resolve(root, '.github/codex/schemas/coordination-smoke-output.schema.json'), 'utf8'));
const validatorSource = readFileSync(resolve(root, '.github/codex/validate-coordination-dispatch.cjs'), 'utf8');
const { validateCoordinationDispatch } = require(resolve(root, '.github/codex/validate-coordination-dispatch.cjs')) as {
  validateCoordinationDispatch: (input: Record<string, string>) => string[];
};

const valid = {
  actor: 'dejavoo21',
  repository: 'dejavoo21/Enterprise-GRC-Tool',
  eventName: 'workflow_dispatch',
  ref: 'refs/heads/main',
  sha: 'a'.repeat(40),
  task: 'coordination-smoke',
  taskId: 'LAFLO-CODEX-SMOKE-20261214-A1B2C3',
  expectedSha: 'a'.repeat(40),
  costApproved: 'true',
  runAttempt: '1',
};

test('approved coordination dispatch contract passes', () => {
  assert.deepEqual(validateCoordinationDispatch(valid), []);
});

for (const [field, value] of [
  ['actor', 'untrusted-user'],
  ['repository', 'fork/Enterprise-GRC-Tool'],
  ['eventName', 'issue_comment'],
  ['ref', 'refs/heads/feature'],
  ['task', 'release-review'],
  ['taskId', 'duplicate-or-unbounded'],
  ['expectedSha', 'b'.repeat(40)],
  ['costApproved', 'false'],
  ['runAttempt', '2'],
] as const) {
  test(`coordination dispatch rejects invalid ${field}`, () => {
    assert.notDeepEqual(validateCoordinationDispatch({ ...valid, [field]: value }), []);
  });
}

test('workflow pins every reusable action and the Codex CLI version', () => {
  const uses = [...workflow.matchAll(/^\s*uses:\s*(\S+)/gm)].map((match) => match[1]);
  assert.deepEqual(uses, [
    'actions/checkout@fbc6f3992d24b796d5a048ff273f7fcc4a7b6c09',
    'actions/github-script@f28e40c7f34bde8b3046d885e986cb6290c5673b',
    'openai/codex-action@7c536bb5d85a1862fb9196883f1e73ac7f857114',
    'actions/github-script@f28e40c7f34bde8b3046d885e986cb6290c5673b',
  ]);
  assert.match(workflow, /codex-version:\s*0\.177\.4/);
  assert.match(workflow, /model:\s*gpt-5\.3-codex/);
  assert.match(workflow, /effort:\s*low/);
});

test('workflow is manual-only, main-bound, non-persistent and read-only', () => {
  assert.match(workflow, /workflow_dispatch:/);
  assert.doesNotMatch(workflow, /issue_comment:|pull_request_target:|schedule:/);
  assert.match(workflow, /github\.ref == 'refs\/heads\/main'/);
  assert.match(workflow, /inputs\.expected_sha == github\.sha/);
  assert.match(workflow, /ref:\s*\$\{\{ github\.sha \}\}/);
  assert.doesNotMatch(workflow, /ref:\s*\$\{\{ inputs\.expected_sha \}\}/);
  assert.match(workflow, /persist-credentials:\s*false/);
  assert.match(workflow, /permission-profile:\s*':read-only'/);
  assert.match(workflow, /cancel-in-progress:\s*false/);
  assert.match(workflow, /timeout-minutes:\s*12/);
});

test('workflow rejects duplicate IDs and reruns without exposing Codex output', () => {
  assert.match(workflow, /Reject duplicate task IDs/);
  assert.match(validatorSource, /runAttempt !== '1'/);
  assert.doesNotMatch(workflow, /final-message/);
  assert.match(workflow, /Validate semantic smoke outcome/);
  assert.match(workflow, /needs\.codex\.outputs\.accepted == 'true'/);
});

test('smoke prompt and schema restrict output to non-sensitive path presence', () => {
  assert.match(prompt, /Do not read or quote file contents/);
  assert.match(prompt, /Return only JSON matching the supplied output schema/);
  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.properties.status.enum, ['PASS', 'BLOCKED']);
  assert.equal(schema.properties.verified_filename_presence.additionalProperties, false);
});


// Run the reusable protocol and actual reporter regression tests in existing backend CI.
require(resolve(root, '.github/codex/tests/coordination-protocol.test.cjs'));
