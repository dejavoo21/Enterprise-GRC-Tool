import { useState, useEffect, useCallback, useRef } from 'react';
import { theme } from '../theme';
import { Button, Modal, PageHeader } from '../components';
import { DataTable } from '../components/DataTable';
import { RelationshipExplorer } from '../components/RelationshipExplorer';
import { useWorkspace } from '../context/WorkspaceContext';
import { useAuth } from '../context/AuthContext';
import { apiCall } from '../lib/api';
import type { Vendor, CreateVendorInput, ApiResponse } from '../types/vendor';
import {
  VENDOR_RISK_LABELS,
  VENDOR_STATUS_LABELS,
  VENDOR_RISK_COLORS,
  VENDOR_STATUS_COLORS,
} from '../types/vendor';

const API_BASE = '/api/v1';

function VendorModal({
  isOpen,
  onClose,
  onSubmit,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: CreateVendorInput) => Promise<void>;
}) {
  const [formData, setFormData] = useState<CreateVendorInput>({
    name: '',
    category: '',
    owner: '',
    riskLevel: 'medium',
    status: 'onboarding',
    nextReviewDate: new Date().toISOString().split('T')[0],
    hasDPA: false,
    regions: [],
    dataTypesProcessed: [],
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submitLock = useRef(false);
  const requestClose = () => {
    if (!isSubmitting && !submitLock.current) onClose();
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target as HTMLInputElement;
    if (type === 'checkbox') {
      setFormData(prev => ({
        ...prev,
        [name]: (e.target as HTMLInputElement).checked,
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        [name]: value,
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLock.current) return;
    submitLock.current = true;
    try {
      setIsSubmitting(true);
      setSubmitError(null);
      await onSubmit(formData);
      setFormData({
        name: '',
        category: '',
        owner: '',
        riskLevel: 'medium',
        status: 'onboarding',
        nextReviewDate: new Date().toISOString().split('T')[0],
        hasDPA: false,
        regions: [],
        dataTypesProcessed: [],
      });
      onClose();
    } catch (cause) {
      setSubmitError(cause instanceof Error ? cause.message : 'Unable to create the vendor.');
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <Modal accessibleDialog isOpen={isOpen} onClose={requestClose} title="Create New Vendor" width="560px">
        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: theme.spacing[4] }}>
          <fieldset
            disabled={isSubmitting}
            aria-busy={isSubmitting}
            style={{ display: 'flex', flexDirection: 'column', gap: theme.spacing[4], margin: 0, padding: 0, border: 0, minWidth: 0 }}
          >
          <div>
            <label htmlFor="vendor-name" style={{ display: 'block', marginBottom: theme.spacing[2], fontWeight: theme.typography.weights.medium }}>
              Vendor Name *
            </label>
            <input
              id="vendor-name"
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              required
              style={{
                width: '100%',
                padding: theme.spacing[2],
                border: `1px solid ${theme.colors.border}`,
                borderRadius: theme.borderRadius.md,
                fontSize: theme.typography.sizes.sm,
              }}
            />
          </div>

          <div>
            <label htmlFor="vendor-category" style={{ display: 'block', marginBottom: theme.spacing[2], fontWeight: theme.typography.weights.medium }}>
              Category *
            </label>
            <input
              id="vendor-category"
              type="text"
              name="category"
              value={formData.category}
              onChange={handleChange}
              required
              placeholder="e.g., Cloud SaaS, Enterprise Software"
              style={{
                width: '100%',
                padding: theme.spacing[2],
                border: `1px solid ${theme.colors.border}`,
                borderRadius: theme.borderRadius.md,
                fontSize: theme.typography.sizes.sm,
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: theme.spacing[3] }}>
            <div>
              <label htmlFor="vendor-owner" style={{ display: 'block', marginBottom: theme.spacing[2], fontWeight: theme.typography.weights.medium }}>
                Owner *
              </label>
              <input
                id="vendor-owner"
                type="text"
                name="owner"
                value={formData.owner}
                onChange={handleChange}
                required
                placeholder="e.g., John Doe"
                style={{
                  width: '100%',
                  padding: theme.spacing[2],
                  border: `1px solid ${theme.colors.border}`,
                  borderRadius: theme.borderRadius.md,
                  fontSize: theme.typography.sizes.sm,
                }}
              />
            </div>

            <div>
              <label htmlFor="vendor-risk-level" style={{ display: 'block', marginBottom: theme.spacing[2], fontWeight: theme.typography.weights.medium }}>
                Risk Level *
              </label>
              <select
                id="vendor-risk-level"
                name="riskLevel"
                value={formData.riskLevel}
                onChange={handleChange}
                style={{
                  width: '100%',
                  padding: theme.spacing[2],
                  border: `1px solid ${theme.colors.border}`,
                  borderRadius: theme.borderRadius.md,
                  fontSize: theme.typography.sizes.sm,
                }}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: theme.spacing[3] }}>
            <div>
              <label htmlFor="vendor-status" style={{ display: 'block', marginBottom: theme.spacing[2], fontWeight: theme.typography.weights.medium }}>
                Status *
              </label>
              <select
                id="vendor-status"
                name="status"
                value={formData.status}
                onChange={handleChange}
                style={{
                  width: '100%',
                  padding: theme.spacing[2],
                  border: `1px solid ${theme.colors.border}`,
                  borderRadius: theme.borderRadius.md,
                  fontSize: theme.typography.sizes.sm,
                }}
              >
                <option value="active">Active</option>
                <option value="onboarding">Onboarding</option>
                <option value="offboarded">Offboarded</option>
              </select>
            </div>

            <div>
              <label htmlFor="vendor-next-review" style={{ display: 'block', marginBottom: theme.spacing[2], fontWeight: theme.typography.weights.medium }}>
                Next Review Date *
              </label>
              <input
                id="vendor-next-review"
                type="date"
                name="nextReviewDate"
                value={formData.nextReviewDate}
                onChange={handleChange}
                required
                style={{
                  width: '100%',
                  padding: theme.spacing[2],
                  border: `1px solid ${theme.colors.border}`,
                  borderRadius: theme.borderRadius.md,
                  fontSize: theme.typography.sizes.sm,
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: theme.spacing[2] }}>
            <input
              type="checkbox"
              name="hasDPA"
              id="hasDPA"
              checked={formData.hasDPA}
              onChange={handleChange}
              style={{ cursor: 'pointer' }}
            />
            <label htmlFor="hasDPA" style={{ cursor: 'pointer', fontSize: theme.typography.sizes.sm }}>
              Has Data Processing Agreement (DPA)
            </label>
          </div>

          <div>
            <label htmlFor="vendor-regions" style={{ display: 'block', marginBottom: theme.spacing[2], fontWeight: theme.typography.weights.medium }}>
              Regions (comma-separated)
            </label>
            <input
              id="vendor-regions"
              type="text"
              name="regions"
              placeholder="e.g., EU, NA, APAC"
              onChange={e => setFormData(prev => ({ ...prev, regions: e.target.value.split(',').map(r => r.trim()).filter(r => r) }))}
              style={{
                width: '100%',
                padding: theme.spacing[2],
                border: `1px solid ${theme.colors.border}`,
                borderRadius: theme.borderRadius.md,
                fontSize: theme.typography.sizes.sm,
              }}
            />
          </div>

          <div>
            <label htmlFor="vendor-data-types" style={{ display: 'block', marginBottom: theme.spacing[2], fontWeight: theme.typography.weights.medium }}>
              Data Types Processed (comma-separated)
            </label>
            <input
              id="vendor-data-types"
              type="text"
              placeholder="e.g., PII, Financial Data"
              onChange={e =>
                setFormData(prev => ({
                  ...prev,
                  dataTypesProcessed: e.target.value.split(',').map(d => d.trim()).filter(d => d),
                }))
              }
              style={{
                width: '100%',
                padding: theme.spacing[2],
                border: `1px solid ${theme.colors.border}`,
                borderRadius: theme.borderRadius.md,
                fontSize: theme.typography.sizes.sm,
              }}
            />
          </div>

          {submitError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{submitError}</div> : null}
          <div style={{ display: 'flex', gap: theme.spacing[3], justifyContent: 'flex-end', marginTop: theme.spacing[4], flexWrap: 'wrap' }}>
            <Button type="button" variant="outline" onClick={requestClose} disabled={isSubmitting}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? 'Creating...' : 'Create Vendor'}
            </Button>
          </div>
          </fieldset>
        </form>
    </Modal>
  );
}

export function Vendors({ onNavigate }: { onNavigate?: (key: string) => void } = {}) {
  const { currentWorkspace } = useWorkspace();
  const { hasPermission } = useAuth();
  const canCreate = hasPermission('Vendors', 'create');
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedVendor, setSelectedVendor] = useState<Vendor | null>(null);
  const fetchVendors = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result: ApiResponse<Vendor[]> = await apiCall(`${API_BASE}/vendors`, {
        headers: { 'X-Workspace-Id': currentWorkspace.id },
      });

      if (result.error) {
        const errorMsg = typeof result.error === 'string' ? result.error : result.error.message;
        throw new Error(errorMsg);
      }

      setVendors(result.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch vendors');
    } finally {
      setLoading(false);
    }
  }, [currentWorkspace.id]);

  useEffect(() => {
    fetchVendors();
  }, [fetchVendors]);

  const handleCreateVendor = async (input: CreateVendorInput) => {
    if (!canCreate) throw new Error('Vendors.create permission is required.');
    const result: ApiResponse<Vendor> = await apiCall(`${API_BASE}/vendors`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Workspace-Id': currentWorkspace.id,
      },
      body: JSON.stringify(input),
    });

    if (result.error) {
      const errorMsg = typeof result.error === 'string' ? result.error : result.error.message;
      throw new Error(errorMsg);
    }

    // Refresh the vendors list
    await fetchVendors();
  };

  const filteredVendors = vendors;

  const summaryStats = {
    total: vendors.length,
    critical: vendors.filter(v => v.riskLevel === 'critical').length,
    active: vendors.filter(v => v.status === 'active').length,
    withDPA: vendors.filter(v => v.hasDPA).length,
  };

  const columns = [
    { key: 'id', header: 'ID', width: '80px' },
    {
      key: 'name',
      header: 'Vendor Name',
      render: (item: Vendor) => (
        <span style={{ fontWeight: theme.typography.weights.medium, color: theme.colors.primary }}>
          {item.name}
        </span>
      ),
    },
    { key: 'category', header: 'Category' },
    { key: 'owner', header: 'Owner' },
    {
      key: 'riskLevel',
      header: 'Risk Level',
      render: (item: Vendor) => {
        const colors = VENDOR_RISK_COLORS[item.riskLevel];
        return (
          <span
            style={{
              padding: `${theme.spacing[1]} ${theme.spacing[3]}`,
              backgroundColor: colors.bg,
              color: colors.text,
              borderRadius: theme.borderRadius.md,
              fontSize: theme.typography.sizes.xs,
              fontWeight: theme.typography.weights.medium,
            }}
          >
            {VENDOR_RISK_LABELS[item.riskLevel]}
          </span>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (item: Vendor) => {
        const colors = VENDOR_STATUS_COLORS[item.status];
        return (
          <span
            style={{
              padding: `${theme.spacing[1]} ${theme.spacing[3]}`,
              backgroundColor: colors.bg,
              color: colors.text,
              borderRadius: theme.borderRadius.md,
              fontSize: theme.typography.sizes.xs,
              fontWeight: theme.typography.weights.medium,
            }}
          >
            {VENDOR_STATUS_LABELS[item.status]}
          </span>
        );
      },
    },
    {
      key: 'nextReviewDate',
      header: 'Next Review',
      render: (item: Vendor) => {
        const reviewDate = new Date(item.nextReviewDate);
        const today = new Date();
        const isOverdue = reviewDate < today;
        return (
          <span
            style={{
              color: isOverdue ? theme.colors.semantic.danger : theme.colors.text.main,
              fontWeight: isOverdue ? theme.typography.weights.medium : 'normal',
            }}
          >
            {reviewDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            {isOverdue ? ' (Overdue)' : ''}
          </span>
        );
      },
    },
    {
      key: 'hasDPA',
      header: 'DPA',
      render: (item: Vendor) => (
        <span style={{ color: item.hasDPA ? theme.colors.semantic.success : theme.colors.text.secondary }}>
          {item.hasDPA ? '✓ Yes' : '✗ No'}
        </span>
      ),
    },
  ];

  if (loading) {
    return (
      <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
        <PageHeader
          title="Third-Party Oversight"
          description="Monitor vendor exposure, review cadence, and contractual coverage across external providers."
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
          Loading vendors...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
        <PageHeader
          title="Third-Party Oversight"
          description="Monitor vendor exposure, review cadence, and contractual coverage across external providers."
        />
        <div
          style={{
            padding: theme.spacing[6],
            backgroundColor: '#FEE2E2',
            border: '1px solid #FECACA',
            borderRadius: theme.borderRadius.lg,
            color: theme.colors.semantic.danger,
            textAlign: 'center',
          }}
        >
          <p style={{ margin: 0, fontWeight: theme.typography.weights.medium }}>Error loading vendors</p>
          <p style={{ margin: `${theme.spacing[2]} 0 0`, fontSize: theme.typography.sizes.sm }}>{error}</p>
          <button
            onClick={fetchVendors}
            style={{
              marginTop: theme.spacing[4],
              padding: `${theme.spacing[2]} ${theme.spacing[4]}`,
              backgroundColor: theme.colors.semantic.danger,
              color: 'white',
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

  return (
    <div style={{ maxWidth: '1400px', margin: '0 auto' }}>
      <PageHeader
        title="Third-Party Oversight"
        description="Monitor vendor exposure, review cadence, and contractual coverage across external providers."
      />

      {/* Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: theme.spacing[4],
          marginBottom: theme.spacing[8],
        }}
      >
        {[
          { label: 'Total Vendors', value: summaryStats.total, color: theme.colors.primary },
          { label: 'Critical Risk', value: summaryStats.critical, color: '#DC2626' },
          { label: 'Active', value: summaryStats.active, color: '#16A34A' },
          { label: 'With DPA', value: summaryStats.withDPA, color: '#2563EB' },
        ].map(stat => (
          <div
            key={stat.label}
            style={{
              padding: theme.spacing[6],
              backgroundColor: 'white',
              border: `1px solid ${theme.colors.border}`,
              borderRadius: theme.borderRadius.lg,
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary, marginBottom: theme.spacing[2] }}>
              {stat.label}
            </div>
            <div style={{ fontSize: '32px', fontWeight: theme.typography.weights.bold, color: stat.color }}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>

      <DataTable
        data={filteredVendors}
        columns={columns}
        searchPlaceholder="Search vendors..."
        primaryAction={canCreate ? {
          label: 'New Vendor',
          onClick: () => { if (canCreate) setIsModalOpen(true); },
        } : undefined}
        onRowClick={setSelectedVendor}
      />

      {selectedVendor ? (
        <div style={{ marginTop: theme.spacing[6], display: 'grid', gap: theme.spacing[4] }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: theme.spacing[3] }}>
            <div><h2 style={{ margin: 0 }}>{selectedVendor.name}</h2><div style={{ color: theme.colors.text.secondary }}>Selected supplier relationship context</div></div>
            <button type="button" onClick={() => setSelectedVendor(null)} style={{ border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md, background: theme.colors.surface, padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Close</button>
          </div>
          <RelationshipExplorer entityType="supplier" entityId={selectedVendor.id} onNavigate={onNavigate} />
        </div>
      ) : null}

      <VendorModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} onSubmit={handleCreateVendor} />
    </div>
  );
}
