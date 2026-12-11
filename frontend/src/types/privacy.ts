export type PrivacyTrend = 'up' | 'down' | 'flat';
export type PrivacyStatus = 'healthy' | 'watch' | 'critical' | 'planned' | 'in_progress' | 'complete' | 'open' | 'closed';
export type PrivacySeverity = 'low' | 'medium' | 'high' | 'critical';
export type PrivacyClassification =
  | 'Public'
  | 'Internal'
  | 'Confidential'
  | 'Restricted'
  | 'Highly Restricted'
  | 'Personal Data'
  | 'Sensitive Personal Data'
  | 'Special Category Data'
  | 'Regulated Data'
  | 'Protected Health Information'
  | 'Payment Card Data';
export type DsarRequestType = 'access' | 'correction' | 'deletion' | 'portability' | 'restriction' | 'objection';
export type PrivacyReportType =
  | 'gdpr_report'
  | 'popia_report'
  | 'iso27701_report'
  | 'privacy_risk_report'
  | 'dpia_report'
  | 'dsar_report'
  | 'data_governance_report'
  | 'board_privacy_pack'
  | 'executive_summary';

export interface PrivacyFrameworkRecord {
  id: string;
  workspaceId: string;
  code: string;
  name: string;
  status: 'active' | 'planned' | 'retired';
  createdBy?: string | null;
  approvedBy?: string | null;
  approvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PrivacyFrameworkLifecycleEvent {
  id: string;
  workspaceId: string;
  privacyFrameworkId: string;
  action: 'adopted' | 'activate' | 'retire' | 'reactivate';
  fromStatus: PrivacyFrameworkRecord['status'] | null;
  toStatus: PrivacyFrameworkRecord['status'];
  actorId: string;
  rationale: string;
  createdAt: string;
}

export interface DataInventoryRecord {
  id: string;
  workspaceId: string;
  dataAssetId: string;
  dataAssetName: string;
  businessOwner: string;
  custodian: string;
  location: string;
  systemName: string;
  application: string;
  department: string;
  country: string;
  jurisdiction: string;
  dataCategory: string;
  sensitivityLevel: string;
  classification: PrivacyClassification;
  retentionRequirement: string;
  legalBasis: string;
  status: PrivacyStatus;
  classificationRiskScore: number;
  classificationScope?: string;
  classificationRationale?: string;
  linkedPolicyIds: string[];
  linkedControlIds: string[];
  linkedEvidenceIds: string[];
  classificationUpdatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DataClassificationEvent {
  id: string;
  workspaceId: string;
  inventoryId: string;
  eventType: 'created' | 'revised';
  actorId: string;
  previousClassification?: string;
  newClassification: PrivacyClassification;
  rationale: string;
  snapshot: DataInventoryRecord;
  createdAt: string;
}

export interface RopaRecord {
  id: string;
  workspaceId: string;
  processingActivity: string;
  purpose: string;
  legalBasis: string;
  dataCategories: string[];
  dataSubjects: string[];
  recipients: string[];
  crossBorderTransfers: string[];
  retentionPeriod: string;
  securityMeasures: string[];
  controllers: string[];
  processors: string[];
  reviewDate: string;
  status: PrivacyStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PrivacyRopaLifecycleEvent {
  id: string;
  workspaceId: string;
  ropaId: string;
  action: 'start' | 'complete';
  fromStatus: PrivacyStatus;
  toStatus: PrivacyStatus;
  actorId: string;
  rationale: string;
  evidence: string[];
  createdAt: string;
}

export interface DpiaRecord {
  id: string;
  workspaceId: string;
  assessmentName: string;
  owner: string;
  purpose: string;
  riskRating: PrivacySeverity;
  likelihood: number;
  impact: number;
  controls: string[];
  residualRisk: number;
  approvalStatus: 'draft' | 'in_review' | 'approved' | 'rejected';
  reviewDate: string;
  evidence: string[];
  linkedRiskIds: string[];
  linkedControlIds: string[];
  linkedAssetIds: string[];
  linkedAiSystemIds: string[];
  linkedVendorIds: string[];
  linkedEvidenceIds: string[];
  createdBy?: string;
  submittedBy?: string;
  submittedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DpiaLifecycleEvent {
  id: string;
  eventType: string;
  previousStatus?: string;
  newStatus?: string;
  notes?: string;
  actorId: string;
  createdAt: string;
}

export interface PrivacyRiskRecord {
  id: string;
  workspaceId: string;
  title: string;
  category: 'unauthorized_access' | 'data_leakage' | 'consent_violation' | 'retention_failure' | 'cross_border' | 'third_party' | 'ai_privacy' | 'regulatory' | 'data_accuracy' | 'complaint';
  severity: PrivacySeverity;
  status: 'identified' | 'assessed' | 'mitigating' | 'accepted' | 'closed';
  owner: string;
  riskScore: number;
  mitigation: string;
  linkedEnterpriseRiskId?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PrivacyRiskLifecycleEvent {
  id: string; workspaceId: string; privacyRiskId: string; action: 'assess' | 'mitigate' | 'accept' | 'close';
  fromStatus: PrivacyRiskRecord['status']; toStatus: PrivacyRiskRecord['status']; priorRiskScore: number; riskScore: number;
  priorMitigation: string; mitigation: string; priorLinkedEnterpriseRiskId?: string | null; linkedEnterpriseRiskId?: string | null;
  actorId: string; rationale: string; evidence: string[]; createdAt: string;
}

export interface ConsentRecord {
  id: string;
  workspaceId: string;
  consentType: string;
  purpose: string;
  dataSubject: string;
  collectionMethod: string;
  dateCollected: string;
  expirationDate?: string | null;
  withdrawalDate?: string | null;
  status: 'granted' | 'withdrawn' | 'expired' | 'renewed';
  evidence: string;
  consentHistory: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PrivacyConsentDecisionEvent {
  id: string;
  workspaceId: string;
  consentId: string;
  action: 'renew' | 'withdraw';
  fromStatus: ConsentRecord['status'];
  toStatus: ConsentRecord['status'];
  priorExpirationDate?: string | null;
  expirationDate?: string | null;
  actorId: string;
  rationale: string;
  evidence: string[];
  createdAt: string;
}

export interface DsarRecord {
  id: string;
  workspaceId: string;
  requestId: string;
  requestType: DsarRequestType;
  dataSubject: string;
  submissionDate: string;
  dueDate: string;
  status: 'submitted' | 'in_progress' | 'completed' | 'overdue' | 'rejected';
  owner: string;
  evidence: string[];
  completionDate?: string | null;
  slaCompliant: boolean;
  rejectedAt?: string | null;
  rejectedBy?: string | null;
  rejectionRationale?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DsarLifecycleEvent {
  id: string;
  workspaceId: string;
  dsarId: string;
  action: 'start' | 'complete' | 'reject';
  fromStatus: string;
  toStatus: string;
  actorId: string;
  rationale?: string | null;
  evidence: string[];
  createdAt: string;
}

export interface PrivacyBreachRecord {
  id: string;
  workspaceId: string;
  breachType: string;
  discoveryDate: string;
  affectedRecords: number;
  affectedIndividuals: number;
  rootCause: string;
  riskLevel: PrivacySeverity;
  regulatorNotificationStatus: 'required' | 'sent' | 'not_required';
  customerNotificationStatus: 'required' | 'sent' | 'not_required';
  remediation: string;
  status: 'open' | 'investigating' | 'remediating' | 'closed';
  createdAt: string;
  updatedAt: string;
}

export interface PrivacyBreachLifecycleEvent {
  id: string;
  workspaceId: string;
  breachId: string;
  action: 'investigate' | 'remediate' | 'close';
  fromStatus: PrivacyBreachRecord['status'];
  toStatus: PrivacyBreachRecord['status'];
  priorRegulatorNotificationStatus: PrivacyBreachRecord['regulatorNotificationStatus'];
  regulatorNotificationStatus: PrivacyBreachRecord['regulatorNotificationStatus'];
  priorCustomerNotificationStatus: PrivacyBreachRecord['customerNotificationStatus'];
  customerNotificationStatus: PrivacyBreachRecord['customerNotificationStatus'];
  actorId: string;
  rationale: string;
  evidence: string[];
  createdAt: string;
}

export interface RetentionRecord {
  id: string;
  workspaceId: string;
  assetName: string;
  retentionPeriod: string;
  legalHold: boolean;
  deletionSchedule: string;
  archiveStatus: PrivacyStatus;
  disposalStatus: PrivacyStatus;
  reviewDate: string;
  violationStatus: PrivacyStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PrivacyRetentionDecisionEvent {
  id: string;
  workspaceId: string;
  retentionId: string;
  action: 'place_hold' | 'release_hold' | 'record_archive' | 'record_disposal' | 'record_violation' | 'resolve_violation';
  priorLegalHold: boolean;
  legalHold: boolean;
  priorArchiveStatus: PrivacyStatus;
  archiveStatus: PrivacyStatus;
  priorDisposalStatus: PrivacyStatus;
  disposalStatus: PrivacyStatus;
  priorViolationStatus: PrivacyStatus;
  violationStatus: PrivacyStatus;
  actorId: string;
  rationale: string;
  evidence: string[];
  createdAt: string;
}

export interface DataTransferRecord {
  id: string;
  workspaceId: string;
  transferName: string;
  transferType: 'cross_border' | 'international';
  transferMechanism: string;
  jurisdiction: string;
  sccInPlace: boolean;
  bcrInPlace: boolean;
  transferRiskRating: PrivacySeverity;
  reviewStatus: 'pending_review' | 'approved' | 'rejected';
  reviewDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrivacyTransferDecisionEvent {
  id: string;
  workspaceId: string;
  transferId: string;
  action: 'approve' | 'reject';
  fromStatus: 'pending_review';
  toStatus: 'approved' | 'rejected';
  actorId: string;
  rationale: string;
  evidence: string[];
  createdAt: string;
}

export interface ThirdPartyPrivacyRecord {
  id: string;
  workspaceId: string;
  vendorName: string;
  role: 'processor' | 'subprocessor' | 'controller';
  privacyAssessmentStatus: PrivacyStatus;
  dataTransferRisk: PrivacySeverity;
  dpaStatus: PrivacyStatus;
  complianceRating: number;
  privacyIncidentCount: number;
  contractClauses: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ThirdPartyPrivacyAssessmentEvent {
  id: string;
  workspaceId: string;
  thirdPartyId: string;
  action: 'start' | 'complete';
  fromStatus: string;
  toStatus: string;
  priorDpaStatus: string;
  dpaStatus: string;
  priorComplianceRating: number;
  complianceRating: number;
  priorContractClauses: string[];
  contractClauses: string[];
  evidence: string[];
  actorId: string;
  rationale: string;
  createdAt: string;
}

export interface PrivacyControlRecord {
  id: string;
  workspaceId: string;
  controlName: string;
  category: 'governance' | 'consent' | 'retention' | 'security' | 'transparency' | 'data_subject_rights' | 'transfer' | 'monitoring';
  mappedFrameworks: string[];
  status: PrivacyStatus;
  evidenceCoveragePercent: number;
  createdAt: string;
  updatedAt: string;
}

export interface DataGovernanceRecord {
  id: string;
  workspaceId: string;
  dataDomain: string;
  dataOwner: string;
  dataSteward: string;
  dataCustodian: string;
  dataQualityScore: number;
  lifecycleStage: string;
  glossaryTerm: string;
  status: PrivacyStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PrivacyGovernanceLifecycleEvent {
  id: string;
  workspaceId: string;
  governanceId: string;
  action: 'start' | 'complete';
  fromStatus: PrivacyStatus;
  toStatus: PrivacyStatus;
  dataOwner: string;
  dataSteward: string;
  dataCustodian: string;
  lifecycleStage: string;
  glossaryTerm: string;
  actorId: string;
  rationale: string;
  evidence: string[];
  createdAt: string;
}

export interface DataLineageRecord {
  id: string;
  workspaceId: string;
  lineageName: string;
  source: string;
  transformation: string;
  processing: string;
  storage: string;
  sharing: string;
  retention: string;
  disposal: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrivacyLineageReviewEvent {
  id: string;
  workspaceId: string;
  lineageId: string;
  priorContext: Omit<DataLineageRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>;
  reviewedContext: Omit<DataLineageRecord, 'id' | 'workspaceId' | 'createdAt' | 'updatedAt'>;
  actorId: string;
  rationale: string;
  evidence: string[];
  createdAt: string;
}

export interface DataQualityRecord {
  id: string;
  workspaceId: string;
  datasetName: string;
  completeness: number;
  accuracy: number;
  consistency: number;
  timeliness: number;
  validity: number;
  uniqueness: number;
  qualityScore: number;
  remediationAction: string;
  status: PrivacyStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PrivacyQualityLifecycleEvent {
  id: string;
  workspaceId: string;
  qualityId: string;
  action: 'start' | 'complete';
  fromStatus: string;
  toStatus: string;
  priorQualityScore: number;
  qualityScore: number;
  completeness: number;
  accuracy: number;
  consistency: number;
  timeliness: number;
  validity: number;
  uniqueness: number;
  remediationAction: string;
  actorId: string;
  rationale: string;
  evidence: string[];
  createdAt: string;
}

export interface DataDiscoveryRecord {
  id: string;
  workspaceId: string;
  repositoryName: string;
  repositoryType: 'application' | 'database' | 'cloud_service' | 'file_repository';
  piiLocations: string[];
  sensitiveDataLocations: string[];
  dataFlowMapping: string[];
  owner: string;
  status: PrivacyStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PrivacyDiscoveryLifecycleEvent {
  id: string;
  workspaceId: string;
  discoveryId: string;
  action: 'start' | 'complete';
  fromStatus: string;
  toStatus: string;
  piiLocations: string[];
  sensitiveDataLocations: string[];
  dataFlowMapping: string[];
  actorId: string;
  rationale: string;
  evidence: string[];
  createdAt: string;
}

export interface PrivacyComplianceProgramRecord {
  id: string;
  workspaceId: string;
  frameworkCode: string;
  frameworkName: string;
  score: number;
  targetScore: number;
  gapCount: number;
  evidenceCoveragePercent: number;
  riskExposureScore: number;
  controlCoveragePercent: number;
  readinessPercent: number;
  status: 'healthy' | 'watch' | 'critical';
  createdAt: string;
  updatedAt: string;
}

export interface PrivacyComplianceAssessmentEvent {
  id: string;
  workspaceId: string;
  complianceProgramId: string;
  priorScore: number | null;
  score: number;
  targetScore: number;
  gapCount: number;
  evidenceCoveragePercent: number;
  riskExposureScore: number;
  controlCoveragePercent: number;
  readinessPercent: number;
  status: PrivacyComplianceProgramRecord['status'];
  actorId: string;
  rationale: string;
  evidence: string[];
  createdAt: string;
}

export interface PrivacyAuditRecord {
  id: string;
  workspaceId: string;
  auditName: string;
  auditType: 'privacy' | 'dpia_review' | 'regulatory' | 'consent' | 'retention' | 'third_party';
  status: 'planned' | 'in_progress' | 'complete';
  findingsCount: number;
  recommendationsCount: number;
  owner: string;
  dueDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface PrivacyAuditLifecycleEvent {
  id: string;
  workspaceId: string;
  auditId: string;
  action: 'start' | 'complete';
  fromStatus: PrivacyAuditRecord['status'];
  toStatus: PrivacyAuditRecord['status'];
  priorFindingsCount: number;
  findingsCount: number;
  priorRecommendationsCount: number;
  recommendationsCount: number;
  actorId: string;
  rationale: string;
  evidence: string[];
  createdAt: string;
}

export interface PrivacyReportRecord {
  id: string;
  workspaceId: string;
  reportType: PrivacyReportType;
  title: string;
  status: 'generated' | 'distributed' | 'approved';
  generatedBy: string;
  summary: string[];
  generatedAt: string;
  reportingCenterReportId?: string | null;
}

export interface PrivacySummary {
  complianceScore: number | null;
  openPrivacyRisks: number;
  piiAssets: number;
  sensitiveDataAssets: number;
  dsarRequests: number;
  openDsars: number;
  overdueDsars: number;
  openDpias: number;
  dataBreaches: number;
  thirdPartyProcessors: number;
  consentCoverage: number | null;
  retentionCompliance: number | null;
  privacyAuditStatus: number | null;
}

export interface PrivacyAnalytics {
  privacyTrend: Array<{ month: string; score: number }>;
  consentTrend: Array<{ month: string; value: number }>;
  dsarTrend: Array<{ month: string; value: number }>;
  retentionTrend: Array<{ month: string; value: number }>;
  thirdPartyTrend: Array<{ label: string; value: number }>;
  classificationDistribution: Array<{ label: string; value: number }>;
  riskHeatmap: Array<{ category: string; riskScore: number }>;
}

export interface PrivacyExecutiveView {
  privacyScore: number | null;
  openPrivacyRisks: number;
  privacyIncidents: number;
  dsarPerformance: string;
  thirdPartyExposure: string;
  complianceStatus: string;
  dataTransferRisk: string;
  retentionCompliance: string;
}

export interface PrivacyState {
  summary: PrivacySummary;
  frameworks: PrivacyFrameworkRecord[];
  dataInventory: DataInventoryRecord[];
  ropaRecords: RopaRecord[];
  dpias: DpiaRecord[];
  risks: PrivacyRiskRecord[];
  consents: ConsentRecord[];
  dsars: DsarRecord[];
  breaches: PrivacyBreachRecord[];
  retentionRecords: RetentionRecord[];
  transfers: DataTransferRecord[];
  thirdParties: ThirdPartyPrivacyRecord[];
  controls: PrivacyControlRecord[];
  governanceRecords: DataGovernanceRecord[];
  lineages: DataLineageRecord[];
  qualityRecords: DataQualityRecord[];
  discoveryRecords: DataDiscoveryRecord[];
  compliancePrograms: PrivacyComplianceProgramRecord[];
  audits: PrivacyAuditRecord[];
  reports: PrivacyReportRecord[];
  analytics: PrivacyAnalytics;
  executiveView: PrivacyExecutiveView;
}
