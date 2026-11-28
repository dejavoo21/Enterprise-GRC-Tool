import type { IssueRecord, IssueStatus } from '../types/issues';

const TERMINAL_STATUSES = new Set<IssueStatus>(['Resolved', 'Completed', 'Cancelled']);

export type RiskOperationsDomainCount = { label: string; value: number };

export type RiskOperationsMetrics = {
  liveIssues: IssueRecord[];
  criticalCount: number;
  overdueCount: number;
  sourceCount: number;
  domains: RiskOperationsDomainCount[];
  statuses: RiskOperationsDomainCount[];
};

export function deriveRiskOperationsMetrics(issues: IssueRecord[], domainLimit = 8): RiskOperationsMetrics {
  const distinct = new Map<string, IssueRecord>();
  for (const issue of issues) {
    if (!distinct.has(issue.id)) distinct.set(issue.id, issue);
  }

  const liveIssues = [...distinct.values()].filter(issue => !TERMINAL_STATUSES.has(issue.status));
  const counts = new Map<string, number>();
  for (const issue of liveIssues) {
    const domain = issue.domain.trim() || 'Uncategorised';
    counts.set(domain, (counts.get(domain) ?? 0) + 1);
  }

  const ranked = [...counts.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((left, right) => right.value - left.value || left.label.localeCompare(right.label));
  const visibleCount = Math.max(1, domainLimit);
  const domains = ranked.length <= visibleCount
    ? ranked
    : [
        ...ranked.slice(0, visibleCount - 1),
        { label: 'Other', value: ranked.slice(visibleCount - 1).reduce((sum, item) => sum + item.value, 0) },
      ];

  const statusOrder: IssueStatus[] = ['Open', 'In Progress', 'Blocked', 'Awaiting Evidence', 'Awaiting Review', 'Deferred', 'Pending'];
  const statuses = statusOrder
    .map(status => ({ label: status, value: liveIssues.filter(issue => issue.status === status).length }))
    .filter(item => item.value > 0 || ['Open', 'In Progress', 'Blocked', 'Awaiting Evidence'].includes(item.label));

  return {
    liveIssues,
    criticalCount: liveIssues.filter(issue => issue.priority === 'Critical').length,
    overdueCount: liveIssues.filter(issue => issue.isOverdue).length,
    sourceCount: new Set(liveIssues.map(issue => issue.sourceType)).size,
    domains,
    statuses,
  };
}
