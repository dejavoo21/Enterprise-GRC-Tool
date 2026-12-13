import { generateId, pool, query } from '../db.js';
import { assertDataClassificationTransition, buildPrivacyClassificationDistribution, normalizeDataClassificationRevision, normalizeDataInventoryIntake, type DataClassificationLifecycleStatus } from '../services/privacyClassificationRules.js';
import { normalizePrivacyAuditDecision, normalizePrivacyAuditIntake, PrivacyAuditValidationError, type PrivacyAuditAction } from '../services/privacyAuditRules.js';
import { assessedAverage, assessedPercentage } from '../services/privacyAnalyticsRules.js';
import { normalizePrivacyComplianceAssessment, PrivacyComplianceValidationError, type PrivacyComplianceAssessmentInput } from '../services/privacyComplianceRules.js';
import { normalizePrivacyFrameworkCode, normalizePrivacyFrameworkDecision, PrivacyFrameworkValidationError, type PrivacyFrameworkAction } from '../services/privacyFrameworkRules.js';
import { normalizePrivacyBreachIntake, normalizePrivacyBreachTransition, PrivacyBreachValidationError, type PrivacyBreachLifecycleAction } from '../services/privacyBreachRules.js';
import { deriveEffectiveConsentStatus, normalizeConsentDecision, normalizeConsentIntake, type PrivacyConsentDecisionAction } from '../services/privacyConsentRules.js';
import { assertDpiaDecision, assertDpiaSubmission, normalizeDpiaDraft } from '../services/privacyDpiaRules.js';
import { assertDsarLifecycleTransition, isDsarOperationallyOpen, isDsarOperationallyOverdue, isDsarWithinSla, normalizeDsarIntake, normalizeDsarRejection, type DsarLifecycleAction } from '../services/privacyDsarRules.js';
import { normalizeDataDiscoveryDecision, normalizeDataDiscoveryIntake, PrivacyDiscoveryValidationError, type PrivacyDiscoveryAction } from '../services/privacyDiscoveryRules.js';
import { normalizeDataGovernanceDecision, normalizeDataGovernanceIntake, PrivacyGovernanceValidationError, type PrivacyGovernanceAction } from '../services/privacyGovernanceRules.js';
import { normalizeDataLineageIntake, normalizeDataLineageReview, PrivacyLineageValidationError } from '../services/privacyLineageRules.js';
import { calculateDataQualityScore, normalizeDataQualityDecision, PrivacyQualityValidationError, type PrivacyQualityAction } from '../services/privacyQualityRules.js';
import { normalizePrivacyReportSnapshot } from '../services/privacyReportRules.js';
import { normalizePrivacyRiskDecision, normalizePrivacyRiskIntake, PrivacyRiskValidationError, type PrivacyRiskAction } from '../services/privacyRiskRules.js';
import { normalizeRopaDecision, normalizeRopaIntake, PrivacyRopaValidationError, type PrivacyRopaAction } from '../services/privacyRopaRules.js';
import { normalizeRetentionDecision, normalizeRetentionIntake, PrivacyRetentionValidationError, type PrivacyRetentionAction } from '../services/privacyRetentionRules.js';
import { normalizeThirdPartyPrivacyAssessment, normalizeThirdPartyPrivacyIntake, PrivacyThirdPartyValidationError, type ThirdPartyPrivacyAssessmentAction } from '../services/privacyThirdPartyRules.js';
import { normalizeTransferIntake } from '../services/privacyTransferRules.js';
import { normalizePrivacyTransferDecision, PrivacyTransferDecisionValidationError, type PrivacyTransferDecisionAction } from '../services/privacyTransferDecisionRules.js';
import type {
  ConsentRecord,
  PrivacyConsentDecisionEvent,
  DataDiscoveryRecord,
  DataGovernanceRecord,
  DataInventoryRecord,
  DataClassificationEvent,
  DataLineageRecord,
  DataQualityRecord,
  DataTransferRecord,
  DpiaRecord,
  DsarLifecycleEvent,
  DsarRecord,
  PrivacyAuditRecord,
  PrivacyAuditLifecycleEvent,
  PrivacyBreachRecord,
  PrivacyBreachLifecycleEvent,
  PrivacyClassification,
  PrivacyComplianceProgramRecord,
  PrivacyComplianceAssessmentEvent,
  PrivacyControlRecord,
  PrivacyExecutiveView,
  PrivacyDiscoveryLifecycleEvent,
  PrivacyQualityLifecycleEvent,
  PrivacyGovernanceLifecycleEvent,
  PrivacyLineageReviewEvent,
  PrivacyFrameworkRecord,
  PrivacyFrameworkLifecycleEvent,
  PrivacyReportRecord,
  PrivacyReportType,
  PrivacyRopaLifecycleEvent,
  PrivacyRiskRecord,
  PrivacyRiskLifecycleEvent,
  PrivacyTransferDecisionEvent,
  PrivacyState,
  PrivacyStatus,
  PrivacySummary,
  RetentionRecord,
  PrivacyRetentionDecisionEvent,
  RopaRecord,
  ThirdPartyPrivacyRecord,
  ThirdPartyPrivacyAssessmentEvent,
} from '../types/privacy.js';

type Row = Record<string, unknown>;

const toIso = (value: unknown) => new Date(String(value)).toISOString();
const num = (value: unknown) => Number(value || 0);
const asArray = (value: unknown) => (Array.isArray(value) ? value.map((item) => String(item)) : []);

function mapFramework(row: Row): PrivacyFrameworkRecord {
  return { id: String(row.id), workspaceId: String(row.workspace_id), code: String(row.code), name: String(row.name), status: row.status as PrivacyFrameworkRecord['status'], createdBy: row.created_by ? String(row.created_by) : null, approvedBy: row.approved_by ? String(row.approved_by) : null, approvedAt: row.approved_at ? toIso(row.approved_at) : null, createdAt: toIso(row.created_at), updatedAt: toIso(row.updated_at) };
}
function mapFrameworkEvent(row: Row): PrivacyFrameworkLifecycleEvent {
  return { id: String(row.id), workspaceId: String(row.workspace_id), privacyFrameworkId: String(row.privacy_framework_id), action: row.action as PrivacyFrameworkLifecycleEvent['action'], fromStatus: row.from_status ? row.from_status as PrivacyFrameworkRecord['status'] : null, toStatus: row.to_status as PrivacyFrameworkRecord['status'], actorId: String(row.actor_id), rationale: String(row.rationale), createdAt: toIso(row.created_at) };
}
function mapInventory(row: Row): DataInventoryRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    dataAssetId: String(row.data_asset_id),
    dataAssetName: String(row.data_asset_name),
    businessOwner: String(row.business_owner),
    custodian: String(row.custodian),
    location: String(row.location),
    systemName: String(row.system_name),
    application: String(row.application),
    department: String(row.department),
    country: String(row.country),
    jurisdiction: String(row.jurisdiction),
    dataCategory: String(row.data_category),
    sensitivityLevel: String(row.sensitivity_level),
    classification: row.classification as PrivacyClassification,
    retentionRequirement: String(row.retention_requirement),
    legalBasis: String(row.legal_basis),
    status: row.status as PrivacyStatus,
    classificationRiskScore: num(row.classification_risk_score),
    classificationScope: row.classification_scope ? String(row.classification_scope) : undefined,
    classificationRationale: row.classification_rationale ? String(row.classification_rationale) : undefined,
    linkedPolicyIds: asArray(row.linked_policy_ids),
    linkedControlIds: asArray(row.linked_control_ids),
    linkedEvidenceIds: asArray(row.linked_evidence_ids),
    classificationUpdatedBy: row.classification_updated_by ? String(row.classification_updated_by) : undefined,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapRopa(row: Row): RopaRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    processingActivity: String(row.processing_activity),
    purpose: String(row.purpose),
    legalBasis: String(row.legal_basis),
    dataCategories: asArray(row.data_categories),
    dataSubjects: asArray(row.data_subjects),
    recipients: asArray(row.recipients),
    crossBorderTransfers: asArray(row.cross_border_transfers),
    retentionPeriod: String(row.retention_period),
    securityMeasures: asArray(row.security_measures),
    controllers: asArray(row.controllers),
    processors: asArray(row.processors),
    reviewDate: toIso(row.review_date),
    status: row.status as PrivacyStatus,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapRopaLifecycleEvent(row: Row): PrivacyRopaLifecycleEvent {
  return {
    id: String(row.id), workspaceId: String(row.workspace_id), ropaId: String(row.ropa_id),
    action: row.action as PrivacyRopaAction, fromStatus: row.from_status as PrivacyStatus, toStatus: row.to_status as PrivacyStatus,
    actorId: String(row.actor_id), rationale: String(row.rationale), evidence: asArray(row.evidence), createdAt: toIso(row.created_at),
  };
}
function mapDpia(row: Row): DpiaRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    assessmentName: String(row.assessment_name),
    owner: String(row.owner),
    purpose: String(row.purpose),
    riskRating: row.risk_rating as DpiaRecord['riskRating'],
    likelihood: num(row.likelihood),
    impact: num(row.impact),
    controls: asArray(row.controls),
    residualRisk: num(row.residual_risk),
    approvalStatus: row.approval_status as DpiaRecord['approvalStatus'],
    reviewDate: toIso(row.review_date),
    evidence: asArray(row.evidence),
    linkedRiskIds: asArray(row.linked_risk_ids),
    linkedControlIds: asArray(row.linked_control_ids),
    linkedAssetIds: asArray(row.linked_asset_ids),
    linkedAiSystemIds: asArray(row.linked_ai_system_ids),
    linkedVendorIds: asArray(row.linked_vendor_ids),
    linkedEvidenceIds: asArray(row.linked_evidence_ids),
    createdBy: row.created_by ? String(row.created_by) : undefined,
    submittedBy: row.submitted_by ? String(row.submitted_by) : undefined,
    submittedAt: row.submitted_at ? toIso(row.submitted_at) : undefined,
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : undefined,
    reviewedAt: row.reviewed_at ? toIso(row.reviewed_at) : undefined,
    reviewNotes: row.review_notes ? String(row.review_notes) : undefined,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapRisk(row: Row): PrivacyRiskRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    title: String(row.title),
    category: row.category as PrivacyRiskRecord['category'],
    severity: row.severity as PrivacyRiskRecord['severity'],
    status: row.status as PrivacyRiskRecord['status'],
    owner: String(row.owner),
    riskScore: num(row.risk_score),
    mitigation: String(row.mitigation),
    linkedEnterpriseRiskId: row.linked_enterprise_risk_id ? String(row.linked_enterprise_risk_id) : null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapPrivacyRiskLifecycleEvent(row: Row): PrivacyRiskLifecycleEvent {
  return { id: String(row.id), workspaceId: String(row.workspace_id), privacyRiskId: String(row.privacy_risk_id), action: row.action as PrivacyRiskLifecycleEvent['action'], fromStatus: row.from_status as PrivacyRiskRecord['status'], toStatus: row.to_status as PrivacyRiskRecord['status'], priorRiskScore: num(row.prior_risk_score), riskScore: num(row.risk_score), priorMitigation: String(row.prior_mitigation), mitigation: String(row.mitigation), priorLinkedEnterpriseRiskId: row.prior_linked_enterprise_risk_id ? String(row.prior_linked_enterprise_risk_id) : null, linkedEnterpriseRiskId: row.linked_enterprise_risk_id ? String(row.linked_enterprise_risk_id) : null, actorId: String(row.actor_id), rationale: String(row.rationale), evidence: asArray(row.evidence), createdAt: toIso(row.created_at) };
}
function mapConsent(row: Row): ConsentRecord {
  const expirationDate = row.expiration_date ? toIso(row.expiration_date) : null;
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    consentType: String(row.consent_type),
    purpose: String(row.purpose),
    dataSubject: String(row.data_subject),
    collectionMethod: String(row.collection_method),
    dateCollected: toIso(row.date_collected),
    expirationDate,
    withdrawalDate: row.withdrawal_date ? toIso(row.withdrawal_date) : null,
    status: deriveEffectiveConsentStatus(row.status as ConsentRecord['status'], expirationDate),
    evidence: String(row.evidence),
    consentHistory: asArray(row.consent_history),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapConsentDecisionEvent(row: Row): PrivacyConsentDecisionEvent {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    consentId: String(row.consent_id),
    action: row.action as PrivacyConsentDecisionEvent['action'],
    fromStatus: row.from_status as ConsentRecord['status'],
    toStatus: row.to_status as ConsentRecord['status'],
    priorExpirationDate: row.prior_expiration_date ? toIso(row.prior_expiration_date) : null,
    expirationDate: row.expiration_date ? toIso(row.expiration_date) : null,
    actorId: String(row.actor_id),
    rationale: String(row.rationale),
    evidence: asArray(row.evidence),
    createdAt: toIso(row.created_at),
  };
}
function mapDsar(row: Row): DsarRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    requestId: String(row.request_id),
    requestType: row.request_type as DsarRecord['requestType'],
    dataSubject: String(row.data_subject),
    submissionDate: toIso(row.submission_date),
    dueDate: toIso(row.due_date),
    status: row.status as DsarRecord['status'],
    owner: String(row.owner),
    evidence: asArray(row.evidence),
    completionDate: row.completion_date ? toIso(row.completion_date) : null,
    slaCompliant: Boolean(row.sla_compliant),
    rejectedAt: row.rejected_at ? toIso(row.rejected_at) : null,
    rejectedBy: row.rejected_by ? String(row.rejected_by) : null,
    rejectionRationale: row.rejection_rationale ? String(row.rejection_rationale) : null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapDsarLifecycleEvent(row: Row): DsarLifecycleEvent {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    dsarId: String(row.dsar_id),
    action: row.action as DsarLifecycleEvent['action'],
    fromStatus: String(row.from_status),
    toStatus: String(row.to_status),
    actorId: String(row.actor_id),
    rationale: row.rationale ? String(row.rationale) : null,
    evidence: asArray(row.evidence),
    createdAt: toIso(row.created_at),
  };
}
function mapBreach(row: Row): PrivacyBreachRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    breachType: String(row.breach_type),
    discoveryDate: toIso(row.discovery_date),
    affectedRecords: Number(row.affected_records || 0),
    affectedIndividuals: Number(row.affected_individuals || 0),
    rootCause: String(row.root_cause),
    riskLevel: row.risk_level as PrivacyBreachRecord['riskLevel'],
    regulatorNotificationStatus: row.regulator_notification_status as PrivacyBreachRecord['regulatorNotificationStatus'],
    customerNotificationStatus: row.customer_notification_status as PrivacyBreachRecord['customerNotificationStatus'],
    remediation: String(row.remediation),
    status: row.status as PrivacyBreachRecord['status'],
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapBreachLifecycleEvent(row: Row): PrivacyBreachLifecycleEvent {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    breachId: String(row.breach_id),
    action: row.action as PrivacyBreachLifecycleEvent['action'],
    fromStatus: row.from_status as PrivacyBreachRecord['status'],
    toStatus: row.to_status as PrivacyBreachRecord['status'],
    priorRegulatorNotificationStatus: row.prior_regulator_notification_status as PrivacyBreachRecord['regulatorNotificationStatus'],
    regulatorNotificationStatus: row.regulator_notification_status as PrivacyBreachRecord['regulatorNotificationStatus'],
    priorCustomerNotificationStatus: row.prior_customer_notification_status as PrivacyBreachRecord['customerNotificationStatus'],
    customerNotificationStatus: row.customer_notification_status as PrivacyBreachRecord['customerNotificationStatus'],
    actorId: String(row.actor_id),
    rationale: String(row.rationale),
    evidence: asArray(row.evidence),
    createdAt: toIso(row.created_at),
  };
}
function mapRetention(row: Row): RetentionRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    assetName: String(row.asset_name),
    retentionPeriod: String(row.retention_period),
    legalHold: Boolean(row.legal_hold),
    deletionSchedule: String(row.deletion_schedule),
    archiveStatus: row.archive_status as PrivacyStatus,
    disposalStatus: row.disposal_status as PrivacyStatus,
    reviewDate: toIso(row.review_date),
    violationStatus: row.violation_status as PrivacyStatus,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapRetentionDecisionEvent(row: Row): PrivacyRetentionDecisionEvent {
  return {
    id: String(row.id), workspaceId: String(row.workspace_id), retentionId: String(row.retention_id), action: row.action as PrivacyRetentionDecisionEvent['action'],
    priorLegalHold: Boolean(row.prior_legal_hold), legalHold: Boolean(row.legal_hold), priorArchiveStatus: row.prior_archive_status as PrivacyStatus,
    archiveStatus: row.archive_status as PrivacyStatus, priorDisposalStatus: row.prior_disposal_status as PrivacyStatus, disposalStatus: row.disposal_status as PrivacyStatus,
    priorViolationStatus: row.prior_violation_status as PrivacyStatus, violationStatus: row.violation_status as PrivacyStatus, actorId: String(row.actor_id),
    rationale: String(row.rationale), evidence: asArray(row.evidence), createdAt: toIso(row.created_at),
  };
}
function mapTransfer(row: Row): DataTransferRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    transferName: String(row.transfer_name),
    transferType: row.transfer_type as DataTransferRecord['transferType'],
    transferMechanism: String(row.transfer_mechanism),
    jurisdiction: String(row.jurisdiction),
    sccInPlace: Boolean(row.scc_in_place),
    bcrInPlace: Boolean(row.bcr_in_place),
    transferRiskRating: row.transfer_risk_rating as DataTransferRecord['transferRiskRating'],
    reviewStatus: (row.review_status || 'pending_review') as DataTransferRecord['reviewStatus'],
    reviewDate: toIso(row.review_date),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapTransferDecisionEvent(row: Row): PrivacyTransferDecisionEvent {
  return {
    id: String(row.id), workspaceId: String(row.workspace_id), transferId: String(row.transfer_id), action: row.action as PrivacyTransferDecisionEvent['action'],
    fromStatus: row.from_status as PrivacyTransferDecisionEvent['fromStatus'], toStatus: row.to_status as PrivacyTransferDecisionEvent['toStatus'],
    actorId: String(row.actor_id), rationale: String(row.rationale), evidence: asArray(row.evidence), createdAt: toIso(row.created_at),
  };
}
function mapThirdParty(row: Row): ThirdPartyPrivacyRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    vendorName: String(row.vendor_name),
    role: row.role as ThirdPartyPrivacyRecord['role'],
    privacyAssessmentStatus: row.privacy_assessment_status as PrivacyStatus,
    dataTransferRisk: row.data_transfer_risk as ThirdPartyPrivacyRecord['dataTransferRisk'],
    dpaStatus: row.dpa_status as PrivacyStatus,
    complianceRating: num(row.compliance_rating),
    privacyIncidentCount: Number(row.privacy_incident_count || 0),
    contractClauses: asArray(row.contract_clauses),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapThirdPartyPrivacyAssessmentEvent(row: Row): ThirdPartyPrivacyAssessmentEvent {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    thirdPartyId: String(row.third_party_id),
    action: row.action as ThirdPartyPrivacyAssessmentEvent['action'],
    fromStatus: String(row.from_status),
    toStatus: String(row.to_status),
    priorDpaStatus: String(row.prior_dpa_status),
    dpaStatus: String(row.dpa_status),
    priorComplianceRating: num(row.prior_compliance_rating),
    complianceRating: num(row.compliance_rating),
    priorContractClauses: asArray(row.prior_contract_clauses),
    contractClauses: asArray(row.contract_clauses),
    evidence: asArray(row.evidence),
    actorId: String(row.actor_id),
    rationale: String(row.rationale),
    createdAt: toIso(row.created_at),
  };
}
function mapControl(row: Row): PrivacyControlRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    controlName: String(row.control_name),
    category: row.category as PrivacyControlRecord['category'],
    mappedFrameworks: asArray(row.mapped_frameworks),
    status: row.status as PrivacyStatus,
    evidenceCoveragePercent: num(row.evidence_coverage_percent),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapGovernance(row: Row): DataGovernanceRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    dataDomain: String(row.data_domain),
    dataOwner: String(row.data_owner),
    dataSteward: String(row.data_steward),
    dataCustodian: String(row.data_custodian),
    dataQualityScore: num(row.data_quality_score),
    lifecycleStage: String(row.lifecycle_stage),
    glossaryTerm: String(row.glossary_term),
    status: row.status as PrivacyStatus,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapGovernanceLifecycleEvent(row: Row): PrivacyGovernanceLifecycleEvent {
  return {
    id: String(row.id), workspaceId: String(row.workspace_id), governanceId: String(row.governance_id),
    action: row.action as PrivacyGovernanceLifecycleEvent['action'], fromStatus: row.from_status as PrivacyStatus, toStatus: row.to_status as PrivacyStatus,
    dataOwner: String(row.data_owner), dataSteward: String(row.data_steward), dataCustodian: String(row.data_custodian),
    lifecycleStage: String(row.lifecycle_stage), glossaryTerm: String(row.glossary_term), actorId: String(row.actor_id),
    rationale: String(row.rationale), evidence: asArray(row.evidence), createdAt: toIso(row.created_at),
  };
}
function mapLineage(row: Row): DataLineageRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    lineageName: String(row.lineage_name),
    source: String(row.source),
    transformation: String(row.transformation),
    processing: String(row.processing),
    storage: String(row.storage),
    sharing: String(row.sharing),
    retention: String(row.retention),
    disposal: String(row.disposal),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapLineageReviewEvent(row: Row): PrivacyLineageReviewEvent {
  return {
    id: String(row.id), workspaceId: String(row.workspace_id), lineageId: String(row.lineage_id),
    priorContext: row.prior_context as PrivacyLineageReviewEvent['priorContext'],
    reviewedContext: { lineageName: String(row.lineage_name), source: String(row.source), transformation: String(row.transformation), processing: String(row.processing), storage: String(row.storage), sharing: String(row.sharing), retention: String(row.retention), disposal: String(row.disposal) },
    actorId: String(row.actor_id), rationale: String(row.rationale), evidence: asArray(row.evidence), createdAt: toIso(row.created_at),
  };
}
function mapQuality(row: Row): DataQualityRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    datasetName: String(row.dataset_name),
    completeness: num(row.completeness),
    accuracy: num(row.accuracy),
    consistency: num(row.consistency),
    timeliness: num(row.timeliness),
    validity: num(row.validity),
    uniqueness: num(row.uniqueness),
    qualityScore: num(row.quality_score),
    remediationAction: String(row.remediation_action),
    status: row.status as PrivacyStatus,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapQualityLifecycleEvent(row: Row): PrivacyQualityLifecycleEvent {
  return {
    id: String(row.id), workspaceId: String(row.workspace_id), qualityId: String(row.quality_id), action: row.action as PrivacyQualityLifecycleEvent['action'],
    fromStatus: String(row.from_status), toStatus: String(row.to_status), priorQualityScore: num(row.prior_quality_score), qualityScore: num(row.quality_score),
    completeness: num(row.completeness), accuracy: num(row.accuracy), consistency: num(row.consistency), timeliness: num(row.timeliness), validity: num(row.validity), uniqueness: num(row.uniqueness),
    remediationAction: String(row.remediation_action), actorId: String(row.actor_id), rationale: String(row.rationale), evidence: asArray(row.evidence), createdAt: toIso(row.created_at),
  };
}
function mapDiscovery(row: Row): DataDiscoveryRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    repositoryName: String(row.repository_name),
    repositoryType: row.repository_type as DataDiscoveryRecord['repositoryType'],
    piiLocations: asArray(row.pii_locations),
    sensitiveDataLocations: asArray(row.sensitive_data_locations),
    dataFlowMapping: asArray(row.data_flow_mapping),
    owner: String(row.owner),
    status: row.status as PrivacyStatus,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapDiscoveryLifecycleEvent(row: Row): PrivacyDiscoveryLifecycleEvent {
  return {
    id: String(row.id), workspaceId: String(row.workspace_id), discoveryId: String(row.discovery_id), action: row.action as PrivacyDiscoveryLifecycleEvent['action'],
    fromStatus: String(row.from_status), toStatus: String(row.to_status), piiLocations: asArray(row.pii_locations), sensitiveDataLocations: asArray(row.sensitive_data_locations),
    dataFlowMapping: asArray(row.data_flow_mapping), actorId: String(row.actor_id), rationale: String(row.rationale), evidence: asArray(row.evidence), createdAt: toIso(row.created_at),
  };
}
function mapCompliance(row: Row): PrivacyComplianceProgramRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    frameworkCode: String(row.framework_code),
    frameworkName: String(row.framework_name),
    score: num(row.score),
    targetScore: num(row.target_score),
    gapCount: Number(row.gap_count || 0),
    evidenceCoveragePercent: num(row.evidence_coverage_percent),
    riskExposureScore: num(row.risk_exposure_score),
    controlCoveragePercent: num(row.control_coverage_percent),
    readinessPercent: num(row.readiness_percent),
    status: row.status as PrivacyComplianceProgramRecord['status'],
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapComplianceAssessmentEvent(row: Row): PrivacyComplianceAssessmentEvent {
  return {
    id: String(row.id), workspaceId: String(row.workspace_id), complianceProgramId: String(row.compliance_program_id),
    priorScore: row.prior_score == null ? null : num(row.prior_score), score: num(row.score), targetScore: num(row.target_score), gapCount: Number(row.gap_count || 0),
    evidenceCoveragePercent: num(row.evidence_coverage_percent), riskExposureScore: num(row.risk_exposure_score), controlCoveragePercent: num(row.control_coverage_percent), readinessPercent: num(row.readiness_percent),
    status: row.status as PrivacyComplianceProgramRecord['status'], actorId: String(row.actor_id), rationale: String(row.rationale), evidence: asArray(row.evidence), createdAt: toIso(row.created_at),
  };
}
function mapAudit(row: Row): PrivacyAuditRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    auditName: String(row.audit_name),
    auditType: row.audit_type as PrivacyAuditRecord['auditType'],
    status: row.status as PrivacyAuditRecord['status'],
    findingsCount: Number(row.findings_count || 0),
    recommendationsCount: Number(row.recommendations_count || 0),
    owner: String(row.owner),
    dueDate: toIso(row.due_date),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}
function mapPrivacyAuditLifecycleEvent(row: Row): PrivacyAuditLifecycleEvent {
  return { id: String(row.id), workspaceId: String(row.workspace_id), auditId: String(row.audit_id), action: row.action as PrivacyAuditLifecycleEvent['action'], fromStatus: row.from_status as PrivacyAuditRecord['status'], toStatus: row.to_status as PrivacyAuditRecord['status'], priorFindingsCount: num(row.prior_findings_count), findingsCount: num(row.findings_count), priorRecommendationsCount: num(row.prior_recommendations_count), recommendationsCount: num(row.recommendations_count), actorId: String(row.actor_id), rationale: String(row.rationale), evidence: asArray(row.evidence), createdAt: toIso(row.created_at) };
}
function mapReport(row: Row): PrivacyReportRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    reportType: row.report_type as PrivacyReportType,
    title: String(row.title),
    status: row.status as PrivacyReportRecord['status'],
    generatedBy: String(row.generated_by),
    summary: asArray(row.summary),
    generatedAt: toIso(row.generated_at),
    reportingCenterReportId: row.reporting_center_report_id ? String(row.reporting_center_report_id) : null,
  };
}

async function list<T>(table: string, workspaceId: string, mapper: (row: Row) => T, orderBy: string) {
  const result = await query(`SELECT * FROM ${table} WHERE workspace_id = $1 ORDER BY ${orderBy}`, [workspaceId]);
  return result.rows.map((row) => mapper(row as Row));
}


function calculateClassificationRiskScore(classification: PrivacyClassification) {
  switch (classification) {
    case 'Highly Restricted':
    case 'Special Category Data':
    case 'Protected Health Information':
      return 92;
    case 'Sensitive Personal Data':
    case 'Payment Card Data':
      return 84;
    case 'Personal Data':
    case 'Regulated Data':
    case 'Restricted':
      return 74;
    case 'Confidential':
      return 58;
    case 'Internal':
      return 32;
    default:
      return 10;
  }
}

export async function createDataInventoryRecord(workspaceId: string, input: Partial<DataInventoryRecord>, actorId: string) {
  const reviewed = normalizeDataInventoryIntake(input);
  const score = calculateClassificationRiskScore(reviewed.classification);
  const result = await query(
    `WITH inserted AS (
       INSERT INTO privacy_data_inventory
       (id, workspace_id, data_asset_id, data_asset_name, business_owner, custodian, location, system_name, application, department, country, jurisdiction, data_category, sensitivity_level, classification, retention_requirement, legal_basis, status, classification_risk_score, classification_scope, classification_rationale, linked_policy_ids, linked_control_ids, linked_evidence_ids, classification_updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22::jsonb,$23::jsonb,$24::jsonb,$25::uuid)
       RETURNING *
     ), event AS (
       INSERT INTO privacy_data_classification_events(workspace_id,inventory_id,event_type,actor_id,new_classification,rationale,snapshot)
       SELECT workspace_id,id,'created',$25::uuid,classification,classification_rationale,to_jsonb(inserted) FROM inserted
     ) SELECT * FROM inserted`,
    [generateId('pdi'), workspaceId, reviewed.dataAssetId, reviewed.dataAssetName, reviewed.businessOwner, reviewed.custodian, reviewed.location, reviewed.systemName, reviewed.application, reviewed.department, reviewed.country, reviewed.jurisdiction, reviewed.dataCategory, reviewed.sensitivityLevel, reviewed.classification, reviewed.retentionRequirement, reviewed.legalBasis, reviewed.status, score, reviewed.classificationScope, reviewed.classificationRationale, JSON.stringify(reviewed.linkedPolicyIds), JSON.stringify(reviewed.linkedControlIds), JSON.stringify(reviewed.linkedEvidenceIds), actorId],
  );
  return mapInventory(result.rows[0] as Row);
}

export async function getDataInventoryRecord(workspaceId: string, id: string): Promise<DataInventoryRecord | null> {
  const result = await query(`SELECT * FROM privacy_data_inventory WHERE workspace_id=$1 AND id=$2`, [workspaceId, id]);
  return result.rows[0] ? mapInventory(result.rows[0] as Row) : null;
}

export async function getDataClassificationHistory(workspaceId: string, inventoryId: string): Promise<DataClassificationEvent[]> {
  const result = await query<Row>(
    `SELECT * FROM privacy_data_classification_events WHERE workspace_id=$1 AND inventory_id=$2 ORDER BY created_at DESC`,
    [workspaceId, inventoryId],
  );
  return result.rows.map((row) => ({
    id: String(row.id), workspaceId: String(row.workspace_id), inventoryId: String(row.inventory_id),
    eventType: row.event_type as DataClassificationEvent['eventType'], actorId: String(row.actor_id),
    previousClassification: row.previous_classification ? String(row.previous_classification) : undefined,
    newClassification: row.new_classification as PrivacyClassification, rationale: String(row.rationale),
    snapshot: mapInventory(row.snapshot as Row), createdAt: toIso(row.created_at),
  }));
}

export async function reviseDataClassification(workspaceId: string, id: string, input: Partial<DataInventoryRecord>, actorId: string): Promise<DataInventoryRecord | null> {
  const reviewed = normalizeDataClassificationRevision(input);
  const score = calculateClassificationRiskScore(reviewed.classification);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const previous = await client.query(
      'SELECT * FROM privacy_data_inventory WHERE workspace_id=$1 AND id=$2 FOR UPDATE',
      [workspaceId, id],
    );
    if (!previous.rows[0]) {
      await client.query('ROLLBACK');
      return null;
    }
    assertDataClassificationTransition(
      previous.rows[0].status as DataClassificationLifecycleStatus,
      reviewed.status as DataClassificationLifecycleStatus,
    );
    const updated = await client.query(
      `UPDATE privacy_data_inventory SET
         business_owner=$3,sensitivity_level=$4,classification=$5,status=$6,classification_risk_score=$7,
         classification_scope=$8,classification_rationale=$9,linked_policy_ids=$10::jsonb,
         linked_control_ids=$11::jsonb,linked_evidence_ids=$12::jsonb,classification_updated_by=$13::uuid,updated_at=NOW()
       WHERE workspace_id=$1 AND id=$2 RETURNING *`,
      [workspaceId, id, reviewed.businessOwner, reviewed.sensitivityLevel, reviewed.classification, reviewed.status, score,
        reviewed.classificationScope, reviewed.classificationRationale, JSON.stringify(reviewed.linkedPolicyIds),
        JSON.stringify(reviewed.linkedControlIds), JSON.stringify(reviewed.linkedEvidenceIds), actorId],
    );
    await client.query(
      `INSERT INTO privacy_data_classification_events(workspace_id,inventory_id,event_type,actor_id,previous_classification,new_classification,rationale,snapshot)
       VALUES($1,$2,'revised',$3::uuid,$4,$5,$6,$7::jsonb)`,
      [workspaceId, id, actorId, previous.rows[0].classification, updated.rows[0].classification,
        updated.rows[0].classification_rationale, JSON.stringify(updated.rows[0])],
    );
    await client.query('COMMIT');
    return mapInventory(updated.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
export async function createRopaRecord(workspaceId: string, input: Partial<RopaRecord>) {
  const reviewed = normalizeRopaIntake(input);
  const result = await query(
    `INSERT INTO privacy_ropa
     (id, workspace_id, processing_activity, purpose, legal_basis, data_categories, data_subjects, recipients, cross_border_transfers, retention_period, security_measures, controllers, processors, review_date, status)
     VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb,$9::jsonb,$10,$11::jsonb,$12::jsonb,$13::jsonb,$14,$15)
     RETURNING *`,
    [generateId('ropa'), workspaceId, reviewed.processingActivity, reviewed.purpose, reviewed.legalBasis, JSON.stringify(reviewed.dataCategories), JSON.stringify(reviewed.dataSubjects), JSON.stringify(reviewed.recipients), JSON.stringify(reviewed.crossBorderTransfers), reviewed.retentionPeriod, JSON.stringify(reviewed.securityMeasures), JSON.stringify(reviewed.controllers), JSON.stringify(reviewed.processors), reviewed.reviewDate, reviewed.status],
  );
  return mapRopa(result.rows[0] as Row);
}
export async function transitionRopaRecord(workspaceId: string, id: string, action: PrivacyRopaAction, actorId: string, input: { rationale?: unknown; evidence?: unknown }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM privacy_ropa WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [workspaceId, id]);
    if (!currentResult.rowCount) throw new Error('RoPA record is unavailable in this workspace.');
    const current = mapRopa(currentResult.rows[0] as Row);
    const reviewedActor = String(actorId || '').trim();
    if (!reviewedActor || reviewedActor.length > 200) throw new PrivacyRopaValidationError('A valid RoPA review actor is required.');
    const reviewed = normalizeRopaDecision(current, action, input);
    const result = await client.query('UPDATE privacy_ropa SET status=$3,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *', [workspaceId, id, reviewed.status]);
    await client.query(
      `INSERT INTO privacy_ropa_lifecycle_events(id,workspace_id,ropa_id,action,from_status,to_status,actor_id,rationale,evidence)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`,
      [generateId('ropa_event'), workspaceId, id, action, current.status, reviewed.status, reviewedActor, reviewed.rationale, JSON.stringify(reviewed.evidence)],
    );
    await client.query('COMMIT');
    return mapRopa(result.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function listRopaLifecycleEvents(workspaceId: string, id: string): Promise<PrivacyRopaLifecycleEvent[]> {
  const exists = await query('SELECT 1 FROM privacy_ropa WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  if (!exists.rowCount) throw new Error('RoPA record is unavailable in this workspace.');
  const result = await query('SELECT * FROM privacy_ropa_lifecycle_events WHERE workspace_id=$1 AND ropa_id=$2 ORDER BY created_at DESC,id DESC LIMIT 100', [workspaceId, id]);
  return result.rows.map((row) => mapRopaLifecycleEvent(row as Row));
}
export async function createDpiaRecord(workspaceId: string, input: Partial<DpiaRecord>, actorId: string) {
  const reviewed = normalizeDpiaDraft(input);
  const result = await query(
    `WITH inserted AS (INSERT INTO privacy_dpias
     (id, workspace_id, assessment_name, owner, purpose, risk_rating, likelihood, impact, controls, residual_risk, approval_status, review_date, evidence, linked_risk_ids, linked_control_ids, linked_asset_ids, linked_ai_system_ids, linked_vendor_ids, linked_evidence_ids, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,'draft',$11,$12::jsonb,$13::jsonb,$14::jsonb,$15::jsonb,$16::jsonb,$17::jsonb,$18::jsonb,$19::uuid)
     RETURNING *),
     logged AS (INSERT INTO privacy_dpia_events(workspace_id,dpia_id,event_type,new_status,actor_id)
       SELECT workspace_id,id,'created','draft',$19::uuid FROM inserted WHERE $19::uuid IS NOT NULL)
     SELECT * FROM inserted`,
    [generateId('dpia'), workspaceId, reviewed.assessmentName, reviewed.owner, reviewed.purpose, reviewed.riskRating, reviewed.likelihood, reviewed.impact, JSON.stringify(reviewed.controls), reviewed.residualRisk, reviewed.reviewDate, JSON.stringify(reviewed.evidence), JSON.stringify(reviewed.linkedRiskIds), JSON.stringify(reviewed.linkedControlIds), JSON.stringify(reviewed.linkedAssetIds), JSON.stringify(reviewed.linkedAiSystemIds), JSON.stringify(reviewed.linkedVendorIds), JSON.stringify(reviewed.linkedEvidenceIds), actorId],
  );
  return mapDpia(result.rows[0] as Row);
}

export async function getDpiaById(workspaceId: string, id: string): Promise<DpiaRecord | null> {
  const result = await query('SELECT * FROM privacy_dpias WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  return result.rows[0] ? mapDpia(result.rows[0] as Row) : null;
}

export async function recordDpiaEvent(workspaceId: string, dpiaId: string, eventType: string, actorId: string, previousStatus?: string, newStatus?: string, notes?: string): Promise<void> {
  await query(`INSERT INTO privacy_dpia_events(workspace_id,dpia_id,event_type,previous_status,new_status,notes,actor_id)
    SELECT $1,$2,$3,$4,$5,$6,$7::uuid WHERE EXISTS(SELECT 1 FROM privacy_dpias WHERE workspace_id=$1 AND id=$2)`, [workspaceId,dpiaId,eventType,previousStatus||null,newStatus||null,notes||null,actorId]);
}

export async function getDpiaHistory(workspaceId: string, dpiaId: string) {
  return (await query(`SELECT id,event_type "eventType",previous_status "previousStatus",new_status "newStatus",notes,actor_id "actorId",created_at "createdAt"
    FROM privacy_dpia_events WHERE workspace_id=$1 AND dpia_id=$2 ORDER BY created_at DESC`, [workspaceId, dpiaId])).rows;
}

export async function submitDpia(workspaceId: string, id: string, actorId: string): Promise<DpiaRecord | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query(
      'SELECT * FROM privacy_dpias WHERE workspace_id=$1 AND id=$2 FOR UPDATE',
      [workspaceId, id],
    );
    if (!current.rows[0]) {
      await client.query('ROLLBACK');
      return null;
    }
    const locked = mapDpia(current.rows[0] as Row);
    assertDpiaSubmission(locked.approvalStatus, locked.linkedEvidenceIds);
    const changed = await client.query(
      `UPDATE privacy_dpias SET approval_status='in_review',submitted_by=$3::uuid,submitted_at=NOW(),
         reviewed_by=NULL,reviewed_at=NULL,review_notes=NULL,updated_at=NOW()
       WHERE workspace_id=$1 AND id=$2 RETURNING *`,
      [workspaceId, id, actorId],
    );
    await client.query(
      `INSERT INTO privacy_dpia_events(workspace_id,dpia_id,event_type,previous_status,new_status,actor_id)
       VALUES($1,$2,'submitted',$3,'in_review',$4::uuid)`,
      [workspaceId, id, locked.approvalStatus, actorId],
    );
    await client.query('COMMIT');
    return mapDpia(changed.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function decideDpia(workspaceId: string, id: string, actorId: string, decision: 'approved'|'rejected', notes?: string): Promise<DpiaRecord | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query(
      'SELECT * FROM privacy_dpias WHERE workspace_id=$1 AND id=$2 FOR UPDATE',
      [workspaceId, id],
    );
    if (!current.rows[0]) {
      await client.query('ROLLBACK');
      return null;
    }
    const locked = mapDpia(current.rows[0] as Row);
    assertDpiaDecision(locked.approvalStatus, locked.createdBy, actorId);
    const changed = await client.query(
      `UPDATE privacy_dpias SET approval_status=$3,reviewed_by=$4::uuid,reviewed_at=NOW(),review_notes=$5,updated_at=NOW()
       WHERE workspace_id=$1 AND id=$2 RETURNING *`,
      [workspaceId, id, decision, actorId, notes || null],
    );
    await client.query(
      `INSERT INTO privacy_dpia_events(workspace_id,dpia_id,event_type,previous_status,new_status,notes,actor_id)
       VALUES($1,$2,'review_decision','in_review',$3,$4,$5::uuid)`,
      [workspaceId, id, decision, notes || null, actorId],
    );
    await client.query('COMMIT');
    return mapDpia(changed.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
export async function createPrivacyRiskRecord(workspaceId: string, input: Partial<PrivacyRiskRecord>) {
  const reviewed = normalizePrivacyRiskIntake(input);
  const result = await query(
    `INSERT INTO privacy_risks (id, workspace_id, title, category, severity, status, owner, risk_score, mitigation, linked_enterprise_risk_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [generateId('prrisk'), workspaceId, reviewed.title, reviewed.category, reviewed.severity, reviewed.status, reviewed.owner, reviewed.riskScore, reviewed.mitigation, reviewed.linkedEnterpriseRiskId],
  );
  return mapRisk(result.rows[0] as Row);
}
export async function transitionPrivacyRiskRecord(workspaceId: string, id: string, action: PrivacyRiskAction, actorId: string, input: { riskScore?: unknown; mitigation?: unknown; linkedEnterpriseRiskId?: unknown; rationale?: unknown; evidence?: unknown }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM privacy_risks WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [workspaceId, id]);
    if (!currentResult.rowCount) throw new Error('Privacy risk is unavailable in this workspace.');
    const current = mapRisk(currentResult.rows[0] as Row);
    const reviewedActor = String(actorId || '').trim();
    if (!reviewedActor || reviewedActor.length > 200) throw new PrivacyRiskValidationError('A valid privacy risk actor is required.');
    const reviewed = normalizePrivacyRiskDecision(current, action, input);
    const result = await client.query('UPDATE privacy_risks SET status=$3,risk_score=$4,mitigation=$5,linked_enterprise_risk_id=$6,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *', [workspaceId, id, reviewed.nextStatus, reviewed.riskScore, reviewed.mitigation, reviewed.linkedEnterpriseRiskId]);
    await client.query(`INSERT INTO privacy_risk_lifecycle_events(id,workspace_id,privacy_risk_id,action,from_status,to_status,prior_risk_score,risk_score,prior_mitigation,mitigation,prior_linked_enterprise_risk_id,linked_enterprise_risk_id,actor_id,rationale,evidence) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb)`, [generateId('privacy_risk_event'), workspaceId, id, action, current.status, reviewed.nextStatus, current.riskScore, reviewed.riskScore, current.mitigation, reviewed.mitigation, current.linkedEnterpriseRiskId, reviewed.linkedEnterpriseRiskId, reviewedActor, reviewed.rationale, JSON.stringify(reviewed.evidence)]);
    await client.query('COMMIT'); return mapRisk(result.rows[0] as Row);
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}

export async function listPrivacyRiskLifecycleEvents(workspaceId: string, id: string): Promise<PrivacyRiskLifecycleEvent[]> {
  const exists = await query('SELECT 1 FROM privacy_risks WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  if (!exists.rowCount) throw new Error('Privacy risk is unavailable in this workspace.');
  const result = await query('SELECT * FROM privacy_risk_lifecycle_events WHERE workspace_id=$1 AND privacy_risk_id=$2 ORDER BY created_at DESC,id DESC LIMIT 100', [workspaceId, id]);
  return result.rows.map((row) => mapPrivacyRiskLifecycleEvent(row as Row));
}
export async function createConsentRecord(workspaceId: string, input: Partial<ConsentRecord>) {
  const reviewed = normalizeConsentIntake(input);
  const result = await query(
    `INSERT INTO privacy_consents
     (id, workspace_id, consent_type, purpose, data_subject, collection_method, date_collected, expiration_date, withdrawal_date, status, evidence, consent_history)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb) RETURNING *`,
    [generateId('consent'), workspaceId, reviewed.consentType, reviewed.purpose, reviewed.dataSubject, reviewed.collectionMethod, reviewed.dateCollected, reviewed.expirationDate, reviewed.withdrawalDate, reviewed.status, reviewed.evidence, JSON.stringify(reviewed.consentHistory)],
  );
  return mapConsent(result.rows[0] as Row);
}
export async function decideConsentRecord(
  workspaceId: string,
  id: string,
  action: PrivacyConsentDecisionAction,
  actorId: string,
  input: { expirationDate?: unknown; rationale?: unknown; evidence?: unknown },
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query(
      'SELECT * FROM privacy_consents WHERE workspace_id=$1 AND id=$2 FOR UPDATE',
      [workspaceId, id],
    );
    if (!currentResult.rowCount) throw new Error('Consent record is unavailable in this workspace.');
    const current = mapConsent(currentResult.rows[0] as Row);
    const reviewedActor = String(actorId || '').trim();
    if (!reviewedActor || reviewedActor.length > 200) throw new Error('A valid consent decision actor is required.');
    const reviewed = normalizeConsentDecision(current, action, input);
    const decidedAt = new Date().toISOString();
    const historyEntry = `${action === 'withdraw' ? 'Withdrawn' : 'Renewed'} ${decidedAt}: ${reviewed.rationale}`;
    const result = await client.query(
      `UPDATE privacy_consents
       SET status=$3, expiration_date=$4,
           withdrawal_date=$5::timestamptz,
           consent_history=consent_history || $6::jsonb, updated_at=NOW()
       WHERE workspace_id=$1 AND id=$2
       RETURNING *`,
      [workspaceId, id, reviewed.nextStatus, reviewed.expirationDate, action === 'withdraw' ? decidedAt : null, JSON.stringify([historyEntry])],
    );
    await client.query(
      `INSERT INTO privacy_consent_decision_events
       (id,workspace_id,consent_id,action,from_status,to_status,prior_expiration_date,expiration_date,actor_id,rationale,evidence)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)`,
      [generateId('consent_event'), workspaceId, id, action, current.status, reviewed.nextStatus, current.expirationDate, reviewed.expirationDate, reviewedActor, reviewed.rationale, JSON.stringify(reviewed.evidence)],
    );
    await client.query('COMMIT');
    return mapConsent(result.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listConsentDecisionEvents(workspaceId: string, id: string): Promise<PrivacyConsentDecisionEvent[]> {
  const exists = await query('SELECT 1 FROM privacy_consents WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  if (!exists.rowCount) throw new Error('Consent record is unavailable in this workspace.');
  const result = await query(
    `SELECT * FROM privacy_consent_decision_events
     WHERE workspace_id=$1 AND consent_id=$2
     ORDER BY created_at DESC,id DESC LIMIT 100`,
    [workspaceId, id],
  );
  return result.rows.map((row) => mapConsentDecisionEvent(row as Row));
}
export async function createDsarRecord(workspaceId: string, input: Partial<DsarRecord>) {
  const reviewed = normalizeDsarIntake(input);
  const result = await query(
    `INSERT INTO privacy_dsars
     (id, workspace_id, request_id, request_type, data_subject, submission_date, due_date, status, owner, evidence, completion_date, sla_compliant)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11,$12) RETURNING *`,
    [generateId('dsar'), workspaceId, reviewed.requestId, reviewed.requestType, reviewed.dataSubject, reviewed.submissionDate, reviewed.dueDate, reviewed.status, reviewed.owner, JSON.stringify(reviewed.evidence), reviewed.completionDate, reviewed.slaCompliant],
  );
  return mapDsar(result.rows[0] as Row);
}
export async function transitionDsarRecord(
  workspaceId: string,
  id: string,
  action: DsarLifecycleAction,
  evidence: unknown,
  actorId: string,
  rationale?: unknown,
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query(
      'SELECT * FROM privacy_dsars WHERE workspace_id=$1 AND id=$2 FOR UPDATE',
      [workspaceId, id],
    );
    if (!currentResult.rowCount) throw new Error('DSAR is unavailable in this workspace.');
    const current = currentResult.rows[0] as Row;
    const reviewedActor = String(actorId || '').trim();
    if (!reviewedActor || reviewedActor.length > 200) throw new Error('A valid DSAR decision actor is required.');
    const reviewedRationale = action === 'reject' ? normalizeDsarRejection(String(current.status), rationale) : null;
    const reviewedEvidence = action === 'reject' ? [] : assertDsarLifecycleTransition(String(current.status), action, evidence);
    const nextStatus = action === 'complete' ? 'completed' : action === 'reject' ? 'rejected' : 'in_progress';
    const completionDate = action === 'complete' ? new Date().toISOString() : null;
    const rejectedAt = action === 'reject' ? new Date().toISOString() : null;
    const result = await client.query(
      `UPDATE privacy_dsars
       SET status=$3,
           evidence=CASE WHEN $3='completed' THEN $4::jsonb ELSE evidence END,
           completion_date=$5,
           sla_compliant=CASE WHEN $3='completed' THEN $6 ELSE sla_compliant END,
            rejected_at=$7,
            rejected_by=$8,
            rejection_rationale=$9,
           updated_at=NOW()
       WHERE workspace_id=$1 AND id=$2
       RETURNING *`,
      [workspaceId, id, nextStatus, JSON.stringify(reviewedEvidence), completionDate, completionDate ? isDsarWithinSla(String(current.due_date), completionDate) : Boolean(current.sla_compliant), rejectedAt, action === 'reject' ? reviewedActor : null, reviewedRationale],
    );
    await client.query(
      `INSERT INTO privacy_dsar_lifecycle_events
       (id, workspace_id, dsar_id, action, from_status, to_status, actor_id, rationale, evidence)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`,
      [generateId('dsar_event'), workspaceId, id, action, String(current.status), nextStatus, reviewedActor, reviewedRationale, JSON.stringify(reviewedEvidence)],
    );
    await client.query('COMMIT');
    return mapDsar(result.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listDsarLifecycleEvents(workspaceId: string, id: string): Promise<DsarLifecycleEvent[]> {
  const exists = await query('SELECT 1 FROM privacy_dsars WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  if (!exists.rowCount) throw new Error('DSAR is unavailable in this workspace.');
  const result = await query(
    `SELECT * FROM privacy_dsar_lifecycle_events
     WHERE workspace_id=$1 AND dsar_id=$2
     ORDER BY created_at DESC, id DESC
     LIMIT 100`,
    [workspaceId, id],
  );
  return result.rows.map((row) => mapDsarLifecycleEvent(row as Row));
}
export async function createPrivacyBreachRecord(workspaceId: string, input: Partial<PrivacyBreachRecord>) {
  const reviewed = normalizePrivacyBreachIntake(input);
  const result = await query(
    `INSERT INTO privacy_breaches
     (id, workspace_id, breach_type, discovery_date, affected_records, affected_individuals, root_cause, risk_level, regulator_notification_status, customer_notification_status, remediation, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
    [generateId('breach'), workspaceId, reviewed.breachType, reviewed.discoveryDate, reviewed.affectedRecords, reviewed.affectedIndividuals, reviewed.rootCause, reviewed.riskLevel, reviewed.regulatorNotificationStatus, reviewed.customerNotificationStatus, reviewed.remediation, reviewed.status],
  );
  return mapBreach(result.rows[0] as Row);
}
export async function transitionPrivacyBreachRecord(
  workspaceId: string,
  id: string,
  action: PrivacyBreachLifecycleAction,
  actorId: string,
  input: { rationale?: unknown; evidence?: unknown; regulatorNotificationStatus?: unknown; customerNotificationStatus?: unknown },
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM privacy_breaches WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [workspaceId, id]);
    if (!currentResult.rowCount) throw new Error('Privacy breach is unavailable in this workspace.');
    const current = mapBreach(currentResult.rows[0] as Row);
    const reviewedActor = String(actorId || '').trim();
    if (!reviewedActor || reviewedActor.length > 200) throw new PrivacyBreachValidationError('A valid privacy breach decision actor is required.');
    const reviewed = normalizePrivacyBreachTransition(current, action, input);
    const result = await client.query(
      `UPDATE privacy_breaches
       SET status=$3, regulator_notification_status=$4, customer_notification_status=$5, updated_at=NOW()
       WHERE workspace_id=$1 AND id=$2
       RETURNING *`,
      [workspaceId, id, reviewed.nextStatus, reviewed.regulatorNotificationStatus, reviewed.customerNotificationStatus],
    );
    await client.query(
      `INSERT INTO privacy_breach_lifecycle_events
       (id, workspace_id, breach_id, action, from_status, to_status,
        prior_regulator_notification_status, regulator_notification_status,
        prior_customer_notification_status, customer_notification_status,
        actor_id, rationale, evidence)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb)`,
      [generateId('breach_event'), workspaceId, id, action, current.status, reviewed.nextStatus,
        current.regulatorNotificationStatus, reviewed.regulatorNotificationStatus,
        current.customerNotificationStatus, reviewed.customerNotificationStatus,
        reviewedActor, reviewed.rationale, JSON.stringify(reviewed.evidence)],
    );
    await client.query('COMMIT');
    return mapBreach(result.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listPrivacyBreachLifecycleEvents(workspaceId: string, id: string): Promise<PrivacyBreachLifecycleEvent[]> {
  const exists = await query('SELECT 1 FROM privacy_breaches WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  if (!exists.rowCount) throw new Error('Privacy breach is unavailable in this workspace.');
  const result = await query(
    `SELECT * FROM privacy_breach_lifecycle_events
     WHERE workspace_id=$1 AND breach_id=$2
     ORDER BY created_at DESC, id DESC
     LIMIT 100`,
    [workspaceId, id],
  );
  return result.rows.map((row) => mapBreachLifecycleEvent(row as Row));
}
export async function createRetentionRecord(workspaceId: string, input: Partial<RetentionRecord>) {
  const reviewed = normalizeRetentionIntake(input);
  const result = await query(
    `INSERT INTO privacy_retention
     (id, workspace_id, asset_name, retention_period, legal_hold, deletion_schedule, archive_status, disposal_status, review_date, violation_status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [generateId('retain'), workspaceId, reviewed.assetName, reviewed.retentionPeriod, reviewed.legalHold, reviewed.deletionSchedule, reviewed.archiveStatus, reviewed.disposalStatus, reviewed.reviewDate, reviewed.violationStatus],
  );
  return mapRetention(result.rows[0] as Row);
}
export async function decideRetentionRecord(workspaceId: string, id: string, action: PrivacyRetentionAction, actorId: string, input: { rationale?: unknown; evidence?: unknown; violationStatus?: unknown }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM privacy_retention WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [workspaceId, id]);
    if (!currentResult.rowCount) throw new Error('Retention schedule is unavailable in this workspace.');
    const current = mapRetention(currentResult.rows[0] as Row);
    const reviewedActor = String(actorId || '').trim();
    if (!reviewedActor || reviewedActor.length > 200) throw new PrivacyRetentionValidationError('A valid retention decision actor is required.');
    const reviewed = normalizeRetentionDecision(current, action, input);
    const result = await client.query(
      `UPDATE privacy_retention SET legal_hold=$3, archive_status=$4, disposal_status=$5, violation_status=$6, updated_at=NOW()
       WHERE workspace_id=$1 AND id=$2 RETURNING *`,
      [workspaceId, id, reviewed.legalHold, reviewed.archiveStatus, reviewed.disposalStatus, reviewed.violationStatus],
    );
    await client.query(
      `INSERT INTO privacy_retention_decision_events
       (id,workspace_id,retention_id,action,prior_legal_hold,legal_hold,prior_archive_status,archive_status,prior_disposal_status,disposal_status,prior_violation_status,violation_status,actor_id,rationale,evidence)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb)`,
      [generateId('retention_event'), workspaceId, id, action, current.legalHold, reviewed.legalHold, current.archiveStatus, reviewed.archiveStatus, current.disposalStatus, reviewed.disposalStatus, current.violationStatus, reviewed.violationStatus, reviewedActor, reviewed.rationale, JSON.stringify(reviewed.evidence)],
    );
    await client.query('COMMIT');
    return mapRetention(result.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function listRetentionDecisionEvents(workspaceId: string, id: string): Promise<PrivacyRetentionDecisionEvent[]> {
  const exists = await query('SELECT 1 FROM privacy_retention WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  if (!exists.rowCount) throw new Error('Retention schedule is unavailable in this workspace.');
  const result = await query(`SELECT * FROM privacy_retention_decision_events WHERE workspace_id=$1 AND retention_id=$2 ORDER BY created_at DESC,id DESC LIMIT 100`, [workspaceId, id]);
  return result.rows.map((row) => mapRetentionDecisionEvent(row as Row));
}
export async function createTransferRecord(workspaceId: string, input: Partial<DataTransferRecord>) {
  const reviewed = normalizeTransferIntake(input);
  const result = await query(
    `INSERT INTO privacy_transfers
     (id, workspace_id, transfer_name, transfer_type, transfer_mechanism, jurisdiction, scc_in_place, bcr_in_place, transfer_risk_rating, review_date)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [generateId('transfer'), workspaceId, reviewed.transferName, reviewed.transferType, reviewed.transferMechanism, reviewed.jurisdiction, reviewed.sccInPlace, reviewed.bcrInPlace, reviewed.transferRiskRating, reviewed.reviewDate],
  );
  return mapTransfer(result.rows[0] as Row);
}
export async function decidePrivacyTransfer(
  workspaceId: string,
  id: string,
  action: PrivacyTransferDecisionAction,
  actorId: string,
  input: { rationale?: unknown; evidence?: unknown },
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM privacy_transfers WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [workspaceId, id]);
    if (!currentResult.rowCount) throw new Error('Privacy transfer is unavailable in this workspace.');
    const current = mapTransfer(currentResult.rows[0] as Row);
    const reviewedActor = String(actorId || '').trim();
    if (!reviewedActor || reviewedActor.length > 200) throw new PrivacyTransferDecisionValidationError('A valid transfer decision actor is required.');
    const reviewed = normalizePrivacyTransferDecision(current, action, input);
    const result = await client.query(
      'UPDATE privacy_transfers SET review_status=$3,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *',
      [workspaceId, id, reviewed.reviewStatus],
    );
    await client.query(
      `INSERT INTO privacy_transfer_decision_events
       (id,workspace_id,transfer_id,action,from_status,to_status,actor_id,rationale,evidence)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb)`,
      [generateId('transfer_event'), workspaceId, id, action, current.reviewStatus, reviewed.reviewStatus, reviewedActor, reviewed.rationale, JSON.stringify(reviewed.evidence)],
    );
    await client.query('COMMIT');
    return mapTransfer(result.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function listPrivacyTransferDecisionEvents(workspaceId: string, id: string): Promise<PrivacyTransferDecisionEvent[]> {
  const exists = await query('SELECT 1 FROM privacy_transfers WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  if (!exists.rowCount) throw new Error('Privacy transfer is unavailable in this workspace.');
  const result = await query('SELECT * FROM privacy_transfer_decision_events WHERE workspace_id=$1 AND transfer_id=$2 ORDER BY created_at DESC,id DESC LIMIT 100', [workspaceId, id]);
  return result.rows.map((row) => mapTransferDecisionEvent(row as Row));
}
export async function createThirdPartyPrivacyRecord(workspaceId: string, input: Partial<ThirdPartyPrivacyRecord>) {
  const reviewed = normalizeThirdPartyPrivacyIntake(input);
  const result = await query(
    `INSERT INTO privacy_third_parties
     (id, workspace_id, vendor_name, role, privacy_assessment_status, data_transfer_risk, dpa_status, compliance_rating, privacy_incident_count, contract_clauses)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb) RETURNING *`,
    [generateId('ptp'), workspaceId, reviewed.vendorName, reviewed.role, reviewed.privacyAssessmentStatus, reviewed.dataTransferRisk, reviewed.dpaStatus, reviewed.complianceRating, reviewed.privacyIncidentCount, JSON.stringify(reviewed.contractClauses)],
  );
  return mapThirdParty(result.rows[0] as Row);
}
export async function transitionThirdPartyPrivacyAssessment(
  workspaceId: string,
  id: string,
  action: ThirdPartyPrivacyAssessmentAction,
  actorId: string,
  input: { rationale?: unknown; dpaStatus?: unknown; complianceRating?: unknown; contractClauses?: unknown; evidence?: unknown },
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM privacy_third_parties WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [workspaceId, id]);
    if (!currentResult.rowCount) throw new Error('Privacy processor is unavailable in this workspace.');
    const current = mapThirdParty(currentResult.rows[0] as Row);
    const reviewedActor = String(actorId || '').trim();
    if (!reviewedActor || reviewedActor.length > 200) throw new PrivacyThirdPartyValidationError('A valid processor assessment actor is required.');
    const reviewed = normalizeThirdPartyPrivacyAssessment(current.privacyAssessmentStatus, action, input);
    const result = await client.query(
      `UPDATE privacy_third_parties
       SET privacy_assessment_status=$3, dpa_status=$4, compliance_rating=$5, contract_clauses=$6::jsonb, updated_at=NOW()
       WHERE workspace_id=$1 AND id=$2
       RETURNING *`,
      [workspaceId, id, reviewed.nextStatus, reviewed.dpaStatus, reviewed.complianceRating, JSON.stringify(reviewed.contractClauses)],
    );
    await client.query(
      `INSERT INTO privacy_third_party_assessment_events
       (id, workspace_id, third_party_id, action, from_status, to_status,
        prior_dpa_status, dpa_status, prior_compliance_rating, compliance_rating,
        prior_contract_clauses, contract_clauses, evidence, actor_id, rationale)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12::jsonb,$13::jsonb,$14,$15)`,
      [generateId('processor_event'), workspaceId, id, action, current.privacyAssessmentStatus, reviewed.nextStatus,
        current.dpaStatus, reviewed.dpaStatus, current.complianceRating, reviewed.complianceRating,
        JSON.stringify(current.contractClauses), JSON.stringify(reviewed.contractClauses), JSON.stringify(reviewed.evidence), reviewedActor, reviewed.rationale],
    );
    await client.query('COMMIT');
    return mapThirdParty(result.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listThirdPartyPrivacyAssessmentEvents(workspaceId: string, id: string): Promise<ThirdPartyPrivacyAssessmentEvent[]> {
  const exists = await query('SELECT 1 FROM privacy_third_parties WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  if (!exists.rowCount) throw new Error('Privacy processor is unavailable in this workspace.');
  const result = await query(
    `SELECT * FROM privacy_third_party_assessment_events
     WHERE workspace_id=$1 AND third_party_id=$2
     ORDER BY created_at DESC, id DESC
     LIMIT 100`,
    [workspaceId, id],
  );
  return result.rows.map((row) => mapThirdPartyPrivacyAssessmentEvent(row as Row));
}
export async function createDataGovernanceRecord(workspaceId: string, input: Partial<DataGovernanceRecord>) {
  const reviewed = normalizeDataGovernanceIntake(input);
  const result = await query(
    `INSERT INTO data_governance_center
     (id, workspace_id, data_domain, data_owner, data_steward, data_custodian, data_quality_score, lifecycle_stage, glossary_term, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [generateId('dgov'), workspaceId, reviewed.dataDomain, reviewed.dataOwner, reviewed.dataSteward, reviewed.dataCustodian, reviewed.dataQualityScore, reviewed.lifecycleStage, reviewed.glossaryTerm, reviewed.status],
  );
  return mapGovernance(result.rows[0] as Row);
}
export async function transitionDataGovernanceRecord(
  workspaceId: string,
  id: string,
  action: PrivacyGovernanceAction,
  actorId: string,
  input: Partial<DataGovernanceRecord> & { rationale?: unknown; evidence?: unknown },
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM data_governance_center WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [workspaceId, id]);
    if (!currentResult.rowCount) throw new Error('Data governance record is unavailable in this workspace.');
    const current = mapGovernance(currentResult.rows[0] as Row);
    const reviewedActor = String(actorId || '').trim();
    if (!reviewedActor || reviewedActor.length > 200) throw new PrivacyGovernanceValidationError('A valid governance review actor is required.');
    const reviewed = normalizeDataGovernanceDecision(current, action, input);
    const result = await client.query(
      `UPDATE data_governance_center SET data_owner=$3,data_steward=$4,data_custodian=$5,lifecycle_stage=$6,glossary_term=$7,status=$8,updated_at=NOW()
       WHERE workspace_id=$1 AND id=$2 RETURNING *`,
      [workspaceId, id, reviewed.dataOwner, reviewed.dataSteward, reviewed.dataCustodian, reviewed.lifecycleStage, reviewed.glossaryTerm, reviewed.status],
    );
    await client.query(
      `INSERT INTO privacy_governance_lifecycle_events
       (id,workspace_id,governance_id,action,from_status,to_status,data_owner,data_steward,data_custodian,lifecycle_stage,glossary_term,actor_id,rationale,evidence)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb)`,
      [generateId('governance_event'), workspaceId, id, action, current.status, reviewed.status, reviewed.dataOwner, reviewed.dataSteward, reviewed.dataCustodian, reviewed.lifecycleStage, reviewed.glossaryTerm, reviewedActor, reviewed.rationale, JSON.stringify(reviewed.evidence)],
    );
    await client.query('COMMIT');
    return mapGovernance(result.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function listDataGovernanceLifecycleEvents(workspaceId: string, id: string): Promise<PrivacyGovernanceLifecycleEvent[]> {
  const exists = await query('SELECT 1 FROM data_governance_center WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  if (!exists.rowCount) throw new Error('Data governance record is unavailable in this workspace.');
  const result = await query('SELECT * FROM privacy_governance_lifecycle_events WHERE workspace_id=$1 AND governance_id=$2 ORDER BY created_at DESC,id DESC LIMIT 100', [workspaceId, id]);
  return result.rows.map((row) => mapGovernanceLifecycleEvent(row as Row));
}
export async function createDataLineageRecord(workspaceId: string, input: Partial<DataLineageRecord>) {
  const reviewed = normalizeDataLineageIntake(input);
  const result = await query(
    `INSERT INTO data_lineage
     (id, workspace_id, lineage_name, source, transformation, processing, storage, sharing, retention, disposal)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [generateId('lineage'), workspaceId, reviewed.lineageName, reviewed.source, reviewed.transformation, reviewed.processing, reviewed.storage, reviewed.sharing, reviewed.retention, reviewed.disposal],
  );
  return mapLineage(result.rows[0] as Row);
}
export async function reviewDataLineageRecord(workspaceId: string, id: string, actorId: string, input: Partial<DataLineageRecord> & { rationale?: unknown; evidence?: unknown }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM data_lineage WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [workspaceId, id]);
    if (!currentResult.rowCount) throw new Error('Data lineage record is unavailable in this workspace.');
    const current = mapLineage(currentResult.rows[0] as Row);
    const reviewedActor = String(actorId || '').trim();
    if (!reviewedActor || reviewedActor.length > 200) throw new PrivacyLineageValidationError('A valid lineage review actor is required.');
    const reviewed = normalizeDataLineageReview(input);
    const priorContext = { lineageName: current.lineageName, source: current.source, transformation: current.transformation, processing: current.processing, storage: current.storage, sharing: current.sharing, retention: current.retention, disposal: current.disposal };
    const result = await client.query(
      `UPDATE data_lineage SET lineage_name=$3,source=$4,transformation=$5,processing=$6,storage=$7,sharing=$8,retention=$9,disposal=$10,updated_at=NOW()
       WHERE workspace_id=$1 AND id=$2 RETURNING *`,
      [workspaceId, id, reviewed.lineageName, reviewed.source, reviewed.transformation, reviewed.processing, reviewed.storage, reviewed.sharing, reviewed.retention, reviewed.disposal],
    );
    await client.query(
      `INSERT INTO privacy_lineage_review_events
       (id,workspace_id,lineage_id,prior_context,lineage_name,source,transformation,processing,storage,sharing,retention,disposal,actor_id,rationale,evidence)
       VALUES($1,$2,$3,$4::jsonb,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb)`,
      [generateId('lineage_event'), workspaceId, id, JSON.stringify(priorContext), reviewed.lineageName, reviewed.source, reviewed.transformation, reviewed.processing, reviewed.storage, reviewed.sharing, reviewed.retention, reviewed.disposal, reviewedActor, reviewed.rationale, JSON.stringify(reviewed.evidence)],
    );
    await client.query('COMMIT');
    return mapLineage(result.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function listDataLineageReviewEvents(workspaceId: string, id: string): Promise<PrivacyLineageReviewEvent[]> {
  const exists = await query('SELECT 1 FROM data_lineage WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  if (!exists.rowCount) throw new Error('Data lineage record is unavailable in this workspace.');
  const result = await query('SELECT * FROM privacy_lineage_review_events WHERE workspace_id=$1 AND lineage_id=$2 ORDER BY created_at DESC,id DESC LIMIT 100', [workspaceId, id]);
  return result.rows.map((row) => mapLineageReviewEvent(row as Row));
}
export async function createDataQualityRecord(workspaceId: string, input: Partial<DataQualityRecord>) {
  const qualityScore = calculateDataQualityScore(input);
  const result = await query(
    `INSERT INTO data_quality_records
     (id, workspace_id, dataset_name, completeness, accuracy, consistency, timeliness, validity, uniqueness, quality_score, remediation_action, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
    [generateId('quality'), workspaceId, input.datasetName, input.completeness, input.accuracy, input.consistency, input.timeliness, input.validity, input.uniqueness, qualityScore, input.remediationAction || '', 'planned'],
  );
  return mapQuality(result.rows[0] as Row);
}
export async function transitionDataQualityRecord(
  workspaceId: string,
  id: string,
  action: PrivacyQualityAction,
  actorId: string,
  input: Partial<DataQualityRecord> & { rationale?: unknown; evidence?: unknown },
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM data_quality_records WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [workspaceId, id]);
    if (!currentResult.rowCount) throw new Error('Data quality assessment is unavailable in this workspace.');
    const current = mapQuality(currentResult.rows[0] as Row);
    const reviewedActor = String(actorId || '').trim();
    if (!reviewedActor || reviewedActor.length > 200) throw new PrivacyQualityValidationError('A valid quality review actor is required.');
    const reviewed = normalizeDataQualityDecision(current, action, input);
    const result = await client.query(
      `UPDATE data_quality_records SET completeness=$3,accuracy=$4,consistency=$5,timeliness=$6,validity=$7,uniqueness=$8,quality_score=$9,remediation_action=$10,status=$11,updated_at=NOW()
       WHERE workspace_id=$1 AND id=$2 RETURNING *`,
      [workspaceId, id, reviewed.completeness, reviewed.accuracy, reviewed.consistency, reviewed.timeliness, reviewed.validity, reviewed.uniqueness, reviewed.qualityScore, reviewed.remediationAction, reviewed.status],
    );
    await client.query(
      `INSERT INTO privacy_quality_lifecycle_events
       (id,workspace_id,quality_id,action,from_status,to_status,prior_quality_score,quality_score,completeness,accuracy,consistency,timeliness,validity,uniqueness,remediation_action,actor_id,rationale,evidence)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb)`,
      [generateId('quality_event'), workspaceId, id, action, current.status, reviewed.status, current.qualityScore, reviewed.qualityScore, reviewed.completeness, reviewed.accuracy, reviewed.consistency, reviewed.timeliness, reviewed.validity, reviewed.uniqueness, reviewed.remediationAction, reviewedActor, reviewed.rationale, JSON.stringify(reviewed.evidence)],
    );
    await client.query('COMMIT');
    return mapQuality(result.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function listDataQualityLifecycleEvents(workspaceId: string, id: string): Promise<PrivacyQualityLifecycleEvent[]> {
  const exists = await query('SELECT 1 FROM data_quality_records WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  if (!exists.rowCount) throw new Error('Data quality assessment is unavailable in this workspace.');
  const result = await query('SELECT * FROM privacy_quality_lifecycle_events WHERE workspace_id=$1 AND quality_id=$2 ORDER BY created_at DESC,id DESC LIMIT 100', [workspaceId, id]);
  return result.rows.map((row) => mapQualityLifecycleEvent(row as Row));
}
export async function createDataDiscoveryRecord(workspaceId: string, input: Partial<DataDiscoveryRecord>) {
  const reviewed = normalizeDataDiscoveryIntake(input);
  const result = await query(
    `INSERT INTO data_discovery_records
     (id, workspace_id, repository_name, repository_type, pii_locations, sensitive_data_locations, data_flow_mapping, owner, status)
     VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb,$8,$9) RETURNING *`,
    [generateId('discover'), workspaceId, reviewed.repositoryName, reviewed.repositoryType, JSON.stringify(reviewed.piiLocations), JSON.stringify(reviewed.sensitiveDataLocations), JSON.stringify(reviewed.dataFlowMapping), reviewed.owner, reviewed.status],
  );
  return mapDiscovery(result.rows[0] as Row);
}
export async function transitionDataDiscoveryRecord(
  workspaceId: string,
  id: string,
  action: PrivacyDiscoveryAction,
  actorId: string,
  input: { rationale?: unknown; piiLocations?: unknown; sensitiveDataLocations?: unknown; dataFlowMapping?: unknown; evidence?: unknown },
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM data_discovery_records WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [workspaceId, id]);
    if (!currentResult.rowCount) throw new Error('Discovery scope is unavailable in this workspace.');
    const current = mapDiscovery(currentResult.rows[0] as Row);
    const reviewedActor = String(actorId || '').trim();
    if (!reviewedActor || reviewedActor.length > 200) throw new PrivacyDiscoveryValidationError('A valid discovery review actor is required.');
    const reviewed = normalizeDataDiscoveryDecision(current, action, input);
    const result = await client.query(
      `UPDATE data_discovery_records SET status=$3,pii_locations=$4::jsonb,sensitive_data_locations=$5::jsonb,data_flow_mapping=$6::jsonb,updated_at=NOW()
       WHERE workspace_id=$1 AND id=$2 RETURNING *`,
      [workspaceId, id, reviewed.status, JSON.stringify(reviewed.piiLocations), JSON.stringify(reviewed.sensitiveDataLocations), JSON.stringify(reviewed.dataFlowMapping)],
    );
    await client.query(
      `INSERT INTO privacy_discovery_lifecycle_events
       (id,workspace_id,discovery_id,action,from_status,to_status,pii_locations,sensitive_data_locations,data_flow_mapping,actor_id,rationale,evidence)
       VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10,$11,$12::jsonb)`,
      [generateId('discovery_event'), workspaceId, id, action, current.status, reviewed.status, JSON.stringify(reviewed.piiLocations), JSON.stringify(reviewed.sensitiveDataLocations), JSON.stringify(reviewed.dataFlowMapping), reviewedActor, reviewed.rationale, JSON.stringify(reviewed.evidence)],
    );
    await client.query('COMMIT');
    return mapDiscovery(result.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function listDataDiscoveryLifecycleEvents(workspaceId: string, id: string): Promise<PrivacyDiscoveryLifecycleEvent[]> {
  const exists = await query('SELECT 1 FROM data_discovery_records WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  if (!exists.rowCount) throw new Error('Discovery scope is unavailable in this workspace.');
  const result = await query('SELECT * FROM privacy_discovery_lifecycle_events WHERE workspace_id=$1 AND discovery_id=$2 ORDER BY created_at DESC,id DESC LIMIT 100', [workspaceId, id]);
  return result.rows.map((row) => mapDiscoveryLifecycleEvent(row as Row));
}
export async function listPrivacyFrameworkCatalog() {
  const result = await query(`SELECT code,name,description FROM frameworks WHERE is_privacy=TRUE ORDER BY name`);
  return result.rows.map((row) => ({ code: String(row.code), name: String(row.name), description: row.description ? String(row.description) : null }));
}

export async function adoptPrivacyFramework(workspaceId: string, actorId: string, codeValue: unknown, rationaleValue: unknown) {
  const code = normalizePrivacyFrameworkCode(codeValue);
  const rationale = typeof rationaleValue === 'string' ? rationaleValue.trim() : '';
  if (rationale.length < 10 || rationale.length > 1000) throw new PrivacyFrameworkValidationError('Framework adoption rationale must be between 10 and 1000 characters.');
  const actor = String(actorId || '').trim();
  if (!actor) throw new PrivacyFrameworkValidationError('A valid framework adoption actor is required.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`privacy-framework:${workspaceId}:${code}`]);
    const catalog = await client.query(`SELECT code,name FROM frameworks WHERE code=$1 AND is_privacy=TRUE FOR SHARE`, [code]);
    if (!catalog.rowCount) throw new PrivacyFrameworkValidationError('The selected framework is not available in the canonical Privacy catalog.');
    const existing = await client.query(`SELECT id FROM privacy_frameworks WHERE workspace_id=$1 AND code=$2 FOR UPDATE`, [workspaceId, code]);
    if (existing.rowCount) throw new PrivacyFrameworkValidationError('This Privacy framework is already adopted in the workspace.');
    const id = generateId('pfw');
    const result = await client.query(`INSERT INTO privacy_frameworks(id,workspace_id,code,name,status,created_by) VALUES($1,$2,$3,$4,'planned',$5) RETURNING *`, [id, workspaceId, code, String(catalog.rows[0].name), actor]);
    await client.query(`INSERT INTO privacy_framework_lifecycle_events(id,workspace_id,privacy_framework_id,action,from_status,to_status,actor_id,rationale) VALUES($1,$2,$3,'adopted',NULL,'planned',$4,$5)`, [generateId('pfw_event'), workspaceId, id, actor, rationale]);
    await client.query('COMMIT');
    return mapFramework(result.rows[0] as Row);
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}

export async function decidePrivacyFramework(workspaceId: string, id: string, actorId: string, action: PrivacyFrameworkAction, rationale: unknown) {
  const actor = String(actorId || '').trim();
  if (!actor) throw new PrivacyFrameworkValidationError('A valid framework decision actor is required.');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query(`SELECT * FROM privacy_frameworks WHERE workspace_id=$1 AND id=$2 FOR UPDATE`, [workspaceId, id]);
    if (!currentResult.rowCount) throw new PrivacyFrameworkValidationError('Privacy framework adoption is unavailable in this workspace.');
    const current = mapFramework(currentResult.rows[0] as Row);
    if (!current.createdBy) throw new PrivacyFrameworkValidationError('Framework lifecycle decisions require recorded adopter provenance.');
    if (current.createdBy === actor) throw new PrivacyFrameworkValidationError('The framework adopter cannot approve their own lifecycle decision.');
    const decision = normalizePrivacyFrameworkDecision(current.status, action, rationale);
    const result = await client.query(`UPDATE privacy_frameworks SET status=$3,approved_by=$4,approved_at=NOW(),updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *`, [workspaceId, id, decision.status, actor]);
    await client.query(`INSERT INTO privacy_framework_lifecycle_events(id,workspace_id,privacy_framework_id,action,from_status,to_status,actor_id,rationale) VALUES($1,$2,$3,$4,$5,$6,$7,$8)`, [generateId('pfw_event'), workspaceId, id, decision.action, current.status, decision.status, actor, decision.rationale]);
    await client.query('COMMIT');
    return mapFramework(result.rows[0] as Row);
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}

export async function listPrivacyFrameworkEvents(workspaceId: string, id: string) {
  const exists = await query(`SELECT 1 FROM privacy_frameworks WHERE workspace_id=$1 AND id=$2`, [workspaceId, id]);
  if (!exists.rowCount) throw new PrivacyFrameworkValidationError('Privacy framework adoption is unavailable in this workspace.');
  const result = await query(`SELECT * FROM privacy_framework_lifecycle_events WHERE workspace_id=$1 AND privacy_framework_id=$2 ORDER BY created_at DESC,id DESC LIMIT 100`, [workspaceId, id]);
  return result.rows.map((row) => mapFrameworkEvent(row as Row));
}
export async function recordPrivacyComplianceAssessment(workspaceId: string, actorId: string, input: PrivacyComplianceAssessmentInput) {
  const reviewedActor = String(actorId || '').trim();
  if (!reviewedActor || reviewedActor.length > 200) throw new PrivacyComplianceValidationError('A valid assessment actor is required.');
  const reviewed = normalizePrivacyComplianceAssessment(input);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`privacy-compliance:${workspaceId}:${reviewed.frameworkCode}`]);
    const frameworkResult = await client.query(
      `SELECT code,name FROM privacy_frameworks
       WHERE workspace_id=$1 AND code=$2 AND status='active'
       FOR SHARE`,
      [workspaceId, reviewed.frameworkCode],
    );
    if (!frameworkResult.rowCount) throw new PrivacyComplianceValidationError('An active Privacy framework is required in this workspace.');
    const frameworkName = String(frameworkResult.rows[0].name);
    const evidenceResult = await client.query(
      `SELECT id,review_status FROM evidence WHERE workspace_id=$1 AND id::text=ANY($2::text[]) FOR SHARE`,
      [workspaceId, reviewed.evidence],
    );
    if (evidenceResult.rowCount !== reviewed.evidence.length || evidenceResult.rows.some((item) => item.review_status !== 'approved')) throw new PrivacyComplianceValidationError('Assessment evidence must be approved and available in this workspace.');
    const currentResult = await client.query('SELECT * FROM privacy_compliance_programs WHERE workspace_id=$1 AND framework_code=$2 FOR UPDATE', [workspaceId, reviewed.frameworkCode]);
    const current = currentResult.rowCount ? mapCompliance(currentResult.rows[0] as Row) : null;
    const id = current?.id || generateId('pcmp');
    const result = await client.query(
      `INSERT INTO privacy_compliance_programs
       (id,workspace_id,framework_code,framework_name,score,target_score,gap_count,evidence_coverage_percent,risk_exposure_score,control_coverage_percent,readiness_percent,status)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       ON CONFLICT(workspace_id,framework_code) DO UPDATE SET framework_name=EXCLUDED.framework_name,score=EXCLUDED.score,target_score=EXCLUDED.target_score,gap_count=EXCLUDED.gap_count,evidence_coverage_percent=EXCLUDED.evidence_coverage_percent,risk_exposure_score=EXCLUDED.risk_exposure_score,control_coverage_percent=EXCLUDED.control_coverage_percent,readiness_percent=EXCLUDED.readiness_percent,status=EXCLUDED.status,updated_at=NOW()
       RETURNING *`,
      [id, workspaceId, reviewed.frameworkCode, frameworkName, reviewed.score, reviewed.targetScore, reviewed.gapCount, reviewed.evidenceCoveragePercent, reviewed.riskExposureScore, reviewed.controlCoveragePercent, reviewed.readinessPercent, reviewed.status],
    );
    const persistedId = String(result.rows[0].id);
    await client.query(
      `INSERT INTO privacy_compliance_assessment_events
       (id,workspace_id,compliance_program_id,prior_score,score,target_score,gap_count,evidence_coverage_percent,risk_exposure_score,control_coverage_percent,readiness_percent,status,actor_id,rationale,evidence)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb)`,
      [generateId('privacy_compliance_event'), workspaceId, persistedId, current?.score ?? null, reviewed.score, reviewed.targetScore, reviewed.gapCount, reviewed.evidenceCoveragePercent, reviewed.riskExposureScore, reviewed.controlCoveragePercent, reviewed.readinessPercent, reviewed.status, reviewedActor, reviewed.rationale, JSON.stringify(reviewed.evidence)],
    );
    await client.query('COMMIT');
    return mapCompliance(result.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); }
}

export async function listPrivacyComplianceAssessmentEvents(workspaceId: string, id: string): Promise<PrivacyComplianceAssessmentEvent[]> {
  const exists = await query('SELECT 1 FROM privacy_compliance_programs WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  if (!exists.rowCount) throw new Error('Privacy compliance program is unavailable in this workspace.');
  const result = await query('SELECT * FROM privacy_compliance_assessment_events WHERE workspace_id=$1 AND compliance_program_id=$2 ORDER BY created_at DESC,id DESC LIMIT 100', [workspaceId, id]);
  return result.rows.map((row) => mapComplianceAssessmentEvent(row as Row));
}
export async function createPrivacyAuditRecord(workspaceId: string, input: Partial<PrivacyAuditRecord>) {
  const reviewed = normalizePrivacyAuditIntake(input);
  const result = await query(
    `INSERT INTO privacy_audits
     (id, workspace_id, audit_name, audit_type, status, findings_count, recommendations_count, owner, due_date)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [generateId('paudit'), workspaceId, reviewed.auditName, reviewed.auditType, reviewed.status, reviewed.findingsCount, reviewed.recommendationsCount, reviewed.owner, reviewed.dueDate],
  );
  return mapAudit(result.rows[0] as Row);
}
export async function transitionPrivacyAuditRecord(workspaceId: string, id: string, action: PrivacyAuditAction, actorId: string, input: { findingsCount?: unknown; recommendationsCount?: unknown; rationale?: unknown; evidence?: unknown }) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM privacy_audits WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [workspaceId, id]);
    if (!currentResult.rowCount) throw new Error('Privacy audit is unavailable in this workspace.');
    const current = mapAudit(currentResult.rows[0] as Row);
    const reviewedActor = String(actorId || '').trim();
    if (!reviewedActor || reviewedActor.length > 200) throw new PrivacyAuditValidationError('A valid privacy audit actor is required.');
    const reviewed = normalizePrivacyAuditDecision(current, action, input);
    const result = await client.query(`UPDATE privacy_audits SET status=$3,findings_count=$4,recommendations_count=$5,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *`, [workspaceId, id, reviewed.nextStatus, reviewed.findingsCount, reviewed.recommendationsCount]);
    await client.query(`INSERT INTO privacy_audit_lifecycle_events(id,workspace_id,audit_id,action,from_status,to_status,prior_findings_count,findings_count,prior_recommendations_count,recommendations_count,actor_id,rationale,evidence) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb)`, [generateId('privacy_audit_event'), workspaceId, id, action, current.status, reviewed.nextStatus, current.findingsCount, reviewed.findingsCount, current.recommendationsCount, reviewed.recommendationsCount, reviewedActor, reviewed.rationale, JSON.stringify(reviewed.evidence)]);
    await client.query('COMMIT');
    return mapAudit(result.rows[0] as Row);
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}

export async function listPrivacyAuditLifecycleEvents(workspaceId: string, id: string): Promise<PrivacyAuditLifecycleEvent[]> {
  const exists = await query('SELECT 1 FROM privacy_audits WHERE workspace_id=$1 AND id=$2', [workspaceId, id]);
  if (!exists.rowCount) throw new Error('Privacy audit is unavailable in this workspace.');
  const result = await query('SELECT * FROM privacy_audit_lifecycle_events WHERE workspace_id=$1 AND audit_id=$2 ORDER BY created_at DESC,id DESC LIMIT 100', [workspaceId, id]);
  return result.rows.map((row) => mapPrivacyAuditLifecycleEvent(row as Row));
}
export async function createGovernedPrivacyReportRecord(input: {
  workspaceId: string;
  report: Partial<PrivacyReportRecord>;
  actorUserId?: string | null;
  template: {
    id: string;
    templateKey: 'privacy_pack';
    category: 'regulatory_reports';
    classification: string;
    version: string;
    defaultFormat: 'pdf' | 'word' | 'excel' | 'powerpoint';
  };
}): Promise<PrivacyReportRecord> {
  const reviewed = normalizePrivacyReportSnapshot(input.report);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const reportingCenterReportId = generateId('rprun');
    await client.query(
      `INSERT INTO generated_reports (
        id, workspace_id, template_id, template_key, report_type, title, classification, version, author_name, format,
        scope_type, scope_value, status, generated_by_user_id, generated_by_name, content
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'workspace',$11,'generated',$12,$13,$14::jsonb)`,
      [
        reportingCenterReportId,
        input.workspaceId,
        input.template.id,
        input.template.templateKey,
        input.template.category,
        reviewed.title,
        input.template.classification,
        input.template.version,
        reviewed.generatedBy,
        input.template.defaultFormat,
        `Privacy / ${reviewed.reportType}`,
        input.actorUserId || null,
        reviewed.generatedBy,
        JSON.stringify({
          metrics: [],
          sections: [{ key: 'executive_summary', heading: 'Privacy Snapshot', bullets: reviewed.summary }],
        }),
      ],
    );
    const result = await client.query(
      `INSERT INTO privacy_reports (
        id, workspace_id, report_type, title, status, generated_by, summary, generated_at, reporting_center_report_id
      ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9) RETURNING *`,
      [generateId('prpt'), input.workspaceId, reviewed.reportType, reviewed.title, reviewed.status, reviewed.generatedBy, JSON.stringify(reviewed.summary), reviewed.generatedAt, reportingCenterReportId],
    );
    await client.query('COMMIT');
    return mapReport(result.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function buildSummary(
  inventory: DataInventoryRecord[],
  risks: PrivacyRiskRecord[],
  dsars: DsarRecord[],
  dpias: DpiaRecord[],
  breaches: PrivacyBreachRecord[],
  thirdParties: ThirdPartyPrivacyRecord[],
  consents: ConsentRecord[],
  retention: RetentionRecord[],
  audits: PrivacyAuditRecord[],
  compliancePrograms: PrivacyComplianceProgramRecord[],
): PrivacySummary {
  return {
    complianceScore: assessedAverage(compliancePrograms.map((item) => item.score)),
    openPrivacyRisks: risks.filter((item) => item.status !== 'closed').length,
    piiAssets: inventory.filter((item) => ['Personal Data', 'Sensitive Personal Data', 'Protected Health Information'].includes(item.classification)).length,
    sensitiveDataAssets: inventory.filter((item) => ['Highly Restricted', 'Sensitive Personal Data', 'Special Category Data', 'Protected Health Information', 'Payment Card Data'].includes(item.classification)).length,
    dsarRequests: dsars.length,
    openDsars: dsars.filter(isDsarOperationallyOpen).length,
    overdueDsars: dsars.filter((item) => isDsarOperationallyOverdue(item)).length,
    openDpias: dpias.filter((item) => item.approvalStatus !== 'approved').length,
    dataBreaches: breaches.filter((item) => item.status !== 'closed').length,
    thirdPartyProcessors: thirdParties.length,
    consentCoverage: assessedPercentage(consents.filter((item) => item.status === 'granted' || item.status === 'renewed').length, consents.length),
    retentionCompliance: assessedPercentage(retention.filter((item) => item.violationStatus === 'healthy').length, retention.length),
    privacyAuditStatus: assessedAverage(audits.map((item) => item.status === 'complete' ? 100 : item.status === 'in_progress' ? 65 : 35)),
  };
}

function buildExecutiveView(summary: PrivacySummary, transfers: DataTransferRecord[], thirdParties: ThirdPartyPrivacyRecord[]): PrivacyExecutiveView {
  return {
    privacyScore: summary.complianceScore,
    openPrivacyRisks: summary.openPrivacyRisks,
    privacyIncidents: summary.dataBreaches,
    dsarPerformance: `${summary.openDsars} open, ${summary.overdueDsars} overdue`,
    thirdPartyExposure: `${thirdParties.filter((item) => item.dataTransferRisk === 'high' || item.dataTransferRisk === 'critical').length} high-risk processors`,
    complianceStatus: summary.complianceScore === null ? 'Privacy compliance not assessed' : `${summary.complianceScore}% privacy compliance`,
    dataTransferRisk: `${transfers.filter((item) => item.transferRiskRating === 'high' || item.transferRiskRating === 'critical').length} elevated transfers`,
    retentionCompliance: summary.retentionCompliance === null ? 'Retention compliance not assessed' : `${summary.retentionCompliance}% retention compliant`,
  };
}

export async function getPrivacyState(workspaceId: string): Promise<PrivacyState> {
  const [
    frameworks,
    dataInventory,
    ropaRecords,
    dpias,
    risks,
    consents,
    dsars,
    breaches,
    retentionRecords,
    transfers,
    thirdParties,
    controls,
    governanceRecords,
    lineages,
    qualityRecords,
    discoveryRecords,
    compliancePrograms,
    audits,
    reports,
  ] = await Promise.all([
    list('privacy_frameworks', workspaceId, mapFramework, 'name'),
    list('privacy_data_inventory', workspaceId, mapInventory, 'data_asset_name'),
    list('privacy_ropa', workspaceId, mapRopa, 'processing_activity'),
    list('privacy_dpias', workspaceId, mapDpia, 'review_date'),
    list('privacy_risks', workspaceId, mapRisk, 'risk_score DESC, title'),
    list('privacy_consents', workspaceId, mapConsent, 'date_collected DESC'),
    list('privacy_dsars', workspaceId, mapDsar, 'submission_date DESC'),
    list('privacy_breaches', workspaceId, mapBreach, 'discovery_date DESC'),
    list('privacy_retention', workspaceId, mapRetention, 'review_date'),
    list('privacy_transfers', workspaceId, mapTransfer, 'review_date'),
    list('privacy_third_parties', workspaceId, mapThirdParty, 'vendor_name'),
    list('privacy_controls', workspaceId, mapControl, 'control_name'),
    list('data_governance_center', workspaceId, mapGovernance, 'data_domain'),
    list('data_lineage', workspaceId, mapLineage, 'lineage_name'),
    list('data_quality_records', workspaceId, mapQuality, 'dataset_name'),
    list('data_discovery_records', workspaceId, mapDiscovery, 'repository_name'),
    list('privacy_compliance_programs', workspaceId, mapCompliance, 'framework_name'),
    list('privacy_audits', workspaceId, mapAudit, 'due_date'),
    list('privacy_reports', workspaceId, mapReport, 'generated_at DESC'),
  ]);

  const summary = buildSummary(dataInventory, risks, dsars, dpias, breaches, thirdParties, consents, retentionRecords, audits, compliancePrograms);
  const executiveView = buildExecutiveView(summary, transfers, thirdParties);

  return {
    summary,
    frameworks,
    dataInventory,
    ropaRecords,
    dpias,
    risks,
    consents,
    dsars,
    breaches,
    retentionRecords,
    transfers,
    thirdParties,
    controls,
    governanceRecords,
    lineages,
    qualityRecords,
    discoveryRecords,
    compliancePrograms,
    audits,
    reports,
    analytics: {
      privacyTrend: summary.complianceScore === null ? [] : [
        { month: 'Current', score: summary.complianceScore },
      ],
      consentTrend: summary.consentCoverage === null ? [] : [
        { month: 'Current', value: summary.consentCoverage },
      ],
      dsarTrend: [
        { month: 'Current', value: summary.dsarRequests },
      ],
      retentionTrend: summary.retentionCompliance === null ? [] : [
        { month: 'Current', value: summary.retentionCompliance },
      ],
      thirdPartyTrend: [
        { label: 'High risk', value: thirdParties.filter((item) => item.dataTransferRisk === 'high' || item.dataTransferRisk === 'critical').length },
        { label: 'Watch', value: thirdParties.filter((item) => item.privacyAssessmentStatus === 'watch').length },
        { label: 'Healthy', value: thirdParties.filter((item) => item.privacyAssessmentStatus === 'healthy').length },
      ],
      classificationDistribution: buildPrivacyClassificationDistribution(dataInventory),
      riskHeatmap: risks.map((risk) => ({ category: risk.category.replace(/_/g, ' '), riskScore: risk.riskScore })),
    },
    executiveView,
  };
}
