import { generateId, pool, query } from '../db.js';
import type {
  AnnualAuditPlanItem,
  AuditCalendarEvent,
  AuditCommandCenterSummary,
  AuditEngagementRecord,
  AuditEvidenceRequestRecord,
  AuditEvidenceRequestReviewEvent,
  AuditFindingRecord,
  AuditManagementState,
  AuditRecommendationRecord,
  AuditTestRecord,
  AuditTestReviewEvent,
  AuditUniverseEntity,
  AuditWorkpaperRecord,
  AuditWorkpaperReviewEvent,
  AuditorWorkbenchSummary,
  CorrectiveActionRecord,
  FollowUpAuditRecord,
  ThreeLinesView,
  AuditReportingSummary,
} from '../types/auditManagement.js';
import { assertActionCompletion, assertActionSubmissionStatus, assertIndependentVerifier, assertVerificationDecision, closureStates, type VerificationOutcome } from '../services/auditClosureRules.js';
import { buildAuditAnalytics, buildFrameworkReadiness, summarizeAuditTests } from '../services/auditAnalyticsRules.js';
import { recordActivityInTransaction, type RecordActivityInput } from '../services/activityLedger/activityLedger.js';
import { assertWorkpaperDecision, assertWorkpaperSubmission } from '../services/auditWorkpaperRules.js';
import { assertAuditTestDecision, assertAuditTestExecution, AuditTestValidationError, type AuditTestIntake } from '../services/auditTestRules.js';
import type { AuditCorrectiveActionIntake, AuditFindingIntake, AuditRecommendationIntake } from '../services/auditRemediationRules.js';
import { assertEvidenceRequestDecision, assertEvidenceRequestSubmission, AuditEvidenceRequestValidationError, type AuditEvidenceRequestIntake } from '../services/auditEvidenceRequestRules.js';
import type { ReadinessArea, ReadinessItem } from '../types/models.js';
import { matchesAuditEvidenceSubmission, matchesAuditTestSubmission, sameAuditEvidenceReferences } from '../services/auditSubmissionIntegrityRules.js';

export class AuditParentUnavailableError extends Error {
  constructor(parentType: string) {
    super(`${parentType} is unavailable in this workspace.`);
    this.name = 'AuditParentUnavailableError';
  }
}

type RowBase = {
  id: string;
  workspace_id: string;
  created_at: string;
  updated_at: string;
};

type PlanRow = RowBase & {
  audit_id: string;
  audit_name: string;
  audit_type: AnnualAuditPlanItem['auditType'];
  department: string;
  framework: string;
  auditor: string;
  start_date: string;
  end_date: string;
  status: AnnualAuditPlanItem['status'];
  priority: AnnualAuditPlanItem['priority'];
  risk_rating: number;
  budget: number;
  hours: number;
  owner: string;
};

type EngagementRow = RowBase & {
  plan_item_id: string;
  audit_name: string;
  audit_type: AuditEngagementRecord['auditType'];
  objectives: string[] | null;
  scope: string[] | null;
  out_of_scope: string[] | null;
  audit_criteria: string[] | null;
  audit_framework: string;
  risk_areas: string[] | null;
  testing_strategy: string;
  sampling_approach: string;
  lead_auditor: string;
  status: AuditEngagementRecord['status'];
};

type UniverseRow = RowBase & {
  entity_type: AuditUniverseEntity['entityType'];
  name: string;
  owner: string;
  department: string;
  framework: string;
  criticality: AuditUniverseEntity['criticality'];
  readiness_score: number;
  linked_reference: string;
};

type WorkpaperRow = RowBase & {
  engagement_id: string;
  title: string;
  testing_procedures: string[] | null;
  sampling_notes: string;
  evidence_collection: string[] | null;
  notes: string;
  observations: string[] | null;
  attachments: string[] | null;
  reviewer_signoff: string | null;
  created_by_user_id: string | null;
  review_status: AuditWorkpaperRecord['reviewStatus'];
  submitted_by_user_id: string | null;
  submitted_at: string | null;
  reviewed_by_user_id: string | null;
  reviewed_at: string | null;
  review_rationale: string | null;
  version_tag: string;
};

type WorkpaperReviewEventRow = {
  id: string;
  workspace_id: string;
  workpaper_id: string;
  action: AuditWorkpaperReviewEvent['action'];
  from_status: AuditWorkpaperReviewEvent['fromStatus'];
  to_status: AuditWorkpaperReviewEvent['toStatus'];
  actor_user_id: string;
  rationale: string;
  created_at: string;
};

type TestRow = RowBase & {
  engagement_id: string;
  control_tested: string;
  control_id: string | null;
  control_title: string | null;
  control_owner: string;
  test_objective: string | null;
  test_procedure: string | null;
  test_method: AuditTestRecord['testMethod'];
  sampling_approach: string | null;
  sample_reference: string | null;
  auditor_user_id: string | null;
  executed_by_user_id: string | null;
  completed_at: string | null;
  conclusion: string | null;
  testing_result: AuditTestRecord['testingResult'];
  evidence: string[] | null;
  reviewer: string | null;
  review_status: AuditTestRecord['reviewStatus'];
  review_rationale: string | null;
  review_date: string | null;
  notes: string;
};

type TestReviewEventRow={id:string;workspace_id:string;audit_test_id:string;action:AuditTestReviewEvent['action'];from_status:AuditTestReviewEvent['fromStatus'];to_status:AuditTestReviewEvent['toStatus'];actor_user_id:string;testing_result:AuditTestReviewEvent['testingResult'];conclusion_snapshot:string|null;evidence_ids_snapshot:string[]|null;rationale:string;created_at:string};

type FindingRow = RowBase & {
  engagement_id: string;
  finding_id: string;
  title: string;
  description: string;
  root_cause: string;
  risk_level: AuditFindingRecord['riskLevel'];
  business_impact: string;
  owner: string;
  target_date: string;
  status: AuditFindingRecord['status'];
  validation_status: string;
  closure_date: string | null;
};

type RecommendationRow = RowBase & {
  finding_record_id: string;
  recommendation: string;
  owner: string;
  priority: AuditRecommendationRecord['priority'];
  due_date: string;
  status: AuditRecommendationRecord['status'];
  completion_percent: number;
  evidence_of_closure: string[] | null;
};

type ActionRow = RowBase & {
  finding_record_id: string;
  action_title: string;
  owner: string;
  deadline: string;
  dependencies: string[] | null;
  progress_percent: number;
  verification: string;
  closure_status: string;
  evidence_ids: string[] | null; submitted_by_user_id:string|null; submitted_at:string|null;
};

type FollowUpRow = RowBase & {
  finding_record_id: string;
  follow_up_type: FollowUpAuditRecord['followUpType'];
  scheduled_date: string;
  owner: string;
  status: FollowUpAuditRecord['status'];
  corrective_action_id:string|null; verification_reference:string|null; requested_by_user_id:string|null; evidence_ids:string[]|null; verification_method:string|null; decision:string|null; comments:string|null; reviewed_at:string|null;
};

type EvidenceRequestRow = RowBase & {
  engagement_id: string;
  request_title: string;
  owner: string;
  due_date: string;
  status: AuditEvidenceRequestRecord['status'];
  evidence_reuse_count: number;
  linked_evidence: string[] | null;
  submitted_by_user_id:string|null;
  submitted_at:string|null;
  reviewed_by_user_id:string|null;
  reviewed_at:string|null;
  review_rationale:string|null;
};

type EvidenceRequestReviewEventRow={id:string;workspace_id:string;request_id:string;action:AuditEvidenceRequestReviewEvent['action'];from_status:AuditEvidenceRequestReviewEvent['fromStatus'];to_status:AuditEvidenceRequestReviewEvent['toStatus'];actor_user_id:string;evidence_ids_snapshot:string[]|null;rationale:string;created_at:string};

type CalendarRow = {
  id: string;
  workspace_id: string;
  title: string;
  event_type: AuditCalendarEvent['eventType'];
  event_date: string;
  related_audit_id: string | null;
  owner: string;
};

function toArray(value: string[] | null | undefined) {
  return value || [];
}

function mapPlanRow(row: PlanRow): AnnualAuditPlanItem {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    auditId: row.audit_id,
    auditName: row.audit_name,
    auditType: row.audit_type,
    department: row.department,
    framework: row.framework,
    auditor: row.auditor,
    startDate: row.start_date,
    endDate: row.end_date,
    status: row.status,
    priority: row.priority,
    riskRating: row.risk_rating,
    budget: row.budget,
    hours: row.hours,
    owner: row.owner,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapEngagementRow(row: EngagementRow): AuditEngagementRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    planItemId: row.plan_item_id,
    auditName: row.audit_name,
    auditType: row.audit_type,
    objectives: toArray(row.objectives),
    scope: toArray(row.scope),
    outOfScope: toArray(row.out_of_scope),
    auditCriteria: toArray(row.audit_criteria),
    auditFramework: row.audit_framework,
    riskAreas: toArray(row.risk_areas),
    testingStrategy: row.testing_strategy,
    samplingApproach: row.sampling_approach,
    leadAuditor: row.lead_auditor,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapUniverseRow(row: UniverseRow): AuditUniverseEntity {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    entityType: row.entity_type,
    name: row.name,
    owner: row.owner,
    department: row.department,
    framework: row.framework,
    criticality: row.criticality,
    readinessScore: row.readiness_score,
    linkedReference: row.linked_reference,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapWorkpaperRow(row: WorkpaperRow): AuditWorkpaperRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    engagementId: row.engagement_id,
    title: row.title,
    testingProcedures: toArray(row.testing_procedures),
    samplingNotes: row.sampling_notes,
    evidenceCollection: toArray(row.evidence_collection),
    notes: row.notes,
    observations: toArray(row.observations),
    attachments: toArray(row.attachments),
    reviewerSignoff: row.reviewer_signoff,
    createdByUserId: row.created_by_user_id,
    reviewStatus: row.review_status,
    submittedByUserId: row.submitted_by_user_id,
    submittedAt: row.submitted_at,
    reviewedByUserId: row.reviewed_by_user_id,
    reviewedAt: row.reviewed_at,
    reviewRationale: row.review_rationale,
    versionTag: row.version_tag,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapWorkpaperReviewEventRow(row: WorkpaperReviewEventRow): AuditWorkpaperReviewEvent {
  return { id:row.id, workspaceId:row.workspace_id, workpaperId:row.workpaper_id, action:row.action, fromStatus:row.from_status, toStatus:row.to_status, actorUserId:row.actor_user_id, rationale:row.rationale, createdAt:row.created_at };
}

function mapTestRow(row: TestRow): AuditTestRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    engagementId: row.engagement_id,
    controlTested: row.control_tested,
    controlId: row.control_id,
    controlTitle: row.control_title,
    controlOwner: row.control_owner,
    testObjective: row.test_objective,
    testProcedure: row.test_procedure,
    testMethod: row.test_method,
    samplingApproach: row.sampling_approach,
    sampleReference: row.sample_reference,
    auditorUserId: row.auditor_user_id,
    executedByUserId: row.executed_by_user_id,
    completedAt: row.completed_at,
    conclusion: row.conclusion,
    testingResult: row.testing_result,
    evidence: toArray(row.evidence),
    reviewer: row.reviewer,
    reviewStatus: row.review_status,
    reviewRationale: row.review_rationale,
    reviewDate: row.review_date,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapTestReviewEvent(row:TestReviewEventRow):AuditTestReviewEvent{return{id:row.id,workspaceId:row.workspace_id,auditTestId:row.audit_test_id,action:row.action,fromStatus:row.from_status,toStatus:row.to_status,actorUserId:row.actor_user_id,testingResult:row.testing_result,conclusionSnapshot:row.conclusion_snapshot,evidenceIdsSnapshot:row.evidence_ids_snapshot||[],rationale:row.rationale,createdAt:row.created_at};}

function mapFindingRow(row: FindingRow): AuditFindingRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    engagementId: row.engagement_id,
    findingId: row.finding_id,
    title: row.title,
    description: row.description,
    rootCause: row.root_cause,
    riskLevel: row.risk_level,
    businessImpact: row.business_impact,
    owner: row.owner,
    targetDate: row.target_date,
    status: row.status,
    validationStatus: row.validation_status,
    closureDate: row.closure_date,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRecommendationRow(row: RecommendationRow): AuditRecommendationRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    findingRecordId: row.finding_record_id,
    recommendation: row.recommendation,
    owner: row.owner,
    priority: row.priority,
    dueDate: row.due_date,
    status: row.status,
    completionPercent: row.completion_percent,
    evidenceOfClosure: toArray(row.evidence_of_closure),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapActionRow(row: ActionRow): CorrectiveActionRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    findingRecordId: row.finding_record_id,
    actionTitle: row.action_title,
    owner: row.owner,
    deadline: row.deadline,
    dependencies: toArray(row.dependencies),
    progressPercent: row.progress_percent,
    verification: row.verification,
    closureStatus: row.closure_status,
    evidenceIds: toArray(row.evidence_ids), submittedByUserId: row.submitted_by_user_id, submittedAt: row.submitted_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapFollowUpRow(row: FollowUpRow): FollowUpAuditRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    findingRecordId: row.finding_record_id,
    followUpType: row.follow_up_type,
    scheduledDate: row.scheduled_date,
    owner: row.owner,
    status: row.status,
    correctiveActionId:row.corrective_action_id,verificationReference:row.verification_reference,requestedByUserId:row.requested_by_user_id,evidenceIds:toArray(row.evidence_ids),verificationMethod:row.verification_method,decision:row.decision,comments:row.comments,reviewedAt:row.reviewed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapEvidenceRequestRow(row: EvidenceRequestRow): AuditEvidenceRequestRecord {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    engagementId: row.engagement_id,
    requestTitle: row.request_title,
    owner: row.owner,
    dueDate: row.due_date,
    status: row.status,
    evidenceReuseCount: row.evidence_reuse_count,
    linkedEvidence: toArray(row.linked_evidence),
    submittedByUserId:row.submitted_by_user_id,
    submittedAt:row.submitted_at,
    reviewedByUserId:row.reviewed_by_user_id,
    reviewedAt:row.reviewed_at,
    reviewRationale:row.review_rationale,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapEvidenceRequestReviewEvent(row:EvidenceRequestReviewEventRow):AuditEvidenceRequestReviewEvent{return{id:row.id,workspaceId:row.workspace_id,requestId:row.request_id,action:row.action,fromStatus:row.from_status,toStatus:row.to_status,actorUserId:row.actor_user_id,evidenceIdsSnapshot:row.evidence_ids_snapshot||[],rationale:row.rationale,createdAt:row.created_at};}

function mapCalendarRow(row: CalendarRow): AuditCalendarEvent {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    title: row.title,
    eventType: row.event_type,
    eventDate: row.event_date,
    relatedAuditId: row.related_audit_id,
    owner: row.owner,
  };
}

export async function seedAuditManagementData(workspaceId: string): Promise<void> {
  const existing = await query<{ count: string }>('SELECT COUNT(*)::text AS count FROM audit_plan_items WHERE workspace_id = $1', [workspaceId]);
  if (Number(existing.rows[0]?.count || 0) > 0) return;

  const plans = [
    ['AUD-2026-001', 'ISO 27001 Internal Audit', 'internal_audit', 'Security', 'ISO27001', 'Mina Clarke', 12, 18, 'fieldwork', 'high', 81, 24000, 160, 'Chief Audit Executive'],
    ['AUD-2026-002', 'SOC 2 Type II Readiness', 'certification_audit', 'Technology', 'SOC2', 'Ethan Cole', 28, 42, 'planned', 'critical', 88, 32000, 220, 'Audit Manager'],
    ['AUD-2026-003', 'AI Governance Assurance Review', 'ai_audit', 'AI Governance', 'EU AI Act', 'Lina Patel', 3, 16, 'scoping', 'high', 76, 18000, 120, 'GRC Manager'],
    ['AUD-2026-004', 'Supplier Resilience Audit', 'supplier_audit', 'Procurement', 'DORA', 'Grace Nwosu', -40, -25, 'completed', 'medium', 62, 12000, 90, 'Vendor Manager'],
  ] as const;

  for (const [auditId, auditName, auditType, department, framework, auditor, startOffset, endOffset, status, priority, riskRating, budget, hours, owner] of plans) {
    const id = generateId('aplan');
    await query(
      `INSERT INTO audit_plan_items
       (id, workspace_id, audit_id, audit_name, audit_type, department, framework, auditor, start_date, end_date, status, priority, risk_rating, budget, hours, owner)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW() + ($9 || ' days')::interval,NOW() + ($10 || ' days')::interval,$11,$12,$13,$14,$15,$16)`,
      [id, workspaceId, auditId, auditName, auditType, department, framework, auditor, String(startOffset), String(endOffset), status, priority, riskRating, budget, hours, owner],
    );

    const engagementId = generateId('aeng');
    await query(
      `INSERT INTO audit_engagements
       (id, workspace_id, plan_item_id, audit_name, audit_type, objectives, scope, out_of_scope, audit_criteria, audit_framework, risk_areas, testing_strategy, sampling_approach, lead_auditor, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
      [
        engagementId,
        workspaceId,
        id,
        auditName,
        auditType,
        ['Assess control design', 'Evaluate operating effectiveness'],
        ['Controls', 'Evidence', 'Policies'],
        ['Tax systems'],
        [framework, 'Internal Audit Standard'],
        framework,
        ['Access control', 'Change management', 'Vendor oversight'],
        'Risk-based testing',
        'Judgmental sample with control focus',
        auditor,
        status,
      ],
    );

    await query(
      `INSERT INTO audit_calendar_events (id, workspace_id, title, event_type, event_date, related_audit_id, owner)
       VALUES ($1,$2,$3,'milestone',NOW() + ($4 || ' days')::interval,$5,$6)`,
      [generateId('acal'), workspaceId, `${auditName} kickoff`, String(startOffset), auditId, auditor],
    );

    await query(
      `INSERT INTO audit_workpapers
       (id, workspace_id, engagement_id, title, testing_procedures, sampling_notes, evidence_collection, notes, observations, attachments, reviewer_signoff, version_tag)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        generateId('awp'),
        workspaceId,
        engagementId,
        `${auditName} control workpaper`,
        ['Inspect policy', 'Walkthrough process', 'Sample evidence'],
        'Sample size based on critical transactions.',
        ['EVID-001', 'EVID-002'],
        'Initial fieldwork notes recorded.',
        ['Need additional evidence for access reviews'],
        ['workpaper-v1.pdf'],
        status === 'completed' ? 'Chief Audit Executive' : null,
        'v1.0',
      ],
    );

    await query(
      `INSERT INTO audit_tests
       (id, workspace_id, engagement_id, control_tested, control_owner, testing_result, evidence, reviewer, review_date, notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        generateId('atest'),
        workspaceId,
        engagementId,
        'CTRL-001',
        'Security Governance Lead',
        status === 'completed' ? 'pass' : status === 'fieldwork' ? 'exception' : 'observation',
        ['EVID-001'],
        auditor,
        new Date().toISOString(),
        'Testing completed for sampled control population.',
      ],
    );
  }

  const firstEngagement = await query<{ id: string }>('SELECT id FROM audit_engagements WHERE workspace_id = $1 ORDER BY created_at ASC LIMIT 1', [workspaceId]);
  const engagementId = firstEngagement.rows[0]?.id;
  if (engagementId) {
    const findings = [
      ['FND-001', 'Privileged access approvals incomplete', 'Process', 'high', 'Delayed approval evidence creates certification risk.', 'Business Owner', 14, 'open', 'Pending validation'],
      ['FND-002', 'Supplier resilience evidence expired', 'Vendor', 'medium', 'Expired evidence weakens third-party assurance.', 'Vendor Manager', -4, 'overdue', 'Awaiting remediation proof'],
      ['FND-003', 'AI model review cadence inconsistent', 'Governance', 'high', 'AI risk oversight lacks documented review consistency.', 'Responsible AI Lead', 21, 'in_progress', 'Management action underway'],
    ] as const;

    for (const [findingId, title, rootCause, riskLevel, impact, owner, targetOffset, status, validationStatus] of findings) {
      const findingRecordId = generateId('afnd');
      await query(
        `INSERT INTO audit_findings
         (id, workspace_id, engagement_id, finding_id, title, description, root_cause, risk_level, business_impact, owner, target_date, status, validation_status, closure_date)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,NOW() + ($11 || ' days')::interval,$12,$13,$14)`,
        [findingRecordId, workspaceId, engagementId, findingId, title, `${title} identified during audit testing.`, rootCause, riskLevel, impact, owner, String(targetOffset), status, validationStatus, null],
      );

      await query(
        `INSERT INTO audit_recommendations
         (id, workspace_id, finding_record_id, recommendation, owner, priority, due_date, status, completion_percent, evidence_of_closure)
         VALUES ($1,$2,$3,$4,$5,$6,NOW() + ($7 || ' days')::interval,$8,$9,$10)`,
        [generateId('arec'), workspaceId, findingRecordId, `Address ${title.toLowerCase()} through documented remediation.`, owner, riskLevel === 'high' ? 'high' : 'medium', String(targetOffset + 7), status, status === 'in_progress' ? 55 : status === 'overdue' ? 10 : 20, ['EVID-010']],
      );

      await query(
        `INSERT INTO audit_corrective_actions
         (id, workspace_id, finding_record_id, action_title, owner, deadline, dependencies, progress_percent, verification, closure_status)
         VALUES ($1,$2,$3,$4,$5,NOW() + ($6 || ' days')::interval,$7,$8,$9,$10)`,
        [generateId('aact'), workspaceId, findingRecordId, `Remediate ${title.toLowerCase()}`, owner, String(targetOffset), ['Policy update', 'Control evidence'], status === 'in_progress' ? 60 : status === 'overdue' ? 5 : 15, 'Pending internal audit verification', 'Open'],
      );

      await query(
        `INSERT INTO audit_follow_ups
         (id, workspace_id, finding_record_id, follow_up_type, scheduled_date, owner, status)
         VALUES ($1,$2,$3,$4,NOW() + ($5 || ' days')::interval,$6,$7)`,
        [generateId('afup'), workspaceId, findingRecordId, 'remediation_verification', String(targetOffset + 21), owner, 'follow_up'],
      );
    }

    await query(
      `INSERT INTO audit_evidence_requests
       (id, workspace_id, engagement_id, request_title, owner, due_date, status, evidence_reuse_count, linked_evidence)
       VALUES
       ($1,$2,$3,'Access review evidence pack','Control Owner',NOW() + INTERVAL '7 days','requested',2,$4),
       ($5,$2,$3,'Supplier continuity evidence','Vendor Manager',NOW() - INTERVAL '2 days','expired',1,$6),
       ($7,$2,$3,'AI governance meeting minutes','Responsible AI Lead',NOW() + INTERVAL '10 days','submitted',3,$8)`,
      [generateId('aerq'), workspaceId, engagementId, ['EVID-001'], generateId('aerq'), ['EVID-002'], generateId('aerq'), ['EVID-003']],
    );
  }

  const universeSeed = [
    ['business_unit', 'Finance', 'Finance Director', 'Finance', 'SOX', 'high', 72, 'BU-FIN'],
    ['application', 'Identity Platform', 'IT Operations Lead', 'Technology', 'SOC2', 'critical', 68, 'APP-001'],
    ['process', 'User Access Reviews', 'Security Governance Lead', 'Security', 'ISO27001', 'high', 64, 'PROC-001'],
    ['asset', 'Payment Processing Cluster', 'Infrastructure Lead', 'Technology', 'PCI_DSS', 'critical', 71, 'ASSET-001'],
    ['supplier', 'Cloud Hosting Partner', 'Vendor Manager', 'Procurement', 'DORA', 'high', 59, 'VENDOR-001'],
    ['ai_system', 'Customer Support Copilot', 'Responsible AI Lead', 'AI Governance', 'EU AI Act', 'high', 66, 'AI-001'],
  ] as const;

  for (const [entityType, name, owner, department, framework, criticality, readinessScore, linkedReference] of universeSeed) {
    await query(
      `INSERT INTO audit_universe_entities
       (id, workspace_id, entity_type, name, owner, department, framework, criticality, readiness_score, linked_reference)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [generateId('auni'), workspaceId, entityType, name, owner, department, framework, criticality, readinessScore, linkedReference],
    );
  }
}

export async function listAnnualPlan(workspaceId: string) {
  const result = await query<PlanRow>('SELECT * FROM audit_plan_items WHERE workspace_id = $1 ORDER BY start_date', [workspaceId]);
  return result.rows.map(mapPlanRow);
}

export async function listEngagements(workspaceId: string) {
  const result = await query<EngagementRow>('SELECT * FROM audit_engagements WHERE workspace_id = $1 ORDER BY created_at DESC', [workspaceId]);
  return result.rows.map(mapEngagementRow);
}

export async function listUniverse(workspaceId: string) {
  const result = await query<UniverseRow>('SELECT * FROM audit_universe_entities WHERE workspace_id = $1 ORDER BY criticality DESC, name', [workspaceId]);
  return result.rows.map(mapUniverseRow);
}

export async function listWorkpapers(workspaceId: string) {
  const result = await query<WorkpaperRow>('SELECT * FROM audit_workpapers WHERE workspace_id = $1 ORDER BY updated_at DESC', [workspaceId]);
  return result.rows.map(mapWorkpaperRow);
}

export async function listTests(workspaceId: string) {
  const result = await query<TestRow>('SELECT * FROM audit_tests WHERE workspace_id = $1 ORDER BY updated_at DESC', [workspaceId]);
  return result.rows.map(mapTestRow);
}

export async function createAuditTest(workspaceId: string, actorUserId: string, input: AuditTestIntake) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const engagement = (await client.query<{ id:string }>('SELECT id FROM audit_engagements WHERE workspace_id=$1 AND id=$2 FOR KEY SHARE',[workspaceId,input.engagementId])).rows[0];
    if (!engagement) throw new AuditParentUnavailableError('Audit engagement');
    const control = (await client.query<{ id:string; title:string; owner:string }>('SELECT id,title,owner FROM controls WHERE workspace_id=$1 AND id=$2 AND archived_at IS NULL FOR KEY SHARE',[workspaceId,input.controlId])).rows[0];
    if (!control) throw new AuditParentUnavailableError('Control');
    if (input.evidence.length) {
      const evidence = await client.query<{ id:string }>('SELECT id FROM evidence WHERE workspace_id=$1 AND id=ANY($2::uuid[]) FOR KEY SHARE',[workspaceId,input.evidence]);
      if (evidence.rowCount !== input.evidence.length) throw new AuditParentUnavailableError('Evidence');
    }
    const id = generateId('atest');
    const result = await client.query<TestRow>(`INSERT INTO audit_tests
      (id,workspace_id,engagement_id,control_tested,control_id,control_title,control_owner,test_objective,test_procedure,test_method,sampling_approach,sample_reference,auditor_user_id,testing_result,evidence,reviewer,review_status,review_date,notes)
      VALUES($1,$2,$3,$4,$4,$5,$6,$7,$8,$9,$10,$11,$12,'not_tested',$13,NULL,'draft',NULL,$14) RETURNING *`,
      [id,workspaceId,input.engagementId,control.id,control.title,control.owner,input.testObjective,input.testProcedure,input.testMethod,input.samplingApproach,input.sampleReference||null,actorUserId,input.evidence,input.notes]);
    for (const evidenceId of input.evidence) await client.query('INSERT INTO audit_test_evidence_links(workspace_id,audit_test_id,evidence_id,linked_by_user_id) VALUES($1,$2,$3,$4)',[workspaceId,id,evidenceId,actorUserId]);
    await client.query(`INSERT INTO audit_test_review_events(id,workspace_id,audit_test_id,action,from_status,to_status,actor_user_id,testing_result,rationale) VALUES($1,$2,$3,'created',NULL,'draft',$4,NULL,$5)`,[generateId('atre'),workspaceId,id,actorUserId,'Draft fieldwork scope and evidence references recorded.']);
    await client.query('COMMIT');
    return mapTestRow(result.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function submitAuditTestForReview(workspaceId:string,id:string,actorUserId:string,input:{testingResult:Exclude<AuditTestRecord['testingResult'],'not_tested'>;conclusion:string;rationale:string},activity:RecordActivityInput){
  const client=await pool.connect();try{await client.query('BEGIN');const current=(await client.query<TestRow>('SELECT * FROM audit_tests WHERE workspace_id=$1 AND id=$2 FOR UPDATE',[workspaceId,id])).rows[0];if(!current)throw new AuditParentUnavailableError('Audit test');assertAuditTestExecution(current.review_status,current.control_id,current.auditor_user_id);const evidenceLinks=(await client.query<{evidence_id:string}>('SELECT evidence_id FROM audit_test_evidence_links WHERE workspace_id=$1 AND audit_test_id=$2 FOR SHARE',[workspaceId,id])).rows;if(!evidenceLinks.length)throw new AuditTestValidationError('At least one canonical Evidence reference is required before submitting fieldwork.');const evidenceIds=evidenceLinks.map((item)=>item.evidence_id);if(!sameAuditEvidenceReferences(current.evidence,evidenceIds))throw new AuditTestValidationError('Fieldwork Evidence references do not match canonical links. Reconciliation is required.');const updated=(await client.query<TestRow>(`UPDATE audit_tests SET testing_result=$3,conclusion=$4,executed_by_user_id=$5,completed_at=NOW(),review_status='in_review',reviewer=NULL,review_date=NULL,review_rationale=NULL,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *`,[workspaceId,id,input.testingResult,input.conclusion,actorUserId])).rows[0];await client.query(`INSERT INTO audit_test_review_events(id,workspace_id,audit_test_id,action,from_status,to_status,actor_user_id,testing_result,rationale,conclusion_snapshot,evidence_ids_snapshot) VALUES($1,$2,$3,'submitted',$4,'in_review',$5,$6,$7,$8,$9)`,[generateId('atre'),workspaceId,id,current.review_status,actorUserId,input.testingResult,input.rationale,input.conclusion,evidenceIds]);await recordActivityInTransaction(client,{...activity,targetName:updated.control_title||updated.control_tested,newValue:mapTestRow(updated)});await client.query('COMMIT');return mapTestRow(updated);}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}}

export async function decideAuditTestReview(workspaceId:string,id:string,actorUserId:string,decision:'approved'|'rejected',rationale:string,activity:RecordActivityInput){
  const client=await pool.connect();try{await client.query('BEGIN');const current=(await client.query<TestRow>('SELECT * FROM audit_tests WHERE workspace_id=$1 AND id=$2 FOR UPDATE',[workspaceId,id])).rows[0];if(!current)throw new AuditParentUnavailableError('Audit test');assertAuditTestDecision(current.review_status,current.executed_by_user_id,actorUserId);const evidenceIds=(await client.query<{evidence_id:string}>('SELECT evidence_id FROM audit_test_evidence_links WHERE workspace_id=$1 AND audit_test_id=$2 FOR SHARE',[workspaceId,id])).rows.map((item)=>item.evidence_id);const submissions=(await client.query<TestReviewEventRow>(`SELECT e.* FROM audit_test_review_events e JOIN audit_tests t ON t.workspace_id=e.workspace_id AND t.id=e.audit_test_id WHERE e.workspace_id=$1 AND e.audit_test_id=$2 AND e.action='submitted' AND e.to_status='in_review' AND e.from_status IN ('draft','rejected') AND e.created_at=t.completed_at LIMIT 2`,[workspaceId,id])).rows;if(!matchesAuditTestSubmission(current,evidenceIds,submissions))throw new AuditTestValidationError('Fieldwork submission history or canonical Evidence references do not match. Reconciliation is required.');const updated=(await client.query<TestRow>(`UPDATE audit_tests SET review_status=$3,reviewer=$4,review_date=NOW(),review_rationale=$5,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *`,[workspaceId,id,decision,actorUserId,rationale])).rows[0];await client.query(`INSERT INTO audit_test_review_events(id,workspace_id,audit_test_id,action,from_status,to_status,actor_user_id,testing_result,rationale,conclusion_snapshot,evidence_ids_snapshot) VALUES($1,$2,$3,$4,'in_review',$4,$5,$6,$7,$8,$9)`,[generateId('atre'),workspaceId,id,decision,actorUserId,current.testing_result,rationale,current.conclusion,evidenceIds]);await recordActivityInTransaction(client,{...activity,targetName:updated.control_title||updated.control_tested,newValue:mapTestRow(updated)});await client.query('COMMIT');return mapTestRow(updated);}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}}

export async function listAuditTestReviewHistory(workspaceId:string,id:string){return(await query<TestReviewEventRow>('SELECT * FROM audit_test_review_events WHERE workspace_id=$1 AND audit_test_id=$2 ORDER BY created_at DESC',[workspaceId,id])).rows.map(mapTestReviewEvent);}

export async function listFindings(workspaceId: string) {
  const result = await query<FindingRow>('SELECT * FROM audit_findings WHERE workspace_id = $1 ORDER BY target_date, updated_at DESC', [workspaceId]);
  return result.rows.map(mapFindingRow);
}

export async function listRecommendations(workspaceId: string) {
  const result = await query<RecommendationRow>('SELECT * FROM audit_recommendations WHERE workspace_id = $1 ORDER BY due_date, updated_at DESC', [workspaceId]);
  return result.rows.map(mapRecommendationRow);
}

export async function listActions(workspaceId: string) {
  const result = await query<ActionRow>('SELECT * FROM audit_corrective_actions WHERE workspace_id = $1 ORDER BY deadline, updated_at DESC', [workspaceId]);
  return result.rows.map(mapActionRow);
}

export async function listFollowUps(workspaceId: string) {
  const result = await query<FollowUpRow>('SELECT * FROM audit_follow_ups WHERE workspace_id = $1 ORDER BY scheduled_date, updated_at DESC', [workspaceId]);
  return result.rows.map(mapFollowUpRow);
}

export async function listEvidenceRequests(workspaceId: string) {
  const result = await query<EvidenceRequestRow>('SELECT * FROM audit_evidence_requests WHERE workspace_id = $1 ORDER BY due_date, updated_at DESC', [workspaceId]);
  return result.rows.map(mapEvidenceRequestRow);
}

export async function listCalendar(workspaceId: string) {
  const result = await query<CalendarRow>('SELECT * FROM audit_calendar_events WHERE workspace_id = $1 ORDER BY event_date', [workspaceId]);
  return result.rows.map(mapCalendarRow);
}

export async function listReadinessAreas(workspaceId: string, framework?: string): Promise<ReadinessArea[]> {
  const result = await query<{
    id: string;
    workspace_id: string;
    framework: string;
    domain: string;
    score: number;
    status: ReadinessArea['status'];
    created_at: string;
    updated_at: string;
  }>(
    `SELECT id, workspace_id, framework, domain, score, status, created_at, updated_at
     FROM readiness_areas
     WHERE workspace_id = $1 AND ($2::text IS NULL OR framework = $2)
     ORDER BY framework, domain`,
    [workspaceId, framework || null],
  );
  return result.rows.map((row) => ({
    id: row.id,
    workspaceId: row.workspace_id,
    framework: row.framework,
    domain: row.domain,
    score: Number(row.score),
    status: row.status,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  }));
}

export async function listReadinessItems(workspaceId: string, framework?: string): Promise<Array<ReadinessItem & { framework: string; domain: string }>> {
  const result = await query<{
    id: string;
    workspace_id: string;
    area_id: string;
    control_id: string | null;
    risk_id: string | null;
    question: string;
    status: ReadinessItem['status'];
    owner: string;
    due_date: string | null;
    evidence_id: string | null;
    created_at: string;
    updated_at: string;
    framework: string;
    domain: string;
  }>(
    `SELECT ri.id, ri.workspace_id, ri.area_id, ri.control_id, ri.risk_id, ri.question, ri.status,
            ri.owner, ri.due_date, ri.evidence_id, ri.created_at, ri.updated_at, ra.framework, ra.domain
     FROM readiness_items ri
     JOIN readiness_areas ra ON ra.id = ri.area_id AND ra.workspace_id = ri.workspace_id
     WHERE ri.workspace_id = $1 AND ($2::text IS NULL OR ra.framework = $2)
     ORDER BY ri.updated_at DESC, ri.id`,
    [workspaceId, framework || null],
  );
  return result.rows.map((row) => ({
    id: row.id,
    workspaceId: row.workspace_id,
    areaId: row.area_id,
    controlId: row.control_id || undefined,
    riskId: row.risk_id || undefined,
    question: row.question,
    status: row.status,
    owner: row.owner,
    dueDate: row.due_date ? new Date(row.due_date).toISOString() : undefined,
    evidenceId: row.evidence_id || undefined,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    framework: row.framework,
    domain: row.domain,
  }));
}

export async function createAnnualPlanItem(workspaceId: string, input: Partial<AnnualAuditPlanItem>) {
  const result = await query<PlanRow>(
    `INSERT INTO audit_plan_items
     (id, workspace_id, audit_id, audit_name, audit_type, department, framework, auditor, start_date, end_date, status, priority, risk_rating, budget, hours, owner)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
     RETURNING *`,
    [
      generateId('aplan'),
      workspaceId,
      input.auditId || `AUD-${Date.now()}`,
      input.auditName || 'New Audit',
      input.auditType || 'internal_audit',
      input.department || 'Corporate',
      input.framework || 'Custom',
      input.auditor || 'Audit Manager',
      input.startDate || new Date().toISOString(),
      input.endDate || new Date(Date.now() + 7 * 86400000).toISOString(),
      input.status || 'planned',
      input.priority || 'medium',
      input.riskRating ?? 60,
      input.budget ?? 0,
      input.hours ?? 40,
      input.owner || 'Audit Manager',
    ],
  );
  return mapPlanRow(result.rows[0]);
}

export async function createEngagement(workspaceId: string, input: Partial<AuditEngagementRecord>) {
  const result = await query<EngagementRow>(
    `INSERT INTO audit_engagements
     (id, workspace_id, plan_item_id, audit_name, audit_type, objectives, scope, out_of_scope, audit_criteria, audit_framework, risk_areas, testing_strategy, sampling_approach, lead_auditor, status)
     SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15
     FROM audit_plan_items
     WHERE workspace_id = $2 AND id = $3
     RETURNING *`,
    [
      generateId('aeng'),
      workspaceId,
      input.planItemId || '',
      input.auditName || 'New Engagement',
      input.auditType || 'internal_audit',
      input.objectives || [],
      input.scope || [],
      input.outOfScope || [],
      input.auditCriteria || [],
      input.auditFramework || 'Custom',
      input.riskAreas || [],
      input.testingStrategy || 'Risk-based testing',
      input.samplingApproach || 'Focused sample',
      input.leadAuditor || 'Audit Manager',
      input.status || 'scoping',
    ],
  );
  if (!result.rows[0]) throw new AuditParentUnavailableError('Audit plan item');
  return mapEngagementRow(result.rows[0]);
}

export async function createWorkpaper(workspaceId: string, actorUserId: string, input: Partial<AuditWorkpaperRecord>) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const id = generateId('awp');
    const result = await client.query<WorkpaperRow>(
    `INSERT INTO audit_workpapers
     (id, workspace_id, engagement_id, title, testing_procedures, sampling_notes, evidence_collection, notes, observations, attachments, reviewer_signoff, version_tag, created_by_user_id, review_status)
     SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'draft'
     FROM audit_engagements
     WHERE workspace_id = $2 AND id = $3
     RETURNING *`,
    [id, workspaceId, input.engagementId || '', input.title || 'New Workpaper', input.testingProcedures || [], input.samplingNotes || '', input.evidenceCollection || [], input.notes || '', input.observations || [], [], null, input.versionTag || 'v1.0', actorUserId],
    );
    if (!result.rows[0]) throw new AuditParentUnavailableError('Audit engagement');
    await client.query(`INSERT INTO audit_workpaper_review_events(id,workspace_id,workpaper_id,action,from_status,to_status,actor_user_id,rationale) VALUES($1,$2,$3,'created',NULL,'draft',$4,$5)`,[generateId('awpe'),workspaceId,id,actorUserId,'Initial workpaper metadata recorded.']);
    await client.query('COMMIT');
    return mapWorkpaperRow(result.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function submitWorkpaperForReview(workspaceId:string,workpaperId:string,actorUserId:string,rationale:string,activity:RecordActivityInput){
  const client=await pool.connect();try{await client.query('BEGIN');const current=(await client.query<WorkpaperRow>('SELECT * FROM audit_workpapers WHERE workspace_id=$1 AND id=$2 FOR UPDATE',[workspaceId,workpaperId])).rows[0];if(!current)throw new AuditParentUnavailableError('Audit workpaper');assertWorkpaperSubmission(current.review_status,current.created_by_user_id);
    const updated=(await client.query<WorkpaperRow>(`UPDATE audit_workpapers SET review_status='in_review',submitted_by_user_id=$3,submitted_at=NOW(),reviewed_by_user_id=NULL,reviewed_at=NULL,review_rationale=NULL,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *`,[workspaceId,workpaperId,actorUserId])).rows[0];
    await client.query(`INSERT INTO audit_workpaper_review_events(id,workspace_id,workpaper_id,action,from_status,to_status,actor_user_id,rationale) VALUES($1,$2,$3,'submitted',$4,'in_review',$5,$6)`,[generateId('awpe'),workspaceId,workpaperId,current.review_status,actorUserId,rationale]);await recordActivityInTransaction(client,{...activity,targetName:updated.title,newValue:mapWorkpaperRow(updated)});await client.query('COMMIT');return mapWorkpaperRow(updated);
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}}

export async function decideWorkpaperReview(workspaceId:string,workpaperId:string,actorUserId:string,decision:'approved'|'rejected',rationale:string,activity:RecordActivityInput){
  const client=await pool.connect();try{await client.query('BEGIN');const current=(await client.query<WorkpaperRow>('SELECT * FROM audit_workpapers WHERE workspace_id=$1 AND id=$2 FOR UPDATE',[workspaceId,workpaperId])).rows[0];if(!current)throw new AuditParentUnavailableError('Audit workpaper');assertWorkpaperDecision(current.review_status,current.submitted_by_user_id,actorUserId);
    const updated=(await client.query<WorkpaperRow>(`UPDATE audit_workpapers SET review_status=$3,reviewed_by_user_id=$4,reviewed_at=NOW(),review_rationale=$5,reviewer_signoff=CASE WHEN $3='approved' THEN $4 ELSE NULL END,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *`,[workspaceId,workpaperId,decision,actorUserId,rationale])).rows[0];
    await client.query(`INSERT INTO audit_workpaper_review_events(id,workspace_id,workpaper_id,action,from_status,to_status,actor_user_id,rationale) VALUES($1,$2,$3,$4,'in_review',$4,$5,$6)`,[generateId('awpe'),workspaceId,workpaperId,decision,actorUserId,rationale]);await recordActivityInTransaction(client,{...activity,targetName:updated.title,newValue:mapWorkpaperRow(updated)});await client.query('COMMIT');return mapWorkpaperRow(updated);
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}}

export async function listWorkpaperReviewHistory(workspaceId:string,workpaperId:string){const result=await query<WorkpaperReviewEventRow>('SELECT * FROM audit_workpaper_review_events WHERE workspace_id=$1 AND workpaper_id=$2 ORDER BY created_at DESC',[workspaceId,workpaperId]);return result.rows.map(mapWorkpaperReviewEventRow);}

export async function createFinding(workspaceId: string, input: AuditFindingIntake) {
  const result = await query<FindingRow>(
    `INSERT INTO audit_findings
     (id, workspace_id, engagement_id, finding_id, title, description, root_cause, risk_level, business_impact, owner, target_date, status, validation_status, closure_date)
     SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14
     FROM audit_engagements
     WHERE workspace_id = $2 AND id = $3
     RETURNING *`,
    [generateId('afnd'), workspaceId, input.engagementId, input.findingId, input.title, input.description, input.rootCause, input.riskLevel, input.businessImpact, input.owner, input.targetDate, 'open', 'Pending validation', null],
  );
  if (!result.rows[0]) throw new AuditParentUnavailableError('Audit engagement');
  return mapFindingRow(result.rows[0]);
}

export async function createRecommendation(workspaceId: string, input: AuditRecommendationIntake) {
  const result = await query<RecommendationRow>(
    `INSERT INTO audit_recommendations
     (id, workspace_id, finding_record_id, recommendation, owner, priority, due_date, status, completion_percent, evidence_of_closure)
     SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10
     FROM audit_findings
     WHERE workspace_id = $2 AND id = $3
     RETURNING *`,
    [generateId('arec'), workspaceId, input.findingRecordId, input.recommendation, input.owner, input.priority, input.dueDate, 'open', 0, []],
  );
  if (!result.rows[0]) throw new AuditParentUnavailableError('Audit finding');
  return mapRecommendationRow(result.rows[0]);
}

export async function createCorrectiveAction(workspaceId: string, input: AuditCorrectiveActionIntake) {
  const result = await query<ActionRow>(
    `INSERT INTO audit_corrective_actions
     (id, workspace_id, finding_record_id, action_title, owner, deadline, dependencies, progress_percent, verification, closure_status)
     SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10
     FROM audit_findings
     WHERE workspace_id = $2 AND id = $3
     RETURNING *`,
    [generateId('aact'), workspaceId, input.findingRecordId, input.actionTitle, input.owner, input.deadline, input.dependencies, 0, 'Pending verification', 'Open'],
  );
  if (!result.rows[0]) throw new AuditParentUnavailableError('Audit finding');
  return mapActionRow(result.rows[0]);
}

export async function submitCorrectiveActionForVerification(workspaceId:string,actionId:string,actorUserId:string,evidenceIds:string[]){
  assertActionCompletion(evidenceIds); const client=await pool.connect();try{await client.query('BEGIN');
    const action=(await client.query<ActionRow>('SELECT * FROM audit_corrective_actions WHERE workspace_id=$1 AND id=$2 FOR UPDATE',[workspaceId,actionId])).rows[0];if(!action)throw new Error('Corrective action not found in this workspace.');assertActionSubmissionStatus(action.closure_status);
    const evidence=(await client.query('SELECT id FROM evidence WHERE workspace_id=$1 AND id::text=ANY($2::text[])',[workspaceId,evidenceIds])).rows;if(evidence.length!==new Set(evidenceIds).size)throw new Error('One or more evidence records are unavailable in this workspace.');
    await client.query(`UPDATE audit_corrective_actions SET progress_percent=100,verification='Awaiting independent verification',closure_status='Awaiting Verification',evidence_ids=$3::jsonb,submitted_by_user_id=$4,submitted_at=NOW(),updated_at=NOW() WHERE workspace_id=$1 AND id=$2`,[workspaceId,actionId,JSON.stringify(evidenceIds),actorUserId]);
    const reference=`VER-${actionId}`;await client.query(`INSERT INTO audit_follow_ups(id,workspace_id,finding_record_id,follow_up_type,scheduled_date,owner,status,corrective_action_id,verification_reference,requested_by_user_id,evidence_ids) VALUES($1,$2,$3,'remediation_verification',NOW(),$4,'follow_up',$5,$6,$7,$8::jsonb) ON CONFLICT(workspace_id,verification_reference) WHERE verification_reference IS NOT NULL DO UPDATE SET evidence_ids=EXCLUDED.evidence_ids,requested_by_user_id=EXCLUDED.requested_by_user_id,status='follow_up',updated_at=NOW()`,[generateId('afup'),workspaceId,action.finding_record_id,'Independent reviewer',actionId,reference,actorUserId,JSON.stringify(evidenceIds)]);
    await client.query(`UPDATE audit_findings SET status='ready_for_validation',validation_status='Awaiting independent verification',updated_at=NOW() WHERE workspace_id=$1 AND id=$2 AND status<>'closed'`,[workspaceId,action.finding_record_id]);await client.query('COMMIT');return {actionId,verificationReference:reference,status:'awaiting_verification'};
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}}

export async function decideCorrectiveActionVerification(workspaceId:string,actionId:string,actorUserId:string,input:{outcome:VerificationOutcome;method:string;comments:string;evidenceIds:string[]}){
  assertVerificationDecision(input.outcome,input.evidenceIds);const client=await pool.connect();try{await client.query('BEGIN');const action=(await client.query<ActionRow>('SELECT * FROM audit_corrective_actions WHERE workspace_id=$1 AND id=$2 FOR UPDATE',[workspaceId,actionId])).rows[0];if(!action)throw new Error('Corrective action not found in this workspace.');if(action.closure_status!=='Awaiting Verification')throw new Error('Action is not awaiting verification.');assertIndependentVerifier(actorUserId,action.submitted_by_user_id||'');const states=closureStates(input.outcome);
    const evidence=(await client.query('SELECT id FROM evidence WHERE workspace_id=$1 AND id::text=ANY($2::text[])',[workspaceId,input.evidenceIds])).rows;if(evidence.length!==new Set(input.evidenceIds).size)throw new Error('One or more evidence records are unavailable in this workspace.');
    const updated=(await client.query<ActionRow>(`UPDATE audit_corrective_actions SET verification=$3,closure_status=$4,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *`,[workspaceId,actionId,input.outcome.replaceAll('_',' '),states.action])).rows[0];
    await client.query(`UPDATE audit_follow_ups SET status='completed',decision=$3,verification_method=$4,comments=$5,evidence_ids=$6::jsonb,reviewed_at=NOW(),closure_authorised_by=CASE WHEN $3='verified_closed' THEN $7 END,closure_authorised_at=CASE WHEN $3='verified_closed' THEN NOW() END,updated_at=NOW() WHERE workspace_id=$1 AND corrective_action_id=$2 AND status='follow_up'`,[workspaceId,actionId,input.outcome,input.method,input.comments,JSON.stringify(input.evidenceIds),actorUserId]);
    await client.query(`UPDATE audit_findings SET status=$3,validation_status=$4,closure_date=CASE WHEN $3='closed' THEN NOW() ELSE NULL END,updated_at=NOW() WHERE workspace_id=$1 AND id=$2`,[workspaceId,action.finding_record_id,states.finding,states.validation]);await client.query('COMMIT');return mapActionRow(updated);
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}}

export async function createEvidenceRequest(workspaceId:string,actorUserId:string,input:AuditEvidenceRequestIntake){
  const client=await pool.connect();try{await client.query('BEGIN');const evidence=input.linkedEvidence.length?(await client.query<{id:string}>('SELECT id FROM evidence WHERE workspace_id=$1 AND id=ANY($2::uuid[]) FOR KEY SHARE',[workspaceId,input.linkedEvidence])).rows:[];if(evidence.length!==input.linkedEvidence.length)throw new AuditParentUnavailableError('Audit Evidence');
  const result = await client.query<EvidenceRequestRow>(
    `INSERT INTO audit_evidence_requests
     (id, workspace_id, engagement_id, request_title, owner, due_date, status, evidence_reuse_count, linked_evidence)
     SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9
     FROM audit_engagements
     WHERE workspace_id = $2 AND id = $3
     RETURNING *`,
    [generateId('aerq'),workspaceId,input.engagementId,input.requestTitle,input.owner,input.dueDate,'requested',0,input.linkedEvidence],
  );
  if(!result.rows[0])throw new AuditParentUnavailableError('Audit engagement');const created=result.rows[0];for(const evidenceId of input.linkedEvidence)await client.query('INSERT INTO audit_evidence_request_links(workspace_id,request_id,evidence_id,linked_by_user_id) VALUES($1,$2,$3,$4)',[workspaceId,created.id,evidenceId,actorUserId]);await client.query(`INSERT INTO audit_evidence_request_review_events(id,workspace_id,request_id,action,from_status,to_status,actor_user_id,rationale) VALUES($1,$2,$3,'created',NULL,'requested',$4,$5)`,[generateId('aere'),workspaceId,created.id,actorUserId,'Audit Evidence request recorded.']);await client.query('COMMIT');return mapEvidenceRequestRow(created);
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
}

export async function submitEvidenceRequest(workspaceId:string,id:string,actorUserId:string,evidenceIds:string[],rationale:string,activity:RecordActivityInput){const client=await pool.connect();try{await client.query('BEGIN');const current=(await client.query<EvidenceRequestRow>('SELECT * FROM audit_evidence_requests WHERE workspace_id=$1 AND id=$2 FOR UPDATE',[workspaceId,id])).rows[0];if(!current)throw new AuditParentUnavailableError('Audit Evidence request');assertEvidenceRequestSubmission(current.status);const governed=(await client.query<{exists:boolean}>(`SELECT EXISTS(SELECT 1 FROM audit_evidence_request_review_events WHERE workspace_id=$1 AND request_id=$2 AND action='created') AS exists`,[workspaceId,id])).rows[0]?.exists;if(!governed)throw new AuditParentUnavailableError('Governed Audit Evidence request adoption');const records=(await client.query<{id:string}>('SELECT id FROM evidence WHERE workspace_id=$1 AND id=ANY($2::uuid[]) FOR KEY SHARE',[workspaceId,evidenceIds])).rows;if(records.length!==evidenceIds.length)throw new AuditParentUnavailableError('Audit Evidence');await client.query('DELETE FROM audit_evidence_request_links WHERE workspace_id=$1 AND request_id=$2',[workspaceId,id]);for(const evidenceId of evidenceIds)await client.query('INSERT INTO audit_evidence_request_links(workspace_id,request_id,evidence_id,linked_by_user_id) VALUES($1,$2,$3,$4)',[workspaceId,id,evidenceId,actorUserId]);const updated=(await client.query<EvidenceRequestRow>(`UPDATE audit_evidence_requests SET status='submitted',linked_evidence=$3,evidence_reuse_count=$4,submitted_by_user_id=$5,submitted_at=NOW(),reviewed_by_user_id=NULL,reviewed_at=NULL,review_rationale=NULL,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *`,[workspaceId,id,evidenceIds,evidenceIds.length,actorUserId])).rows[0];await client.query(`INSERT INTO audit_evidence_request_review_events(id,workspace_id,request_id,action,from_status,to_status,actor_user_id,rationale,evidence_ids_snapshot) VALUES($1,$2,$3,'submitted','requested','submitted',$4,$5,$6)`,[generateId('aere'),workspaceId,id,actorUserId,rationale,evidenceIds]);await recordActivityInTransaction(client,{...activity,targetName:updated.request_title,newValue:mapEvidenceRequestRow(updated)});await client.query('COMMIT');return mapEvidenceRequestRow(updated);}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}}

export async function decideEvidenceRequest(workspaceId:string,id:string,actorUserId:string,decision:'approved'|'rejected',rationale:string,activity:RecordActivityInput){const client=await pool.connect();try{await client.query('BEGIN');const current=(await client.query<EvidenceRequestRow>('SELECT * FROM audit_evidence_requests WHERE workspace_id=$1 AND id=$2 FOR UPDATE',[workspaceId,id])).rows[0];if(!current)throw new AuditParentUnavailableError('Audit Evidence request');assertEvidenceRequestDecision(current.status,current.submitted_by_user_id,actorUserId);const evidenceIds=(await client.query<{evidence_id:string}>('SELECT evidence_id FROM audit_evidence_request_links WHERE workspace_id=$1 AND request_id=$2 FOR SHARE',[workspaceId,id])).rows.map((item)=>item.evidence_id);const submissions=(await client.query<EvidenceRequestReviewEventRow>(`SELECT e.* FROM audit_evidence_request_review_events e JOIN audit_evidence_requests r ON r.workspace_id=e.workspace_id AND r.id=e.request_id WHERE e.workspace_id=$1 AND e.request_id=$2 AND e.action='submitted' AND e.from_status='requested' AND e.to_status='submitted' AND e.created_at=r.submitted_at LIMIT 2`,[workspaceId,id])).rows;if(!matchesAuditEvidenceSubmission(current,evidenceIds,submissions))throw new AuditEvidenceRequestValidationError('Evidence submission history or canonical Evidence references do not match. Reconciliation is required.');const status=decision==='approved'?'approved':'requested';const updated=(await client.query<EvidenceRequestRow>('UPDATE audit_evidence_requests SET status=$3,reviewed_by_user_id=$4,reviewed_at=NOW(),review_rationale=$5,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *',[workspaceId,id,status,actorUserId,rationale])).rows[0];await client.query(`INSERT INTO audit_evidence_request_review_events(id,workspace_id,request_id,action,from_status,to_status,actor_user_id,rationale,evidence_ids_snapshot) VALUES($1,$2,$3,$4,'submitted',$5,$6,$7,$8)`,[generateId('aere'),workspaceId,id,decision,status,actorUserId,rationale,evidenceIds]);await recordActivityInTransaction(client,{...activity,targetName:updated.request_title,newValue:mapEvidenceRequestRow(updated)});await client.query('COMMIT');return mapEvidenceRequestRow(updated);}catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}}

export async function listEvidenceRequestReviewHistory(workspaceId:string,id:string){return(await query<EvidenceRequestReviewEventRow>('SELECT * FROM audit_evidence_request_review_events WHERE workspace_id=$1 AND request_id=$2 ORDER BY created_at DESC',[workspaceId,id])).rows.map(mapEvidenceRequestReviewEvent);}

export function buildSummary(plan: AnnualAuditPlanItem[], findings: AuditFindingRecord[], tests: AuditTestRecord[], evidenceRequests: AuditEvidenceRequestRecord[]): AuditCommandCenterSummary {
  const now = Date.now();
  const auditsInProgress = plan.filter((item) => ['scoping', 'fieldwork', 'reporting', 'follow_up'].includes(item.status)).length;
  const completedAudits = plan.filter((item) => item.status === 'completed').length;
  const upcomingAudits = plan.filter((item) => new Date(item.startDate).getTime() > now).length;
  const openFindings = findings.filter((item) => item.status !== 'closed').length;
  const overdueFindings = findings.filter((item) => item.status === 'overdue' || new Date(item.targetDate).getTime() < now && item.status !== 'closed').length;
  const assurance = summarizeAuditTests(tests);
  const auditReadiness = assurance.effectiveness ?? 0;
  const controlCoverage = assurance.governed ? Math.round((assurance.approved / assurance.governed) * 100) : 0;
  const evidenceReadiness = evidenceRequests.length ? Math.round((evidenceRequests.filter((item) => item.status === 'submitted' || item.status === 'approved').length / evidenceRequests.length) * 100) : 0;

  return {
    annualAuditPlan: plan.length,
    auditsInProgress,
    upcomingAudits,
    completedAudits,
    openFindings,
    overdueFindings,
    auditReadiness,
    controlCoverage,
    evidenceReadiness,
    approvedTests: assurance.approved,
    awaitingReviewTests: assurance.awaitingReview,
    legacyTests: assurance.legacy,
  };
}

export async function getAuditManagementState(workspaceId: string): Promise<AuditManagementState> {
  const [annualPlan, engagements, auditUniverse, workpapers, tests, findings, recommendations, correctiveActions, followUpAudits, evidenceRequests, calendar] = await Promise.all([
    listAnnualPlan(workspaceId),
    listEngagements(workspaceId),
    listUniverse(workspaceId),
    listWorkpapers(workspaceId),
    listTests(workspaceId),
    listFindings(workspaceId),
    listRecommendations(workspaceId),
    listActions(workspaceId),
    listFollowUps(workspaceId),
    listEvidenceRequests(workspaceId),
    listCalendar(workspaceId),
  ]);

  const summary = buildSummary(annualPlan, findings, tests, evidenceRequests);
  const frameworkReadiness = buildFrameworkReadiness(annualPlan, engagements, findings, evidenceRequests, tests);
  const analytics = buildAuditAnalytics(annualPlan, engagements, findings, tests);
  const threeLines: ThreeLinesView = {
    firstLineOpenActions: correctiveActions.filter((item) => item.closureStatus !== 'Closed').length,
    secondLineOversightReviews: annualPlan.filter((item) => item.auditType === 'regulatory_audit' || item.auditType === 'certification_audit').length,
    thirdLineAudits: annualPlan.filter((item) => item.auditType === 'internal_audit' || item.auditType === 'external_audit').length,
  };
  const workbench: AuditorWorkbenchSummary = {
    assignedAudits: engagements.filter((item) => item.status !== 'completed').length,
    openWorkpapers: workpapers.filter((item) => !item.reviewerSignoff).length,
    pendingReviews: findings.filter((item) => item.validationStatus !== 'Validated').length,
    evidenceRequests: evidenceRequests.filter((item) => item.status === 'requested').length,
    findingsInDraft: findings.filter((item) => item.status === 'open' || item.status === 'in_progress').length,
  };
  const reporting: AuditReportingSummary = {
    availableReports: ['Executive Summary', 'Finding Register', 'Corrective Action Report', 'Framework Readiness'],
    boardPackStatus: 'Not assessed',
    certificationStatus: 'Not assessed',
  };

  return {
    summary,
    annualPlan,
    engagements,
    auditUniverse,
    workpapers,
    tests,
    findings,
    recommendations,
    correctiveActions,
    followUpAudits,
    evidenceRequests,
    calendar,
    frameworkReadiness,
    analytics,
    threeLines,
    workbench,
    reporting,
  };
}
