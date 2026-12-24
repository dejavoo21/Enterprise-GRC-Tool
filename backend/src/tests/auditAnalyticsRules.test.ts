import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAuditAnalytics, buildFrameworkReadiness } from '../services/auditAnalyticsRules.js';
import type {
  AnnualAuditPlanItem,
  AuditEngagementRecord,
  AuditEvidenceRequestRecord,
  AuditFindingRecord,
  AuditTestRecord,
} from '../types/auditManagement.js';

const plan = [
  { id: 'plan-iso', framework: 'ISO 27001', department: 'Security', riskRating: 80, hours: 20 },
  { id: 'plan-soc', framework: 'SOC 2', department: 'Technology', riskRating: 60, hours: 40 },
] as AnnualAuditPlanItem[];
const engagements = [
  { id: 'eng-iso', planItemId: 'plan-iso' },
  { id: 'eng-soc', planItemId: 'plan-soc' },
] as AuditEngagementRecord[];
const findings = [
  { id: 'finding-iso-open', engagementId: 'eng-iso', status: 'open', rootCause: 'Process' },
  { id: 'finding-iso-closed', engagementId: 'eng-iso', status: 'closed', rootCause: 'Technology' },
  { id: 'finding-soc-open', engagementId: 'eng-soc', status: 'open', rootCause: 'Technology' },
  { id: 'finding-unlinked', engagementId: 'eng-missing', status: 'open', rootCause: 'Process' },
] as AuditFindingRecord[];
const evidenceRequests = [
  { id: 'evidence-iso-ready', engagementId: 'eng-iso', status: 'approved' },
  { id: 'evidence-iso-open', engagementId: 'eng-iso', status: 'requested' },
  { id: 'evidence-soc-ready', engagementId: 'eng-soc', status: 'submitted' },
  { id: 'evidence-unlinked', engagementId: 'eng-missing', status: 'approved' },
] as AuditEvidenceRequestRecord[];

test('framework readiness follows persisted plan and engagement relationships', () => {
  const tests = [
    { engagementId: 'eng-iso', testingResult: 'pass', reviewStatus: 'approved', controlId: 'control-1', auditorUserId: 'auditor-1', executedByUserId: 'executor-1', reviewer: 'reviewer-1', reviewDate: '2026-12-16', reviewRationale: 'Independent approval recorded.', conclusion: 'Control operated as designed.', evidence: ['evidence-1'] },
    { engagementId: 'eng-iso', testingResult: 'fail', reviewStatus: 'approved', controlId: 'control-2', auditorUserId: 'auditor-1', executedByUserId: 'executor-2', reviewer: 'reviewer-2', reviewDate: '2026-12-16', reviewRationale: 'Independent approval recorded.', conclusion: 'Control did not operate as designed.', evidence: ['evidence-2'] },
    { engagementId: 'eng-soc', testingResult: 'pass', reviewStatus: 'in_review', controlId: 'control-3', auditorUserId: 'auditor-1', executedByUserId: 'executor-3', reviewer: null, evidence: ['evidence-3'] },
  ] as AuditTestRecord[];
  const result = buildFrameworkReadiness(plan, engagements, findings, evidenceRequests, tests);
  const iso = result.find((item) => item.framework === 'ISO 27001');
  const soc = result.find((item) => item.framework === 'SOC 2');

  assert.equal(iso?.openFindings, 1);
  assert.equal(iso?.readinessPercent, 50);
  assert.equal(iso?.evidenceReadiness, 50);
  assert.equal(soc?.openFindings, 1);
  assert.equal(soc?.readinessPercent, null);
  assert.equal(soc?.evidenceReadiness, 100);
});

test('framework readiness is unavailable without independently approved governed tests', () => {
  const result = buildFrameworkReadiness(plan, engagements, findings, evidenceRequests, [
    { engagementId: 'eng-iso', testingResult: 'pass', reviewStatus: 'approved', controlId: 'control-self', auditorUserId: 'auditor-1', executedByUserId: 'same-user', reviewer: 'same-user', reviewDate: '2026-12-16', reviewRationale: 'Self review is excluded.', conclusion: 'Recorded conclusion.', evidence: ['evidence-self'] },
    { engagementId: 'eng-missing', testingResult: 'pass', reviewStatus: 'approved', controlId: 'control-unlinked', auditorUserId: 'auditor-1', executedByUserId: 'executor-1', reviewer: 'reviewer-1', reviewDate: '2026-12-16', reviewRationale: 'Independent approval recorded.', conclusion: 'Control operated as designed.', evidence: ['evidence-unlinked'] },
  ] as AuditTestRecord[]);

  assert.equal(result.find((item) => item.framework === 'ISO 27001')?.readinessPercent, null);
  assert.equal(result.find((item) => item.framework === 'SOC 2')?.readinessPercent, null);
});

test('framework effectiveness shows approved-test pass rate with its eligible population', () => {
  const eligibleTests = Array.from({ length: 100 }, (_, index) => ({
    engagementId: 'eng-iso',
    testingResult: 'pass',
    reviewStatus: index === 0 ? 'approved' : 'in_review',
    controlId: `control-${index + 1}`,
    auditorUserId: 'auditor-1',
    executedByUserId: `executor-${index + 1}`,
    reviewer: index === 0 ? 'reviewer-1' : null,
    reviewDate: index === 0 ? '2026-12-17' : null,
    reviewRationale: index === 0 ? 'Independent approval recorded.' : null,
    conclusion: index === 0 ? 'Control operated as designed.' : null,
    evidence: [`evidence-${index + 1}`],
  })) as AuditTestRecord[];

  const iso = buildFrameworkReadiness(plan, engagements, findings, evidenceRequests, eligibleTests)
    .find((item) => item.framework === 'ISO 27001');

  assert.equal(iso?.readinessPercent, 100);
  assert.equal(iso?.approvedTests, 1);
  assert.equal(iso?.eligibleTests, 100);
});

test('framework effectiveness keeps the eligible population visible when no tests are approved', () => {
  const iso = buildFrameworkReadiness(plan, engagements, findings, evidenceRequests, [
    { engagementId: 'eng-iso', testingResult: 'pass', reviewStatus: 'in_review', controlId: 'control-1', auditorUserId: 'auditor-1', executedByUserId: 'executor-1', reviewer: null, evidence: ['evidence-1'] },
    { engagementId: 'eng-iso', testingResult: 'fail', reviewStatus: 'rejected', controlId: 'control-2', auditorUserId: 'auditor-1', executedByUserId: 'executor-2', reviewer: 'reviewer-2', evidence: ['evidence-2'] },
  ] as AuditTestRecord[]).find((item) => item.framework === 'ISO 27001');

  assert.equal(iso?.readinessPercent, null);
  assert.equal(iso?.approvedTests, 0);
  assert.equal(iso?.eligibleTests, 2);
});

test('audit analytics do not allocate unlinked findings or fabricate trends', () => {
  const tests = [
    { testingResult: 'pass', reviewStatus: 'approved', controlId: 'control-1', auditorUserId: 'auditor-1', executedByUserId: 'executor-1', reviewer: 'reviewer-1', reviewDate: '2026-12-16', reviewRationale: 'Independent approval recorded.', conclusion: 'Control operated as designed.', evidence: ['evidence-1'] },
    { testingResult: 'exception', reviewStatus: 'approved', controlId: 'control-2', auditorUserId: 'auditor-1', executedByUserId: 'executor-1', reviewer: 'reviewer-1', reviewDate: '2026-12-16', reviewRationale: 'Independent exception review.', conclusion: 'An exception requires remediation.', evidence: ['evidence-2'] },
  ] as AuditTestRecord[];
  const result = buildAuditAnalytics(plan, engagements, findings, tests);

  assert.deepEqual(result.findingsByFramework, [
    { framework: 'ISO 27001', count: 2 },
    { framework: 'SOC 2', count: 1 },
  ]);
  assert.deepEqual(result.findingsByDepartment, [
    { department: 'Security', count: 2 },
    { department: 'Technology', count: 1 },
  ]);
  assert.equal(result.repeatFindings, null);
  assert.deepEqual(result.topRiskAreas, ['Security', 'Technology']);
  assert.deepEqual(result.controlFailureTrends, []);
  assert.equal(result.auditEffectiveness, 50);
  assert.equal(result.approvedTests, 2);
  assert.equal(result.awaitingReviewTests, 0);
  assert.equal(result.legacyTests, 0);
  assert.equal(result.auditorProductivity, 30);
});

test('audit assurance excludes draft, submitted, rejected and unadopted legacy results', () => {
  const tests = [
    { testingResult: 'pass', reviewStatus: 'draft', controlId: 'control-1', auditorUserId: 'auditor-1', executedByUserId: null, reviewer: null, evidence: ['evidence-1'] },
    { testingResult: 'pass', reviewStatus: 'in_review', controlId: 'control-2', auditorUserId: 'auditor-1', executedByUserId: 'executor-1', reviewer: null, evidence: ['evidence-2'] },
    { testingResult: 'pass', reviewStatus: 'rejected', controlId: 'control-3', auditorUserId: 'auditor-1', executedByUserId: 'executor-1', reviewer: 'reviewer-1', evidence: ['evidence-3'] },
    { testingResult: 'pass', reviewStatus: 'approved', controlId: 'control-4', auditorUserId: 'auditor-1', executedByUserId: 'executor-1', reviewer: 'reviewer-1', reviewDate: '2026-12-16', reviewRationale: 'Independent approval recorded.', conclusion: 'Control operated as designed.', evidence: ['evidence-4'] },
    { testingResult: 'fail', reviewStatus: 'approved', controlId: 'control-5', auditorUserId: 'auditor-1', executedByUserId: 'executor-1', reviewer: 'reviewer-1', reviewDate: '2026-12-16', reviewRationale: 'Independent failure review.', conclusion: 'Control did not operate as designed.', evidence: ['evidence-5'] },
    { testingResult: 'pass', reviewStatus: 'approved', controlId: null, auditorUserId: null, executedByUserId: null, reviewer: null },
    { testingResult: 'pass', reviewStatus: 'approved', controlId: 'control-legacy', auditorUserId: 'auditor-1', executedByUserId: null, reviewer: null, evidence: ['evidence-legacy'] },
    { testingResult: 'pass', reviewStatus: 'approved', controlId: 'control-self-reviewed', auditorUserId: 'auditor-1', executedByUserId: 'same-user', reviewer: 'same-user', reviewDate: '2026-12-16', reviewRationale: 'Self review is not independent.', conclusion: 'Recorded conclusion.', evidence: ['evidence-self'] },
  ] as AuditTestRecord[];
  const result = buildAuditAnalytics(plan, engagements, findings, tests);
  assert.equal(result.auditEffectiveness, 50);
  assert.equal(result.approvedTests, 2);
  assert.equal(result.awaitingReviewTests, 3);
  assert.equal(result.legacyTests, 3);
});

test('audit analytics expose unavailable states without recorded source evidence', () => {
  const result = buildAuditAnalytics([], [], [], []);

  assert.equal(result.repeatFindings, null);
  assert.equal(result.auditEffectiveness, null);
  assert.equal(result.auditorProductivity, null);
  assert.deepEqual(result.topRiskAreas, []);
});
