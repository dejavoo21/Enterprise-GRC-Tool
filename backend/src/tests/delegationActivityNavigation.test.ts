import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), '..', path), 'utf8');

test('delegation activity opens an exact workspace-scoped register record', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  const page = read('frontend/src/pages/GroupGovernance.tsx');
  const repository = read('backend/src/repositories/groupGovernanceRepo.ts');
  assert.match(resolver, /targetType === 'delegation'[\s\S]*target\('group-governance', 'Open Delegated Access', id \? `delegation=\$\{id\}`/);
  assert.match(page, /requestedDelegationId=searchParams\.get\('delegation'\)\|\|''/);
  assert.match(page, /results\[6\]\.data\.some\(item=>item\.id===requestedDelegationId\)\)setTab\('Delegated access'\)/);
  assert.match(page, /delegationTargetRef\.current\?\.focus\(\)/);
  assert.match(page, /No other workspace's delegation metadata was opened/);
  assert.match(page, /clearDelegationIntent\(\);setTab\(item\)/);
  assert.match(repository, /WHERE d\.granting_workspace_id=\$1 OR d\.receiving_workspace_id=\$1/);
});
