import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { pool } from '../db.js';
import { acceptInvitation, getInvitationPreview, InvitationAcceptanceError } from '../repositories/workspaceInvitesRepo.js';

test('invitation preview exposes governed context without the bearer token', async () => {
  const original = pool.query;
  (pool as any).query = async () => ({ rows: [{ email: 'invitee@example.com', role: 'auditor', expires_at: new Date(Date.now() + 60_000), accepted_at: null, workspace_name: 'Assurance', workspace_status: 'active', existing_account: true }] });
  try {
    const preview = await getInvitationPreview('secret-token');
    assert.deepEqual(preview, { email: 'invitee@example.com', role: 'auditor', expiresAt: preview.expiresAt, workspaceName: 'Assurance', existingAccount: true });
    assert.equal('token' in preview, false);
  } finally { (pool as any).query = original; }
});

test('existing-account acceptance is atomic and bound to the authenticated invited identity', async () => {
  const originalConnect = pool.connect;
  const calls: Array<{ sql: string; values?: unknown[] }> = [];
  const client = { query: async (sql: string, values?: unknown[]) => {
    calls.push({ sql, values });
    if (sql.includes('FROM workspace_invitations wi')) return { rows: [{ id: 'invite-1', workspace_id: 'workspace-a', email: 'invitee@example.com', role: 'auditor', expires_at: new Date(Date.now() + 60_000), accepted_at: null, workspace_status: 'active' }] };
    if (sql.includes('FROM users WHERE')) return { rows: [{ id: 'user-a', email: 'invitee@example.com', is_active: true }] };
    if (sql.includes('UPDATE workspace_invitations')) return { rows: [{ id: 'invite-1' }], rowCount: 1 };
    return { rows: [], rowCount: 1 };
  }, release() {} };
  (pool as any).connect = async () => client;
  try {
    const accepted = await acceptInvitation({ token: 'secret-token', authenticatedUserId: 'user-a' });
    assert.deepEqual(accepted, { userId: 'user-a', email: 'invitee@example.com', workspaceId: 'workspace-a', role: 'auditor' });
    assert.match(calls[1].sql, /FOR UPDATE OF wi/);
    assert.match(calls.find((call) => call.sql.includes('workspace_user_memberships'))!.sql, /ON CONFLICT/);
    assert.match(calls.find((call) => call.sql.includes('governance_user_roles'))!.sql, /status = 'active'/);
    assert.equal(calls.at(-1)?.sql, 'COMMIT');
  } finally { (pool as any).connect = originalConnect; }
});

test('mismatched authenticated identity rolls back without granting membership', async () => {
  const originalConnect = pool.connect;
  const calls: string[] = [];
  const client = { query: async (sql: string) => {
    calls.push(sql);
    if (sql.includes('FROM workspace_invitations wi')) return { rows: [{ id: 'invite-1', workspace_id: 'workspace-a', email: 'invitee@example.com', role: 'viewer', expires_at: new Date(Date.now() + 60_000), accepted_at: null, workspace_status: 'active' }] };
    if (sql.includes('FROM users WHERE')) return { rows: [{ id: 'user-a', email: 'invitee@example.com', is_active: true }] };
    return { rows: [] };
  }, release() {} };
  (pool as any).connect = async () => client;
  try {
    await assert.rejects(() => acceptInvitation({ token: 'secret-token', authenticatedUserId: 'user-b' }), (error: unknown) => error instanceof InvitationAcceptanceError && error.code === 'AUTHENTICATION_REQUIRED');
    assert.equal(calls.includes('ROLLBACK'), true);
    assert.equal(calls.some((sql) => sql.includes('INSERT INTO workspace_user_memberships')), false);
  } finally { (pool as any).connect = originalConnect; }
});

test('routes and UI preserve MFA and derive access from the invitation', () => {
  const routes = readFileSync(resolve(process.cwd(), 'src/routes/auth.ts'), 'utf8');
  const page = readFileSync(resolve(process.cwd(), '../frontend/src/pages/AcceptInvite.tsx'), 'utf8');
  assert.match(routes, /router\.post\('\/invitations\/accept', requireAuth/);
  assert.match(routes, /acceptInvitation\(\{ token, authenticatedUserId: req\.authUser!\.userId \}\)/);
  assert.match(routes, /acceptInvitation\(\{ token, newUser:/);
  assert.doesNotMatch(page, /workspaceId.*input|role.*input/i);
  assert.match(page, /Sign in as \{preview\.email\} using your normal MFA process/);
  assert.match(page, /location\.pathname.*location\.search/);
});
