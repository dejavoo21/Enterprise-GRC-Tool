import { useEffect, useRef, useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiCall } from '../lib/api';
import { theme } from '../theme';
import type { Control } from '../types/control';
import type { EvidenceItem } from '../types/evidence';
import type { GovernanceDocument } from '../types/governance';

export type PrivacyCanonicalLinkField = 'linkedPolicyIds' | 'linkedControlIds' | 'linkedEvidenceIds';
type LinkOption = { id: string; label: string; detail: string };

const PRIVACY_CANONICAL_LINK_FIELDS: PrivacyCanonicalLinkField[] = ['linkedPolicyIds', 'linkedControlIds', 'linkedEvidenceIds'];
const labels: Record<PrivacyCanonicalLinkField, string> = { linkedPolicyIds: 'Policies', linkedControlIds: 'Controls', linkedEvidenceIds: 'Evidence metadata' };
const emptyOptions = (): Record<PrivacyCanonicalLinkField, LinkOption[]> => ({ linkedPolicyIds: [], linkedControlIds: [], linkedEvidenceIds: [] });
const inputStyle = { width: '100%', padding: theme.spacing[2], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md, font: 'inherit' };
const resultLimit = 20;

const loaders: Record<PrivacyCanonicalLinkField, () => Promise<LinkOption[]>> = {
  linkedPolicyIds: async () => {
    const result = await apiCall<{ data: GovernanceDocument[] }>('/api/v1/governance-documents?docType=policy');
    return result.data.filter(item => item.docType === 'policy').map(item => ({ id: item.id, label: item.title, detail: `${item.owner} · ${item.status}` }));
  },
  linkedControlIds: async () => {
    const result = await apiCall<{ data: Control[] }>('/api/v1/controls');
    return result.data.map(item => ({ id: item.id, label: item.title, detail: `${item.owner} · ${item.status}` }));
  },
  linkedEvidenceIds: async () => {
    const result = await apiCall<{ data: EvidenceItem[] }>('/api/v1/evidence');
    return result.data.map(item => ({ id: item.id, label: item.name, detail: `${item.type} · ${item.reviewStatus || 'not reviewed'} · ${item.attachmentStatus === 'stored' ? 'stored attachment' : 'metadata/reference only'}` }));
  },
};

export function PrivacyCanonicalLinkSelector({ active, value, onChange, disabled = false, fields = PRIVACY_CANONICAL_LINK_FIELDS }: {
  active: boolean;
  value: Record<PrivacyCanonicalLinkField, string[]>;
  onChange: (field: PrivacyCanonicalLinkField, value: string[]) => void;
  disabled?: boolean;
  fields?: PrivacyCanonicalLinkField[];
}) {
  const { currentWorkspace } = useWorkspace();
  const [options, setOptions] = useState<Record<PrivacyCanonicalLinkField, LinkOption[]>>(emptyOptions);
  const [errors, setErrors] = useState<Partial<Record<PrivacyCanonicalLinkField, string>>>({});
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const requestSequence = useRef(0);

  useEffect(() => {
    if (!active) return;
    const sequence = ++requestSequence.current;
    const workspaceId = currentWorkspace.id;
    void Promise.resolve().then(() => {
      if (sequence !== requestSequence.current || workspaceId !== currentWorkspace.id) return null;
      setLoading(true); setErrors({}); setOptions(emptyOptions()); setSearch('');
      return Promise.allSettled(fields.map(field => loaders[field]()));
    }).then(results => {
      if (!results) return;
      if (sequence !== requestSequence.current || workspaceId !== currentWorkspace.id) return;
      const next = emptyOptions();
      const nextErrors: Partial<Record<PrivacyCanonicalLinkField, string>> = {};
      results.forEach((result, index) => { const field = fields[index]; if (result.status === 'fulfilled') next[field] = result.value; else nextErrors[field] = 'Unavailable with current access. Existing selections are retained.'; });
      setOptions(next); setErrors(nextErrors);
    }).finally(() => { if (sequence === requestSequence.current && workspaceId === currentWorkspace.id) setLoading(false); });
    return () => { requestSequence.current += 1; };
  }, [active, currentWorkspace.id, fields]);

  const toggle = (field: PrivacyCanonicalLinkField, id: string) => onChange(field, value[field].includes(id) ? value[field].filter(item => item !== id) : [...value[field], id]);
  const query = search.trim().toLowerCase();

  return <div style={{ display: 'grid', gap: theme.spacing[3] }}>
    <div style={{ padding: theme.spacing[3], background: theme.colors.surfaceHover, borderRadius: theme.borderRadius.md, color: theme.colors.text.secondary, fontSize: theme.typography.sizes.sm }}>Select canonical records already available in this workspace. Evidence metadata does not prove that a binary attachment is stored.</div>
    <label style={{ display: 'grid', gap: theme.spacing[1], fontSize: theme.typography.sizes.sm }}>Search linked records<input aria-label="Search privacy relationships" style={inputStyle} value={search} onChange={event => setSearch(event.target.value)} disabled={disabled || loading} placeholder="Search title, owner, type or status" /></label>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: theme.spacing[3] }}>{fields.map(field => {
      const selected = options[field].filter(item => value[field].includes(item.id));
      const matches = query ? options[field].filter(item => !value[field].includes(item.id) && `${item.label} ${item.detail}`.toLowerCase().includes(query)) : [];
      const visible = [...selected, ...matches.slice(0, Math.max(resultLimit - selected.length, 0))];
      const hiddenMatchCount = Math.max(matches.length - Math.max(resultLimit - selected.length, 0), 0);
      return <section key={field} style={{ display: 'grid', gap: theme.spacing[2], alignContent: 'start', padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2] }}><strong>{labels[field]}</strong><small>{value[field].length} linked</small></div>{loading ? <span role="status">Loading...</span> : errors[field] ? <span role="alert" style={{ color: theme.colors.semantic.danger, fontSize: theme.typography.sizes.xs }}>{errors[field]}</span> : visible.length ? <><div style={{ display: 'grid', gap: theme.spacing[2], maxHeight: 190, overflowY: 'auto' }}>{visible.map(item => <label key={item.id} style={{ display: 'flex', gap: theme.spacing[2], alignItems: 'flex-start' }}><input type="checkbox" checked={value[field].includes(item.id)} onChange={() => toggle(field, item.id)} disabled={disabled} /><span><strong>{item.label}</strong><br/><small>{item.detail}</small></span></label>)}</div>{hiddenMatchCount > 0 ? <small style={{ color: theme.colors.text.secondary }}>Showing the first {resultLimit} results. Refine the search to see {hiddenMatchCount} more.</small> : null}</> : <span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{query ? 'No matching records available.' : `Search to find ${options[field].length} available records.`}</span>}</section>;
    })}</div>
  </div>;
}
