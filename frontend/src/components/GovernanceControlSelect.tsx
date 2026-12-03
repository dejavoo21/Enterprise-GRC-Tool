import { useEffect, useMemo, useRef, useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiCall } from '../lib/api';
import { theme } from '../theme';
import type { Control } from '../types/control';

const inputStyle = { width: '100%', padding: theme.spacing[2], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md, font: 'inherit' };
const MAX_RENDERED_CONTROLS = 100;

export function GovernanceControlSelect({ value, onChange, onSelect, disabled = false, label = 'Canonical control' }: {
  value: string;
  onChange: (value: string) => void;
  onSelect?: (control: Control | null) => void;
  disabled?: boolean;
  label?: string;
}) {
  const { currentWorkspace } = useWorkspace();
  const [controls, setControls] = useState<Control[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const requestSequence = useRef(0);
  const workspaceRef = useRef(currentWorkspace.id);
  const selectionHandlersRef = useRef({ onChange, onSelect });

  useEffect(() => {
    selectionHandlersRef.current = { onChange, onSelect };
  }, [onChange, onSelect]);

  useEffect(() => {
    const sequence = ++requestSequence.current;
    const workspaceId = currentWorkspace.id;
    if (workspaceRef.current !== workspaceId) {
      workspaceRef.current = workspaceId;
      selectionHandlersRef.current.onChange('');
      selectionHandlersRef.current.onSelect?.(null);
    }
    void Promise.resolve().then(() => {
      if (sequence !== requestSequence.current || workspaceId !== currentWorkspace.id) return null;
      setLoading(true); setError(''); setControls([]); setSearch('');
      return apiCall<{ data: Control[] }>('/api/v1/controls');
    }).then(result => {
      if (!result || sequence !== requestSequence.current || workspaceId !== currentWorkspace.id) return;
      setControls(result.data);
    }).catch(reason => {
      if (sequence === requestSequence.current && workspaceId === currentWorkspace.id) setError(reason instanceof Error ? reason.message : 'Controls are unavailable with current access.');
    }).finally(() => { if (sequence === requestSequence.current && workspaceId === currentWorkspace.id) setLoading(false); });
    return () => { requestSequence.current += 1; };
  }, [currentWorkspace.id]);

  const matchingControls = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return controls;
    return controls.filter(control => [control.id, control.title, control.owner, control.status]
      .some(field => String(field || '').toLowerCase().includes(query)));
  }, [controls, search]);
  const renderedControls = useMemo(() => {
    const bounded = matchingControls.slice(0, MAX_RENDERED_CONTROLS);
    const selected = controls.find(control => control.id === value);
    return selected && !bounded.some(control => control.id === selected.id)
      ? [selected, ...bounded.slice(0, MAX_RENDERED_CONTROLS - 1)]
      : bounded;
  }, [controls, matchingControls, value]);

  return <label style={{ display: 'grid', gap: theme.spacing[1], fontSize: theme.typography.sizes.sm }}>{label}
    {loading ? <span role="status">Loading controls...</span> : error ? <span role="alert" style={{ color: theme.colors.semantic.danger }}>{error} Existing selection is retained.</span> : <>
      <input aria-label={`Search ${label.toLowerCase()}`} value={search} onChange={event => setSearch(event.target.value)} disabled={disabled} style={inputStyle} placeholder="Search title, owner, reference or status" />
      <select required value={value} onChange={event => { const nextValue = event.target.value; onChange(nextValue); onSelect?.(controls.find(item => item.id === nextValue) || null); }} disabled={disabled} style={inputStyle}><option value="">Select a control</option>{renderedControls.map(item => <option value={item.id} key={item.id}>{item.title} · {item.owner} · {item.status}</option>)}</select>
      <small>{matchingControls.length} matching · {controls.length} available{matchingControls.length > MAX_RENDERED_CONTROLS ? ` · first ${MAX_RENDERED_CONTROLS} shown; refine your search` : ''}</small>
    </>}
  </label>;
}
