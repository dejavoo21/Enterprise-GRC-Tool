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
