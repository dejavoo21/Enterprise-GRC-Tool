import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('Team Access provides governed invitation management without exposing stored tokens', () => {
  const page = read('../frontend/src/pages/admin/AccessGovernanceViews.tsx');
  const types = read('../frontend/src/types/workspace.ts');
  assert.match(page, /role === 'owner' \|\| role === 'admin'/);
  assert.match(page, /fetchWorkspaceInvitations\(workspaceId\)/);
  assert.match(page, /createWorkspaceInvitation\(workspaceId/);
  assert.match(page, /deleteWorkspaceInvitation\(workspaceId, invitationId\)/);
  assert.match(page, /Send this link through an approved private channel/);
  assert.match(page, /copy it manually/);
  assert.match(page, /role === 'owner' \? \['owner'/);
  assert.match(page, /outside your permitted scope/);
  assert.doesNotMatch(types, /WorkspaceInvitation \{[\s\S]*?token:/);
});

test('owner invitations require current owner authorisation at acceptance time', () => {
  const repository = read('src/repositories/workspaceInvitesRepo.ts');
  assert.match(repository, /invitation\.role === 'owner'/);
  assert.match(repository, /role = 'owner'[\s\S]*FOR SHARE/);
  assert.match(repository, /OWNER_AUTHORISATION_REQUIRED/);
});

test('invitation activity resolves to the exact canonical Team Access row', () => {
  const resolver = read('../frontend/src/lib/activityTarget.ts');
  const page = read('../frontend/src/pages/admin/AccessGovernanceViews.tsx');
  assert.match(resolver, /targetType === 'invitation'/);
  assert.match(resolver, /`invitation=\$\{id\}`/);
  assert.match(page, /searchParams\.get\('invitation'\)/);
  assert.match(page, /data-admin-invitation=\{invitation\.id\}/);
  assert.match(page, /requestedInvitationId === invitation\.id/);
});
