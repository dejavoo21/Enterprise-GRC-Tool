import { useEffect, useRef, useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiCall } from '../lib/api';
import { theme } from '../theme';
import type { EvidenceItem } from '../types/evidence';

type Api<T> = { data: T | null; error: { message: string } | null };

const inputStyle = {
  width: '100%',
  padding: theme.spacing[3],
  border: `1px solid ${theme.colors.border}`,
  borderRadius: theme.borderRadius.md,
  background: theme.colors.surface,
  color: theme.colors.text.main,
};

export function EvidenceMetadataSelector({ value, onChange, disabled, required = false, approvedOnly = false }: { value: string[]; onChange: (value: string[]) => void; disabled: boolean; required?: boolean; approvedOnly?: boolean }) {
  const { currentWorkspace } = useWorkspace();
  const [items, setItems] = useState<EvidenceItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestSequence = useRef(0);
  const workspaceRef = useRef(currentWorkspace.id);
  const onChangeRef = useRef(onChange);
  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);
  useEffect(() => {
    const sequence = ++requestSequence.current;
    const workspaceId = currentWorkspace.id;
    const workspaceChanged = workspaceRef.current !== workspaceId;
    workspaceRef.current = workspaceId;
    void Promise.resolve().then(() => {
      if (sequence !== requestSequence.current || workspaceId !== currentWorkspace.id) return null;
      setItems([]); setSearch(''); setError(''); setLoading(true);
      if (workspaceChanged) onChangeRef.current([]);
      return apiCall<Api<EvidenceItem[]>>('/api/v1/evidence');
    }).then(result => {
      if (!result || sequence !== requestSequence.current || workspaceId !== currentWorkspace.id) return;
      if (result.error) throw new Error(result.error.message);
      setItems(result.data || []);
    }).catch(cause => {
      if (sequence === requestSequence.current && workspaceId === currentWorkspace.id) setError(cause instanceof Error ? cause.message : 'Evidence metadata could not be loaded.');
    }).finally(() => {
      if (sequence === requestSequence.current && workspaceId === currentWorkspace.id) setLoading(false);
    });
    return () => { requestSequence.current += 1; };
  }, [currentWorkspace.id]);
  const query = search.trim().toLowerCase();
  const eligible = approvedOnly ? items.filter(item => item.reviewStatus === 'approved') : items;
  const visible = eligible.filter(item => !query || `${item.name} ${item.type} ${item.collectedBy} ${item.reviewStatus || ''}`.toLowerCase().includes(query));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter(item => item !== id) : [...value, id]);
  return <div style={{ display: 'grid', gap: theme.spacing[2] }}><strong>Evidence metadata {required ? '*' : '(optional)'}</strong><span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{approvedOnly ? 'Select approved workspace evidence.' : 'Select existing workspace evidence.'} Metadata does not prove that a binary attachment is stored.</span><input aria-label="Search evidence metadata" style={inputStyle} value={search} onChange={event => setSearch(event.target.value)} disabled={disabled || loading || Boolean(error)} placeholder="Search name, type, collector or review status" />{loading ? <span role="status">Loading evidence metadata...</span> : error ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{error}</div> : visible.length ? <div style={{ display: 'grid', gap: theme.spacing[2], maxHeight: 220, overflowY: 'auto' }}>{visible.map(item => <label key={item.id} style={{ display: 'flex', gap: theme.spacing[2], alignItems: 'flex-start' }}><input type="checkbox" checked={value.includes(item.id)} onChange={() => toggle(item.id)} /><span><strong>{item.name}</strong><br/><small>{item.type} · {item.reviewStatus || 'not reviewed'} · {item.attachmentStatus === 'stored' ? 'stored attachment' : 'metadata/reference only'}</small></span></label>)}</div> : <span>{approvedOnly ? 'No approved evidence metadata is available.' : 'No matching evidence metadata is available.'}</span>}</div>;
}
