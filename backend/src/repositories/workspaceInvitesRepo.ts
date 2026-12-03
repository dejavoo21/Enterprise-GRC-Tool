/**
 * Workspace Invitations Repository
 * Handles invitation CRUD operations for workspace onboarding
 */

import { generateId, pool } from '../db.js';
import { WorkspaceRole } from '../types/models.js';
import crypto from 'crypto';
import { mapLegacyWorkspaceRoleToEnterpriseRole } from '../services/accessGovernanceDefaults.js';

export interface WorkspaceInvitation {
  id: string;
  workspaceId: string;
  email: string;
  role: WorkspaceRole;
  token: string;
  expiresAt: string;
  acceptedAt: string | null;
  createdBy: string;
  createdAt: string;
}

export type WorkspaceInvitationSummary = Omit<WorkspaceInvitation, 'token'>;

export function toInvitationSummary(invitation: WorkspaceInvitation): WorkspaceInvitationSummary {
  const { token: _token, ...summary } = invitation;
  return summary;
}

export interface CreateInvitationInput {
  workspaceId: string;
  email: string;
  role: WorkspaceRole;
  expiresAt: Date;
  createdBy: string;
}

export interface InvitationPreview {
  workspaceName: string;
  email: string;
  role: WorkspaceRole;
  expiresAt: string;
  existingAccount: boolean;
}

export class InvitationAcceptanceError extends Error {
  constructor(public readonly code: string, public readonly status: number, message: string) {
    super(message);
  }
}

interface AcceptInvitationInput {
  token: string;
  authenticatedUserId?: string;
  newUser?: { passwordHash: string; fullName?: string };
}

function rowToInvitation(row: any): WorkspaceInvitation {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    email: row.email,
    role: row.role as WorkspaceRole,
    token: row.token,
    expiresAt: new Date(row.expires_at).toISOString(),
    acceptedAt: row.accepted_at ? new Date(row.accepted_at).toISOString() : null,
    createdBy: row.created_by,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

/**
 * Generate a secure random token for invitations
 */
function generateInviteToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

/**
 * Create a new workspace invitation
 */
export async function createInvitation(input: CreateInvitationInput): Promise<WorkspaceInvitation> {
  const token = generateInviteToken();

  // Use UPSERT to handle duplicate invitations (update if exists)
  const result = await pool.query(
    `INSERT INTO workspace_invitations (workspace_id, email, role, token, expires_at, created_by, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, NOW())
     ON CONFLICT (workspace_id, email) DO UPDATE SET
       role = EXCLUDED.role,
       token = EXCLUDED.token,
       expires_at = EXCLUDED.expires_at,
       accepted_at = NULL,
       created_by = EXCLUDED.created_by,
       created_at = NOW()
     RETURNING id, workspace_id, email, role, token, expires_at, accepted_at, created_by, created_at`,
    [input.workspaceId, input.email.toLowerCase(), input.role, token, input.expiresAt, input.createdBy]
  );

  return rowToInvitation(result.rows[0]);
}

/**
 * Get invitation by token
 */
export async function getInvitationByToken(token: string): Promise<WorkspaceInvitation | null> {
  const result = await pool.query(
    `SELECT id, workspace_id, email, role, token, expires_at, accepted_at, created_by, created_at
     FROM workspace_invitations
     WHERE token = $1`,
    [token]
  );

  if (result.rows.length === 0) {
    return null;
  }

  return rowToInvitation(result.rows[0]);
}

export async function getInvitationPreview(token: string): Promise<InvitationPreview> {
  const result = await pool.query(
    `SELECT wi.email, wi.role, wi.expires_at, wi.accepted_at,
            COALESCE(w.display_name, w.name, w.id) AS workspace_name,
            COALESCE(w.status, 'active') AS workspace_status,
            EXISTS (SELECT 1 FROM users u WHERE LOWER(u.email) = LOWER(wi.email)) AS existing_account
       FROM workspace_invitations wi
       INNER JOIN workspaces w ON w.id = wi.workspace_id
      WHERE wi.token = $1`,
    [token],
  );
  const row = result.rows[0];
  if (!row) throw new InvitationAcceptanceError('INVITATION_INVALID', 404, 'Invitation is invalid or no longer available.');
  if (row.accepted_at) throw new InvitationAcceptanceError('INVITATION_ACCEPTED', 409, 'Invitation has already been accepted.');
  if (new Date(row.expires_at).getTime() <= Date.now()) throw new InvitationAcceptanceError('INVITATION_EXPIRED', 410, 'Invitation has expired.');
  if (row.workspace_status === 'archived') throw new InvitationAcceptanceError('WORKSPACE_UNAVAILABLE', 410, 'The invited workspace is unavailable.');
  return {
    workspaceName: row.workspace_name,
    email: row.email,
    role: row.role as WorkspaceRole,
    expiresAt: new Date(row.expires_at).toISOString(),
    existingAccount: row.existing_account,
  };
}

export async function acceptInvitation(input: AcceptInvitationInput): Promise<{ userId: string; email: string; workspaceId: string; role: WorkspaceRole }> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const invitationResult = await client.query(
      `SELECT wi.id, wi.workspace_id, wi.email, wi.role, wi.expires_at, wi.accepted_at, wi.created_by,
              COALESCE(w.status, 'active') AS workspace_status
         FROM workspace_invitations wi
         INNER JOIN workspaces w ON w.id = wi.workspace_id
        WHERE wi.token = $1
        FOR UPDATE OF wi`,
      [input.token],
    );
    const invitation = invitationResult.rows[0];
    if (!invitation) throw new InvitationAcceptanceError('INVITATION_INVALID', 404, 'Invitation is invalid or no longer available.');
    if (invitation.accepted_at) throw new InvitationAcceptanceError('INVITATION_ACCEPTED', 409, 'Invitation has already been accepted.');
    if (new Date(invitation.expires_at).getTime() <= Date.now()) throw new InvitationAcceptanceError('INVITATION_EXPIRED', 410, 'Invitation has expired.');
    if (invitation.workspace_status === 'archived') throw new InvitationAcceptanceError('WORKSPACE_UNAVAILABLE', 410, 'The invited workspace is unavailable.');
    if (invitation.role === 'owner') {
      const ownerAuthorisation = await client.query(
        `SELECT 1 FROM workspace_user_memberships
          WHERE workspace_id = $1 AND user_id = $2 AND role = 'owner'
          FOR SHARE`,
        [invitation.workspace_id, invitation.created_by],
      );
      if (!ownerAuthorisation.rowCount) throw new InvitationAcceptanceError('OWNER_AUTHORISATION_REQUIRED', 403, 'Owner access can no longer be granted from this invitation. Request a new invitation from the current workspace owner.');
    }

    const existingUser = await client.query(
      `SELECT id, email, is_active FROM users WHERE LOWER(email) = LOWER($1) FOR UPDATE`,
      [invitation.email],
    );
    let userId: string;
    if (existingUser.rows[0]) {
      if (!input.authenticatedUserId || input.authenticatedUserId !== existingUser.rows[0].id) {
        throw new InvitationAcceptanceError('AUTHENTICATION_REQUIRED', 401, 'Sign in with the invited account before accepting this invitation.');
      }
      if (!existingUser.rows[0].is_active) throw new InvitationAcceptanceError('ACCOUNT_DISABLED', 403, 'The invited account is disabled.');
      userId = existingUser.rows[0].id;
    } else {
      if (!input.newUser) throw new InvitationAcceptanceError('ACCOUNT_CREATION_REQUIRED', 409, 'Create the invited account to continue.');
      const created = await client.query(
        `INSERT INTO users (email, password_hash, full_name)
         VALUES (LOWER($1), $2, $3)
         RETURNING id`,
        [invitation.email, input.newUser.passwordHash, input.newUser.fullName?.trim() || null],
      );
      userId = created.rows[0].id;
    }

    const role = invitation.role as WorkspaceRole;
    await client.query(
      `INSERT INTO workspace_user_memberships (user_id, workspace_id, role)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id, workspace_id) DO UPDATE SET role = EXCLUDED.role`,
      [userId, invitation.workspace_id, role],
    );
    await client.query(
      `INSERT INTO governance_user_roles (id, workspace_id, user_id, role_id, status, access_scope, reviewer)
       VALUES ($1, $2, $3, $4, 'active', COALESCE((SELECT name FROM workspaces WHERE id = $2), 'Workspace access'), 'Workspace invitation acceptance')
       ON CONFLICT (workspace_id, user_id) DO UPDATE
       SET role_id = EXCLUDED.role_id, status = 'active', reviewer = EXCLUDED.reviewer, updated_at = NOW()`,
      [generateId('gur'), invitation.workspace_id, userId, mapLegacyWorkspaceRoleToEnterpriseRole(role)],
    );
    const accepted = await client.query(
      `UPDATE workspace_invitations
          SET accepted_at = NOW()
        WHERE id = $1 AND accepted_at IS NULL
        RETURNING id`,
      [invitation.id],
    );
    if (!accepted.rowCount) throw new InvitationAcceptanceError('INVITATION_ACCEPTED', 409, 'Invitation has already been accepted.');
    await client.query('COMMIT');
    return { userId, email: invitation.email, workspaceId: invitation.workspace_id, role };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get invitation by ID
 */
export async function getInvitationById(id: string): Promise<WorkspaceInvitation | null> {
  const result = await pool.query(
    `SELECT id, workspace_id, email, role, token, expires_at, accepted_at, created_by, created_at
     FROM workspace_invitations
     WHERE id = $1`,
    [id]
  );

  if (result.rows.length === 0) {
    return null;
  }

  return rowToInvitation(result.rows[0]);
}

/**
 * Get all invitations for a workspace
 */
export async function getInvitationsForWorkspace(workspaceId: string): Promise<WorkspaceInvitation[]> {
  const result = await pool.query(
    `SELECT id, workspace_id, email, role, token, expires_at, accepted_at, created_by, created_at
     FROM workspace_invitations
     WHERE workspace_id = $1
     ORDER BY created_at DESC`,
    [workspaceId]
  );

  return result.rows.map(rowToInvitation);
}

/**
 * Mark an invitation as accepted
 */
export async function markInvitationAccepted(id: string): Promise<void> {
  await pool.query(
    `UPDATE workspace_invitations SET accepted_at = NOW() WHERE id = $1`,
    [id]
  );
}

/**
 * Delete an invitation
 */
export async function deleteInvitation(workspaceId: string, id: string): Promise<boolean> {
  const result = await pool.query(
    `DELETE FROM workspace_invitations WHERE workspace_id = $1 AND id = $2`,
    [workspaceId, id]
  );

  return (result.rowCount || 0) > 0;
}

/**
 * Check if an invitation is valid (exists and not expired)
 */
export function isInvitationValid(invitation: WorkspaceInvitation): boolean {
  if (invitation.acceptedAt) {
    return false; // Already accepted
  }

  const expiresAt = new Date(invitation.expiresAt);
  return expiresAt > new Date();
}
