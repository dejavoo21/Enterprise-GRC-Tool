import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { validateAccessRequestCreateInput } from '../services/accessRoleRules.js';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('access request creation requires a role and substantive reason', () => {
  assert.match(validateAccessRequestCreateInput({}) || '', /role/i);
  assert.match(validateAccessRequestCreateInput({ requestedRoleId: 'auditor', businessReason: 'short' }) || '', /10 characters/);
  assert.equal(validateAccessRequestCreateInput({ requestedRoleId: 'auditor', businessReason: 'Independent assurance review access.' }), null);
});

test('access request is session-derived, duplicate-serialized and independently reviewed', () => {
  const route = read('src/routes/adminAccessGovernance.ts');
  const repository = read('src/repositories/accessGovernanceRepo.ts');
  assert.match(route, /router\.post\('\/access-requests', async/);
  assert.match(route, /authRepo\.findUserById\(req\.authUser!\.userId\)/);
  assert.match(route, /requester\?\.isActive/);
  assert.match(route, /userId: requester\.id/);
  assert.match(route, /email: requester\.email/);
  assert.match(route, /action: 'access_requested'/);
  assert.match(repository, /pg_advisory_xact_lock/);
  assert.match(repository, /currentRole\.rows\[0\]\?\.role_id === input\.requestedRoleId/);
  assert.match(repository, /status IN \('pending', 'needs_info'\)/);
  assert.match(repository, /governance_roles WHERE workspace_id = \$1 AND id = \$2 AND status = 'active'/);
  assert.match(repository, /await client\.query\('COMMIT'\)/);
});

test('Team Access submits into the canonical queue with required-input gating', () => {
  const store = read('../frontend/src/lib/accessGovernanceStore.ts');
  const page = read('../frontend/src/pages/admin/AccessGovernanceViews.tsx');
  assert.match(store, /async createAccessRequest/);
  assert.match(store, /\/api\/v1\/admin\/access-requests/);
  assert.match(page, /actions\.createAccessRequest\(requestedRoleId, accessReason\)/);
  assert.match(page, /accessReason\.trim\(\)\.length < 10/);
  assert.match(page, /approval remains separate from request submission/);
});

test('My GRC exposes only session-scoped self-service access state', () => {
  const route = read('src/routes/adminAccessGovernance.ts');
  const repository = read('src/repositories/accessGovernanceRepo.ts');
  const service = read('../frontend/src/services/accessRequests.ts');
  const component = read('../frontend/src/components/MyAccessRequests.tsx');
  const workspace = read('../frontend/src/pages/WorkflowManagement.tsx');
  assert.match(route, /router\.get\('\/access-requests\/self'/);
  assert.match(route, /getSelfServiceAccessState\(req\.authUser!\.workspaceId, req\.authUser!\.userId\)/);
  assert.match(repository, /gar\.workspace_id = \$1 AND gar\.requester_user_id = \$2/);
  assert.match(repository, /governance_roles[\s\S]*workspace_id = \$1 AND status = 'active'/);
  assert.match(service, /\/api\/v1\/admin\/access-requests\/self/);
  assert.match(component, /Submission does not grant access/);
  assert.match(component, /role\.id !== state\.currentRoleId/);
  assert.match(workspace, /<MyAccessRequests \/>/);
});
