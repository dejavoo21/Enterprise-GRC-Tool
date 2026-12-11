import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { filterEffectivePermissionKeys } from '../middleware/permissionMiddleware.js';
import type { RolePermissionRecord, SodConflictRecord } from '../types/accessGovernance.js';

const workspaceId = 'workspace-1';
const roleId = 'grc_manager' as const;

function permission(module: RolePermissionRecord['module'], action: RolePermissionRecord['action'], allowed = true): RolePermissionRecord {
  return { workspaceId, roleId, module, action, allowed };
}

function conflict(ruleTitle: string): SodConflictRecord {
  return {
    id: `conflict-${ruleTitle}`,
    workspaceId,
    ruleId: 'rule-1',
    roleId,
    roleName: 'GRC Manager',
    userId: 'user-1',
    userName: 'Reviewer',
    severity: 'high',
    ruleTitle,
    description: 'Separation of duties conflict.',
    createdAt: '2026-12-11T00:00:00.000Z',
  };
}

test('effective permissions include only allowed records for the selected role', () => {
  const keys = filterEffectivePermissionKeys({
    roleId,
    records: [
      permission('Risks', 'view'),
      permission('Risks', 'edit', false),
      { ...permission('Policies', 'view'), roleId: 'auditor' },
    ],
    conflicts: [],
  });

  assert.deepEqual(keys, ['Risks.view']);
});

test('effective permissions remove approvals blocked by separation of duties', () => {
  const keys = filterEffectivePermissionKeys({
    roleId,
    records: [permission('Risks', 'view'), permission('Risks', 'approve'), permission('Policies', 'approve')],
    conflicts: [conflict('Risks approval independence')],
  });

  assert.deepEqual(keys, ['Risks.view', 'Policies.approve']);
});

test('delegated permissions require both provider role and delegation grant', () => {
  const keys = filterEffectivePermissionKeys({
    roleId,
    records: [permission('Risks', 'view'), permission('Risks', 'edit'), permission('Users', 'view')],
    conflicts: [],
    delegatedPermissions: ['workspace:switch', 'risks:view'],
  });

  assert.deepEqual(keys, ['Risks.view']);
});

test('auth refresh exposes server-derived permissions and starts fail closed', () => {
  const authRoute = readFileSync('src/routes/auth.ts', 'utf8');
  const authContext = readFileSync('../frontend/src/context/AuthContext.tsx', 'utf8');

  assert.match(authRoute, /listRequestPermissionKeys\(req\)/);
  assert.match(authRoute, /data: \{ \.\.\.authResponse, permissions \}/);
  assert.match(authContext, /permissions: \[\]/);
  assert.match(authContext, /permissions: data\.permissions/);
  assert.match(authContext, /state\.permissions\.includes\(`\$\{moduleName\}\.\$\{action\}`\)/);
});

test('Privacy decisions and mutation entry points use effective permissions', () => {
  const page = readFileSync('../frontend/src/pages/PrivacyDataGovernance.tsx', 'utf8');
  const registerModal = readFileSync('../frontend/src/components/PrivacyRegisterModal.tsx', 'utf8');

  assert.match(page, /const \{ user, hasPermission \} = useAuth\(\)/);
  assert.match(page, /!can\('Users', 'edit'\)/);
  assert.match(page, /!can\('Audits', 'create'\)/);
  assert.match(page, /!can\('Audits', 'edit'\)/);
  assert.match(page, /!can\('Policies', 'edit'\)/);
  assert.match(page, /!can\('Vendors', 'assign'\)/);
  assert.match(page, /!can\('Vendors', 'approve'\)/);
  assert.match(page, /!can\('Reports', 'edit'\)/);
  assert.match(page, /!can\('Risks', 'approve'\)/);
  assert.match(page, /!can\('Policies', 'approve'\)/);
  assert.match(page, /!can\('Reports', 'export'\)/);
  assert.match(page, /!can\('Reports', 'create'\)/);
  assert.match(page, /!can\('Evidence', 'view'\)/);
  assert.match(page, /canSubmit=\{canSubmitRegister\}/);
  assert.match(registerModal, /if \(!canSubmit\)/);
  assert.match(registerModal, /disabled=\{saving \|\| !canSubmit\}/);
});

test('Team Access mutations recheck their exact effective permissions', () => {
  const page = readFileSync('../frontend/src/pages/admin/AccessGovernanceViews.tsx', 'utf8');

  assert.match(page, /const canEditUsers = hasPermission\('Users', 'edit'\)/);
  assert.match(page, /const canApproveUsers = hasPermission\('Users', 'approve'\)/);
  assert.match(page, /hasPermission\('Users', 'assign'\)/);
  assert.match(page, /hasPermission\('Users', 'delete'\)/);
  assert.match(page, /if \(!canCreateInvitations\)/);
  assert.match(page, /if \(!canRevokeInvitations\)/);
  assert.match(page, /if \(!canApproveUsers\).*Access request decisions require Users\.approve permission/);
  assert.match(page, /if \(!canEditUsers\).*Role assignment requires Users\.edit permission/);
  assert.match(page, /pendingSensitiveAction\?\.kind === 'request' && !canApproveUsers/);
  assert.match(page, /pendingSensitiveAction\.kind !== 'request' && !canEditUsers/);
  assert.match(page, /canApprove=\{canApproveUsers\}/);
  assert.match(page, /canEdit=\{canEditUsers\}/);
});

test('Role Management mutations recheck create and edit permissions', () => {
  const page = readFileSync('../frontend/src/pages/admin/AccessGovernanceViews.tsx', 'utf8');

  assert.match(page, /const canCreateUsers = hasPermission\('Users', 'create'\)/);
  assert.match(page, /if \(!canEditUsers\) \{ setAssignmentError\('Role assignment requires Users\.edit permission\.'/);
  assert.match(page, /canCreate=\{canCreateUsers\}/);
  assert.match(page, /canEdit=\{canEditUsers\}/);
  assert.match(page, /if \(!canCreateUsers\).*Duplicating roles requires Users\.create permission/);
  assert.match(page, /if \(!canEditUsers\).*Disabling roles requires Users\.edit permission/);
  assert.match(page, /disabled=\{Boolean\(busyRoleId\) \|\| !canCreateUsers\}/);
  assert.match(page, /pendingAdminAssignment && canEditUsers/);
});

test('Permission Matrix and SoD mutations recheck create and edit permissions', () => {
  const page = readFileSync('../frontend/src/pages/admin/AccessGovernanceViews.tsx', 'utf8');

  assert.match(page, /const permitted = editingRule === 'new' \? canCreateUsers : canEditUsers/);
  assert.match(page, /disabled=\{!canEditUsers\} title=\{!canEditUsers \? 'Requires Users\.edit permission\.'/);
  assert.match(page, /disabled=\{!canEditUsers\}[\s\S]*actions\.togglePermission/);
  assert.match(page, /disabled=\{!canCreateUsers\}[\s\S]*setEditingRule\('new'\)/);
  assert.match(page, /canSave=\{editingRule === 'new' \? canCreateUsers : canEditUsers\}/);
  assert.match(page, /if \(!canSave\).*Creating SoD rules requires Users\.create permission/);
  assert.match(page, /if \(!canEditUsers\) \{ setStepUpIntent\(null\); return; \}/);
});

test('Access Review mutations recheck create approve and export permissions', () => {
  const page = readFileSync('../frontend/src/pages/admin/AccessGovernanceViews.tsx', 'utf8');

  assert.match(page, /const canExportUsers = hasPermission\('Users', 'export'\)/);
  assert.match(page, /if \(!canCreateUsers\) \{ setLaunchError\('Launching access reviews requires Users\.create permission\.'/);
  assert.match(page, /if \(!canApproveUsers\) \{ setDecisionError\('Access review decisions require Users\.approve permission\.'/);
  assert.match(page, /disabled=\{launchBusy \|\| !canCreateUsers\}/);
  assert.match(page, /review\.status !== 'completed' \|\| !canExportUsers/);
  assert.match(page, /Boolean\(review\.evidenceExportedAt\) \|\| !canApproveUsers/);
  assert.match(page, /decisionBusy \|\| !canApproveUsers/);
  assert.match(page, /if \(!canExportUsers\) \{ setPendingExportReviewId\(null\); return; \}/);
});

test('Workspace management and setup recheck exact effective permissions', () => {
  const management = readFileSync('../frontend/src/pages/WorkspaceManagement.tsx', 'utf8');
  const wizard = readFileSync('../frontend/src/pages/WorkspaceWizard.tsx', 'utf8');

  assert.match(management, /if \(!canEdit\) \{ setError\('Updating workspace settings requires Users\.edit permission\.'/);
  assert.match(management, /if \(!canCreateWorkspace\) \{ setError\('Creating workspaces requires Users\.create permission\.'/);
  assert.match(management, /if \(!canEditWorkspace\) \{ setError\('Restoring workspaces requires Users\.edit permission\.'/);
  assert.match(management, /if \(!canArchiveWorkspace\) \{ setError\('Archiving workspaces requires Users\.delete permission\.'/);
  assert.match(management, /canEdit=\{canEditWorkspace\}/);
  assert.match(management, /Boolean\(busyId\) \|\| !canArchiveWorkspace/);
  assert.match(wizard, /const canCreateWorkspace = hasPermission\('Users', 'create'\)/);
  assert.match(wizard, /if \(!canCreateWorkspace\) \{ setError\('Creating workspaces requires Users\.create permission\.'/);
  assert.match(wizard, /disabled=\{isSubmitting \|\| !canCreateWorkspace \|\| !seedProfiles\.length\}/);
  assert.match(wizard, /<fieldset disabled=\{isSubmitting \|\| !canCreateWorkspace\}/);
});
