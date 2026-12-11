import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, Button, Modal } from '../components';
import { useWorkspace } from '../context/WorkspaceContext';
import { useAuth } from '../context/AuthContext';
import { archiveWorkspace, createWorkspace, updateWorkspaceSettings } from '../lib/api';
import { getWorkspaceDisplayName, getWorkspaceOrganizationName } from '../lib/workspaceDisplay';
import { INDUSTRY_OPTIONS, REGION_OPTIONS, type Workspace } from '../types/workspace';
import { AdminCard, AdminHero, AdminMetrics, AdminNotice, AdminOverlay } from './admin/AdminPrimitives';

type WorkspaceForm = { displayName: string; industry: string; region: string; status: string };
function WorkspaceFields({ value, onChange, settings = false }: { value: WorkspaceForm; onChange: (value: WorkspaceForm) => void; settings?: boolean }) {
  return <div className="adminStack">
    <label>{settings ? 'Workspace Name' : 'Organization Name'}<input required maxLength={200} value={value.displayName} onChange={event => onChange({ ...value, displayName: event.target.value })} placeholder="Enter name" /></label>
    <div className="adminFormGrid"><label>Industry<select value={value.industry} onChange={event => onChange({ ...value, industry: event.target.value })}>{INDUSTRY_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      <label>Region<select value={value.region} onChange={event => onChange({ ...value, region: event.target.value })}>{REGION_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label></div>
    {settings && <label>Workspace Status<select value={value.status} onChange={event => onChange({ ...value, status: event.target.value })}><option value="active">Active</option><option value="draft">Draft</option><option value="paused">Paused</option>{value.status === 'archived' && <option value="archived">Archived</option>}</select></label>}
  </div>;
}
function WorkspaceSettings({ workspace, canEdit, onSaved }: { workspace: Workspace; canEdit: boolean; onSaved: () => Promise<void> }) {
  const initial = { displayName: workspace.displayName || workspace.name, industry: workspace.industry || 'general', region: workspace.region || 'global', status: workspace.status };
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saveLock.current) return;
    if (!canEdit) { setError('Updating workspace settings requires Users.edit permission.'); return; }
    if (!form.displayName.trim()) { setError('Workspace name is required.'); return; }
    saveLock.current = true;
    setSaving(true); setError(null); setMessage('');
    try { await updateWorkspaceSettings(workspace.id, { ...form, displayName: form.displayName.trim() }); await onSaved(); setMessage('Workspace settings saved.'); }
    catch (err) { setError(err instanceof Error ? err.message : 'Unable to save settings.'); }
    finally { saveLock.current = false; setSaving(false); }
  };
  return <form onSubmit={save} aria-busy={saving}>
    <p className="adminHelp">Editing {getWorkspaceDisplayName(workspace)}. Changes apply only to this workspace.</p>
    <fieldset disabled={saving || !canEdit} style={{ border: 0, margin: 0, padding: 0 }}><WorkspaceFields value={form} onChange={setForm} settings /></fieldset>
    {error && <AdminNotice error>{error}</AdminNotice>}{message && <AdminNotice>{message}</AdminNotice>}
    {!canEdit ? <AdminNotice>Updating workspace settings requires Users.edit permission.</AdminNotice> : null}
    <div className="adminFooterActions"><Button type="button" variant="outline" disabled={saving} onClick={() => { setForm(initial); setError(null); setMessage('Changes discarded.'); }}>Cancel changes</Button><Button type="submit" disabled={saving || !canEdit} title={!canEdit ? 'Requires Users.edit permission.' : undefined}>{saving ? 'Saving...' : 'Save Settings'}</Button></div>
  </form>;
}
export function WorkspaceManagement() {
  const { activeWorkspace, workspaces, refreshWorkspaces, switchWorkspace, loading } = useWorkspace();
  const auth = useAuth();
  const canCreateWorkspace = auth.hasPermission('Users', 'create');
  const canEditWorkspace = auth.hasPermission('Users', 'edit');
  const canArchiveWorkspace = auth.hasPermission('Users', 'delete');
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedWorkspaceId = searchParams.get('record') || '';
  const [creating, setCreating] = useState(false);
  const createLock = useRef(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const actionLock = useRef(false);
  const [archiveTarget, setArchiveTarget] = useState<Workspace | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [createForm, setCreateForm] = useState<WorkspaceForm>({ displayName: '', industry: 'general', region: 'global', status: 'active' });
  const requestedWorkspace = requestedWorkspaceId ? workspaces.find(workspace => workspace.id === requestedWorkspaceId) || null : null;
  const clearRequestedWorkspace = () => {
    if (!requestedWorkspaceId) return;
    const next = new URLSearchParams(searchParams);
    next.delete('record');
    setSearchParams(next, { replace: true });
  };
  useEffect(() => {
    if (!requestedWorkspace || loading) return;
    setSearch('');
    setStatus('');
    if (requestedWorkspace.accessType !== 'delegated') setEditingId(requestedWorkspace.id);
    const frame = requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-workspace-record="${requestedWorkspace.id}"]`)?.focus({ preventScroll: false }));
    return () => cancelAnimationFrame(frame);
  }, [loading, requestedWorkspace]);
  const editingCandidate = workspaces.find(workspace => workspace.id === editingId) || activeWorkspace;
  const editing = editingCandidate?.accessType === 'delegated' ? null : editingCandidate;
  const visible = workspaces.filter(workspace => (!status || workspace.status === status) && [getWorkspaceDisplayName(workspace), workspace.tenantName, workspace.region, workspace.industry].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const run = async (id: string, operation: () => Promise<void>, success: string) => {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusyId(id); setError(null); setMessage(null);
    try { clearRequestedWorkspace(); await operation(); setMessage(success); }
    catch (err) { setError(err instanceof Error ? err.message : 'Workspace action failed.'); }
    finally { actionLock.current = false; setBusyId(null); }
  };
  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    if (createLock.current) return;
    if (!canCreateWorkspace) { setError('Creating workspaces requires Users.create permission.'); return; }
    clearRequestedWorkspace();
    if (!createForm.displayName.trim()) { setError('Organization name is required.'); return; }
    createLock.current = true;
    setCreating(true); setError(null); setMessage(null);
    try {
      const result = await createWorkspace({ displayName: createForm.displayName.trim(), industry: createForm.industry, region: createForm.region, seedProfile: 'empty' });
      setCreateForm({ displayName: '', industry: 'general', region: 'global', status: 'active' });
      setMessage('Workspace created.');
      // Auth switching does not depend on a stale inventory closure after provisioning.
      await auth.switchWorkspace(result.workspace.id);
      await refreshWorkspaces();
      setMessage('Workspace created and selected.');
    } catch (err) { setError(err instanceof Error ? err.message : 'Workspace creation or selection failed.'); }
    finally { createLock.current = false; setCreating(false); }
  };
  const requestArchiveClose = () => { if (!busyId && !actionLock.current) setArchiveTarget(null); };
  return <div className="adminPage">
    <AdminHero title="Workspace Management" description="Create, switch, archive, and configure tenant-scoped operating workspaces." action={<Button type="submit" form="workspace-create-form" disabled={!canCreateWorkspace || creating} title={canCreateWorkspace ? undefined : 'Requires Users.create permission'}>{creating ? 'Creating...' : 'Create Workspace'}</Button>} />
    <AdminMetrics metrics={[
      { label: 'Active Workspaces', value: loading ? 'Loading' : workspaces.filter(workspace => workspace.status === 'active').length, detail: 'Accessible active workspaces' },
      { label: 'Current Organization', value: activeWorkspace ? getWorkspaceOrganizationName(activeWorkspace) : 'Not selected', detail: 'Organization context', tone: 'success' },
      { label: 'Tenant Scope', value: activeWorkspace?.tenantName || 'Not selected', detail: 'Current tenant binding' },
      { label: 'Workspace Status', value: activeWorkspace?.status || 'Unavailable', detail: 'Current operating state', tone: 'success' },
    ]} />
    {error && <AdminNotice error>{error}</AdminNotice>}{message && <AdminNotice>{message}</AdminNotice>}
    {requestedWorkspaceId && !loading && !requestedWorkspace ? <AdminNotice error>The requested workspace is unavailable or outside your permitted scope. No information from another workspace was opened. <Button size="sm" variant="ghost" onClick={clearRequestedWorkspace}>Return to workspace inventory</Button></AdminNotice> : null}
    <AdminCard title="Workspace Inventory" description="Select an operating context or manage its settings. All actions remain permission checked.">
      <div className="adminToolbar"><label>Search workspaces<input type="search" value={search} onChange={event => { clearRequestedWorkspace(); setSearch(event.target.value); }} placeholder="Name, tenant, region, or industry" /></label><label>Status<select value={status} onChange={event => { clearRequestedWorkspace(); setStatus(event.target.value); }}><option value="">All statuses</option>{['active','draft','paused','archived'].map(value => <option key={value}>{value}</option>)}</select></label></div>
      <div className="adminTableScroll" role="region" aria-label="Workspace inventory" tabIndex={0}><table className="adminTable"><thead><tr>{['Workspace','Tenant','Region / Industry','Status','Created','Actions'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>
        {visible.map(workspace => <tr key={workspace.id} data-workspace-record={workspace.id} tabIndex={requestedWorkspaceId === workspace.id ? -1 : undefined} data-selected={workspace.id === activeWorkspace?.id || requestedWorkspaceId === workspace.id}><td><strong>{getWorkspaceDisplayName(workspace)}</strong>{workspace.id === activeWorkspace?.id && <div><Badge size="sm" variant="primary">Current</Badge></div>}{workspace.accessType === 'delegated' && <div><Badge size="sm" variant="info">Delegated access</Badge></div>}</td><td>{workspace.tenantName || 'Not recorded'}</td><td>{workspace.region || 'Not set'}<div className="adminHelp">{workspace.industry || 'Not set'}</div></td><td><Badge size="sm" variant={workspace.status === 'active' ? 'success' : 'default'}>{workspace.status}</Badge></td><td>{workspace.createdAt ? new Date(workspace.createdAt).toLocaleDateString() : 'Not recorded'}</td><td><div className="adminRowButtons">
          <Button size="sm" variant="outline" disabled={Boolean(busyId) || workspace.id === activeWorkspace?.id || workspace.status === 'archived'} onClick={() => void run(workspace.id, () => switchWorkspace(workspace.id), 'Workspace selected.')}>Switch</Button>
          {workspace.accessType !== 'delegated' && <Button size="sm" variant="ghost" disabled={!canEditWorkspace} title={canEditWorkspace ? undefined : 'Requires Users.edit permission'} onClick={() => { clearRequestedWorkspace(); setEditingId(workspace.id); document.getElementById('workspace-settings')?.scrollIntoView({ block: 'nearest' }); }}>Edit</Button>}
          {workspace.accessType !== 'delegated' && (workspace.status !== 'archived' ? <Button size="sm" variant="ghost" disabled={!canArchiveWorkspace || Boolean(busyId) || workspace.id === activeWorkspace?.id} title={canArchiveWorkspace ? undefined : 'Requires Users.delete permission'} onClick={() => { if (!canArchiveWorkspace) return; clearRequestedWorkspace(); setArchiveTarget(workspace); }}>Archive</Button> : <Button size="sm" variant="outline" disabled={!canEditWorkspace || Boolean(busyId)} title={canEditWorkspace ? undefined : 'Requires Users.edit permission'} onClick={() => { if (!canEditWorkspace) { setError('Restoring workspaces requires Users.edit permission.'); return; } void run(workspace.id, async () => { await updateWorkspaceSettings(workspace.id, { status: 'active' }); await refreshWorkspaces(); }, 'Workspace restored.'); }}>Restore</Button>)}
        </div></td></tr>)}
        {!visible.length && <tr><td colSpan={6} className="adminEmpty">{loading ? 'Loading workspaces...' : 'No accessible workspaces match these filters.'}</td></tr>}
      </tbody></table></div>
      <p className="adminHelp">Showing {visible.length} of {workspaces.length} accessible workspaces. Delegated workspaces can be selected only while their approval remains effective; their settings are not available to the delegated session.</p>
    </AdminCard>
    <div className="adminGridTwo">
      <AdminCard title="Create Workspace" description="Provision an organization and tenant-scoped workspace with the minimal starter baseline.">{!canCreateWorkspace && <AdminNotice>Requires Users.create permission.</AdminNotice>}<form id="workspace-create-form" onSubmit={create} aria-busy={creating}><fieldset disabled={!canCreateWorkspace || creating} style={{ border: 0, margin: 0, padding: 0 }}><WorkspaceFields value={createForm} onChange={setCreateForm} /><div className="adminFooterActions"><Button type="submit" disabled={!canCreateWorkspace || creating}>{creating ? 'Creating...' : 'Create Workspace'}</Button></div></fieldset></form></AdminCard>
      <div id="workspace-settings"><AdminCard title="Workspace Settings" description="Update workspace identity and its operating profile.">{editing ? <WorkspaceSettings key={editing.id} workspace={editing} canEdit={canEditWorkspace} onSaved={refreshWorkspaces} /> : <p className="adminEmpty">Create or select a workspace to manage its settings.</p>}</AdminCard></div>
    </div>
    <AdminOverlay><Modal accessibleDialog isOpen={Boolean(archiveTarget)} onClose={requestArchiveClose} title="Archive workspace" footer={<><Button variant="outline" disabled={Boolean(busyId)} onClick={requestArchiveClose}>Cancel</Button><Button variant="danger" disabled={Boolean(busyId) || !canArchiveWorkspace} title={!canArchiveWorkspace ? 'Requires Users.delete permission.' : undefined} onClick={() => { if (!canArchiveWorkspace) { setError('Archiving workspaces requires Users.delete permission.'); return; } if (archiveTarget) void run(archiveTarget.id, async () => { await archiveWorkspace(archiveTarget.id); await refreshWorkspaces(); setArchiveTarget(null); }, 'Workspace archived.'); }}>{busyId ? 'Archiving...' : 'Archive Workspace'}</Button></>}>
      <p>Archive {archiveTarget ? getWorkspaceDisplayName(archiveTarget) : 'this workspace'}? Its records are retained. Only authorized workspace owners can perform this action.</p>
      {error && <p role="alert">{error}</p>}
    </Modal></AdminOverlay>
  </div>;
}
