import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { theme } from '../theme';
import { Badge, Button, Card, ControlGovernanceSummary, PageHeader, EvidenceModal, Modal } from '../components';
import { AppliedQueryFilter } from '../components/AppliedQueryFilter';
import { DataTable } from '../components/DataTable';
import type { EvidenceItem, CreateEvidenceInput, ApiResponse, EvidenceType, EvidenceLifecycleEvent, EvidenceUsageLink } from '../types/evidence';
import { EVIDENCE_TYPE_LABELS, EVIDENCE_TYPE_COLORS } from '../types/evidence';
import { useWorkspace } from '../context/WorkspaceContext';
import { useAuth } from '../context/AuthContext';
import { readAllowedFilter, updateQueryFilters } from '../lib/queryFilters';
import { isEvidenceOutsideReviewTolerance } from '../lib/evidenceReview';
import { safeExternalReference } from '../lib/externalReference';

import { API_BASE, apiCall } from '../lib/api';

function TypeBadge({ type }: { type: EvidenceType }) {
  const color = EVIDENCE_TYPE_COLORS[type];
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: `2px 8px`,
        fontSize: '12px',
        fontWeight: 500,
        backgroundColor: `${color}15`,
        color: color,
        borderRadius: '4px',
        border: `1px solid ${color}30`,
      }}
    >
      {EVIDENCE_TYPE_LABELS[type]}
    </span>
  );
}

export function Evidence() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { workspaceId } = useWorkspace();
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('Evidence', 'create');
  const canEdit = hasPermission('Evidence', 'edit');
  const canApprove = hasPermission('Evidence', 'approve');
  const [evidence, setEvidence] = useState<EvidenceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedEvidence, setSelectedEvidence] = useState<EvidenceItem | null>(null);
  const [transitionBusy, setTransitionBusy] = useState(false);
  const [transitionError, setTransitionError] = useState<string | null>(null);
  const transitionLock = useRef(false);
  const [evidenceHistory,setEvidenceHistory]=useState<EvidenceLifecycleEvent[]>([]);
  const [usageLinks,setUsageLinks]=useState<EvidenceUsageLink[]>([]);
  const requestSequence = useRef(0);
  const detailRequestSequence = useRef(0);
  const workspaceIdRef = useRef(workspaceId);
  workspaceIdRef.current = workspaceId;
  const evidenceTypes: EvidenceType[] = ['policy', 'configuration', 'log', 'screenshot', 'report', 'other'];
  const typeFilter: EvidenceType | '' = readAllowedFilter(searchParams, 'type', evidenceTypes) ?? '';
  const statusFilter = readAllowedFilter(searchParams, 'status', ['expired']);
  const linkedSearch = searchParams.get('search') || '';
  const requestedEvidenceId = searchParams.get('record') || '';
  const setQueryFilter = (key: string, value: string | null) => setSearchParams(updateQueryFilters(searchParams, { [key]: value }));
  const setTypeFilter = (value: EvidenceType | '') => setQueryFilter('type', value || null);

  const fetchEvidence = useCallback(async () => {
    const sequence = ++requestSequence.current;
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (typeFilter) {
        params.append('type', typeFilter);
      }

      const url = `${API_BASE}/evidence${params.toString() ? `?${params.toString()}` : ''}`;
      const result = await apiCall<ApiResponse<EvidenceItem[]>>(url);
      if (sequence !== requestSequence.current) return;

      if (result.error) {
        throw new Error(result.error.message);
      }

      setEvidence(result.data || []);
    } catch (err) {
      if (sequence === requestSequence.current) setError(err instanceof Error ? err.message : 'Failed to fetch evidence');
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [typeFilter]);

  useEffect(() => {
    const sequenceRef = requestSequence;
    setEvidence([]);
    setSelectedEvidence(null);
    setIsModalOpen(false);
    void fetchEvidence();
    return () => { sequenceRef.current++; };
  }, [fetchEvidence, workspaceId]);

  const selectedEvidenceId = selectedEvidence?.id;
  useEffect(()=>{const sequenceRef=detailRequestSequence;const sequence=++sequenceRef.current;const requestedWorkspaceId=workspaceIdRef.current;setTransitionError(null);if(!selectedEvidenceId){setEvidenceHistory([]);setUsageLinks([]);return;}void Promise.all([
    apiCall<ApiResponse<EvidenceLifecycleEvent[]>>(`${API_BASE}/evidence/${selectedEvidenceId}/history`),
    apiCall<ApiResponse<EvidenceUsageLink[]>>(`${API_BASE}/evidence/${selectedEvidenceId}/usage`),
  ]).then(([history,usage])=>{if(sequence===sequenceRef.current&&requestedWorkspaceId===workspaceIdRef.current){setEvidenceHistory(history.data||[]);setUsageLinks(usage.data||[]);}}).catch(()=>{if(sequence===sequenceRef.current&&requestedWorkspaceId===workspaceIdRef.current){setEvidenceHistory([]);setUsageLinks([]);}});return()=>{sequenceRef.current++;};},[selectedEvidenceId]);
  useEffect(() => {
    if (loading || !requestedEvidenceId || selectedEvidence?.id === requestedEvidenceId) return;
    const requested = evidence.find(item => item.id === requestedEvidenceId);
    if (requested) setSelectedEvidence(requested);
  }, [evidence, loading, requestedEvidenceId, selectedEvidence?.id]);
  const handleCreateEvidence = async (input: CreateEvidenceInput) => {
    if (!canCreate) throw new Error('Evidence.create permission is required.');
    const result = await apiCall<ApiResponse<EvidenceItem>>(`${API_BASE}/evidence`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
    });

    if (result.error) {
      throw new Error(result.error.message);
    }

    await fetchEvidence();
  };

  const transitionEvidence = async (path: 'submit' | 'decision', body?: object) => {
    if (!selectedEvidence || transitionLock.current || (path === 'decision' ? !canApprove : !canEdit)) return;
    transitionLock.current = true;
    const evidenceId = selectedEvidence.id;
    const payload = JSON.stringify(body || {});
    try {
      setTransitionBusy(true);
      setTransitionError(null);
      const result = await apiCall<ApiResponse<EvidenceItem>>(`${API_BASE}/evidence/${evidenceId}/${path}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload,
      });
      if (result.error) throw new Error(result.error.message);
      if (result.data) setSelectedEvidence(result.data);
      await fetchEvidence();
    } catch (cause) {
      setTransitionError(cause instanceof Error ? cause.message : 'Unable to update the evidence review status.');
    } finally {
      transitionLock.current = false;
      setTransitionBusy(false);
    }
  };

  const selectEvidence = (item: EvidenceItem) => {
    if (!transitionLock.current) {
      if (requestedEvidenceId) setSearchParams(current => { const params = new URLSearchParams(current); params.delete('record'); return params; }, { replace: true });
      setSelectedEvidence(item);
    }
  };

  const closeSelectedEvidence = () => {
    if (!transitionBusy && !transitionLock.current) {
      if (requestedEvidenceId) setSearchParams(current => { const params = new URLSearchParams(current); params.delete('record'); return params; }, { replace: true });
      setSelectedEvidence(null);
    }
  };

  const columns = [
    {
      key: 'id',
      header: 'ID',
      width: '100px',
      render: (item: EvidenceItem) => (
        <span style={{ fontWeight: theme.typography.weights.semibold, color: theme.colors.primary }}>
          {item.id}
        </span>
      ),
    },
    {
      key: 'name',
      header: 'Name',
      render: (item: EvidenceItem) => (
        <button
          type="button"
          disabled={transitionBusy}
          onClick={() => selectEvidence(item)}
          style={{ background: 'transparent', border: 'none', padding: 0, textAlign: 'left', cursor: 'pointer' }}
        >
          <span style={{ fontWeight: theme.typography.weights.medium }}>
            {item.name}
          </span>
          {item.description && (
            <div
              style={{
                fontSize: theme.typography.sizes.xs,
                color: theme.colors.text.secondary,
                marginTop: '2px',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                maxWidth: '300px',
              }}
            >
              {item.description}
            </div>
          )}
        </button>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: (item: EvidenceItem) => <TypeBadge type={item.type} />,
    },
    {
      key: 'controlId',
      header: 'Control',
      render: (item: EvidenceItem) => (
        <span style={{ color: item.controlId ? theme.colors.primary : theme.colors.text.muted }}>
          {item.controlId || '—'}
        </span>
      ),
    },
    {
      key: 'riskId',
      header: 'Risk',
      render: (item: EvidenceItem) => (
        <span style={{ color: item.riskId ? theme.colors.semantic.warning : theme.colors.text.muted }}>
          {item.riskId || '—'}
        </span>
      ),
    },
    {
      key: 'source',
      header: 'Source',
      render: (item: EvidenceItem) => (
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.main }}>
              {(item.sourceType || 'manual_reference').replace(/_/g, ' ')}
            </div>
            <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '220px' }}>
              {item.sourceSystem || (item.locationUrl ? 'External reference' : 'No source system recorded')}
            </div>
          </div>
        ),
    },
    {
      key: 'collectedBy',
      header: 'Collected By',
    },
    {
      key: 'collectedAt',
      header: 'Collected',
      render: (item: EvidenceItem) => (
        <span style={{ fontSize: theme.typography.sizes.sm }}>
          {new Date(item.collectedAt).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
          })}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (item: EvidenceItem) => (
        <Button variant="secondary" disabled={transitionBusy} onClick={() => selectEvidence(item)}>
          View
        </Button>
      ),
    },
  ];

  if (loading && evidence.length === 0) {
    return (
      <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
        <PageHeader
          title="Evidence"
          description="Manage compliance evidence and artifacts. Link evidence to controls and risks for comprehensive audit trails."
        />
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: theme.spacing[12],
            color: theme.colors.text.secondary,
          }}
        >
          Loading evidence...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
        <PageHeader
          title="Evidence"
          description="Manage compliance evidence and artifacts. Link evidence to controls and risks for comprehensive audit trails."
        />
        <div
          style={{
            padding: theme.spacing[6],
            backgroundColor: theme.colors.surface,
            border: `1px solid ${theme.colors.semantic.danger}`,
            borderRadius: theme.borderRadius.lg,
            color: theme.colors.semantic.danger,
            textAlign: 'center',
          }}
        >
          <p style={{ margin: 0, fontWeight: theme.typography.weights.medium }}>
            Error loading evidence
          </p>
          <p style={{ margin: `${theme.spacing[2]} 0 0`, fontSize: theme.typography.sizes.sm }}>
            {error}
          </p>
          <button
            onClick={fetchEvidence}
            style={{
              marginTop: theme.spacing[4],
              padding: `${theme.spacing[2]} ${theme.spacing[4]}`,
              backgroundColor: theme.colors.semantic.danger,
              color: theme.colors.surface,
              border: 'none',
              borderRadius: theme.borderRadius.md,
              cursor: 'pointer',
              fontSize: theme.typography.sizes.sm,
              fontWeight: theme.typography.weights.medium,
            }}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  // Calculate summary stats
  const totalEvidence = evidence.length;
  const policiesCount = evidence.filter(e => e.type === 'policy').length;
  const linkedToControls = evidence.filter(e => e.controlId).length;
  const linkedToRisks = evidence.filter(e => e.riskId).length;
  const automatedEvidence = evidence.filter((item) => item.sourceType === 'automated_collection').length;
  const freshnessGaps = evidence.filter((item) => isEvidenceOutsideReviewTolerance(item) || (item.expiresAt ? new Date(item.expiresAt).getTime() < Date.now() : false)).length;
  const displayedEvidence = statusFilter === 'expired' && workspaceId
    ? evidence.filter((item) => isEvidenceOutsideReviewTolerance(item) || (item.expiresAt ? new Date(item.expiresAt).getTime() < Date.now() : false))
    : evidence;

  return (
    <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
      <PageHeader
        title="Evidence"
        description="Manage compliance evidence and artifacts. Link evidence to controls and risks for comprehensive audit trails."
      />

      {!loading && requestedEvidenceId && !evidence.some(item => item.id === requestedEvidenceId) ? <Card style={{ padding: theme.spacing[3], marginBottom: theme.spacing[4], borderColor: theme.colors.semantic.danger }}><div role="alert" style={{ color: theme.colors.semantic.danger }}>The requested evidence record is unavailable in the current workspace. <Button variant="ghost" size="sm" onClick={() => setSearchParams(current => { const params = new URLSearchParams(current); params.delete('record'); return params; }, { replace: true })}>Return to the register</Button></div></Card> : null}

      {statusFilter ? <AppliedQueryFilter label="Expired evidence" description={workspaceId ? 'Outside the existing 120-day review tolerance, missing a valid review/collection date, or past a recorded expiry date.' : 'Workspace context is required before freshness can be filtered.'} onRemove={() => setQueryFilter('status', null)} /> : null}

      {/* Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
          gap: theme.spacing[4],
          marginBottom: theme.spacing[6],
        }}
      >
        <div
          style={{
            padding: theme.spacing[4],
            backgroundColor: theme.colors.surface,
            borderRadius: theme.borderRadius.lg,
            border: `1px solid ${theme.colors.border}`,
          }}
        >
          <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
            Total Evidence
          </div>
          <div
            style={{
              fontSize: theme.typography.sizes['2xl'],
              fontWeight: theme.typography.weights.bold,
              color: theme.colors.text.main,
            }}
          >
            {totalEvidence}
          </div>
        </div>
        <div
          style={{
            padding: theme.spacing[4],
            backgroundColor: theme.colors.surface,
            borderRadius: theme.borderRadius.lg,
            border: `1px solid ${theme.colors.border}`,
          }}
        >
          <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
            Policies
          </div>
          <div
            style={{
              fontSize: theme.typography.sizes['2xl'],
              fontWeight: theme.typography.weights.bold,
              color: EVIDENCE_TYPE_COLORS.policy,
            }}
          >
            {policiesCount}
          </div>
        </div>
        <div
          style={{
            padding: theme.spacing[4],
            backgroundColor: theme.colors.surface,
            borderRadius: theme.borderRadius.lg,
            border: `1px solid ${theme.colors.border}`,
          }}
        >
          <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
            Linked to Controls
          </div>
          <div
            style={{
              fontSize: theme.typography.sizes['2xl'],
              fontWeight: theme.typography.weights.bold,
              color: theme.colors.primary,
            }}
          >
            {linkedToControls}
          </div>
        </div>
        <div
          style={{
            padding: theme.spacing[4],
            backgroundColor: theme.colors.surface,
            borderRadius: theme.borderRadius.lg,
            border: `1px solid ${theme.colors.border}`,
          }}
        >
          <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
            Linked to Risks
          </div>
          <div
            style={{
              fontSize: theme.typography.sizes['2xl'],
              fontWeight: theme.typography.weights.bold,
              color: theme.colors.semantic.warning,
            }}
          >
            {linkedToRisks}
          </div>
        </div>
        <div
          style={{
            padding: theme.spacing[4],
            backgroundColor: theme.colors.surface,
            borderRadius: theme.borderRadius.lg,
            border: `1px solid ${theme.colors.border}`,
          }}
        >
          <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
            Auto Collected
          </div>
          <div
            style={{
              fontSize: theme.typography.sizes['2xl'],
              fontWeight: theme.typography.weights.bold,
              color: theme.colors.semantic.success,
            }}
          >
            {automatedEvidence}
          </div>
        </div>
        <div
          style={{
            padding: theme.spacing[4],
            backgroundColor: theme.colors.surface,
            borderRadius: theme.borderRadius.lg,
            border: `1px solid ${theme.colors.border}`,
          }}
        >
          <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
            Freshness Gaps
          </div>
          <div
            style={{
              fontSize: theme.typography.sizes['2xl'],
              fontWeight: theme.typography.weights.bold,
              color: freshnessGaps > 0 ? theme.colors.semantic.warning : theme.colors.semantic.success,
            }}
          >
            {freshnessGaps}
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div
        style={{
          display: 'flex',
          gap: theme.spacing[4],
          marginBottom: theme.spacing[4],
          alignItems: 'center',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: theme.spacing[2] }}>
          <label style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
            Type:
          </label>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as EvidenceType | '')}
            style={{
              padding: `${theme.spacing[2]} ${theme.spacing[3]}`,
              borderRadius: theme.borderRadius.md,
              border: `1px solid ${theme.colors.border}`,
              backgroundColor: theme.colors.surface,
              fontSize: theme.typography.sizes.sm,
              color: theme.colors.text.main,
              cursor: 'pointer',
            }}
          >
            <option value="">All Types</option>
            <option value="policy">Policy</option>
            <option value="configuration">Configuration</option>
            <option value="log">Log</option>
            <option value="screenshot">Screenshot</option>
            <option value="report">Report</option>
            <option value="other">Other</option>
          </select>
        </div>

        {typeFilter && (
          <button
            onClick={() => setTypeFilter('')}
            style={{
              padding: `${theme.spacing[2]} ${theme.spacing[3]}`,
              backgroundColor: 'transparent',
              border: `1px solid ${theme.colors.border}`,
              borderRadius: theme.borderRadius.md,
              fontSize: theme.typography.sizes.sm,
              color: theme.colors.text.secondary,
              cursor: 'pointer',
            }}
          >
            Clear Filter
          </button>
        )}
      </div>

      <DataTable
        key={linkedSearch}
        data={displayedEvidence}
        columns={columns}
        searchPlaceholder="Search evidence..."
        initialSearch={linkedSearch}
        primaryAction={canCreate ? {
          label: 'Add Evidence Reference',
          onClick: () => { if (canCreate) setIsModalOpen(true); },
        } : undefined}
      />

      <EvidenceModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={handleCreateEvidence}
      />

      {selectedEvidence ? (
        <Modal
          accessibleDialog
          isOpen
          onClose={closeSelectedEvidence}
          title={`Evidence: ${selectedEvidence.name}`}
          width="720px"
        >
          <div style={{ display: 'grid', gap: theme.spacing[4] }}>
            {(() => {
              const reviewStatus = selectedEvidence.reviewStatus || 'draft';
              const history = [
                `Collected by ${selectedEvidence.collectedBy} on ${new Date(selectedEvidence.collectedAt).toLocaleDateString()}`,
                selectedEvidence.lastReviewedAt ? `Reviewed on ${new Date(selectedEvidence.lastReviewedAt).toLocaleDateString()}` : 'Awaiting formal review',
                reviewStatus === 'approved' ? 'Approved for assurance use' : reviewStatus === 'rejected' ? 'Rejected and pending resubmission' : reviewStatus === 'pending_review' ? 'Pending independent review' : 'Draft evidence',
              ];
              const details = [
                ['Evidence ID', selectedEvidence.id],
                ['Evidence Name', selectedEvidence.name],
                ['Evidence Type', EVIDENCE_TYPE_LABELS[selectedEvidence.type]],
                ['Source type', (selectedEvidence.sourceType || 'manual_reference').replace(/_/g, ' ')],
                ['Source system', selectedEvidence.sourceSystem || 'Not recorded'],
                ['Source reference', selectedEvidence.sourceReference || 'Not recorded'],
                ['Attachment', selectedEvidence.attachmentStatus === 'external_reference' ? 'External reference only' : selectedEvidence.attachmentStatus === 'stored' ? 'Stored attachment' : 'No attachment recorded'],
                ['Linked Control', selectedEvidence.controlId || 'Not linked'],
                ['Linked Risk', selectedEvidence.riskId || 'Not linked'],
                ['Linked Audit', 'Not recorded'],
                ['Linked Exception', 'Not recorded'],
                ['Owner', selectedEvidence.collectedBy],
                ['Collection Date', new Date(selectedEvidence.collectedAt).toLocaleString()],
                ['Expiry Date', selectedEvidence.expiresAt ? new Date(selectedEvidence.expiresAt).toLocaleDateString() : 'Not recorded'],
                ['Reuse links', String(usageLinks.filter(link=>link.status==='active').length)],
                ['Approval Status', reviewStatus.replace(/_/g, ' ')],
              ] as const;
              return (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'flex-start' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: theme.typography.sizes.xs, textTransform: 'uppercase', letterSpacing: '0.08em', color: theme.colors.text.muted }}>
                        Evidence Detail
                      </div>
                      <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold, color: theme.colors.text.main }}>
                        {selectedEvidence.name}
                      </div>
                      <div style={{ marginTop: theme.spacing[2], display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                        <TypeBadge type={selectedEvidence.type} />
                        <Badge variant={reviewStatus === 'rejected' ? 'danger' : reviewStatus === 'pending_review' ? 'warning' : reviewStatus === 'approved' ? 'success' : 'default'} size="sm">
                          {reviewStatus.replace(/_/g, ' ')}
                        </Badge>
                        <Badge variant={selectedEvidence.attachmentStatus === 'stored' ? 'success' : 'default'} size="sm">
                          {selectedEvidence.attachmentStatus === 'external_reference' ? 'external reference' : selectedEvidence.attachmentStatus === 'stored' ? 'stored attachment' : 'metadata only'}
                        </Badge>
                      </div>
                    </div>
                    <Button variant="ghost" onClick={closeSelectedEvidence} disabled={transitionBusy}>Close</Button>
                  </div>

                  <Card style={{ padding: theme.spacing[4] }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: theme.spacing[3] }}>
                      {details.map(([label, value]) => (
                        <div key={label} style={{ minWidth: 0 }}>
                          <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>{label}</div>
                          <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.main, wordBreak: 'break-word' }}>{value}</div>
                        </div>
                      ))}
                    </div>
                  </Card>

                  {selectedEvidence.controlId ? (
                    <Card style={{ padding: theme.spacing[4] }}>
                      <div style={{ fontSize: theme.typography.sizes.base, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>Control Governance Context</div>
                      <div style={{ marginTop: theme.spacing[3] }}>
                        <ControlGovernanceSummary controlIds={[selectedEvidence.controlId]} />
                      </div>
                    </Card>
                  ) : null}

                  <Card style={{ padding: theme.spacing[4] }}>
                    <div style={{ fontSize: theme.typography.sizes.base, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>Evidence History</div>
                    <div style={{ marginTop: theme.spacing[3], display: 'grid', gap: theme.spacing[2] }}>
                      {evidenceHistory.length ? evidenceHistory.map((entry) => (
                        <div key={entry.id} style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
                          {entry.eventType.replace(/_/g,' ')} · {new Date(entry.createdAt).toLocaleString()}{entry.notes?` · ${entry.notes}`:''}
                        </div>
                      )) : history.map((entry) => <div key={entry} style={{fontSize:theme.typography.sizes.sm,color:theme.colors.text.secondary}}>{entry}</div>)}
                    </div>
                  </Card>

                  <Card style={{ padding: theme.spacing[4] }}>
                    <div style={{ fontSize: theme.typography.sizes.base, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>Collection Timeline</div>
                    <div style={{ marginTop: theme.spacing[3], display: 'grid', gap: theme.spacing[2], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
                      <div>Collected by {selectedEvidence.collectedBy} on {new Date(selectedEvidence.collectedAt).toLocaleString()}.</div>
                      <div>{selectedEvidence.locationUrl ? 'An external source reference is recorded; no binary file is stored by LAFLO.' : 'No file or external location is recorded.'}</div>
                      {selectedEvidence.lastReviewedAt ? <div>Last reviewed on {new Date(selectedEvidence.lastReviewedAt).toLocaleString()}.</div> : <div>No completed review has been recorded.</div>}
                    </div>
                  </Card>

                  <Card style={{ padding: theme.spacing[4] }}>
                    <div style={{ fontSize: theme.typography.sizes.base, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>Version History</div>
                    <div style={{ marginTop: theme.spacing[3], display: 'grid', gap: theme.spacing[2], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
                      <div>Version history is unavailable because durable binary evidence storage is not configured.</div>
                    </div>
                  </Card>

                  <Card style={{padding:theme.spacing[4]}}><div style={{fontSize:theme.typography.sizes.base,fontWeight:theme.typography.weights.semibold}}>Evidence Reuse</div><div style={{marginTop:theme.spacing[3],display:'grid',gap:theme.spacing[2],fontSize:theme.typography.sizes.sm,color:theme.colors.text.secondary}}>{usageLinks.filter(link=>link.status==='active').length?usageLinks.filter(link=>link.status==='active').map(link=><div key={link.id}>{link.entityType}: {link.entityId}{link.purpose?` · ${link.purpose}`:''}</div>):<div>No additional reuse relationships recorded.</div>}</div></Card>

                  <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                    {(reviewStatus === 'draft' || reviewStatus === 'rejected') && <Button variant="primary" disabled={transitionBusy || !canEdit} title={!canEdit ? 'Requires Evidence.edit permission.' : undefined} onClick={() => void transitionEvidence('submit')}>{transitionBusy ? 'Submitting...' : 'Submit for review'}</Button>}
                    {reviewStatus === 'pending_review' && <Button variant="primary" disabled={transitionBusy || !canApprove} title={!canApprove ? 'Requires Evidence.approve permission.' : undefined} onClick={() => void transitionEvidence('decision', { decision: 'approved' })}>{transitionBusy ? 'Updating...' : 'Approve'}</Button>}
                    {reviewStatus === 'pending_review' && <Button variant="secondary" disabled={transitionBusy || !canApprove} title={!canApprove ? 'Requires Evidence.approve permission.' : undefined} onClick={() => void transitionEvidence('decision', { decision: 'rejected' })}>Reject</Button>}
                    {safeExternalReference(selectedEvidence.locationUrl) ? <Button variant="secondary" onClick={() => window.open(safeExternalReference(selectedEvidence.locationUrl)!, '_blank', 'noopener,noreferrer')}>View source</Button> : null}
                  </div>
                  {transitionError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{transitionError}</div> : null}
                </>
              );
            })()}
          </div>
        </Modal>
      ) : null}
    </div>
  );
}
