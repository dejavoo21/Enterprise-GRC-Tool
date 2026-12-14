import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { theme } from '../theme';
import { PageHeader, Card, Button, Modal } from '../components';
import { useWorkspace } from '../context/WorkspaceContext';
import { useFrameworks } from '../context/FrameworkContext';
import { useAuth } from '../context/AuthContext';
import { apiCall } from '../lib/api';
import type {
  AwarenessContent,
  CreateAwarenessContentInput,
  AwarenessContentType,
  AwarenessContentSource,
} from '../types/trainingPractice';
import {
  CONTENT_TYPE_LABELS,
  SOURCE_LABELS,
} from '../types/trainingPractice';

const API_BASE = '/api/v1';

interface ApiResponse<T> {
  data: T | null;
  error: { code: string; message: string } | null;
}

// Content type colors
const CONTENT_TYPE_COLORS: Record<AwarenessContentType, string> = {
  proposal_template: '#4F46E5',
  sow_template: '#7C3AED',
  breach_report: '#DC2626',
  regulatory_case: '#EA580C',
  incident_summary: '#D97706',
  risk_assessment: '#CA8A04',
  audit_finding_template: '#16A34A',
  statistic: '#0891B2',
  board_expectation: '#2563EB',
  training_deck: '#9333EA',
  outline: '#6B7280',
};

function TypeBadge({ type }: { type: AwarenessContentType }) {
  const color = CONTENT_TYPE_COLORS[type];
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 8px',
        fontSize: '12px',
        fontWeight: 500,
        backgroundColor: `${color}15`,
        color: color,
        borderRadius: '4px',
        border: `1px solid ${color}30`,
      }}
    >
      {CONTENT_TYPE_LABELS[type]}
    </span>
  );
}

function FrameworkTag({ code, color, name }: { code: string; color: string; name: string }) {
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '1px 6px',
        fontSize: '10px',
        fontWeight: 500,
        backgroundColor: `${color}15`,
        color: color,
        borderRadius: '3px',
        marginRight: '4px',
        marginBottom: '2px',
      }}
      title={name}
    >
      {code}
    </span>
  );
}

function SourceBadge({ source }: { source: AwarenessContentSource }) {
  const colors: Record<AwarenessContentSource, string> = {
    internal: '#059669',
    external: '#2563EB',
    regulator: '#DC2626',
    news: '#7C3AED',
  };
  const color = colors[source];
  return (
    <span
      style={{
        fontSize: '11px',
        color: color,
        fontWeight: 500,
      }}
    >
      {SOURCE_LABELS[source]}
    </span>
  );
}

function ContentModal({
  isOpen,
  onClose,
  onSubmit,
  item,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: CreateAwarenessContentInput) => Promise<void>;
  item?: AwarenessContent | null;
}) {
  const { frameworks, getFrameworkColor } = useFrameworks();
  const [formData, setFormData] = useState<CreateAwarenessContentInput>({
    type: 'breach_report',
    title: '',
    summary: '',
    source: undefined,
    linkUrl: '',
    frameworkCodes: [],
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitLock = useRef(false);
  useEffect(() => {
    if (!isOpen) return;
    setFormData(item ? {
      type: item.type,
      title: item.title,
      summary: item.summary || '',
      source: item.source,
      linkUrl: item.linkUrl || '',
      frameworkCodes: item.frameworkCodes || [],
    } : {
      type: 'breach_report',
      title: '',
      summary: '',
      source: undefined,
      linkUrl: '',
      frameworkCodes: [],
    });
    setError(null);
  }, [isOpen, item]);
  const requestClose = () => {
    if (!isSubmitting && !submitLock.current) onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!formData.title.trim()) {
      setError('Title is required');
      return;
    }

    if (submitLock.current) return;
    submitLock.current = true;
    setIsSubmitting(true);
    try {
      await onSubmit({
        ...formData,
        frameworkCodes: formData.frameworkCodes?.length ? formData.frameworkCodes : undefined,
        source: formData.source || undefined,
        linkUrl: formData.linkUrl || undefined,
        summary: formData.summary || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${item ? 'update' : 'create'} content`);
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  };

  const toggleFramework = (code: string) => {
    const current = formData.frameworkCodes || [];
    if (current.includes(code)) {
      setFormData({ ...formData, frameworkCodes: current.filter((c) => c !== code) });
    } else {
      setFormData({ ...formData, frameworkCodes: [...current, code] });
    }
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: `${theme.spacing[2]} ${theme.spacing[3]}`,
    fontSize: theme.typography.sizes.sm,
    border: `1px solid ${theme.colors.border}`,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.background,
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    marginBottom: theme.spacing[1],
    fontSize: theme.typography.sizes.sm,
    fontWeight: theme.typography.weights.medium,
  };

  return (
    <Modal
      accessibleDialog
      isOpen={isOpen}
      onClose={requestClose}
      title={item ? 'Edit Library Item' : 'Add Library Item'}
      width="640px"
      footer={
        <>
          <Button variant="outline" onClick={requestClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSubmit} disabled={isSubmitting}>
            {isSubmitting ? 'Saving...' : item ? 'Save Changes' : 'Add Item'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit}>
        <fieldset disabled={isSubmitting} aria-busy={isSubmitting} style={{ margin: 0, padding: 0, border: 0, minWidth: 0 }}>
        {error && (
          <div
            role="alert"
            style={{
              padding: theme.spacing[3],
              marginBottom: theme.spacing[4],
              backgroundColor: '#FEE2E2',
              border: '1px solid #FECACA',
              borderRadius: theme.borderRadius.md,
              color: theme.colors.semantic.danger,
              fontSize: theme.typography.sizes.sm,
            }}
          >
            {error}
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: theme.spacing[4], marginBottom: theme.spacing[4] }}>
          <div>
            <label style={labelStyle}>
              Type <span style={{ color: theme.colors.semantic.danger }}>*</span>
            </label>
            <select
              value={formData.type}
              onChange={(e) => setFormData({ ...formData, type: e.target.value as AwarenessContentType })}
              style={inputStyle}
            >
              {Object.entries(CONTENT_TYPE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={labelStyle}>Source</label>
            <select
              value={formData.source || ''}
              onChange={(e) => setFormData({ ...formData, source: e.target.value as AwarenessContentSource || undefined })}
              style={inputStyle}
            >
              <option value="">Select source...</option>
              {Object.entries(SOURCE_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div style={{ marginBottom: theme.spacing[4] }}>
          <label style={labelStyle}>
            Title <span style={{ color: theme.colors.semantic.danger }}>*</span>
          </label>
          <input
            type="text"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            placeholder="Library item title"
            style={inputStyle}
          />
        </div>

        <div style={{ marginBottom: theme.spacing[4] }}>
          <label style={labelStyle}>Summary</label>
          <textarea
            value={formData.summary}
            onChange={(e) => setFormData({ ...formData, summary: e.target.value })}
            placeholder="Brief summary for reviewers..."
            rows={3}
            style={{ ...inputStyle, resize: 'vertical' }}
          />
        </div>

        <div style={{ marginBottom: theme.spacing[4] }}>
          <label style={labelStyle}>Link URL</label>
          <input
            type="url"
            value={formData.linkUrl}
            onChange={(e) => setFormData({ ...formData, linkUrl: e.target.value })}
            placeholder="https://..."
            style={inputStyle}
          />
        </div>

        <div>
          <label style={labelStyle}>Framework Tags</label>
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: theme.spacing[2],
              padding: theme.spacing[3],
              border: `1px solid ${theme.colors.border}`,
              borderRadius: theme.borderRadius.md,
              backgroundColor: theme.colors.surface,
              maxHeight: '120px',
              overflowY: 'auto',
            }}
          >
            {frameworks.map((fw) => {
              const isSelected = formData.frameworkCodes?.includes(fw.code);
              return (
                <button
                  key={fw.code}
                  type="button"
                  onClick={() => toggleFramework(fw.code)}
                  style={{
                    padding: '4px 10px',
                    fontSize: '12px',
                    fontWeight: 500,
                    border: `1px solid ${isSelected ? getFrameworkColor(fw.code) : theme.colors.border}`,
                    borderRadius: '4px',
                    backgroundColor: isSelected ? `${getFrameworkColor(fw.code)}15` : 'transparent',
                    color: isSelected ? getFrameworkColor(fw.code) : theme.colors.text.secondary,
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                  }}
                >
                  {fw.code}
                </button>
              );
            })}
          </div>
          <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, marginTop: theme.spacing[1] }}>
            Click to toggle frameworks. Selected: {formData.frameworkCodes?.length || 0}
          </div>
        </div>
        </fieldset>
      </form>
    </Modal>
  );
}

export function AwarenessLibrary() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedItemId = searchParams.get('record') || '';
  const { currentWorkspace } = useWorkspace();
  const { frameworks, getFrameworkName, getFrameworkColor } = useFrameworks();
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('Training', 'create');
  const canEdit = hasPermission('Training', 'edit');
  const canDelete = hasPermission('Training', 'delete');
  const [content, setContent] = useState<AwarenessContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AwarenessContent | null>(null);
  const [archiveItem, setArchiveItem] = useState<AwarenessContent | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const archiveLock = useRef(false);
  const contentRequestSequence = useRef(0);
  const workspaceIdRef = useRef(currentWorkspace.id);
  workspaceIdRef.current = currentWorkspace.id;
  const [typeFilter, setTypeFilter] = useState<AwarenessContentType | ''>('');
  const [frameworkFilter, setFrameworkFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const requestedItemRef = useRef<HTMLDivElement | null>(null);
  const requestedItem = requestedItemId ? content.find((item) => item.id === requestedItemId) : null;

  const clearRequestedItem = useCallback(() => {
    if (!requestedItemId) return;
    const next = new URLSearchParams(searchParams);
    next.delete('record');
    setSearchParams(next, { replace: true });
  }, [requestedItemId, searchParams, setSearchParams]);

  const fetchContent = useCallback(async () => {
    const sequence = ++contentRequestSequence.current;
    const workspaceId = currentWorkspace.id;
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams();
      if (typeFilter) params.append('type', typeFilter);
      if (frameworkFilter) params.append('frameworkCode', frameworkFilter);
      if (searchQuery) params.append('search', searchQuery);

      const url = `${API_BASE}/awareness-content${params.toString() ? `?${params.toString()}` : ''}`;
      const result = await apiCall<ApiResponse<AwarenessContent[]>>(url, {
        headers: { 'X-Workspace-Id': workspaceId },
      });

      if (sequence !== contentRequestSequence.current || workspaceId !== workspaceIdRef.current) return;
      if (result.error) throw new Error(result.error.message);
      setContent(result.data || []);
    } catch (err) {
      if (sequence === contentRequestSequence.current && workspaceId === workspaceIdRef.current) {
        setError(err instanceof Error ? err.message : 'Failed to fetch content');
      }
    } finally {
      if (sequence === contentRequestSequence.current && workspaceId === workspaceIdRef.current) setLoading(false);
    }
  }, [currentWorkspace.id, typeFilter, frameworkFilter, searchQuery]);

  useEffect(() => {
    contentRequestSequence.current++;
    setContent([]);
    setEditingItem(null);
    setArchiveItem(null);
    setError(null);
  }, [currentWorkspace.id]);

  useEffect(() => {
    const requestSequence = contentRequestSequence;
    void fetchContent();
    return () => { requestSequence.current++; };
  }, [fetchContent]);

  useEffect(() => {
    if (!requestedItem || !requestedItemRef.current) return;
    requestedItemRef.current.scrollIntoView({ block: 'center' });
    requestedItemRef.current.focus();
  }, [requestedItem]);

  const handleCreateContent = async (input: CreateAwarenessContentInput) => {
    if (!canCreate) throw new Error('Training.create permission is required.');

    const result = await apiCall<ApiResponse<AwarenessContent>>(`${API_BASE}/awareness-content`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Workspace-Id': currentWorkspace.id,
      },
      body: JSON.stringify(input),
    });

    if (result.error) {
      throw new Error(result.error.message);
    }

    await fetchContent();
  };

  const handleUpdateContent = async (input: CreateAwarenessContentInput) => {
    if (!canEdit || !editingItem || editingItem.workspaceId !== currentWorkspace.id) {
      throw new Error('Training.edit permission is required for a workspace-owned library item.');
    }
    const result = await apiCall<ApiResponse<AwarenessContent>>(`${API_BASE}/awareness-content/${editingItem.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Workspace-Id': currentWorkspace.id },
      body: JSON.stringify(input),
    });
    if (result.error || !result.data) throw new Error(result.error?.message || 'Unable to update the library item.');
    setEditingItem(null);
    await fetchContent();
  };

  const handleArchiveContent = async () => {
    if (!canDelete || !archiveItem || archiveItem.workspaceId !== currentWorkspace.id || archiveLock.current) return;
    archiveLock.current = true;
    setArchiveBusy(true);
    setError(null);
    const itemId = archiveItem.id;
    try {
      const result = await apiCall<ApiResponse<{ deleted: boolean }>>(`${API_BASE}/awareness-content/${itemId}`, {
        method: 'DELETE',
        headers: { 'X-Workspace-Id': currentWorkspace.id },
      });
      if (result.error || !result.data?.deleted) throw new Error(result.error?.message || 'Unable to archive the library item.');
      setArchiveItem(null);
      await fetchContent();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to archive the library item.');
    } finally {
      archiveLock.current = false;
      setArchiveBusy(false);
    }
  };

  // Count by type for summary cards
  const typeCounts = content.reduce((acc, item) => {
    acc[item.type] = (acc[item.type] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  if (loading) {
    return (
      <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
        <PageHeader
          title="Awareness Library"
          description="Browse and manage reference material, breach reports, templates, and training-support content."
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
          Loading content...
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
      <PageHeader
        title="Awareness Library"
        description="Browse and manage reference material, breach reports, templates, and training-support content."
      />

      <Card
        style={{
          marginBottom: theme.spacing[6],
          overflow: 'hidden',
          background: 'linear-gradient(135deg, #111827 0%, #7c3aed 48%, #0ea5e9 100%)',
        }}
      >
        <div style={{ padding: theme.spacing[6], color: theme.colors.text.inverse }}>
          <div style={{ fontSize: theme.typography.sizes.xs, letterSpacing: '0.08em', opacity: 0.74, marginBottom: theme.spacing[2] }}>
            KNOWLEDGE REFERENCE LIBRARY
          </div>
          <div style={{ fontSize: theme.typography.sizes['2xl'], fontWeight: theme.typography.weights.bold, marginBottom: theme.spacing[2] }}>
            Keep reusable reporting, breach, regulatory, and training material in one searchable place.
          </div>
          <div style={{ color: 'rgba(255,255,255,0.86)', lineHeight: 1.65 }}>
            Use this library as the shared reference layer for awareness programs, executive briefings, audit support, and engagement delivery.
          </div>
        </div>
      </Card>

      {/* Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: theme.spacing[3],
          marginBottom: theme.spacing[6],
        }}
      >
        <Card>
          <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>Breach Reports</div>
          <div style={{ fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold, color: '#DC2626' }}>
            {typeCounts['breach_report'] || 0}
          </div>
        </Card>
        <Card>
          <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>Regulatory Cases</div>
          <div style={{ fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold, color: '#EA580C' }}>
            {typeCounts['regulatory_case'] || 0}
          </div>
        </Card>
        <Card>
          <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>Templates</div>
          <div style={{ fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold, color: '#4F46E5' }}>
            {(typeCounts['proposal_template'] || 0) + (typeCounts['sow_template'] || 0) + (typeCounts['audit_finding_template'] || 0)}
          </div>
        </Card>
        <Card>
          <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>Training Decks</div>
          <div style={{ fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold, color: '#9333EA' }}>
            {typeCounts['training_deck'] || 0}
          </div>
        </Card>
        <Card>
          <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>Statistics</div>
          <div style={{ fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold, color: '#0891B2' }}>
            {typeCounts['statistic'] || 0}
          </div>
        </Card>
        <Card>
          <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>Total Content</div>
          <div style={{ fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold, color: theme.colors.primary }}>
            {content.length}
          </div>
        </Card>
      </div>

      {/* Filter Bar */}
      <div
        style={{
          display: 'flex',
          gap: theme.spacing[4],
          marginBottom: theme.spacing[6],
          alignItems: 'center',
          flexWrap: 'wrap',
        }}
      >
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search library items..."
          style={{
            padding: `${theme.spacing[2]} ${theme.spacing[3]}`,
            borderRadius: theme.borderRadius.md,
            border: `1px solid ${theme.colors.border}`,
            backgroundColor: theme.colors.surface,
            fontSize: theme.typography.sizes.sm,
            width: '200px',
          }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: theme.spacing[2] }}>
          <label style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>Type:</label>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as AwarenessContentType | '')}
            style={{
              padding: `${theme.spacing[2]} ${theme.spacing[3]}`,
              borderRadius: theme.borderRadius.md,
              border: `1px solid ${theme.colors.border}`,
              backgroundColor: theme.colors.surface,
              fontSize: theme.typography.sizes.sm,
            }}
          >
            <option value="">All Types</option>
            {Object.entries(CONTENT_TYPE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: theme.spacing[2] }}>
          <label style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>Framework:</label>
          <select
            value={frameworkFilter}
            onChange={(e) => setFrameworkFilter(e.target.value)}
            style={{
              padding: `${theme.spacing[2]} ${theme.spacing[3]}`,
              borderRadius: theme.borderRadius.md,
              border: `1px solid ${theme.colors.border}`,
              backgroundColor: theme.colors.surface,
              fontSize: theme.typography.sizes.sm,
            }}
          >
            <option value="">All Frameworks</option>
            {frameworks.map((fw) => (
              <option key={fw.code} value={fw.code}>
                {fw.name}
              </option>
            ))}
          </select>
        </div>

        {(typeFilter || frameworkFilter || searchQuery) && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setTypeFilter('');
              setFrameworkFilter('');
              setSearchQuery('');
            }}
          >
            Clear Filters
          </Button>
        )}

        <div style={{ marginLeft: 'auto' }}>
          <Button
            variant="primary"
            disabled={!canCreate}
            title={!canCreate ? 'Requires Training.create permission.' : undefined}
            onClick={() => {
              if (canCreate) setIsModalOpen(true);
            }}
          >
            Add Library Item
          </Button>
        </div>
      </div>

      {error && (
        <Card style={{ marginBottom: theme.spacing[4], borderLeft: `3px solid ${theme.colors.semantic.danger}` }}>
          <div style={{ color: theme.colors.semantic.danger }}>{error}</div>
        </Card>
      )}

      {!loading && requestedItemId && !requestedItem ? (
        <Card style={{ marginBottom: theme.spacing[4], borderLeft: `3px solid ${theme.colors.semantic.warning}` }}>
          <div role="status" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: theme.spacing[3], flexWrap: 'wrap' }}>
            <span>The requested library item is unavailable in the active workspace or current filters.</span>
            <Button variant="outline" size="sm" onClick={clearRequestedItem}>Return to library</Button>
          </div>
        </Card>
      ) : null}

      {content.length === 0 ? (
        <Card>
          <div
            style={{
              textAlign: 'center',
              padding: theme.spacing[8],
              color: theme.colors.text.muted,
            }}
          >
            <p style={{ margin: 0 }}>No content found.</p>
            <p style={{ margin: `${theme.spacing[2]} 0 0`, fontSize: theme.typography.sizes.sm }}>
              Add reference material to build the library.
            </p>
          </div>
        </Card>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(350px, 1fr))', gap: theme.spacing[4] }}>
          {content.map((item) => (
            <div
              key={item.id}
              ref={item.id === requestedItemId ? requestedItemRef : undefined}
              tabIndex={item.id === requestedItemId ? -1 : undefined}
              aria-label={item.id === requestedItemId ? `Requested awareness library item: ${item.title}` : undefined}
              style={item.id === requestedItemId ? { borderRadius: theme.borderRadius.lg, outline: `3px solid ${theme.colors.primaryLight}`, outlineOffset: '2px' } : undefined}
            >
              <Card hover>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: theme.spacing[3] }}>
                <TypeBadge type={item.type} />
                {item.source && <SourceBadge source={item.source} />}
              </div>

              <h3
                style={{
                  margin: 0,
                  marginBottom: theme.spacing[2],
                  fontSize: theme.typography.sizes.base,
                  fontWeight: theme.typography.weights.semibold,
                  color: theme.colors.text.main,
                }}
              >
                {item.title}
              </h3>

              {item.summary && (
                <p
                  style={{
                    margin: 0,
                    marginBottom: theme.spacing[3],
                    fontSize: theme.typography.sizes.sm,
                    color: theme.colors.text.secondary,
                    lineHeight: 1.5,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {item.summary}
                </p>
              )}

              {/* Framework Tags */}
              {item.frameworkCodes && item.frameworkCodes.length > 0 && (
                <div style={{ marginBottom: theme.spacing[3] }}>
                  {item.frameworkCodes.map((code) => (
                    <FrameworkTag
                      key={code}
                      code={code}
                      color={getFrameworkColor(code)}
                      name={getFrameworkName(code)}
                    />
                  ))}
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: theme.spacing[3],
                  borderTop: `1px solid ${theme.colors.borderLight}`,
                }}
              >
                <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>
                  {new Date(item.createdAt).toLocaleDateString()}
                </span>
                <div style={{ display: 'flex', gap: theme.spacing[2], alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {item.linkUrl && (
                  <a
                    href={item.linkUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      fontSize: theme.typography.sizes.sm,
                      color: theme.colors.primary,
                      textDecoration: 'none',
                    }}
                  >
                    Open Link
                  </a>
                )}
                {item.workspaceId === currentWorkspace.id ? (
                  <>
                    <Button size="sm" variant="outline" disabled={!canEdit} title={!canEdit ? 'Requires Training.edit permission.' : undefined} onClick={() => { if (canEdit) setEditingItem(item); }}>Edit</Button>
                    <Button size="sm" variant="danger" disabled={!canDelete} title={!canDelete ? 'Requires Training.delete permission.' : undefined} onClick={() => { if (canDelete) setArchiveItem(item); }}>Remove</Button>
                  </>
                ) : <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>Shared · read only</span>}
                </div>
              </div>
              </Card>
            </div>
          ))}
        </div>
      )}

      <ContentModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSubmit={handleCreateContent} />
      <ContentModal isOpen={Boolean(editingItem)} item={editingItem} onClose={() => setEditingItem(null)} onSubmit={handleUpdateContent} />
      <Modal
        accessibleDialog
        isOpen={Boolean(archiveItem)}
        onClose={() => { if (!archiveBusy && !archiveLock.current) setArchiveItem(null); }}
        title="Remove library item"
        width="520px"
        footer={<><Button variant="secondary" disabled={archiveBusy} onClick={() => setArchiveItem(null)}>Cancel</Button><Button variant="danger" disabled={archiveBusy || !canDelete} title={!canDelete ? 'Requires Training.delete permission.' : undefined} onClick={() => void handleArchiveContent()}>{archiveBusy ? 'Removing...' : 'Remove item'}</Button></>}
      >
        <p><strong>{archiveItem?.title}</strong> will be permanently removed from this workspace library.</p>
        <p>Shared global content is unaffected. The removal remains recorded in the Activity Ledger.</p>
      </Modal>
    </div>
  );
}
