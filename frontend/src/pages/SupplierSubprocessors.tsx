import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Modal } from '../components/Modal';
import { useWorkspace } from '../context/WorkspaceContext';
import { useAuth } from '../context/AuthContext';
import { apiCall, fetchVendorSubprocessors } from '../lib/api';
import type { VendorSubprocessor } from '../types/tprm';
import type { Vendor } from '../types/vendor';
import type { ActivityLogEntry } from '../types/activity';
import './SupplierContractManagement.css';

type Api<T> = { data: T; error: null | { message: string } | string };
type FormState = Partial<VendorSubprocessor> & { dataTypesText?: string };
type TransitionReview = { record: VendorSubprocessor; next: VendorSubprocessor['status'] };
const clean = (value: string) => value.replace(/_/g, ' ');
const tone = (value: string) => ['active', 'low'].includes(value) ? 'good' : ['high', 'critical', 'inactive'].includes(value) ? 'danger' : 'warn';
const errorMessage = (error: unknown) => error instanceof Error ? error.message : 'The operation could not be completed.';

export function SupplierSubprocessors() {
  const { workspaceId } = useWorkspace();
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('Vendors', 'create'), canEdit = hasPermission('Vendors', 'edit');
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedRecord = searchParams.get('record');
  const [records, setRecords] = useState<VendorSubprocessor[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [selected, setSelected] = useState<VendorSubprocessor | null>(null);
  const [formRecord, setFormRecord] = useState<VendorSubprocessor | null | undefined>();
  const [transitionReview, setTransitionReview] = useState<TransitionReview | null>(null);
  const [history, setHistory] = useState<ActivityLogEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deepLinkError, setDeepLinkError] = useState('');
  const loadSequence = useRef(0);
  const workspaceRef = useRef(workspaceId);
  const selectedTriggerRef = useRef<HTMLElement | null>(null);
  const historySequence = useRef(0);
  workspaceRef.current = workspaceId;

  const load = useCallback(async () => {
    if (!workspaceId) return;
    const request = ++loadSequence.current;
    const requestedWorkspace = workspaceId;
    setLoading(true); setError('');
    try {
      const [subprocessors, vendorResponse] = await Promise.all([
        fetchVendorSubprocessors(),
        apiCall<Api<Vendor[]>>('/api/v1/vendors'),
      ]);
      if (request !== loadSequence.current || requestedWorkspace !== workspaceRef.current) return;
      setRecords(subprocessors); setVendors(vendorResponse.data || []);
    } catch (cause) {
      if (request === loadSequence.current && requestedWorkspace === workspaceRef.current) setError(errorMessage(cause));
    } finally {
      if (request === loadSequence.current && requestedWorkspace === workspaceRef.current) setLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    setRecords([]); setVendors([]); setSelected(null); setFormRecord(undefined); setTransitionReview(null); setDeepLinkError('');
    void load();
    return () => { loadSequence.current += 1; };
  }, [load]);
  useEffect(() => {
    if (!requestedRecord || loading) return;
    const match = records.find(record => record.id === requestedRecord) || null;
    setSelected(match);
    setDeepLinkError(match ? '' : 'The requested subprocessor is not available in this workspace.');
  }, [loading, records, requestedRecord]);
  useEffect(() => {
    const request = ++historySequence.current;
    const requestedWorkspace = workspaceId;
    const requestedId = selected?.id;
    setHistory([]); setHistoryError('');
    if (!requestedWorkspace || !requestedId) { setHistoryLoading(false); return; }
    setHistoryLoading(true);
    void apiCall<Api<ActivityLogEntry[]>>(`/api/v1/tprm/subprocessors/${requestedId}/activity`)
      .then(response => {
        if (request === historySequence.current && requestedWorkspace === workspaceRef.current && requestedId === selected?.id) setHistory(response.data || []);
      })
      .catch(cause => {
        if (request === historySequence.current && requestedWorkspace === workspaceRef.current && requestedId === selected?.id) setHistoryError(errorMessage(cause));
      })
      .finally(() => {
        if (request === historySequence.current && requestedWorkspace === workspaceRef.current && requestedId === selected?.id) setHistoryLoading(false);
      });
    return () => { historySequence.current += 1; };
  }, [selected?.id, workspaceId]);

  const filtered = useMemo(() => records.filter(record => {
    const query = search.trim().toLowerCase();
    const searchable = [record.name, record.vendorName, record.serviceType, record.location, record.dataTypes.join(' ')];
    return (!query || searchable.some(value => value?.toLowerCase().includes(query))) && (!status || record.status === status);
  }), [records, search, status]);
  const metrics = useMemo(() => ({
    total: records.length,
    active: records.filter(record => record.status === 'active').length,
    pending: records.filter(record => record.status === 'pending_review').length,
    highRisk: records.filter(record => ['high', 'critical'].includes(record.riskTier)).length,
  }), [records]);
  const selectRecord = (record: VendorSubprocessor, trigger: HTMLElement) => { selectedTriggerRef.current = trigger; setSelected(record); };
  const closeDetails = () => { setSelected(null); requestAnimationFrame(() => selectedTriggerRef.current?.focus()); };
  const transitionOptions = (record: VendorSubprocessor) => record.status === 'active'
    ? ['pending_review', 'inactive'] as const
    : record.status === 'pending_review'
      ? ['active', 'inactive'] as const
      : ['pending_review'] as const;

  return <div className="supplierOps">
    <header className="supplierHero"><div><p>Supplier Management / Subprocessors</p><h1>Subprocessor Register</h1><p>Review fourth-party services, data access, location, risk and contract-review context recorded for this workspace.</p></div><button type="button" className="supplierButton primary" disabled={!canCreate} title={!canCreate ? 'Requires Vendors.create permission.' : undefined} onClick={() => { if (canCreate) setFormRecord(null); }}>Add subprocessor</button></header>
    {deepLinkError ? <div className="supplierError" role="status">{deepLinkError} <button type="button" className="supplierButton" onClick={() => { const next = new URLSearchParams(searchParams); next.delete('record'); setSearchParams(next); setDeepLinkError(''); }}>Return to subprocessor register</button></div> : null}
    <div className="supplierMetrics" aria-label="Subprocessor summary">
      <button type="button" className="supplierMetric" style={{ textAlign: 'left', color: 'inherit', font: 'inherit', cursor: 'pointer' }} onClick={() => setStatus('')}><span>Total subprocessors</span><strong>{metrics.total}</strong><span>Recorded relationships</span></button>
      <button type="button" className="supplierMetric" style={{ textAlign: 'left', color: 'inherit', font: 'inherit', cursor: 'pointer' }} onClick={() => setStatus('active')}><span>Active</span><strong>{metrics.active}</strong><span>Current services</span></button>
      <button type="button" className="supplierMetric" style={{ textAlign: 'left', color: 'inherit', font: 'inherit', cursor: 'pointer' }} onClick={() => setStatus('pending_review')}><span>Pending review</span><strong>{metrics.pending}</strong><span>Require assessment</span></button>
      <div className="supplierMetric"><span>High or critical risk</span><strong>{metrics.highRisk}</strong><span>Recorded risk tier</span></div>
    </div>
    <div className="supplierToolbar"><input aria-label="Search subprocessors" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search name, supplier, service, location or data type..." /><select aria-label="Filter subprocessors by status" value={status} onChange={event => setStatus(event.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="pending_review">Pending review</option><option value="inactive">Inactive</option></select><button type="button" className="supplierButton" onClick={() => { setSearch(''); setStatus(''); }}>Clear filters</button></div>
    {error ? <div className="supplierError" role="alert">{error}</div> : null}
    <div className="supplierGrid">
      <section className="supplierTableCard" aria-busy={loading}>{loading ? <div className="supplierEmpty" role="status">Loading subprocessors...</div> : filtered.length ? <table><thead><tr><th>Subprocessor</th><th>Supplier</th><th>Service</th><th>Data access</th><th>Risk</th><th>Status</th><th>Contract end</th></tr></thead><tbody>{filtered.map(record => <tr key={record.id} tabIndex={0} className={selected?.id === record.id ? 'selected' : ''} onClick={event => selectRecord(record, event.currentTarget)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectRecord(record, event.currentTarget); } }}><td><strong>{record.name}</strong><br /><small>{record.location || 'Location not recorded'}</small></td><td>{record.vendorName || record.vendorId}</td><td>{record.serviceType || 'Not recorded'}</td><td><span className={`supplierBadge ${tone(record.dataAccess)}`}>{clean(record.dataAccess)}</span></td><td><span className={`supplierBadge ${tone(record.riskTier)}`}>{clean(record.riskTier)}</span></td><td><span className={`supplierBadge ${tone(record.status)}`}>{clean(record.status)}</span></td><td>{record.contractEndDate || 'Not set'}</td></tr>)}</tbody></table> : <div className="supplierEmpty">No persisted subprocessors match the selected filters.</div>}</section>
      {selected ? <aside className="supplierDetail" aria-labelledby="subprocessor-detail-title"><button type="button" className="supplierDetailClose" aria-label="Close subprocessor details" onClick={closeDetails}>×</button><h2 id="subprocessor-detail-title">{selected.name}</h2><p>Recorded fourth-party relationship. No live service telemetry or provider assurance is inferred.</p><div className="supplierDl"><div><span>Supplier</span><strong>{selected.vendorName || selected.vendorId}</strong></div><div><span>Status</span><strong>{clean(selected.status)}</strong></div><div><span>Service type</span><strong>{selected.serviceType || 'Not recorded'}</strong></div><div><span>Data access</span><strong>{clean(selected.dataAccess)}</strong></div><div><span>Data types</span><strong>{selected.dataTypes.join(', ') || 'None recorded'}</strong></div><div><span>Location</span><strong>{selected.location || 'Not recorded'}</strong></div><div><span>Risk tier</span><strong>{clean(selected.riskTier)}</strong></div><div><span>Contract end</span><strong>{selected.contractEndDate || 'Not set'}</strong></div><div><span>Last reviewed</span><strong>{selected.lastReviewed || 'Not reviewed'}</strong></div><div><span>Last updated</span><strong>{new Date(selected.updatedAt).toLocaleString()}</strong></div></div>{selected.description ? <p>{selected.description}</p> : null}{selected.notes ? <div className="supplierNotice">Recorded notes: {selected.notes}</div> : null}<h3>Activity history</h3>{historyLoading ? <p role="status">Loading recorded activity...</p> : historyError ? <div className="supplierError" role="alert">Activity history is unavailable: {historyError}</div> : history.length ? <div className="supplierDl">{history.map(entry => <div key={entry.id}><span>{new Date(entry.createdAt).toLocaleString()}</span><strong>{entry.summary}</strong><small>{entry.userEmail}</small></div>)}</div> : <p>No activity has been recorded for this subprocessor yet.</p>}<div className="supplierActions"><button type="button" className="supplierButton" disabled={!canEdit} title={!canEdit ? 'Requires Vendors.edit permission.' : undefined} onClick={() => { if (canEdit) setFormRecord(selected); }}>Edit record</button>{transitionOptions(selected).map(next => <button key={next} type="button" className={`supplierButton ${next === 'inactive' ? 'danger' : ''}`} disabled={!canEdit} title={!canEdit ? 'Requires Vendors.edit permission.' : undefined} onClick={() => { if (canEdit) setTransitionReview({ record: selected, next }); }}>{next === 'active' ? 'Complete review' : next === 'pending_review' ? 'Request review' : 'Make inactive'}</button>)}</div></aside> : null}
    </div>
    {formRecord !== undefined ? <SubprocessorFormModal vendors={vendors} record={formRecord} onClose={() => setFormRecord(undefined)} onSaved={async () => { setFormRecord(undefined); setSelected(null); await load(); }} /> : null}
    {transitionReview ? <SubprocessorTransitionModal review={transitionReview} onClose={() => setTransitionReview(null)} onSaved={async () => { setTransitionReview(null); setSelected(null); await load(); }} /> : null}
  </div>;
}

function SubprocessorFormModal({ vendors, record, onClose, onSaved }: { vendors: Vendor[]; record: VendorSubprocessor | null; onClose: () => void; onSaved: () => Promise<void> }) {
  const [data, setData] = useState<FormState>({ ...(record || {}), dataAccess: record?.dataAccess || 'none', riskTier: record?.riskTier || 'medium', dataTypesText: record?.dataTypes.join(', ') || '' });
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const submitLock = useRef(false); const submitSequence = useRef(0);
  const requestClose = () => { if (!busy && !submitLock.current) onClose(); };
  useEffect(() => () => { submitSequence.current += 1; submitLock.current = false; }, []);
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); if (submitLock.current) return; const operation = ++submitSequence.current; submitLock.current = true; setBusy(true); setError('');
    try {
      const payload = { ...(record ? {} : { vendorId: data.vendorId }), name: data.name, description: data.description || undefined, serviceType: data.serviceType || undefined, dataAccess: data.dataAccess, dataTypes: (data.dataTypesText || '').split(',').map(value => value.trim()).filter(Boolean), location: data.location || undefined, riskTier: data.riskTier, contractEndDate: data.contractEndDate || undefined, notes: data.notes || undefined };
      await apiCall(record ? `/api/v1/tprm/subprocessors/${record.id}` : '/api/v1/tprm/subprocessors', { method: record ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (operation === submitSequence.current) await onSaved();
    } catch (cause) { if (operation === submitSequence.current) setError(errorMessage(cause)); }
    finally { if (operation === submitSequence.current) { submitLock.current = false; setBusy(false); } }
  };
  const input = (name: keyof FormState, label: string, type = 'text') => <label htmlFor={`subprocessor-${String(name)}`}>{label}<input id={`subprocessor-${String(name)}`} type={type} value={String(data[name] || '')} onChange={event => setData(current => ({ ...current, [name]: event.target.value }))} /></label>;
  return <Modal accessibleDialog isOpen onClose={requestClose} title={`${record ? 'Edit' : 'Add'} subprocessor`} width="760px"><form className="supplierForm" onSubmit={save} aria-busy={busy}><fieldset disabled={busy}>{error ? <div className="supplierError wide" role="alert">{error}</div> : null}<label htmlFor="subprocessor-vendor">Supplier<select id="subprocessor-vendor" required disabled={Boolean(record)} value={data.vendorId || ''} onChange={event => setData(current => ({ ...current, vendorId: event.target.value }))}><option value="">Select supplier</option>{vendors.filter(vendor => !vendor.archivedAt || vendor.id === record?.vendorId).map(vendor => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}</select>{record ? <small>The supplier relationship is immutable after creation.</small> : null}</label>{input('name', 'Subprocessor name')}{input('serviceType', 'Service type')}{input('location', 'Location')}<label htmlFor="subprocessor-access">Data access<select id="subprocessor-access" value={data.dataAccess} onChange={event => setData(current => ({ ...current, dataAccess: event.target.value as VendorSubprocessor['dataAccess'] }))}><option value="none">None</option><option value="limited">Limited</option><option value="full">Full</option></select></label><label htmlFor="subprocessor-risk">Risk tier<select id="subprocessor-risk" value={data.riskTier} onChange={event => setData(current => ({ ...current, riskTier: event.target.value as VendorSubprocessor['riskTier'] }))}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option></select></label>{input('contractEndDate', 'Contract end date', 'date')}{input('dataTypesText', 'Data types (comma separated)')}<label htmlFor="subprocessor-description">Description<textarea id="subprocessor-description" value={data.description || ''} onChange={event => setData(current => ({ ...current, description: event.target.value }))} /></label><label htmlFor="subprocessor-notes">Notes<textarea id="subprocessor-notes" value={data.notes || ''} onChange={event => setData(current => ({ ...current, notes: event.target.value }))} /></label><div className="supplierActions wide"><button type="button" className="supplierButton" onClick={requestClose} disabled={busy}>Cancel</button><button type="submit" className="supplierButton primary" disabled={busy || !data.vendorId || !data.name?.trim()}>{busy ? 'Saving...' : 'Save subprocessor'}</button></div></fieldset></form></Modal>;
}

function SubprocessorTransitionModal({ review, onClose, onSaved }: { review: TransitionReview; onClose: () => void; onSaved: () => Promise<void> }) {
  const [reason, setReason] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitLock = useRef(false);
  const requestClose = () => { if (!busy && !submitLock.current) onClose(); };
  const submit = async () => {
    if (submitLock.current) return;
    submitLock.current = true; setBusy(true); setError('');
    try {
      await apiCall(`/api/v1/tprm/subprocessors/${review.record.id}/transition`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status: review.next, reason: reason.trim() }) });
      await onSaved();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      submitLock.current = false; setBusy(false);
    }
  };
  const invalid = reason.trim().length < 10 || reason.trim().length > 1000 || !acknowledged;
  return <Modal accessibleDialog isOpen onClose={requestClose} title="Review subprocessor lifecycle change" width="560px"><div className="supplierTransitionReview" aria-busy={busy}>{error ? <div className="supplierError" role="alert">{error}</div> : null}<p>Confirm the exact persisted relationship and lifecycle change before submission.</p><dl><dt>Subprocessor</dt><dd>{review.record.name}</dd><dt>Supplier</dt><dd>{review.record.vendorName || review.record.vendorId}</dd><dt>Current status</dt><dd>{clean(review.record.status)}</dd><dt>Proposed status</dt><dd>{clean(review.next)}</dd></dl><label>Decision rationale<textarea value={reason} onChange={event => setReason(event.target.value)} disabled={busy} required minLength={10} maxLength={1000} placeholder="Explain why this lifecycle change is appropriate." /></label><label className="supplierTransitionAcknowledge"><input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} disabled={busy}/>I have reviewed the subprocessor, supplier, current status and proposed lifecycle change.</label><div className="supplierActions"><button type="button" className="supplierButton" disabled={busy} onClick={requestClose}>Cancel</button><button type="button" className={`supplierButton ${review.next === 'inactive' ? 'danger' : 'primary'}`} disabled={busy || invalid} title={invalid ? 'Provide a substantive rationale and acknowledge the reviewed change before confirming.' : undefined} onClick={() => void submit()}>{busy ? 'Saving...' : `Confirm ${clean(review.next)}`}</button></div></div></Modal>;
}
