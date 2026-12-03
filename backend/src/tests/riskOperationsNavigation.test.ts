import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const resolveTab = (query: string) => {
  const moduleUrl = pathToFileURL(resolve(process.cwd(), '../frontend/src/lib/riskOperationsNavigation.ts')).href;
  const script = `import { resolveRiskOperationsTab } from ${JSON.stringify(moduleUrl)}; console.log(resolveRiskOperationsTab(new URLSearchParams(${JSON.stringify(query)})));`;
  return execFileSync(process.execPath, ['--import', 'tsx', '--eval', script], { encoding: 'utf8' }).trim();
};

test('Risk Operations URL state returns to overview when history removes tab intent', () => {
  assert.equal(resolveTab('tab=tracker'), 'tracker');
  assert.equal(resolveTab(''), 'overview');
});

test('Risk Operations URL state preserves reviewed query-driven destinations', () => {
  assert.equal(resolveTab('type=treatment'), 'treatments');
  assert.equal(resolveTab('type=control'), 'controls');
  assert.equal(resolveTab('type=evidence'), 'evidence');
  assert.equal(resolveTab('type=audit-blocker'), 'tracker');
  assert.equal(resolveTab('priority=Critical'), 'tracker');
  assert.equal(resolveTab('priorityGroup=critical-high'), 'tracker');
  assert.equal(resolveTab('statusGroup=active'), 'tracker');
  assert.equal(resolveTab('tab=unsupported'), 'overview');
});
