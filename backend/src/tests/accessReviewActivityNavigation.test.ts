import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(__dirname, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

test('access review activity resolves to the canonical exact-record route', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  assert.match(resolver, /targetType === 'access_review'[\s\S]*access-review[\s\S]*record=/);
});

test('access request activity resolves to the governed request review', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  const page = read('frontend/src/pages/admin/AccessGovernanceViews.tsx');
  assert.match(resolver, /targetType === 'access_request'[\s\S]*admin-users[\s\S]*request=/);
  assert.match(page, /state\.accessRequests\.find\(\(request\) => request\.id === requestedAccessRequestId\)/);
  assert.match(page, /requested access request is unavailable in this workspace or outside your permitted scope/);
  assert.match(page, /clearRequestedAccessRequest\(\)/);
});

test('user activity resolves to the guarded Team Access detail', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  const page = read('frontend/src/pages/admin/AccessGovernanceViews.tsx');
  assert.match(resolver, /targetType === 'user'[\s\S]*admin-users[\s\S]*user=/);
  assert.match(page, /state\.users\.find\(\(user\) => user\.id === requestedUserId\)/);
  assert.match(page, /data-admin-user=\{user\.id\}/);
  assert.match(page, /requested user is unavailable in this workspace or outside your permitted scope/);
});

test('role activity resolves to the guarded Role Management card', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  const page = read('frontend/src/pages/admin/AccessGovernanceViews.tsx');
  assert.match(resolver, /targetType === 'role'[\s\S]*admin-roles[\s\S]*record=/);
  assert.match(page, /state\.roles\.find\(\(role\) => role\.id === requestedRoleId\)/);
  assert.match(page, /data-admin-role=\{role\.id\}/);
  assert.match(page, /requested role is unavailable in this workspace or outside your permitted scope/);
});

test('permission matrix activity is restricted to the active workspace aggregate', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  const page = read('frontend/src/pages/admin/AccessGovernanceViews.tsx');
  assert.match(resolver, /targetType === 'permission_matrix'[\s\S]*admin-permissions[\s\S]*workspace=/);
  assert.match(page, /workspaceId === requestedMatrixWorkspaceId/);
  assert.match(page, /requested permission matrix is unavailable in this workspace or outside your permitted scope/);
  assert.match(page, /matrixRef\.current\?\.focus/);
});

test('access governance state rejects stale workspace responses', () => {
  const store = read('frontend/src/lib/accessGovernanceStore.ts');
  assert.match(store, /requestedWorkspaceId !== activeWorkspaceIdRef\.current/);
  assert.match(store, /requestId !== requestSequence\.current/);
  assert.match(store, /setState\(createEmptyState\(\)\)/);
});

test('access review route resolves only guarded loaded campaigns', () => {
  const page = read('frontend/src/pages/admin/AccessGovernanceViews.tsx');
  assert.match(page, /state\.accessReviews\.find\(\(review\) => review\.id === requestedReviewId\)/);
  assert.match(page, /requested access review is unavailable in this workspace or outside your permitted scope/);
  assert.match(page, /requestedReviewRef\.current\?\.scrollIntoView/);
  assert.match(page, /clearRequestedReview\(\)/);
});
