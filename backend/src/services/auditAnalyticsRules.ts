import type {
  AnnualAuditPlanItem,
  AuditAnalyticsSummary,
  AuditEngagementRecord,
  AuditEvidenceRequestRecord,
  AuditFindingRecord,
  AuditFrameworkReadiness,
  AuditTestRecord,
} from '../types/auditManagement.js';

function engagementIdsForPlanItems(engagements: AuditEngagementRecord[], planItemIds: Set<string>) {
  return new Set(engagements.filter((item) => planItemIds.has(item.planItemId)).map((item) => item.id));
}

export function buildFrameworkReadiness(
  plan: AnnualAuditPlanItem[],
  engagements: AuditEngagementRecord[],
  findings: AuditFindingRecord[],
  evidenceRequests: AuditEvidenceRequestRecord[],
): AuditFrameworkReadiness[] {
  const frameworks = Array.from(new Set(plan.map((item) => item.framework)));
  return frameworks.map((framework) => {
    const relatedPlan = plan.filter((item) => item.framework === framework);
    const engagementIds = engagementIdsForPlanItems(engagements, new Set(relatedPlan.map((item) => item.id)));
    const relatedFindings = findings.filter((item) => engagementIds.has(item.engagementId));
    const relatedEvidence = evidenceRequests.filter((item) => engagementIds.has(item.engagementId));
    const readinessBase = relatedPlan.length
      ? Math.round(relatedPlan.reduce((sum, item) => sum + item.riskRating, 0) / relatedPlan.length)
      : 60;
    const evidenceReadiness = relatedEvidence.length
      ? Math.round((relatedEvidence.filter((item) => item.status === 'submitted' || item.status === 'approved').length / relatedEvidence.length) * 100)
      : 0;

    return {
      framework,
      readinessPercent: Math.max(30, Math.min(95, 100 - Math.round((100 - readinessBase) * 0.7))),
      openFindings: relatedFindings.filter((item) => item.status !== 'closed').length,
      evidenceReadiness,
    };
  });
}

export function buildAuditAnalytics(
  plan: AnnualAuditPlanItem[],
  engagements: AuditEngagementRecord[],
  findings: AuditFindingRecord[],
  tests: AuditTestRecord[],
): AuditAnalyticsSummary {
  const countFindings = (items: AnnualAuditPlanItem[]) => {
    const engagementIds = engagementIdsForPlanItems(engagements, new Set(items.map((item) => item.id)));
    return findings.filter((item) => engagementIds.has(item.engagementId)).length;
  };

  return {
    findingsByDepartment: Array.from(new Set(plan.map((item) => item.department))).map((department) => ({
      department,
      count: countFindings(plan.filter((item) => item.department === department)),
    })),
    findingsByFramework: Array.from(new Set(plan.map((item) => item.framework))).map((framework) => ({
      framework,
      count: countFindings(plan.filter((item) => item.framework === framework)),
    })),
    repeatFindings: findings.filter((item) => item.rootCause === 'Process').length,
    topRiskAreas: Array.from(new Set(plan.map((item) => item.department))).slice(0, 5),
    controlFailureTrends: [],
    auditEffectiveness: tests.length ? Math.round((tests.filter((item) => item.testingResult === 'pass').length / tests.length) * 100) : 0,
    auditorProductivity: Math.round(plan.reduce((sum, item) => sum + item.hours, 0) / Math.max(plan.length, 1)),
  };
}
