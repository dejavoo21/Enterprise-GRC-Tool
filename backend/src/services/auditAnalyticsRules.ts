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
  tests: AuditTestRecord[],
): AuditFrameworkReadiness[] {
  const frameworks = Array.from(new Set(plan.map((item) => item.framework)));
  return frameworks.map((framework) => {
    const relatedPlan = plan.filter((item) => item.framework === framework);
    const engagementIds = engagementIdsForPlanItems(engagements, new Set(relatedPlan.map((item) => item.id)));
    const relatedFindings = findings.filter((item) => engagementIds.has(item.engagementId));
    const relatedEvidence = evidenceRequests.filter((item) => engagementIds.has(item.engagementId));
    const assurance = summarizeAuditTests(tests.filter((item) => engagementIds.has(item.engagementId)));
    const evidenceReadiness = relatedEvidence.length
      ? Math.round((relatedEvidence.filter((item) => item.status === 'submitted' || item.status === 'approved').length / relatedEvidence.length) * 100)
      : 0;

    return {
      framework,
      readinessPercent: assurance.effectiveness,
      approvedTests: assurance.approved,
      eligibleTests: assurance.governed,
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
  const assurance = summarizeAuditTests(tests);
  const countFindings = (items: AnnualAuditPlanItem[]) => {
    const engagementIds = engagementIdsForPlanItems(engagements, new Set(items.map((item) => item.id)));
    return findings.filter((item) => engagementIds.has(item.engagementId)).length;
  };
  const findingsByDepartment = Array.from(new Set(plan.map((item) => item.department))).map((department) => ({
    department,
    count: countFindings(plan.filter((item) => item.department === department)),
  }));

  return {
    findingsByDepartment,
    findingsByFramework: Array.from(new Set(plan.map((item) => item.framework))).map((framework) => ({
      framework,
      count: countFindings(plan.filter((item) => item.framework === framework)),
    })),
    repeatFindings: null,
    topRiskAreas: findingsByDepartment
      .filter((item) => item.count > 0)
      .sort((left, right) => right.count - left.count || left.department.localeCompare(right.department))
      .slice(0, 5)
      .map((item) => item.department),
    controlFailureTrends: [],
    auditEffectiveness: assurance.effectiveness,
    approvedTests: assurance.approved,
    awaitingReviewTests: assurance.awaitingReview,
    legacyTests: assurance.legacy,
    auditorProductivity: plan.length ? Math.round(plan.reduce((sum, item) => sum + item.hours, 0) / plan.length) : null,
  };
}

export function summarizeAuditTests(tests: AuditTestRecord[]) {
  const hasGovernedIntake = (item: AuditTestRecord) => Boolean(
    item.controlId
    && item.auditorUserId
    && item.evidence.length > 0,
  );
  const hasIndependentApproval = (item: AuditTestRecord) => Boolean(
    item.reviewStatus === 'approved'
    && item.testingResult !== 'not_tested'
    && item.conclusion?.trim()
    && item.executedByUserId
    && item.reviewer
    && item.executedByUserId !== item.reviewer
    && item.reviewDate
    && item.reviewRationale?.trim(),
  );
  const isLegacy = (item: AuditTestRecord) => !hasGovernedIntake(item)
    || (item.reviewStatus === 'approved' && !hasIndependentApproval(item));
  const legacyTests = tests.filter(isLegacy);
  const governedTests = tests.filter((item) => !isLegacy(item));
  const approvedTests = governedTests.filter(hasIndependentApproval);
  return {
    approved: approvedTests.length,
    governed: governedTests.length,
    awaitingReview: governedTests.filter((item) => item.reviewStatus !== 'approved' || !item.executedByUserId || !item.reviewer).length,
    legacy: legacyTests.length,
    effectiveness: approvedTests.length
      ? Math.round((approvedTests.filter((item) => item.testingResult === 'pass').length / approvedTests.length) * 100)
      : null,
  };
}
