import { useEffect, useRef, useState } from 'react';
import { useWorkspace } from '../context/WorkspaceContext';
import { apiCall } from '../lib/api';
import type { Vendor } from '../types/vendor';

export function EsgVendorSelector({ value, onChange, disabled = false }: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const { currentWorkspace } = useWorkspace();
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestSequence = useRef(0);

  useEffect(() => {
    const sequence = ++requestSequence.current;
    const workspaceId = currentWorkspace.id;
    void Promise.resolve().then(() => {
      if (sequence !== requestSequence.current || workspaceId !== currentWorkspace.id) return null;
      setLoading(true);
      setError('');
      setVendors([]);
      return apiCall<{ data: Vendor[] }>('/api/v1/vendors');
    }).then((response) => {
      if (!response) return;
      if (sequence !== requestSequence.current || workspaceId !== currentWorkspace.id) return;
      setVendors(response.data.filter((vendor) => !vendor.archivedAt));
    }).catch((cause) => {
      if (sequence === requestSequence.current && workspaceId === currentWorkspace.id) {
        setError(cause instanceof Error ? cause.message : 'Suppliers are unavailable with current access.');
      }
    }).finally(() => {
      if (sequence === requestSequence.current && workspaceId === currentWorkspace.id) setLoading(false);
    });
    return () => { requestSequence.current += 1; };
  }, [currentWorkspace.id]);

  return <label className="esgEntryWide" htmlFor="esg-supplier-vendorId">
    Supplier *
    {loading ? <span role="status">Loading suppliers...</span> : error ? <span role="alert">{error}</span> : <select id="esg-supplier-vendorId" required value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled || vendors.length === 0}>
      <option value="">{vendors.length ? 'Select an existing supplier...' : 'No active suppliers available'}</option>
      {vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.supplierRef ? `${vendor.supplierRef} · ` : ''}{vendor.name}</option>)}
    </select>}
    <span style={{ fontSize: 12 }}>The review is linked to an existing current-workspace Supplier record. The supplier name is derived by the server.</span>
  </label>;
}
