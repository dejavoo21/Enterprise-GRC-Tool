export const RISK_OPERATIONS_TABS = ['overview', 'tracker', 'treatments', 'controls', 'evidence', 'overdue', 'reports'] as const;

export type RiskOperationsTab = typeof RISK_OPERATIONS_TABS[number];

const QUERY_VIEW_TABS: Record<string, RiskOperationsTab> = {
  treatment: 'treatments',
  control: 'controls',
  evidence: 'evidence',
  'audit-blocker': 'tracker',
};

export function resolveRiskOperationsTab(searchParams: URLSearchParams): RiskOperationsTab {
  const requested = searchParams.get('tab');
  if (requested && RISK_OPERATIONS_TABS.includes(requested as RiskOperationsTab)) {
    return requested as RiskOperationsTab;
  }

  const queryView = searchParams.get('type');
  if (queryView && QUERY_VIEW_TABS[queryView]) return QUERY_VIEW_TABS[queryView];

  return searchParams.has('status') || searchParams.has('statusGroup') || searchParams.has('priority') || searchParams.has('priorityGroup') || searchParams.has('source')
    ? 'tracker'
    : 'overview';
}
