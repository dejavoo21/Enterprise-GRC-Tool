import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { filterAdminRequests, filterAdminUsers } from '../../lib/adminWorkspace';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useAuth } from '../../context/AuthContext';
import { createWorkspaceInvitation, deleteWorkspaceInvitation, fetchWorkspaceInvitations } from '../../lib/api';
import type { WorkspaceInvitation, WorkspaceRole } from '../../types/workspace';
import { AdminCard, AdminHero, AdminMetrics, AdminNotice, AdminOverlay } from './AdminPrimitives';
import {
  Modal,
  Badge,
  Button,
  Card,
  EmptyStatePanel,
  PageHeader,
  PageSectionCard,
  StepUpVerificationModal,
  SummaryMetricStrip,
} from '../../components';
import { useAccessGovernanceStore } from '../../lib/accessGovernanceStore';
import { theme } from '../../theme';
import type {
  AccessReviewDecision,
  AccessRequest,
  EnterpriseRole,
  EnterpriseRoleKey,
  PermissionAction,
  PermissionModule,
  RbacUser,
  SodRule,
} from '../../types/rbac';

const pageStyle = {
  maxWidth: '1400px',
  margin: '0 auto',
  display: 'grid',
  gap: theme.spacing[5],
  overflowX: 'hidden' as const,
};

function formatDateTime(value: string | null | undefined) {
  if (!value) return 'Never';
  return new Date(value).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function roleShortLabel(name: string) {
  return name
    .split(' ')
    .map((part, index) => (index === 0 ? part.slice(0, 5) : part.slice(0, 4)))
    .join('.');
}

function roleBadgeVariant(roleId: EnterpriseRoleKey): 'primary' | 'warning' | 'success' | 'default' {
  if (roleId === 'super_admin' || roleId === 'tenant_admin') return 'warning';
  if (roleId === 'grc_manager') return 'primary';
  if (roleId === 'auditor' || roleId === 'read_only_executive') return 'default';
  return 'success';
}

function statusBadgeVariant(status: string) {
  if (status === 'active' || status === 'approved' || status === 'completed') return 'success' as const;
  if (status === 'suspended' || status === 'rejected' || status === 'revoked') return 'danger' as const;
  if (status === 'pending' || status === 'needs_info' || status === 'in_progress') return 'warning' as const;
  return 'default' as const;
}

function mfaBadgeVariant(status: string) {
  if (status === 'enabled') return 'success' as const;
  if (status === 'required') return 'warning' as const;
  return 'danger' as const;
}

function ActionMenu({
  items,
  disabled = false,
}: {
  items: Array<{ label: string; onClick: () => void; tone?: 'default' | 'danger' }>;
  disabled?: boolean;
}) {
  return (
    <details style={{ position: 'relative' }}>
      <summary
        aria-disabled={disabled}
        title={disabled ? 'Requires Users.edit permission.' : undefined}
        onClick={(event) => { if (disabled) event.preventDefault(); }}
        style={{
          listStyle: 'none',
          cursor: disabled ? 'not-allowed' : 'pointer',
          display: 'inline-flex',
          width: 34,
          height: 34,
          borderRadius: theme.borderRadius.md,
          border: `1px solid ${theme.colors.border}`,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        ⋯
      </summary>
      <div
        style={{
          position: 'absolute',
          right: 0,
          top: 38,
          width: 190,
          backgroundColor: theme.colors.surface,
          border: `1px solid ${theme.colors.border}`,
          borderRadius: theme.borderRadius.lg,
          boxShadow: theme.shadows.lg,
          overflow: 'hidden',
          zIndex: 10,
        }}
      >
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            disabled={disabled}
            onClick={item.onClick}
            style={{
              width: '100%',
              padding: `${theme.spacing[2]} ${theme.spacing[3]}`,
              background: 'transparent',
              border: 'none',
              textAlign: 'left',
              cursor: 'pointer',
              fontSize: theme.typography.sizes.sm,
              color: item.tone === 'danger' ? theme.colors.semantic.danger : theme.colors.text.main,
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
    </details>
  );
}

function RoleDetailCard({
  role,
  privilegedConflictCount,
  permissionCount,
  onDuplicate,
  onDisable,
  canCreate,
  canEdit,
  busy,
}: {
  role: EnterpriseRole;
  privilegedConflictCount: number;
  permissionCount: number;
  onDuplicate: () => void;
  onDisable: () => void;
  canCreate: boolean;
  canEdit: boolean;
  busy: boolean;
}) {
  return (
    <Card style={{ padding: theme.spacing[4], minWidth: 0 }}>
      <div style={{ display: 'grid', gap: theme.spacing[3] }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[3], flexWrap: 'wrap' }}>
          <div>
            <div style={{ display: 'flex', gap: theme.spacing[2], alignItems: 'center', flexWrap: 'wrap' }}>
              <strong style={{ color: theme.colors.text.main }}>{role.name}</strong>
              <Badge variant={roleBadgeVariant(role.id)} size="sm">{role.status}</Badge>
              {role.isDefault ? <Badge variant="default" size="sm">Default</Badge> : <Badge variant="primary" size="sm">Custom</Badge>}
            </div>
            <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{role.description}</div>
          </div>
          <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
            <Button variant="outline" onClick={onDuplicate} disabled={role.status === 'disabled' || busy || !canCreate} title={!canCreate ? 'Requires Users.create permission.' : undefined}>{busy ? 'Working...' : 'Duplicate'}</Button>
            {!role.isDefault ? <Button variant="danger" onClick={onDisable} disabled={role.status === 'disabled' || role.userCount > 0 || busy || !canEdit} title={!canEdit ? 'Requires Users.edit permission.' : role.userCount > 0 ? 'Reassign all users before disabling this role.' : undefined}>Disable</Button> : null}
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 140px), 1fr))', gap: theme.spacing[3] }}>
          <div style={{ padding: theme.spacing[3], borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surfaceHover }}>
            <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>Assigned users</div>
            <div style={{ marginTop: theme.spacing[1], fontWeight: theme.typography.weights.bold, color: theme.colors.text.main }}>{role.userCount}</div>
          </div>
          <div style={{ padding: theme.spacing[3], borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surfaceHover }}>
            <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>Granted permissions</div>
            <div style={{ marginTop: theme.spacing[1], fontWeight: theme.typography.weights.bold, color: theme.colors.text.main }}>{permissionCount}</div>
          </div>
          <div style={{ padding: theme.spacing[3], borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surfaceHover }}>
            <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>SoD conflicts</div>
            <div style={{ marginTop: theme.spacing[1], fontWeight: theme.typography.weights.bold, color: privilegedConflictCount ? theme.colors.semantic.danger : theme.colors.text.main }}>{privilegedConflictCount}</div>
          </div>
        </div>
        <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
          Inherited permissions: {role.inheritedFrom ? `Copied from ${role.inheritedFrom.replace(/_/g, ' ')}` : 'Enterprise default role pattern'}
        </div>
      </div>
    </Card>
  );
}

function AccessRequestReviewModal({ request, roles, canApprove, onClose, onSubmit, busy = false, error }: {
  request: AccessRequest | null; roles: EnterpriseRole[]; onClose: () => void;
  canApprove: boolean;
  onSubmit: (payload: { requestId: string; nextStatus: 'approved' | 'rejected' | 'needs_info'; notes: string; assignedRoleId: EnterpriseRoleKey; enforceMfaBeforeActivation: boolean }) => void;
  busy?: boolean; error?: string | null;
}) {
  const [assignedRoleId, setAssignedRoleId] = useState<EnterpriseRoleKey>(request?.requestedRoleId || 'auditor');
  const [notes, setNotes] = useState(request?.decisionNotes || '');
  if (!request) return null;
  const submit = (nextStatus: 'approved' | 'rejected' | 'needs_info') => { if (canApprove) onSubmit({ requestId: request.id, nextStatus, notes, assignedRoleId, enforceMfaBeforeActivation: true }); };
  return <Modal accessibleDialog isOpen onClose={() => { if (!busy) onClose(); }} title="Review Access Request" width="620px" footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button variant="secondary" disabled={busy || !canApprove} title={!canApprove ? 'Requires Users.approve permission.' : undefined} onClick={() => submit('needs_info')}>Request More Info</Button><Button variant="danger" disabled={busy || !canApprove} title={!canApprove ? 'Requires Users.approve permission.' : undefined} onClick={() => submit('rejected')}>Reject</Button><Button disabled={busy || !canApprove} title={!canApprove ? 'Requires Users.approve permission.' : undefined} onClick={() => submit('approved')}>Approve</Button></>}>
    <fieldset disabled={busy || !canApprove} style={{ margin: 0, padding: 0, border: 0 }}><div className="adminPage"><dl className="adminDetailGrid"><div><dt>Requester</dt><dd>{request.requesterName}<br />{request.requesterEmail}</dd></div><div><dt>Workspace</dt><dd>{request.requestedWorkspace}</dd></div></dl><p className="adminHelp">{request.businessReason || 'No business reason recorded.'}</p>
      <label>Assigned role<select value={assignedRoleId} onChange={event => setAssignedRoleId(event.target.value as EnterpriseRoleKey)}>{roles.filter(role => role.status === 'active').map(role => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
      <label>Decision notes<textarea value={notes} onChange={event => setNotes(event.target.value)} rows={4} /></label>
      <AdminNotice>{canApprove ? 'MFA is enforced before activation by the existing approval policy. Approval requires step-up verification.' : 'Access request decisions require Users.approve permission.'}</AdminNotice>{error && <AdminNotice error>{error}</AdminNotice>}
    </div></fieldset>
  </Modal>;
}
function UserAccessModal({ user, roles, conflicts, canEdit, onClose, onSaveRole, busy = false, error }: {
  user: RbacUser | null; roles: EnterpriseRole[]; conflicts: string[]; onClose: () => void;
  canEdit: boolean;
  onSaveRole: (userId: string, roleId: EnterpriseRoleKey) => void; busy?: boolean; error?: string | null;
}) {
  const [roleId, setRoleId] = useState<EnterpriseRoleKey>(user?.assignedRoleId || 'auditor');
  if (!user) return null;
  return <Modal accessibleDialog isOpen onClose={() => { if (!busy) onClose(); }} title={`Edit access: ${user.fullName}`} width="640px" footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button disabled={busy || !canEdit} title={!canEdit ? 'Requires Users.edit permission.' : undefined} onClick={() => { if (canEdit) onSaveRole(user.id, roleId); }}>{busy ? 'Saving...' : 'Save Role'}</Button></>}>
    <fieldset disabled={busy || !canEdit} style={{ margin: 0, padding: 0, border: 0 }}><div className="adminPage"><p className="adminHelp">{user.email} / {user.workspaceName}</p><dl className="adminDetailGrid"><div><dt>Status</dt><dd>{user.status}</dd></div><div><dt>MFA</dt><dd>{user.mfaStatus.replaceAll('_',' ')}</dd></div><div><dt>Access scope</dt><dd>{user.accessScope}</dd></div><div><dt>Last login</dt><dd>{formatDateTime(user.lastLogin)}</dd></div></dl>
      <label>Assigned role<select value={roleId} onChange={event => setRoleId(event.target.value as EnterpriseRoleKey)}>{roles.filter(role => role.status === 'active').map(role => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
      <div><strong>Recorded SoD findings</strong>{conflicts.length ? conflicts.map(conflict => <p key={conflict}><Badge size="sm" variant="danger">{conflict}</Badge></p>) : <p className="adminHelp">No recorded conflicts for the current assignment. This is not a preview of the proposed role.</p>}</div>{!canEdit ? <AdminNotice>Role assignment requires Users.edit permission.</AdminNotice> : null}{error && <AdminNotice error>{error}</AdminNotice>}
    </div></fieldset>
  </Modal>;
}

export function PermissionMatrixPage() {
  const { state, actions, constants, loading } = useAccessGovernanceStore();
  const { hasPermission } = useAuth();
  const { workspaceId } = useWorkspace();
  const canCreateUsers = hasPermission('Users', 'create');
  const canEditUsers = hasPermission('Users', 'edit');
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedMatrixWorkspaceId = searchParams.get('workspace') || '';
  const requestedRuleId = searchParams.get('rule') || '';
  const requestedPermissionKey = searchParams.get('permission') || '';
  const matrixAvailable = Boolean(requestedMatrixWorkspaceId && !loading && workspaceId === requestedMatrixWorkspaceId);
  const requestedRule = state.sodRules.find((rule) => rule.id === requestedRuleId);
  const matrixRef = useRef<HTMLDivElement | null>(null);
  const ruleRef = useRef<HTMLButtonElement | null>(null);
  const permissionRef = useRef<HTMLTableRowElement | null>(null);
  const [search, setSearch] = useState('');
  const [stepUpIntent, setStepUpIntent] = useState<'save' | 'reset' | null>(null);
  const [editingRule, setEditingRule] = useState<SodRule | 'new' | null>(null);
  const [ruleBusy, setRuleBusy] = useState(false);
  const [ruleFeedback, setRuleFeedback] = useState('');
  const ruleMutationLock = useRef(false);

  const clearRequestedMatrix = () => {
    if (!requestedMatrixWorkspaceId) return;
    const next = new URLSearchParams(searchParams);
    next.delete('workspace');
    setSearchParams(next, { replace: true });
  };
  useEffect(() => {
    if (!matrixAvailable) return;
    matrixRef.current?.scrollIntoView({ block: 'center' });
    matrixRef.current?.focus({ preventScroll: true });
  }, [matrixAvailable]);
  useEffect(() => {
    if (!requestedRule || loading) return;
    ruleRef.current?.scrollIntoView({ block: 'center' });
    ruleRef.current?.focus({ preventScroll: true });
  }, [loading, requestedRule]);

  const clearRequestedRule = () => {
    if (!requestedRuleId) return;
    const next = new URLSearchParams(searchParams);
    next.delete('rule');
    setSearchParams(next, { replace: true });
  };

  const saveRule = async (input: Pick<SodRule, 'title' | 'description' | 'severity' | 'rules'>) => {
    if (ruleMutationLock.current) return;
    const permitted = editingRule === 'new' ? canCreateUsers : canEditUsers;
    if (!permitted) {
      setRuleFeedback(editingRule === 'new' ? 'Creating SoD rules requires Users.create permission.' : 'Editing SoD rules requires Users.edit permission.');
      return;
    }
    ruleMutationLock.current = true;
    setRuleBusy(true);
    setRuleFeedback('');
    try {
      if (editingRule === 'new') await actions.createSodRule(input);
      else if (editingRule) await actions.updateSodRule(editingRule.id, input);
      clearRequestedRule();
      setEditingRule(null);
      setRuleFeedback('SoD rule saved and conflicts recalculated.');
    } catch (error) {
      setRuleFeedback(error instanceof Error ? error.message : 'SoD rule could not be saved.');
    } finally {
      ruleMutationLock.current = false;
      setRuleBusy(false);
    }
  };

  const roles = state.roles.filter((role) => role.status === 'active');
  const permissionSeparator = requestedPermissionKey.lastIndexOf('.');
  const requestedPermissionModule = requestedPermissionKey.slice(0, permissionSeparator) as PermissionModule;
  const requestedPermissionAction = requestedPermissionKey.slice(permissionSeparator + 1) as PermissionAction;
  const requestedPermissionAvailable = Boolean(
    requestedPermissionKey
    && permissionSeparator > 0
    && constants.PERMISSION_MODULES.includes(requestedPermissionModule)
    && constants.PERMISSION_ACTIONS.includes(requestedPermissionAction),
  );
  const clearRequestedPermission = () => {
    if (!requestedPermissionKey) return;
    const next = new URLSearchParams(searchParams);
    next.delete('permission');
    setSearchParams(next, { replace: true });
  };
  useEffect(() => {
    if (loading || !requestedPermissionAvailable) return;
    if (search !== requestedPermissionModule) {
      setSearch(requestedPermissionModule);
      return;
    }
    permissionRef.current?.scrollIntoView({ block: 'center' });
    permissionRef.current?.focus({ preventScroll: true });
  }, [loading, requestedPermissionAction, requestedPermissionAvailable, requestedPermissionModule, search]);
  const filteredModules = constants.PERMISSION_MODULES.filter((moduleName) => moduleName.toLowerCase().includes(search.toLowerCase()));

  const metrics = [
    { label: 'Roles', value: roles.length, detail: 'Roles in the permission matrix', tone: 'primary' as const },
    { label: 'Modules', value: constants.PERMISSION_MODULES.length, detail: 'Governed application areas', tone: 'default' as const },
    { label: 'Actions', value: constants.PERMISSION_ACTIONS.length, detail: 'Granular access verbs', tone: 'default' as const },
    { label: 'SoD Conflicts', value: state.sodConflicts.filter((conflict) => !conflict.userId).length, detail: 'Role-level conflicts detected', tone: state.sodConflicts.length ? 'danger' as const : 'success' as const },
  ];

  return (
    <div style={pageStyle}>
      <PageHeader
        title="Permission Matrix"
        description="Control role permissions by module and action, review segregation-of-duties conflicts, and save governed entitlement changes."
        action={<Button variant="primary" disabled={!canEditUsers} title={!canEditUsers ? 'Requires Users.edit permission.' : undefined} onClick={() => { if (!canEditUsers) return; clearRequestedMatrix(); clearRequestedPermission(); setStepUpIntent('save'); }}>Save Changes</Button>}
      />

      <SummaryMetricStrip metrics={metrics} />
      {requestedMatrixWorkspaceId && !loading && !matrixAvailable ? <AdminNotice error>The requested permission matrix is unavailable in this workspace or outside your permitted scope. No configuration from another workspace was opened.</AdminNotice> : null}
      {requestedRuleId && !loading && !requestedRule ? <AdminNotice error>The requested SoD rule is unavailable in this workspace or outside your permitted scope.</AdminNotice> : null}
      {requestedPermissionKey && !loading && !requestedPermissionAvailable ? <AdminNotice error>The recorded permission is unavailable or no longer part of the governed permission vocabulary.</AdminNotice> : null}

      <div ref={matrixRef} tabIndex={matrixAvailable ? -1 : undefined} style={matrixAvailable ? { outline: `2px solid ${theme.colors.primary}`, outlineOffset: 2, borderRadius: theme.borderRadius.lg } : undefined}>
      <PageSectionCard
        title="Role Permission Matrix"
        subtitle="Modules are rows, roles are columns, and each action can be enabled or disabled per role."
        action={<Button variant="outline" disabled={!canEditUsers} title={!canEditUsers ? 'Requires Users.edit permission.' : undefined} onClick={() => { if (!canEditUsers) return; clearRequestedMatrix(); clearRequestedPermission(); setStepUpIntent('reset'); }}>Reset to Default</Button>}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[3], flexWrap: 'wrap', marginBottom: theme.spacing[4] }}>
          <label style={{ display: 'grid', gap: theme.spacing[1], minWidth: 'min(100%, 260px)' }}>Filter modules<input type="search" value={search} onChange={(event) => { clearRequestedMatrix(); clearRequestedPermission(); setSearch(event.target.value); }} placeholder="Module name" style={{ width: '100%', padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }} /></label>
          <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
            Sensitive changes require step-up authentication before they are committed.
          </div>
        </div>
        <div role="region" aria-label="Role permission matrix" tabIndex={0} style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', minWidth: `${180 + roles.length * 85}px`, tableLayout: 'fixed', borderCollapse: 'collapse' }}>
            <colgroup>
              <col style={{ width: '180px' }} />
              {roles.map((role) => <col key={role.id} style={{ width: `${Math.max(85, Math.floor(1000 / Math.max(roles.length, 1)))}px` }} />)}
            </colgroup>
            <thead>
              <tr style={{ textAlign: 'left', fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>
                <th style={{ padding: `${theme.spacing[2]} 0` }}>Module / Action</th>
                {roles.map((role) => (
                  <th key={role.id} style={{ padding: `${theme.spacing[2]} ${theme.spacing[1]}`, textAlign: 'center' }}>
                    <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.main }}>{roleShortLabel(role.name)}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredModules.map((moduleName) => (
                constants.PERMISSION_ACTIONS.map((action, index) => (
                  <tr key={`${moduleName}-${action}`} ref={node => { if (moduleName === requestedPermissionModule && action === requestedPermissionAction) permissionRef.current = node; }} tabIndex={moduleName === requestedPermissionModule && action === requestedPermissionAction ? -1 : undefined} aria-current={moduleName === requestedPermissionModule && action === requestedPermissionAction ? 'true' : undefined} style={{ borderTop: `1px solid ${theme.colors.border}`, outline: moduleName === requestedPermissionModule && action === requestedPermissionAction ? `2px solid ${theme.colors.primary}` : undefined, outlineOffset: moduleName === requestedPermissionModule && action === requestedPermissionAction ? -2 : undefined }}>
                    <td style={{ padding: `${theme.spacing[2]} 0`, fontSize: theme.typography.sizes.sm, color: index === 0 ? theme.colors.text.main : theme.colors.text.secondary }}>
                      {index === 0 ? <strong>{moduleName}</strong> : null}
                      <div>{action}</div>
                    </td>
                    {roles.map((role) => (
                      <td key={`${moduleName}-${action}-${role.id}`} style={{ padding: `${theme.spacing[2]} ${theme.spacing[1]}`, textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          aria-label={`${role.name}: ${moduleName} ${action}`}
                          checked={state.permissionMatrix[role.id]?.[moduleName]?.[action] || false}
                          disabled={!canEditUsers}
                          title={!canEditUsers ? 'Requires Users.edit permission.' : undefined}
                          onChange={() => { if (!canEditUsers) return; clearRequestedPermission(); actions.togglePermission(role.id, moduleName, action); }}
                        />
                      </td>
                    ))}
                  </tr>
                ))
              ))}
            </tbody>
          </table>
        </div>
      </PageSectionCard>
      </div>

      <PageSectionCard title="Segregation of Duties Rules" subtitle="Persisted workspace rules define permission combinations that must be independently separated." action={<Button variant="outline" disabled={!canCreateUsers} title={!canCreateUsers ? 'Requires Users.create permission.' : undefined} onClick={() => { if (!canCreateUsers) return; clearRequestedRule(); setEditingRule('new'); setRuleFeedback(''); }}>New SoD rule</Button>}>
        {ruleFeedback ? <AdminNotice error={!ruleFeedback.includes('saved')}>{ruleFeedback}</AdminNotice> : null}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: theme.spacing[3] }}>
          {state.sodRules.map((rule) => <button key={rule.id} ref={node => { if (rule.id === requestedRuleId) ruleRef.current = node; }} type="button" onClick={() => { clearRequestedRule(); setEditingRule(rule); setRuleFeedback(''); }} style={{ display: 'grid', gap: theme.spacing[2], padding: theme.spacing[4], border: `1px solid ${rule.id === requestedRuleId ? theme.colors.primary : theme.colors.border}`, borderRadius: theme.borderRadius.lg, background: rule.id === requestedRuleId ? theme.colors.primaryLight : theme.colors.surface, color: theme.colors.text.main, textAlign: 'left', cursor: 'pointer' }}>
            <span style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}><strong>{rule.title}</strong><Badge size="sm" variant={rule.severity === 'high' ? 'danger' : 'warning'}>{rule.severity}</Badge></span>
            <span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.sm }}>{rule.description}</span>
            <span style={{ color: theme.colors.text.muted, fontSize: theme.typography.sizes.xs }}>{rule.rules.map(condition => `${condition.module}.${condition.action}`).join(' + ')}</span>
          </button>)}
        </div>
        {!loading && state.sodRules.length === 0 ? <EmptyStatePanel title="No SoD rules configured" description="Create the first reviewed rule to detect conflicting permission combinations in this workspace." /> : null}
      </PageSectionCard>

      <PageSectionCard title="Segregation of Duties Conflicts" subtitle="Conflicts triggered by the current permission matrix are surfaced here before save or certification.">
        {state.sodConflicts.filter((conflict) => !conflict.userId).length === 0 ? (
          <EmptyStatePanel title="No role-level SoD conflicts" description="The current matrix does not create any blocked combinations across the configured default conflict rules." />
        ) : (
          <div style={{ display: 'grid', gap: theme.spacing[3] }}>
            {state.sodConflicts.filter((conflict) => !conflict.userId).map((conflict) => (
              <Card key={conflict.id} style={{ padding: theme.spacing[4] }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[3], flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', gap: theme.spacing[2], alignItems: 'center', flexWrap: 'wrap' }}>
                      <strong style={{ color: theme.colors.text.main }}>{conflict.roleName}</strong>
                      <Badge variant={conflict.severity === 'high' ? 'danger' : 'warning'} size="sm">{conflict.severity}</Badge>
                    </div>
                    <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.main }}>{conflict.ruleTitle}</div>
                    <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{conflict.description}</div>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </PageSectionCard>

      {editingRule !== null ? <SodRuleEditorModal key={editingRule === 'new' ? 'new' : editingRule.id} rule={editingRule === 'new' ? null : editingRule} busy={ruleBusy} canSave={editingRule === 'new' ? canCreateUsers : canEditUsers} modules={constants.PERMISSION_MODULES} actions={constants.PERMISSION_ACTIONS} onClose={() => { if (!ruleMutationLock.current) setEditingRule(null); }} onSave={saveRule} /> : null}

      <StepUpVerificationModal
        isOpen={stepUpIntent !== null}
        onClose={() => setStepUpIntent(null)}
        onVerified={async (stepUpToken) => {
          if (!canEditUsers) { setStepUpIntent(null); return; }
          if (stepUpIntent === 'save') await actions.savePermissionMatrix(stepUpToken);
          if (stepUpIntent === 'reset') await actions.resetPermissionMatrix(stepUpToken);
          setStepUpIntent(null);
        }}
        title={stepUpIntent === 'reset' ? 'Reset Permission Matrix' : 'Save Permission Changes'}
        description={stepUpIntent === 'reset' ? 'Resetting permissions changes effective access and requires step-up verification.' : 'Changing role permissions requires step-up verification.'}
        purpose="change_permissions"
      />
    </div>
  );
}

function SodRuleEditorModal({ rule, busy, canSave, modules, actions, onClose, onSave }: { rule: SodRule | null; busy: boolean; canSave: boolean; modules: PermissionModule[]; actions: PermissionAction[]; onClose: () => void; onSave: (input: Pick<SodRule, 'title' | 'description' | 'severity' | 'rules'>) => Promise<void> }) {
  const initialCondition = { module: modules[0], action: actions[0] };
  const [title, setTitle] = useState(rule?.title || '');
  const [description, setDescription] = useState(rule?.description || '');
  const [severity, setSeverity] = useState<'high' | 'medium'>(rule?.severity || 'medium');
  const [conditions, setConditions] = useState<Array<{ module: PermissionModule; action: PermissionAction }>>(() => rule?.rules.length ? rule.rules.map(condition => ({ ...condition })) : [initialCondition, { ...initialCondition, action: actions[1] }]);
  const [formError, setFormError] = useState('');
  const submit = async () => {
    if (!canSave) { setFormError(rule ? 'Editing SoD rules requires Users.edit permission.' : 'Creating SoD rules requires Users.create permission.'); return; }
    const normalizedTitle = title.trim();
    const normalizedDescription = description.trim();
    if (!normalizedTitle || !normalizedDescription || conditions.length < 2) { setFormError('Title, description and at least two permission conditions are required.'); return; }
    if (new Set(conditions.map(condition => `${condition.module}:${condition.action}`)).size !== conditions.length) { setFormError('Permission conditions must be unique.'); return; }
    setFormError('');
    await onSave({ title: normalizedTitle, description: normalizedDescription, severity, rules: conditions });
  };
  return <Modal isOpen onClose={onClose} title={rule ? 'Edit SoD rule' : 'Create SoD rule'} footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Cancel</Button><Button disabled={busy || !canSave} title={!canSave ? `Requires Users.${rule ? 'edit' : 'create'} permission.` : undefined} onClick={() => void submit()}>{busy ? 'Saving rule...' : 'Save rule'}</Button></>}><fieldset disabled={busy || !canSave} style={{ margin: 0, padding: 0, border: 0 }}><div style={{ display: 'grid', gap: theme.spacing[3] }}><p className="adminHelp">Rules identify conflicting permission combinations. Saving recalculates derived findings but does not change role permissions.</p><label>Rule title<input value={title} maxLength={150} onChange={event => setTitle(event.target.value)} /></label><label>Description<textarea value={description} maxLength={1000} onChange={event => setDescription(event.target.value)} /></label><label>Severity<select value={severity} onChange={event => setSeverity(event.target.value as 'high' | 'medium')}><option value="medium">Medium</option><option value="high">High</option></select></label><fieldset style={{ display: 'grid', gap: theme.spacing[2], margin: 0, padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }}><legend>Conflicting permission conditions</legend>{conditions.map((condition, index) => <div key={index} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: theme.spacing[2] }}><select aria-label={`Condition ${index + 1} module`} value={condition.module} onChange={event => setConditions(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, module: event.target.value as PermissionModule } : item))}>{modules.map(module => <option key={module}>{module}</option>)}</select><select aria-label={`Condition ${index + 1} action`} value={condition.action} onChange={event => setConditions(current => current.map((item, itemIndex) => itemIndex === index ? { ...item, action: event.target.value as PermissionAction } : item))}>{actions.map(action => <option key={action}>{action}</option>)}</select><Button variant="outline" disabled={conditions.length <= 2} onClick={() => setConditions(current => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</Button></div>)}<Button variant="outline" disabled={conditions.length >= 10} onClick={() => setConditions(current => [...current, { ...initialCondition }])}>Add condition</Button></fieldset>{!canSave ? <AdminNotice>{rule ? 'Editing SoD rules requires Users.edit permission.' : 'Creating SoD rules requires Users.create permission.'}</AdminNotice> : null}{formError ? <AdminNotice error>{formError}</AdminNotice> : null}</div></fieldset></Modal>;
}

export function RoleManagementPage() {
  const { state, actions, constants, loading } = useAccessGovernanceStore();
  const { hasPermission } = useAuth();
  const canCreateUsers = hasPermission('Users', 'create');
  const canEditUsers = hasPermission('Users', 'edit');
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedRoleId = searchParams.get('record') || '';
  const [search, setSearch] = useState('');
  const [roleName, setRoleName] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [copyFrom, setCopyFrom] = useState<EnterpriseRoleKey>('grc_manager');
  const [selectedUser, setSelectedUser] = useState<RbacUser | null>(null);
  const [pendingAdminAssignment, setPendingAdminAssignment] = useState<{ userId: string; roleId: EnterpriseRoleKey } | null>(null);
  const [pendingDisableRole, setPendingDisableRole] = useState<EnterpriseRole | null>(null);
  const [busyRoleId, setBusyRoleId] = useState<string | null>(null);
  const [roleFeedback, setRoleFeedback] = useState<{ error: boolean; message: string } | null>(null);
  const [assignmentBusy, setAssignmentBusy] = useState(false);
  const [assignmentError, setAssignmentError] = useState('');
  const roleMutationLock = useRef(false);
  const assignmentLock = useRef(false);

  const clearRequestedRole = () => {
    if (!requestedRoleId) return;
    const next = new URLSearchParams(searchParams);
    next.delete('record');
    setSearchParams(next, { replace: true });
  };
  useEffect(() => {
    if (!requestedRoleId || loading) return;
    const requested = state.roles.find((role) => role.id === requestedRoleId);
    if (!requested) return;
    setSearch('');
    const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-admin-role="${requested.id}"]`)?.focus({ preventScroll: false }));
    return () => cancelAnimationFrame(frame);
  }, [loading, requestedRoleId, state.roles]);

  const filteredRoles = state.roles.filter((role) => role.name.toLowerCase().includes(search.toLowerCase()) || role.description.toLowerCase().includes(search.toLowerCase()));
  const customRoles = state.roles.filter((role) => !role.isDefault).length;
  const privilegedRoles = state.roles.filter((role) => role.id === 'super_admin' || role.id === 'tenant_admin').length;

  const metrics = [
    { label: 'Roles Configured', value: state.roles.length, detail: 'Default and custom enterprise roles', tone: 'primary' as const },
    { label: 'Custom Roles', value: customRoles, detail: 'Tenant-specific roles available', tone: 'default' as const },
    { label: 'Privileged Roles', value: privilegedRoles, detail: 'Roles with administrative scope', tone: 'warning' as const },
    { label: 'SoD Conflicts', value: state.sodConflicts.filter((conflict) => !conflict.userId).length, detail: 'Role conflicts requiring remediation', tone: state.sodConflicts.length ? 'danger' as const : 'success' as const },
  ];

  const isPrivilegedRole = (roleId: EnterpriseRoleKey) => {
    const visited = new Set<string>();
    let current = state.roles.find((role) => role.id === roleId);
    while (current && !visited.has(current.id)) {
      if (current.id === 'super_admin' || current.id === 'tenant_admin') return true;
      const permissions = state.permissionMatrix[current.id];
      if (permissions?.Users?.assign || permissions?.Users?.configure || permissions?.Users?.delete || permissions?.Settings?.configure) return true;
      visited.add(current.id);
      current = current.inheritedFrom ? state.roles.find((role) => role.id === current?.inheritedFrom) : undefined;
    }
    return false;
  };

  const runRoleMutation = async (key: string, action: () => Promise<void>, fallbackMessage: string) => {
    if (roleMutationLock.current) return;
    roleMutationLock.current = true;
    setBusyRoleId(key);
    setRoleFeedback(null);
    try {
      await action();
    } catch (error) {
      setRoleFeedback({ error: true, message: error instanceof Error ? error.message : fallbackMessage });
    } finally {
      roleMutationLock.current = false;
      setBusyRoleId(null);
    }
  };

  const assignRole = async (user: RbacUser, roleId: EnterpriseRoleKey) => {
    setAssignmentError('');
    if (!canEditUsers) { setAssignmentError('Role assignment requires Users.edit permission.'); return; }
    if (isPrivilegedRole(roleId)) {
      setPendingAdminAssignment({ userId: user.id, roleId });
      setSelectedUser(null);
      return;
    }
    if (assignmentLock.current) return;
    assignmentLock.current = true;
    setAssignmentBusy(true);
    try {
      await actions.assignUserRole(user.id, roleId);
      const role = state.roles.find((item) => item.id === roleId);
      setRoleFeedback({ error: false, message: `${user.fullName} was assigned to ${role?.name || 'the selected role'}.` });
      setSelectedUser(null);
    } catch (error) {
      setAssignmentError(error instanceof Error ? error.message : 'Unable to assign the selected role.');
    } finally {
      assignmentLock.current = false;
      setAssignmentBusy(false);
    }
  };

  return (
    <div style={pageStyle}>
      <PageHeader title="Role Management" description="Create, duplicate, disable, and assign enterprise roles while preserving inherited permissions and SoD visibility." />

      <SummaryMetricStrip metrics={metrics} />

      {roleFeedback ? <AdminNotice error={roleFeedback.error}>{roleFeedback.message}</AdminNotice> : null}
      {requestedRoleId && !loading && !state.roles.some((role) => role.id === requestedRoleId) ? <AdminNotice error>The requested role is unavailable in this workspace or outside your permitted scope. No record from another workspace was opened.</AdminNotice> : null}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: theme.spacing[4] }}>
        <PageSectionCard title="Role Catalogue" subtitle="Review current roles, their assignment counts, and conflict posture.">
          <div style={{ display: 'grid', gap: theme.spacing[3] }}>
            <label style={{ display: 'grid', gap: theme.spacing[1] }}>Search roles<input type="search" value={search} onChange={(event) => { clearRequestedRole(); setSearch(event.target.value); }} placeholder="Role name or description" style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }} /></label>
            {filteredRoles.map((role) => {
              const permissionCount = constants.PERMISSION_MODULES.reduce((sum, moduleName) => {
                return sum + constants.PERMISSION_ACTIONS.filter((action) => state.permissionMatrix[role.id]?.[moduleName]?.[action]).length;
              }, 0);
              const roleConflictCount = state.sodConflicts.filter((conflict) => conflict.roleId === role.id && !conflict.userId).length;
              return (
                <div key={role.id} data-admin-role={role.id} tabIndex={role.id === requestedRoleId ? -1 : undefined} style={role.id === requestedRoleId ? { outline: `2px solid ${theme.colors.primary}`, outlineOffset: 2, borderRadius: theme.borderRadius.lg } : undefined}>
                <RoleDetailCard
                  role={role}
                  privilegedConflictCount={roleConflictCount}
                  permissionCount={permissionCount}
                  busy={Boolean(busyRoleId)}
                  canCreate={canCreateUsers}
                  canEdit={canEditUsers}
                  onDuplicate={() => {
                    if (!canCreateUsers) { setRoleFeedback({ error: true, message: 'Duplicating roles requires Users.create permission.' }); return; }
                    clearRequestedRole();
                    void runRoleMutation(role.id, async () => {
                      await actions.duplicateRole(role.id);
                      setRoleFeedback({ error: false, message: `${role.name} was duplicated. Review the new custom role before assigning users.` });
                    }, 'Unable to duplicate the role.');
                  }}
                  onDisable={() => { if (!canEditUsers) { setRoleFeedback({ error: true, message: 'Disabling roles requires Users.edit permission.' }); return; } clearRequestedRole(); setRoleFeedback(null); setPendingDisableRole(role); }}
                />
                </div>
              );
            })}
          </div>
        </PageSectionCard>

        <div style={{ display: 'grid', gap: theme.spacing[4] }}>
          <PageSectionCard title="Create Custom Role" subtitle="Start from an existing role and tailor permissions afterward in the permission matrix.">
            <fieldset disabled={Boolean(busyRoleId) || !canCreateUsers} aria-busy={busyRoleId === 'new-role'} style={{ display: 'grid', gap: theme.spacing[3], border: 0, padding: 0, margin: 0 }}>
              <label style={{ display: 'grid', gap: theme.spacing[1] }}>Role name<input value={roleName} onChange={(event) => setRoleName(event.target.value)} style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }} /></label>
              <label style={{ display: 'grid', gap: theme.spacing[1] }}>Role description<textarea value={roleDescription} onChange={(event) => setRoleDescription(event.target.value)} rows={3} style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md, resize: 'vertical', fontFamily: theme.typography.fontFamily }} /></label>
              <label style={{ display: 'grid', gap: theme.spacing[1] }}>Copy permissions from<select value={copyFrom} onChange={(event) => setCopyFrom(event.target.value as EnterpriseRoleKey)} style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }}>
                {state.roles.filter((role) => role.status === 'active').map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
              </select></label>
              <Button
                variant="primary"
                disabled={busyRoleId === 'new-role' || !canCreateUsers || !roleName.trim() || !roleDescription.trim()}
                title={!canCreateUsers ? 'Requires Users.create permission.' : undefined}
                onClick={() => void runRoleMutation('new-role', async () => {
                   clearRequestedRole();
                  if (!canCreateUsers) throw new Error('Creating roles requires Users.create permission.');
                  if (!roleName.trim()) return;
                  await actions.createRole(roleName.trim(), roleDescription.trim(), copyFrom);
                  setRoleFeedback({ error: false, message: `${roleName.trim()} was created from the selected role pattern.` });
                  setRoleName('');
                  setRoleDescription('');
                }, 'Unable to create the role.')}
              >
                {busyRoleId === 'new-role' ? 'Creating...' : 'Create Role'}
              </Button>
            </fieldset>
          </PageSectionCard>

          <PageSectionCard title="Assign Users to Roles" subtitle="Role assignment is managed here and uses step-up authentication for admin roles.">
            <div style={{ display: 'grid', gap: theme.spacing[3] }}>
              {state.users.map((user) => (
                <Card key={user.id} style={{ padding: theme.spacing[4], minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[3], flexWrap: 'wrap' }}>
                    <div>
                      <div style={{ fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>{user.fullName}</div>
                      <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{user.email}</div>
                      <div style={{ marginTop: theme.spacing[2], display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                        <Badge variant={statusBadgeVariant(user.status)} size="sm">{user.status}</Badge>
                        <Badge variant={roleBadgeVariant(user.assignedRoleId)} size="sm">{user.assignedRoleName}</Badge>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                      <Button variant="outline" onClick={() => setSelectedUser(user)}>View Details</Button>
                      <ActionMenu
                        disabled={!canEditUsers}
                        items={state.roles.filter((role) => role.status === 'active').map((role) => ({
                          label: `Assign ${role.name}`,
                          onClick: () => {
                            void assignRole(user, role.id);
                          },
                        }))}
                      />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </PageSectionCard>
        </div>
      </div>

      <UserAccessModal
        user={selectedUser}
        roles={state.roles}
        conflicts={state.sodConflicts.filter((conflict) => conflict.userId === selectedUser?.id).map((conflict) => conflict.ruleTitle)}
        canEdit={canEditUsers}
        onClose={() => { if (!assignmentBusy) { setSelectedUser(null); setAssignmentError(''); } }}
        onSaveRole={(_userId, roleId) => { if (selectedUser) void assignRole(selectedUser, roleId); }}
        busy={assignmentBusy}
        error={assignmentError}
      />

      <Modal
        accessibleDialog
        isOpen={pendingDisableRole !== null}
        onClose={() => { if (!busyRoleId) setPendingDisableRole(null); }}
        title="Disable custom role"
        footer={<><Button variant="outline" disabled={Boolean(busyRoleId)} onClick={() => setPendingDisableRole(null)}>Cancel</Button><Button variant="danger" disabled={Boolean(busyRoleId) || !canEditUsers} title={!canEditUsers ? 'Requires Users.edit permission.' : undefined} onClick={() => void runRoleMutation(pendingDisableRole?.id || 'disable-role', async () => {
          if (!canEditUsers) throw new Error('Disabling roles requires Users.edit permission.');
          if (!pendingDisableRole) return;
          await actions.disableRole(pendingDisableRole.id);
          setRoleFeedback({ error: false, message: `${pendingDisableRole.name} was disabled. Its history remains available for review.` });
          setPendingDisableRole(null);
        }, 'Unable to disable the role.')}>{busyRoleId ? 'Disabling...' : 'Disable role'}</Button></>}
      >
        <p>Disable <strong>{pendingDisableRole?.name}</strong>? The role will no longer be available for assignments. Role and audit history are preserved for review.</p>
        {roleFeedback?.error ? <div role="alert">{roleFeedback.message}</div> : null}
      </Modal>

      <StepUpVerificationModal
        isOpen={Boolean(pendingAdminAssignment)}
        onClose={() => setPendingAdminAssignment(null)}
        onVerified={async (stepUpToken) => {
          if (pendingAdminAssignment && canEditUsers) {
            await actions.assignUserRole(pendingAdminAssignment.userId, pendingAdminAssignment.roleId, 'Security Office', stepUpToken);
            setPendingAdminAssignment(null);
          } else if (!canEditUsers) {
            setAssignmentError('Role assignment requires Users.edit permission.');
            setPendingAdminAssignment(null);
          }
        }}
        title="Assign Administrative Role"
        description="Assigning a privileged administrative role requires step-up verification."
        purpose="assign_admin_role"
      />
    </div>
  );
}

export function AccessReviewsPage() {
  const { state, actions, constants, loading } = useAccessGovernanceStore();
  const { hasPermission } = useAuth();
  const canCreateUsers = hasPermission('Users', 'create');
  const canApproveUsers = hasPermission('Users', 'approve');
  const canExportUsers = hasPermission('Users', 'export');
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedReviewId = searchParams.get('record') || '';
  const requestedReview = state.accessReviews.find((review) => review.id === requestedReviewId) || null;
  const requestedReviewRef = useRef<HTMLDivElement | null>(null);
  const [reviewName, setReviewName] = useState('');
  const [dueDate, setDueDate] = useState(() => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
  const [selectedRoles, setSelectedRoles] = useState<EnterpriseRoleKey[]>([]);
  const [selectedModules, setSelectedModules] = useState<PermissionModule[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [reviewers, setReviewers] = useState<string[]>([]);
  const [launchError, setLaunchError] = useState('');
  const [launchBusy, setLaunchBusy] = useState(false);
  const launchLock = useRef(false);
  const [pendingExportReviewId, setPendingExportReviewId] = useState<string | null>(null);
  const [pendingDecision, setPendingDecision] = useState<{ reviewId: string; userId: string; userName: string; decision: AccessReviewDecision } | null>(null);
  const [decisionNotes, setDecisionNotes] = useState('');
  const [decisionError, setDecisionError] = useState('');
  const [decisionBusy, setDecisionBusy] = useState(false);
  const decisionLock = useRef(false);
  const [minimumDueDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));

  const clearRequestedReview = () => {
    if (!requestedReviewId) return;
    const next = new URLSearchParams(searchParams);
    next.delete('record');
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    if (!requestedReview) return;
    requestedReviewRef.current?.scrollIntoView({ block: 'center' });
    requestedReviewRef.current?.focus({ preventScroll: true });
  }, [requestedReview]);

  const launchReview = async () => {
    if (launchLock.current) return;
    if (!canCreateUsers) { setLaunchError('Launching access reviews requires Users.create permission.'); return; }

    clearRequestedReview();
    launchLock.current = true;
    setLaunchBusy(true);
    setLaunchError('');
    try {
      await actions.launchAccessReview({
        name: reviewName.trim(),
        selectedRoles,
        selectedModules,
        selectedUserIds,
        reviewers,
        dueDate: `${dueDate}T00:00:00.000Z`,
      });
      setReviewName('');
      setSelectedRoles([]);
      setSelectedModules([]);
      setSelectedUserIds([]);
      setReviewers([]);
    } catch (error) {
      setLaunchError(error instanceof Error ? error.message : 'Unable to launch the access review.');
    } finally {
      launchLock.current = false;
      setLaunchBusy(false);
    }
  };

  const recordDecision = async () => {
    if (!pendingDecision || decisionLock.current) return;
    if (!canApproveUsers) { setDecisionError('Access review decisions require Users.approve permission.'); return; }

    decisionLock.current = true;
    try {
      setDecisionBusy(true);
      setDecisionError('');
      await actions.recordAccessReviewDecision(
        pendingDecision.reviewId,
        pendingDecision.userId,
        pendingDecision.decision,
        decisionNotes.trim(),
      );
      setPendingDecision(null);
    } catch (error) {
      setDecisionError(error instanceof Error ? error.message : 'Unable to record the access review decision.');
    } finally {
      decisionLock.current = false;
      setDecisionBusy(false);
    }
  };

  const metrics = [
    { label: 'Active Reviews', value: state.accessReviews.filter((review) => review.status !== 'completed').length, detail: 'Campaigns currently in progress', tone: 'warning' as const },
    { label: 'Completion', value: `${Math.round(state.accessReviews.reduce((sum, review) => sum + review.completionPercent, 0) / Math.max(state.accessReviews.length, 1))}%`, detail: 'Average completion across campaigns', tone: 'primary' as const },
    { label: 'Flags', value: state.accessReviews.reduce((sum, review) => sum + review.excessivePrivilegeFlags, 0), detail: 'Excessive privilege findings', tone: 'danger' as const },
    { label: 'Exported Packs', value: state.accessReviews.filter((review) => review.evidenceExportedAt).length, detail: 'Audit evidence exports created', tone: 'default' as const },
  ];

  return (
    <div style={pageStyle}>
      <PageHeader title="Access Reviews" description="Launch, review, and evidence enterprise access certifications with reviewer assignments, SoD flags, and export-ready evidence." />

      <SummaryMetricStrip metrics={metrics} />

      {requestedReviewId && !loading && !requestedReview ? (
        <AdminNotice error>The requested access review is unavailable in this workspace or outside your permitted scope. No record from another workspace was opened.</AdminNotice>
      ) : null}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: theme.spacing[4] }}>
        <PageSectionCard title="Launch Access Review" subtitle="Select the roles, modules, and users in scope before sending the campaign to reviewers.">
          <fieldset disabled={launchBusy || !canCreateUsers} aria-busy={launchBusy} style={{ display: 'grid', gap: theme.spacing[3], border: 0, padding: 0, margin: 0 }}>
            <label htmlFor="access-review-name" style={{ display: 'grid', gap: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.main }}>
              <span style={{ fontWeight: theme.typography.weights.medium }}>Campaign name</span>
              <input id="access-review-name" value={reviewName} onChange={(event) => setReviewName(event.target.value)} placeholder="For example, quarterly privileged access review" style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }} />
            </label>
            <label htmlFor="access-review-due-date" style={{ display: 'grid', gap: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.main }}>
              <span style={{ fontWeight: theme.typography.weights.medium }}>Due date</span>
              <input id="access-review-due-date" type="date" min={minimumDueDate} value={dueDate} onChange={(event) => setDueDate(event.target.value)} style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }} />
            </label>
            <div>
              <div style={{ marginBottom: theme.spacing[2], fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.medium, color: theme.colors.text.main }}>Roles in scope</div>
              <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                {state.roles.filter((role) => role.status === 'active').map((role) => (
                  <button
                    key={role.id}
                    type="button"
                    aria-pressed={selectedRoles.includes(role.id)}
                    aria-label={`${selectedRoles.includes(role.id) ? 'Remove' : 'Add'} ${role.name} role`}
                    onClick={() => setSelectedRoles((current) => current.includes(role.id) ? current.filter((item) => item !== role.id) : [...current, role.id])}
                    style={{ border: 'none', background: 'transparent', padding: 0 }}
                  >
                    <Badge variant={selectedRoles.includes(role.id) ? 'primary' : 'default'} size="sm">{role.name}</Badge>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div style={{ marginBottom: theme.spacing[2], fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.medium, color: theme.colors.text.main }}>Modules in scope</div>
              <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                {constants.PERMISSION_MODULES.map((moduleName) => (
                  <button
                    key={moduleName}
                    type="button"
                    aria-pressed={selectedModules.includes(moduleName)}
                    aria-label={`${selectedModules.includes(moduleName) ? 'Remove' : 'Add'} ${moduleName} module`}
                    onClick={() => setSelectedModules((current) => current.includes(moduleName) ? current.filter((item) => item !== moduleName) : [...current, moduleName])}
                    style={{ border: 'none', background: 'transparent', padding: 0 }}
                  >
                    <Badge variant={selectedModules.includes(moduleName) ? 'primary' : 'default'} size="sm">{moduleName}</Badge>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div style={{ marginBottom: theme.spacing[2], fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.medium, color: theme.colors.text.main }}>Users in scope</div>
              <div style={{ display: 'grid', gap: theme.spacing[2], maxHeight: 180, overflowY: 'auto' }}>
                {state.users.map((user) => (
                  <label key={user.id} style={{ display: 'flex', alignItems: 'center', gap: theme.spacing[2], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
                    <input type="checkbox" checked={selectedUserIds.includes(user.id)} onChange={(event) => { setSelectedUserIds((current) => event.target.checked ? [...current, user.id] : current.filter((item) => item !== user.id)); if (event.target.checked) setReviewers((current) => current.filter((item) => item !== user.email)); }} />
                    {user.fullName} · {user.assignedRoleName}
                  </label>
                ))}
                {!state.users.length ? <div role="status" style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>No workspace users are available for review.</div> : null}
              </div>
            </div>
            <fieldset style={{ display: 'grid', gap: theme.spacing[2], border: 0, padding: 0, margin: 0 }}>
              <legend style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.medium, color: theme.colors.text.main }}>Reviewers</legend>
              <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>Select workspace users outside the review scope. Review items are distributed across the selected reviewers.</div>
              {state.users.filter((user) => user.status === 'active' && !selectedUserIds.includes(user.id)).map((user) => (
                <label key={`reviewer-${user.id}`} style={{ display: 'flex', alignItems: 'center', gap: theme.spacing[2], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
                  <input type="checkbox" checked={reviewers.includes(user.email)} onChange={(event) => setReviewers((current) => event.target.checked ? [...current, user.email] : current.filter((item) => item !== user.email))} />
                  {user.fullName} · {user.email}
                </label>
              ))}
              {!state.users.some((user) => user.status === 'active' && !selectedUserIds.includes(user.id)) ? <div role="status" style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.semantic.warning }}>No active independent workspace reviewer is available outside the selected user scope.</div> : null}
            </fieldset>
            <Button
              variant="primary"
              disabled={launchBusy || !canCreateUsers || !reviewName.trim() || !dueDate || !selectedUserIds.length || !reviewers.length || (!selectedRoles.length && !selectedModules.length)}
              title={!canCreateUsers ? 'Requires Users.create permission.' : undefined}
              onClick={() => void launchReview()}
            >
              {launchBusy ? 'Launching...' : 'Launch Access Review'}
            </Button>
            {!canCreateUsers ? <AdminNotice>Launching access reviews requires Users.create permission.</AdminNotice> : null}
            {launchError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{launchError}</div> : null}
          </fieldset>
        </PageSectionCard>

        <PageSectionCard title="Current Review Findings" subtitle="Track flagged privileges and completion status before export.">
          <div style={{ display: 'grid', gap: theme.spacing[3] }}>
            {state.sodConflicts.filter((conflict) => conflict.userId).slice(0, 6).map((conflict) => (
              <Card key={conflict.id} style={{ padding: theme.spacing[4] }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[3], flexWrap: 'wrap' }}>
                  <div>
                    <strong style={{ color: theme.colors.text.main }}>{conflict.userName}</strong>
                    <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{conflict.ruleTitle}</div>
                  </div>
                  <Badge variant={conflict.severity === 'high' ? 'danger' : 'warning'} size="sm">{conflict.severity}</Badge>
                </div>
              </Card>
            ))}
          </div>
        </PageSectionCard>
      </div>

      <PageSectionCard title="Access Review Campaigns" subtitle="Review completion, approve or revoke user access, and export evidence packs for audit." action={<Badge variant="default" size="sm">{state.accessReviews.length} campaigns</Badge>}>
        <div style={{ display: 'grid', gap: theme.spacing[4] }}>
          {state.accessReviews.map((review) => (
            <div key={review.id} ref={review.id === requestedReviewId ? requestedReviewRef : undefined} tabIndex={review.id === requestedReviewId ? -1 : undefined} style={review.id === requestedReviewId ? { outline: `2px solid ${theme.colors.primary}`, outlineOffset: 2, borderRadius: theme.borderRadius.lg } : undefined}>
            <Card style={{ padding: theme.spacing[4], minWidth: 0 }}>
              <div style={{ display: 'grid', gap: theme.spacing[3] }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[3], flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ display: 'flex', gap: theme.spacing[2], alignItems: 'center', flexWrap: 'wrap' }}>
                      <strong style={{ color: theme.colors.text.main }}>{review.name}</strong>
                      <Badge variant={statusBadgeVariant(review.status)} size="sm">{review.status}</Badge>
                      {review.evidenceExportedAt ? <Badge variant="default" size="sm">Evidence exported · decisions locked</Badge> : null}
                    </div>
                    <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{review.scopeSummary}</div>
                    <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>Due {formatDateTime(review.dueDate)}</div>
                  </div>
                  <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                    <Badge variant={review.excessivePrivilegeFlags ? 'danger' : 'success'} size="sm">{review.excessivePrivilegeFlags} flags</Badge>
                    <Button variant="outline" disabled={review.status !== 'completed' || !canExportUsers} title={!canExportUsers ? 'Requires Users.export permission.' : review.status !== 'completed' ? 'Complete every review item before exporting audit evidence.' : undefined} onClick={() => { if (!canExportUsers) return; clearRequestedReview(); setPendingExportReviewId(review.id); }}>Export Evidence</Button>
                  </div>
                </div>
                <div style={{ height: 10, borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.borderLight }}>
                  <div style={{ width: `${Math.max(review.completionPercent, 4)}%`, height: '100%', borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.primary }} />
                </div>
                <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{review.completionPercent}% completed</div>
                <div style={{ display: 'grid', gap: theme.spacing[2] }}>
                  {review.decisions.map((decision) => (
                    <div key={`${review.id}-${decision.userId}`} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: theme.spacing[3], alignItems: 'center', padding: `${theme.spacing[2]} 0`, borderTop: `1px solid ${theme.colors.border}` }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: theme.typography.weights.medium, color: theme.colors.text.main }}>{decision.userName}</div>
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{decision.roleName} · Reviewer: {decision.reviewer}</div>
                        {decision.notes ? <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{decision.notes}</div> : null}
                      </div>
                      <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        <Button variant="outline" disabled={Boolean(review.evidenceExportedAt) || !canApproveUsers} title={!canApproveUsers ? 'Requires Users.approve permission.' : review.evidenceExportedAt ? 'Exported review decisions are locked.' : undefined} onClick={() => { if (!canApproveUsers) return; clearRequestedReview(); setPendingDecision({ reviewId: review.id, userId: decision.userId, userName: decision.userName, decision: 'approved' }); setDecisionNotes(''); setDecisionError(''); }}>Approve</Button>
                        <Button variant="secondary" disabled={Boolean(review.evidenceExportedAt) || !canApproveUsers} title={!canApproveUsers ? 'Requires Users.approve permission.' : review.evidenceExportedAt ? 'Exported review decisions are locked.' : undefined} onClick={() => { if (!canApproveUsers) return; clearRequestedReview(); setPendingDecision({ reviewId: review.id, userId: decision.userId, userName: decision.userName, decision: 'flagged' }); setDecisionNotes(''); setDecisionError(''); }}>Flag</Button>
                        <Button variant="danger" disabled={Boolean(review.evidenceExportedAt) || !canApproveUsers} title={!canApproveUsers ? 'Requires Users.approve permission.' : review.evidenceExportedAt ? 'Exported review decisions are locked.' : undefined} onClick={() => { if (!canApproveUsers) return; clearRequestedReview(); setPendingDecision({ reviewId: review.id, userId: decision.userId, userName: decision.userName, decision: 'revoked' }); setDecisionNotes(''); setDecisionError(''); }}>Revoke</Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
            </div>
          ))}
        </div>
      </PageSectionCard>

      {pendingDecision ? (
        <Modal
          accessibleDialog
          isOpen
          onClose={() => { if (!decisionBusy) setPendingDecision(null); }}
          title={`${pendingDecision.decision === 'approved' ? 'Approve' : pendingDecision.decision === 'flagged' ? 'Flag' : 'Revoke'} access for ${pendingDecision.userName}`}
          width="620px"
          footer={<><Button variant="outline" disabled={decisionBusy} onClick={() => setPendingDecision(null)}>Cancel</Button><Button variant={pendingDecision.decision === 'revoked' ? 'danger' : 'primary'} disabled={decisionBusy || !canApproveUsers || (pendingDecision.decision !== 'approved' && !decisionNotes.trim())} title={!canApproveUsers ? 'Requires Users.approve permission.' : undefined} onClick={recordDecision}>{decisionBusy ? 'Saving...' : 'Record Decision'}</Button></>}
        >
          <div className="adminPage">
            <p className="adminHelp">Review the selected outcome before it is added to the campaign audit history.</p>
            <fieldset disabled={decisionBusy || !canApproveUsers} aria-busy={decisionBusy} style={{ margin: 0, padding: 0, border: 0 }}>
              <label htmlFor="access-review-decision-notes">Decision notes{pendingDecision.decision === 'approved' ? ' (optional)' : ''}<textarea id="access-review-decision-notes" value={decisionNotes} onChange={(event) => setDecisionNotes(event.target.value)} rows={4} placeholder="Record the reviewer rationale and any required follow-up." /></label>
              {decisionError ? <AdminNotice error>{decisionError}</AdminNotice> : null}
              {!canApproveUsers ? <AdminNotice>Access review decisions require Users.approve permission.</AdminNotice> : null}
            </fieldset>
          </div>
        </Modal>
      ) : null}

      <StepUpVerificationModal
        isOpen={Boolean(pendingExportReviewId)}
        onClose={() => setPendingExportReviewId(null)}
        onVerified={async (stepUpToken) => {
          if (!pendingExportReviewId) return;
          if (!canExportUsers) { setPendingExportReviewId(null); return; }
          const content = await actions.exportAccessReviewEvidence(pendingExportReviewId, stepUpToken);
          const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const anchor = document.createElement('a');
          anchor.href = url;
          anchor.download = `${pendingExportReviewId}-evidence.txt`;
          anchor.click();
          URL.revokeObjectURL(url);
          setPendingExportReviewId(null);
        }}
        title="Export Access Review Evidence"
        description="Exporting access review evidence requires step-up verification."
        purpose="export_access_review"
      />
    </div>
  );
}

export function TeamAccessGovernancePage() {
  const { workspaceId } = useWorkspace();
  return <TeamAccessContent key={workspaceId} />;
}
function TeamAccessContent() {
  const { state, actions, loading, error } = useAccessGovernanceStore();
  const { workspaceId } = useWorkspace();
  const { role, hasPermission } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedAccessRequestId = searchParams.get('request') || '';
  const requestedUserId = searchParams.get('user') || '';
  const requestedInvitationId = searchParams.get('invitation') || '';
  const [invitations, setInvitations] = useState<WorkspaceInvitation[]>([]);
  const [invitationLoading, setInvitationLoading] = useState(false);
  const [invitationError, setInvitationError] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<WorkspaceRole>('viewer');
  const [inviteDays, setInviteDays] = useState(7);
  const [createdInviteUrl, setCreatedInviteUrl] = useState('');
  const [copyStatus, setCopyStatus] = useState('');
  const [requestFilter, setRequestFilter] = useState('');
  const [requestedRoleId, setRequestedRoleId] = useState<EnterpriseRoleKey | ''>('');
  const [accessReason, setAccessReason] = useState('');
  const [requestStatus, setRequestStatus] = useState('');
  const [requestRole, setRequestRole] = useState('');
  const [requestWorkspace, setRequestWorkspace] = useState('');
  const [requestFrom, setRequestFrom] = useState('');
  const [requestTo, setRequestTo] = useState('');
  const [userScope, setUserScope] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [userStatus, setUserStatus] = useState('');
  const [userRole, setUserRole] = useState('');
  const [selectedRequest, setSelectedRequest] = useState<AccessRequest | null>(null);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [editingUser, setEditingUser] = useState<RbacUser | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const actionLock = useRef(false);
  const canEditUsers = hasPermission('Users', 'edit');
  const canApproveUsers = hasPermission('Users', 'approve');
  const canViewInvitations = (role === 'owner' || role === 'admin') && hasPermission('Users', 'view');
  const canCreateInvitations = canViewInvitations && hasPermission('Users', 'assign');
  const canRevokeInvitations = canViewInvitations && hasPermission('Users', 'delete');
  const loadInvitations = useCallback(async () => {
    if (!workspaceId || !canViewInvitations) { setInvitations([]); return; }
    setInvitationLoading(true); setInvitationError('');
    try { setInvitations(await fetchWorkspaceInvitations(workspaceId)); }
    catch (caught) { setInvitationError(caught instanceof Error ? caught.message : 'Invitations are unavailable.'); }
    finally { setInvitationLoading(false); }
  }, [workspaceId, canViewInvitations]);
  useEffect(() => { void loadInvitations(); }, [loadInvitations]);
  useEffect(() => {
    if (!requestedInvitationId || invitationLoading) return;
    const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-admin-invitation="${requestedInvitationId}"]`)?.focus({ preventScroll: false }));
    return () => cancelAnimationFrame(frame);
  }, [invitationLoading, requestedInvitationId, invitations]);
  const clearRequestedInvitation = () => {
    if (!requestedInvitationId) return;
    const next = new URLSearchParams(searchParams); next.delete('invitation'); setSearchParams(next, { replace: true });
  };
  const submitInvitation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canCreateInvitations) { setActionError('Creating invitations requires Users.assign permission.'); return; }
    await runAction(async () => {
      if (!workspaceId) throw new Error('Select a workspace before inviting a user.');
      const invitation = await createWorkspaceInvitation(workspaceId, { email: inviteEmail.trim(), role: inviteRole, expiresInDays: inviteDays });
      setInvitations(current => [invitation, ...current.filter(item => item.id !== invitation.id)]);
      setCreatedInviteUrl(invitation.inviteUrl ? `${window.location.origin}${invitation.inviteUrl}` : '');
      setCopyStatus(''); setInviteEmail(''); clearRequestedInvitation();
    });
  };
  const revokeInvitation = async (invitationId: string) => {
    if (!canRevokeInvitations) { setActionError('Revoking invitations requires Users.delete permission.'); return; }
    await runAction(async () => {
      if (!workspaceId) throw new Error('Select a workspace before revoking an invitation.');
      await deleteWorkspaceInvitation(workspaceId, invitationId);
      setInvitations(current => current.filter(item => item.id !== invitationId));
      if (requestedInvitationId === invitationId) clearRequestedInvitation();
    });
  };
  const [pendingSensitiveAction, setPendingSensitiveAction] = useState<{
    kind: 'request' | 'access_status' | 'revoke' | 'admin_role';
    run: (stepUpToken?: string) => Promise<void> | void;
    title: string; description: string;
  } | null>(null);
  const clearRequestedAccessRequest = () => {
    if (!requestedAccessRequestId) return;
    const next = new URLSearchParams(searchParams);
    next.delete('request');
    setSearchParams(next, { replace: true });
  };
  const clearRequestedUser = () => {
    if (!requestedUserId) return;
    const next = new URLSearchParams(searchParams);
    next.delete('user');
    setSearchParams(next, { replace: true });
  };
  useEffect(() => {
    if (!requestedAccessRequestId || loading) return;
    const requested = state.accessRequests.find((request) => request.id === requestedAccessRequestId);
    if (!requested) return;
    setRequestFilter(''); setRequestStatus(''); setRequestRole(''); setRequestWorkspace(''); setRequestFrom(''); setRequestTo('');
    setSelectedRequest(requested);
  }, [loading, requestedAccessRequestId, state.accessRequests]);
  useEffect(() => {
    if (!requestedUserId || loading) return;
    const requested = state.users.find((user) => user.id === requestedUserId);
    if (!requested) return;
    setUserFilter(''); setUserStatus(''); setUserRole(''); setUserScope('');
    setSelectedUserId(requested.id);
    const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-admin-user="${requested.id}"]`)?.focus({ preventScroll: false }));
    return () => cancelAnimationFrame(frame);
  }, [loading, requestedUserId, state.users]);
  const selectedUser = state.users.find(user => user.id === (selectedUserId || state.users[0]?.id)) || null;
  const selectedUserConflicts = state.sodConflicts.filter(conflict => conflict.userId === (editingUser?.id || selectedUser?.id)).map(conflict => conflict.ruleTitle);
  const runAction = async (operation: () => Promise<void>) => {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy(true); setActionError(null);
    try { await operation(); } catch (err) { setActionError(err instanceof Error ? err.message : 'The access action failed.'); }
    finally { actionLock.current = false; setBusy(false); }
  };
  const metric = (count: number) => loading ? 'Loading' : error ? 'Unavailable' : count;
  const requestMetrics = [
    { label: 'Pending Requests', value: metric(state.accessRequests.filter(request => ['pending','needs_info'].includes(request.status)).length), detail: 'Awaiting reviewer action', tone: 'warning' },
    { label: 'Privileged Requests', value: metric(state.accessRequests.filter(request => ['pending','needs_info'].includes(request.status) && ['super_admin','tenant_admin'].includes(request.requestedRoleId)).length), detail: 'Administrative access in queue', tone: 'danger' },
    { label: 'MFA Required Users', value: metric(state.users.filter(user => user.mfaStatus === 'required').length), detail: 'Pending MFA enrollment', tone: 'warning' },
    { label: 'Suspended / Revoked', value: metric(state.users.filter(user => ['suspended','revoked'].includes(user.status)).length), detail: 'Removed from active access', tone: 'danger' },
  ];
  const filteredRequests = filterAdminRequests(state.accessRequests, { search: requestFilter, status: requestStatus, role: requestRole, workspace: requestWorkspace, from: requestFrom, to: requestTo });
  const filteredUsers = filterAdminUsers(state.users, { search: userFilter, status: userStatus, role: userRole, scope: userScope });
  const userEvents = state.auditTrail.filter(entry => entry.targetUser === selectedUser?.fullName).slice(0,4);
  return <div className="adminPage">
    <AdminHero title="Team Access" description="Manage user access, review requests, enforce MFA, and maintain an audit-ready governance trail." chips={['User Management','Access Requests','MFA Enforcement','Audit Ready']} action={<Button variant="outline" disabled={loading} onClick={() => void actions.resetAll()}>Refresh</Button>} />
    <AdminMetrics metrics={requestMetrics} />
    {(error || actionError || invitationError) && <AdminNotice error>{error || actionError || invitationError}</AdminNotice>}
    {requestedAccessRequestId && !loading && !state.accessRequests.some((request) => request.id === requestedAccessRequestId) ? <AdminNotice error>The requested access request is unavailable in this workspace or outside your permitted scope. No record from another workspace was opened.</AdminNotice> : null}
    {requestedUserId && !loading && !state.users.some((user) => user.id === requestedUserId) ? <AdminNotice error>The requested user is unavailable in this workspace or outside your permitted scope. No record from another workspace was opened.</AdminNotice> : null}
    {requestedInvitationId && !invitationLoading && !invitations.some((invitation) => invitation.id === requestedInvitationId) ? <AdminNotice error>The requested invitation is unavailable in this workspace, already revoked, or outside your permitted scope. No record from another workspace was opened.</AdminNotice> : null}
    <AdminCard title="Workspace Invitations" description="Invite new or existing identities into this workspace using a time-limited, governed acceptance link." action={<Badge size="sm" variant="warning">{invitationLoading ? 'Loading' : `${invitations.filter(item => !item.acceptedAt && new Date(item.expiresAt).getTime() > Date.now()).length} pending`}</Badge>}>
      {!canViewInvitations ? <p className="adminEmpty">Invitation management requires workspace administration and Users.view permission.</p> : <div className="adminStack">
        {!canCreateInvitations && <AdminNotice>Creating invitations requires Users.assign permission.</AdminNotice>}
        <form className="adminToolbar" onSubmit={submitInvitation}><fieldset disabled={!canCreateInvitations || busy || invitationLoading} style={{ display: 'contents' }}><label>Email address<input type="email" required value={inviteEmail} onChange={event => setInviteEmail(event.target.value)} placeholder="colleague@example.com" /></label><label>Workspace role<select value={inviteRole} onChange={event => setInviteRole(event.target.value as WorkspaceRole)}>{(role === 'owner' ? ['owner','admin','grc','auditor','viewer'] : ['admin','grc','auditor','viewer']).map(item => <option key={item} value={item}>{item}</option>)}</select></label><label>Expires in days<input type="number" min={1} max={30} step={1} value={inviteDays} onChange={event => setInviteDays(Number(event.target.value))} /></label><Button type="submit" disabled={!canCreateInvitations || busy || invitationLoading}>Create invitation</Button></fieldset></form>
        {createdInviteUrl ? <AdminNotice><div className="adminStack">Invitation created. Send this link through an approved private channel. It is shown only for this creation response.<label>Acceptance link<input readOnly value={createdInviteUrl} onFocus={event => event.currentTarget.select()} /></label><button type="button" className="adminRowAction" onClick={async () => { try { await navigator.clipboard.writeText(createdInviteUrl); setCopyStatus('Acceptance link copied.'); } catch { setCopyStatus('Copy is unavailable in this browser. Select the link above and copy it manually.'); } }}>Copy acceptance link</button>{copyStatus ? <span role="status">{copyStatus}</span> : null}</div></AdminNotice> : null}
        <div className="adminTableScroll" role="region" aria-label="Workspace invitations" tabIndex={0}><table className="adminTable"><thead><tr>{['Invitee','Role','Status','Expires','Action'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{invitations.map(invitation => { const expired = new Date(invitation.expiresAt).getTime() <= Date.now(); const status = invitation.acceptedAt ? 'accepted' : expired ? 'expired' : 'pending'; return <tr key={invitation.id} data-admin-invitation={invitation.id} tabIndex={requestedInvitationId === invitation.id ? 0 : -1} data-selected={requestedInvitationId === invitation.id}><td><strong>{invitation.email}</strong><div className="adminHelp">Created {formatDateTime(invitation.createdAt)}</div></td><td>{invitation.role}</td><td><Badge size="sm" variant={statusBadgeVariant(status)}>{status}</Badge></td><td>{formatDateTime(invitation.expiresAt)}</td><td><Button size="sm" variant="danger" disabled={!canRevokeInvitations || busy || Boolean(invitation.acceptedAt)} title={canRevokeInvitations ? undefined : 'Requires Users.delete permission'} onClick={() => void revokeInvitation(invitation.id)}>{invitation.acceptedAt ? 'Accepted' : 'Revoke'}</Button></td></tr>; })}{!invitations.length ? <tr><td colSpan={5} className="adminEmpty">{invitationLoading ? 'Loading invitations...' : 'No invitations are recorded for this workspace.'}</td></tr> : null}</tbody></table></div>
      </div>}
    </AdminCard>
    <div className="adminSplit">
      <div className="adminStack">
        <AdminCard title="Access Requests Queue" description="Review the business reason, role and scope before making a decision." action={<Badge size="sm" variant="warning">{filteredRequests.length} requests</Badge>}>
          <form className="adminToolbar" onSubmit={event => { event.preventDefault(); if (!requestedRoleId || accessReason.trim().length < 10) return; void runAction(async () => { await actions.createAccessRequest(requestedRoleId, accessReason); setRequestedRoleId(''); setAccessReason(''); }); }}><label>Request role<select required value={requestedRoleId} onChange={event => setRequestedRoleId(event.target.value as EnterpriseRoleKey | '')}><option value="">Select an active role</option>{state.roles.filter(item => item.status === 'active').map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Business reason<input required minLength={10} maxLength={1000} value={accessReason} onChange={event => setAccessReason(event.target.value)} placeholder="Explain why this access is required" /></label><Button type="submit" disabled={busy || !requestedRoleId || accessReason.trim().length < 10}>Submit request</Button></form>
          <div className="adminToolbar"><label>Search requests<input type="search" placeholder="Requester or workspace" value={requestFilter} onChange={event => setRequestFilter(event.target.value)} /></label>
            <label>Request status<select value={requestStatus} onChange={event => setRequestStatus(event.target.value)}><option value="">All statuses</option>{['pending','needs_info','approved','rejected'].map(status => <option key={status} value={status}>{status.replaceAll('_',' ')}</option>)}</select></label>
            <label>Requested role<select value={requestRole} onChange={event => setRequestRole(event.target.value)}><option value="">All roles</option>{state.roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label>
          </div>
          <details className="adminExtraFilters"><summary>Workspace and date filters</summary><div className="adminToolbar"><label>Requested workspace<select value={requestWorkspace} onChange={event => setRequestWorkspace(event.target.value)}><option value="">All available workspaces</option>{[...new Set(state.accessRequests.map(request => request.requestedWorkspace))].map(workspace => <option key={workspace}>{workspace}</option>)}</select></label><label>Requested from (UTC)<input type="date" value={requestFrom} onChange={event => setRequestFrom(event.target.value)} /></label><label>Requested to (UTC)<input type="date" min={requestFrom} value={requestTo} onChange={event => setRequestTo(event.target.value)} /></label></div></details>
          <div className="adminTableScroll" role="region" aria-label="Access requests" tabIndex={0}><table className="adminTable"><thead><tr>{['Requester / Workspace','Role / Reason','Status / Reviewer','Date','Action'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{filteredRequests.map(request => <tr key={request.id}>
            <td><strong>{request.requesterName}</strong><div className="adminHelp">{request.requesterEmail}</div><div className="adminHelp">{request.requestedWorkspace}</div></td>
            <td><Badge size="sm" variant={roleBadgeVariant(request.requestedRoleId)}>{request.requestedRoleName}</Badge><p className="adminHelp">{request.businessReason}</p></td>
             <td><Badge size="sm" variant={statusBadgeVariant(request.status)}>{request.status.replaceAll('_',' ')}</Badge><div className="adminHelp">{request.reviewer || 'Unassigned'}</div></td><td>{formatDateTime(request.requestDate)}</td><td><Button size="sm" variant="outline" onClick={() => { clearRequestedAccessRequest(); setSelectedRequest(request); }}>Review</Button></td>
          </tr>)}{!filteredRequests.length && <tr><td colSpan={5} className="adminEmpty">{loading ? 'Loading requests...' : error ? 'Requests are unavailable.' : 'No access requests match these filters.'}</td></tr>}</tbody></table></div>
        </AdminCard>
        <AdminCard title="User Access Management" description="Select a user to inspect access, review findings and perform governed actions." action={<Badge size="sm">{filteredUsers.length} users</Badge>}>
          <div className="adminToolbar"><label>Search users<input type="search" placeholder="Name, email, or access scope" value={userFilter} onChange={event => { clearRequestedUser(); setUserFilter(event.target.value); }} /></label><label>User status<select value={userStatus} onChange={event => { clearRequestedUser(); setUserStatus(event.target.value); }}><option value="">All statuses</option>{['active','pending','suspended','revoked'].map(status => <option key={status}>{status}</option>)}</select></label><label>Assigned role<select value={userRole} onChange={event => { clearRequestedUser(); setUserRole(event.target.value); }}><option value="">All roles</option>{state.roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}</select></label></div>
          <div className="adminToolbar"><label>Access scope<select value={userScope} onChange={event => { clearRequestedUser(); setUserScope(event.target.value); }}><option value="">All available scopes</option>{[...new Set(state.users.map(user => user.accessScope))].map(scope => <option key={scope}>{scope}</option>)}</select></label></div>
          <div className="adminTableScroll" role="region" aria-label="User access" tabIndex={0}><table className="adminTable"><thead><tr>{['User','Role / Status','MFA','Last Login'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{filteredUsers.map(user => <tr key={user.id} data-selected={selectedUser?.id === user.id}>
            <td><button className="adminRowAction" data-admin-user={user.id} onClick={() => { clearRequestedUser(); setSelectedUserId(user.id); }} aria-label={`View access for ${user.fullName}`}>{user.fullName}</button><div className="adminHelp">{user.email}</div></td><td><Badge size="sm" variant={roleBadgeVariant(user.assignedRoleId)}>{user.assignedRoleName}</Badge><div><Badge size="sm" variant={statusBadgeVariant(user.status)}>{user.status}</Badge></div></td><td><Badge size="sm" variant={mfaBadgeVariant(user.mfaStatus)}>{user.mfaStatus.replaceAll('_',' ')}</Badge></td><td>{formatDateTime(user.lastLogin)}</td>
          </tr>)}{!filteredUsers.length && <tr><td colSpan={4} className="adminEmpty">{loading ? 'Loading users...' : error ? 'Users are unavailable.' : 'No users match these filters.'}</td></tr>}</tbody></table></div>
        </AdminCard>
      </div>
      <AdminCard title="User Detail" description="Selected user access context.">
        {!selectedUser ? <p className="adminEmpty">Select a user name to view their role, access scope, MFA status, and recent activity.</p> : <div className="adminStack">
          <div><strong>{selectedUser.fullName}</strong><p className="adminHelp">{selectedUser.email}</p><Badge size="sm" variant={statusBadgeVariant(selectedUser.status)}>{selectedUser.status}</Badge></div>
          <dl className="adminDetailGrid"><div><dt>Assigned role</dt><dd>{selectedUser.assignedRoleName}</dd></div><div><dt>MFA status</dt><dd>{selectedUser.mfaStatus.replaceAll('_',' ')}</dd></div><div><dt>Workspace</dt><dd>{selectedUser.workspaceName}</dd></div><div><dt>Access scope</dt><dd>{selectedUser.accessScope}</dd></div><div><dt>Last login</dt><dd>{formatDateTime(selectedUser.lastLogin)}</dd></div><div><dt>Reviewer</dt><dd>{selectedUser.reviewer || 'Not assigned'}</dd></div><div><dt>Assigned roles</dt><dd>{selectedUser.assignedRoleId ? 1 : 'Not recorded'}</dd></div><div><dt>Access reviews</dt><dd>{state.accessReviews.filter(review => review.selectedUserIds.includes(selectedUser.id) || review.decisions.some(decision => decision.userId === selectedUser.id)).length}</dd></div><div><dt>Days active</dt><dd>Not available</dd></div></dl>
          <div><strong>Segregation of Duties</strong>{selectedUserConflicts.length ? selectedUserConflicts.map(conflict => <p key={conflict}><Badge size="sm" variant="danger">{conflict}</Badge></p>) : <p className="adminHelp">No recorded SoD conflicts for this user.</p>}</div>
          <div><strong>Recent activity</strong><ul className="adminEventList">{userEvents.map(entry => <li key={entry.id}>{entry.action.replaceAll('_',' ')}<small>{formatDateTime(entry.timestamp)} / {entry.outcome}</small></li>)}</ul>{!userEvents.length && <p className="adminHelp">No matching user activity in the loaded audit trail.</p>}</div>
          <p className="adminHelp">Account creation dates and MFA reset are not provided by this workflow. Require MFA enforces enrollment; it does not reset credentials.</p>
          <div className="adminRowButtons"><Button size="sm" disabled={busy || !canEditUsers} title={!canEditUsers ? 'Requires Users.edit permission.' : undefined} onClick={() => { if (!canEditUsers) return; clearRequestedUser(); setEditingUser(selectedUser); }}>Edit Role</Button><Button size="sm" variant="outline" disabled={busy || !canEditUsers || selectedUser.mfaStatus === 'required'} title={!canEditUsers ? 'Requires Users.edit permission.' : undefined} onClick={() => { if (!canEditUsers) return; clearRequestedUser(); void runAction(() => actions.requireMfa(selectedUser.id)); }}>Require MFA</Button></div>
          <div className="adminRowButtons">{selectedUser.status === 'suspended' ? <Button size="sm" variant="outline" disabled={busy || !canEditUsers} title={!canEditUsers ? 'Requires Users.edit permission.' : undefined} onClick={() => { if (!canEditUsers) return; setPendingSensitiveAction({ kind: 'access_status', run: token => actions.setUserStatus(selectedUser.id, 'active', 'Security Office', 'Workspace access reactivated after review.', token), title: 'Reactivate Workspace Access', description: 'Reactivating workspace access requires step-up verification.' }); }}>Reactivate Access</Button> : <Button size="sm" variant="outline" disabled={busy || !canEditUsers || selectedUser.status !== 'active'} title={!canEditUsers ? 'Requires Users.edit permission.' : undefined} onClick={() => { if (!canEditUsers) return; setPendingSensitiveAction({ kind: 'access_status', run: token => actions.setUserStatus(selectedUser.id, 'suspended', 'Security Office', 'Suspended during access review.', token), title: 'Suspend Workspace Access', description: 'Suspending workspace access requires step-up verification.' }); }}>Suspend User</Button>}<Button size="sm" variant="danger" disabled={busy || !canEditUsers || selectedUser.status === 'revoked'} title={!canEditUsers ? 'Requires Users.edit permission.' : undefined} onClick={() => { if (!canEditUsers) return; setPendingSensitiveAction({ kind: 'revoke', run: token => actions.setUserStatus(selectedUser.id, 'revoked', 'Security Office', 'Access revoked from Team Access page.', token), title: 'Revoke User Access', description: 'Revoking user access requires step-up verification.' }); }}>Revoke Access</Button></div>
        </div>}
      </AdminCard>
    </div>
    <div className="adminGridTwo"><AdminCard title="Access Governance Audit Trail" description="Recorded access decisions, role changes, and security events."><ul className="adminEventList">{state.auditTrail.slice(0,5).map(entry => <li key={entry.id}><strong>{entry.action.replaceAll('_',' ')}</strong><small>{entry.actor} / {formatDateTime(entry.timestamp)} / {entry.outcome}</small>{entry.notes && <p className="adminHelp">{entry.notes}</p>}</li>)}</ul>{!state.auditTrail.length && <p className="adminEmpty">{loading ? 'Loading audit trail...' : 'No audit events available in this scope.'}</p>}</AdminCard>
      <AdminCard title="Access Insights" description="Derived from the currently loaded governance records."><dl className="adminDetailGrid"><div><dt>Users with MFA enabled</dt><dd>{metric(state.users.filter(user => user.mfaStatus === 'enabled').length)}</dd></div><div><dt>SoD findings</dt><dd>{metric(state.sodConflicts.length)}</dd></div><div><dt>Access reviews in progress</dt><dd>{metric(state.accessReviews.filter(review => review.status === 'in_progress').length)}</dd></div><div><dt>Active roles</dt><dd>{metric(state.roles.filter(role => role.status === 'active').length)}</dd></div></dl><p className="adminHelp">New workspace access is created through governed invitations. Role-change requests enter the independent review queue above; approval remains separate from request submission.</p></AdminCard></div>

      <AdminOverlay>
      <AccessRequestReviewModal
        key={selectedRequest?.id || "no-request"}
        request={selectedRequest}
        busy={busy}
        error={actionError}
        roles={state.roles}
        canApprove={canApproveUsers}
        onClose={() => { if (!busy && !actionLock.current) { clearRequestedAccessRequest(); setSelectedRequest(null); } }}
        onSubmit={({ requestId, nextStatus, notes, assignedRoleId }) => {
          if (!canApproveUsers) { setActionError('Access request decisions require Users.approve permission.'); return; }
          const run = async (stepUpToken?: string) => {
            await actions.updateAccessRequest(requestId, nextStatus, 'Security Office', notes, assignedRoleId, stepUpToken);
            setSelectedRequest(null);
          };

          if (nextStatus === 'approved') {
            setPendingSensitiveAction({
              kind: 'request',
              run,
              title: 'Approve Access Request',
              description: 'Approving access requests requires step-up verification.',
            });
            return;
          }

          void runAction(() => run());
        }}
      />

      <UserAccessModal
        key={editingUser?.id || "no-user"}
        user={editingUser}
        busy={busy}
        error={actionError}
        roles={state.roles}
        canEdit={canEditUsers}
        conflicts={selectedUserConflicts}
        onClose={() => { if (!busy && !actionLock.current) setEditingUser(null); }}
        onSaveRole={(userId, roleId) => {
          if (!canEditUsers) { setActionError('Role assignment requires Users.edit permission.'); return; }
          const run = async (stepUpToken?: string) => {
            await actions.assignUserRole(userId, roleId, 'Security Office', stepUpToken);
            setEditingUser(null);
          };

          if (roleId === 'super_admin' || roleId === 'tenant_admin') {
            setPendingSensitiveAction({
              kind: 'admin_role',
              run,
              title: 'Assign Administrative Role',
              description: 'Assigning an administrative role requires step-up verification.',
            });
            return;
          }

          void runAction(() => run());
        }}
      />

      <StepUpVerificationModal
        isOpen={Boolean(pendingSensitiveAction)}
        onClose={() => setPendingSensitiveAction(null)}
        onVerified={async (stepUpToken) => {
          if (pendingSensitiveAction?.kind === 'request' && !canApproveUsers) { setActionError('Access request decisions require Users.approve permission.'); setPendingSensitiveAction(null); return; }
          if (pendingSensitiveAction && pendingSensitiveAction.kind !== 'request' && !canEditUsers) { setActionError('User access changes require Users.edit permission.'); setPendingSensitiveAction(null); return; }
          await pendingSensitiveAction?.run(stepUpToken);
          setPendingSensitiveAction(null);
        }}
        title={pendingSensitiveAction?.title || 'Verify Sensitive Action'}
        description={pendingSensitiveAction?.description || 'Step-up verification is required for this action.'}
        purpose={
          pendingSensitiveAction?.kind === 'request'
            ? 'approve_access_request'
            : pendingSensitiveAction?.kind === 'admin_role'
              ? 'assign_admin_role'
              : 'revoke_access'
        }
      />
      </AdminOverlay>
    </div>;
}
