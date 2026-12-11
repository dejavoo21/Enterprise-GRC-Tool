import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pool } from '../db.js';
import { deleteInvitation, toInvitationSummary, type WorkspaceInvitation } from '../repositories/workspaceInvitesRepo.js';

test('invitation summaries never expose bearer tokens', () => {
  const invitation: WorkspaceInvitation = {
    id: 'invite-one',
    workspaceId: 'workspace-one',
    email: 'reviewer@example.invalid',
    role: 'auditor',
    token: 'sensitive-bearer-token',
    expiresAt: '2026-12-10T00:00:00.000Z',
    acceptedAt: null,
    createdBy: 'user-one',
    createdAt: '2026-12-03T00:00:00.000Z',
  };

  const summary = toInvitationSummary(invitation);
  assert.equal('token' in summary, false);
  assert.equal(summary.id, invitation.id);
  assert.equal(summary.workspaceId, invitation.workspaceId);
});

test('invitation revocation is constrained to the authorised workspace', async () => {
  const original = pool.query;
  const calls: Array<{ text: string; values: unknown[] }> = [];
  pool.query = (async (text: string, values: unknown[] = []) => {
    calls.push({ text, values });
    return { rows: [], rowCount: 0 } as never;
  }) as typeof pool.query;

  try {
    assert.equal(await deleteInvitation('workspace-one', 'invite-from-workspace-two'), false);
    assert.equal(calls.length, 1);
    assert.match(calls[0].text, /WHERE workspace_id = \$1 AND id = \$2/);
    assert.deepEqual(calls[0].values, ['workspace-one', 'invite-from-workspace-two']);
  } finally {
    pool.query = original;
  }
});

test('workspace invitation route applies summaries, bounded expiry and scoped revocation', async () => {
  const source = readFileSync(resolve(process.cwd(), 'src/routes/workspaces.ts'), 'utf8');
  assert.match(source, /getInvitationsForWorkspace\(workspaceId\)\)\.map\(invitesRepo\.toInvitationSummary\)/);
  assert.match(source, /Number\.isInteger\(days\)[\s\S]*days < 1[\s\S]*days > 30/);
  assert.match(source, /deleteInvitation\(workspaceId, invitationId\)/);
  assert.match(source, /role === 'owner' && membership\.role !== 'owner'/);
  assert.match(source, /Only the current workspace owner can invite another owner/);
});

test('workspace archival requires the destructive Users permission in addition to ownership', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/routes/workspaces.ts'), 'utf8');
  const index = readFileSync(resolve(process.cwd(), 'src/index.ts'), 'utf8');
  const page = readFileSync(resolve(process.cwd(), '../frontend/src/pages/WorkspaceManagement.tsx'), 'utf8');

  assert.match(index, /app\.use\('\/api\/v1\/workspaces', requireAuth, requireAuthenticatedWorkspace, workspacesRouter\)/);
  assert.match(source, /router\.post\('\/:id\/archive', requireAuth, requirePermission\('Users', 'delete'\)/);
  assert.match(source, /membership\.role !== 'owner'/);
  assert.match(page, /hasPermission\('Users', 'delete'\)/);
  assert.match(page, /Requires Users\.delete permission/);
});

test('workspace and invitation routes use exact enterprise actions', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/routes/workspaces.ts'), 'utf8');
  const management = readFileSync(resolve(process.cwd(), '../frontend/src/pages/WorkspaceManagement.tsx'), 'utf8');
  const access = readFileSync(resolve(process.cwd(), '../frontend/src/pages/admin/AccessGovernanceViews.tsx'), 'utf8');

  assert.match(source, /router\.get\('\/', requirePermission\('Users', 'view'\)/);
  assert.match(source, /router\.post\('\/', requireAuth, requirePermission\('Users', 'create'\)/);
  assert.match(source, /router\.patch\('\/:id', requireAuth, requirePermission\('Users', 'edit'\)/);
  assert.match(source, /router\.post\('\/:workspaceId\/invitations', requireAuth, requirePermission\('Users', 'assign'\)/);
  assert.match(source, /router\.delete\('\/:workspaceId\/invitations\/:invitationId', requireAuth, requirePermission\('Users', 'delete'\)/);
  assert.match(management, /hasPermission\('Users', 'create'\)/);
  assert.match(management, /hasPermission\('Users', 'edit'\)/);
  assert.match(access, /hasPermission\('Users', 'assign'\)/);
  assert.match(access, /hasPermission\('Users', 'delete'\)/);
});
