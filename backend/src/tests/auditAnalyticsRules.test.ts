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
  const result = buildFrameworkReadiness(plan, engagements, findings, evidenceRequests);
  const iso = result.find((item) => item.framework === 'ISO 27001');
  const soc = result.find((item) => item.framework === 'SOC 2');

  assert.equal(iso?.openFindings, 1);
  assert.equal(iso?.evidenceReadiness, 50);
  assert.equal(soc?.openFindings, 1);
  assert.equal(soc?.evidenceReadiness, 100);
});

test('audit analytics do not allocate unlinked findings or fabricate trends', () => {
  const tests = [
    { testingResult: 'pass' },
    { testingResult: 'exception' },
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
  assert.equal(result.auditorProductivity, 30);
});

test('audit analytics expose unavailable states without recorded source evidence', () => {
  const result = buildAuditAnalytics([], [], [], []);

  assert.equal(result.repeatFindings, null);
  assert.equal(result.auditEffectiveness, null);
  assert.equal(result.auditorProductivity, null);
  assert.deepEqual(result.topRiskAreas, []);
});
