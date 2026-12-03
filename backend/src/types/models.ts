// ============================================
// Common Types
// ============================================

// Flexible framework code - allows any string for data-driven frameworks
export type ControlFrameworkCode = string;

// Legacy alias for backwards compatibility
export type ControlFramework = ControlFrameworkCode;

// Framework entity from the database
export interface Framework {
  id: string;
  code: ControlFrameworkCode;
  name: string;
  category: string;
  description?: string;
  isAiHealthcare: boolean;
  isPrivacy: boolean;
  isDefault: boolean;
  colorHex?: string;
  applicableControls?: number;
  implementedControls?: number;
  complianceScore?: number;
  status?: 'Excellent' | 'Good' | 'Moderate' | 'Needs Attention';
  linkedRisks?: number;
  linkedControls?: number;
  linkedEvidence?: number;
  linkedAudits?: number;
  createdAt: string;
  updatedAt: string;
}

// ============================================
// Audit Readiness Types
// ============================================

export type ReadinessStatus = 'not_started' | 'in_progress' | 'ready';

export type ReadinessArea = {
  id: string;
  workspaceId: string;
  framework: ControlFramework;
  domain: string; // e.g. "Access Control", "Asset Management"
  score: number; // 0-100 readiness %
  status: ReadinessStatus;
  createdAt: string;
  updatedAt: string;
};

export type ReadinessItem = {
  id: string;
  workspaceId: string;
  areaId: string;
  controlId?: string;
  riskId?: string;
  question: string;
  status: ReadinessStatus;
  owner: string;
  dueDate?: string;
  evidenceId?: string;
  createdAt: string;
  updatedAt: string;
};

export type ReadinessSummary = {
  framework: ControlFramework;
  readinessPercent: number;
  totalAreas: number;
  readyAreas: number;
  openItems: number;
};

// ============================================
// Training & Awareness Types
// ============================================

export type TrainingStatus =
  | 'assigned'
  | 'not_started'
  | 'awaiting_acknowledgement'
  | 'in_progress'
  | 'completed'
  | 'passed'
  | 'failed'
  | 'overdue'
  | 'exempted'
  | 'cancelled'
  | 'expired'
  | 'refresher_required';

export type TrainingDeliveryFormat =
  | 'internal_video'
  | 'document'
  | 'external_lms'
  | 'classroom'
  | 'other';

export type TrainingCourse = {
  id: string;
  workspaceId: string | null;  // null = global/seeded course
  title: string;
  description?: string;
  durationMinutes?: number;
  mandatory: boolean;
  deliveryFormat: TrainingDeliveryFormat;
  contentUrl?: string;
  frameworkCodes: string[];
  category?: string;
  isCustom: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  // Computed fields from assignments
  totalAssignments?: number;
  completedAssignments?: number;
  overdueAssignments?: number;
  completionRate?: number | null;
};

export interface CreateTrainingCourseInput {
  title: string;
  description?: string;
  durationMinutes?: number;
  mandatory?: boolean;
  deliveryFormat?: TrainingDeliveryFormat;
  contentUrl?: string;
  frameworkCodes?: string[];
  category?: string;
}

export type TrainingAssignment = {
  id: string;
  workspaceId: string;
  courseId: string;
  userId: string;
  userName: string; // denormalized for display
  status: TrainingStatus;
  assignedAt: string;
  dueAt?: string;
  completedAt?: string;
};

export type CampaignStatus = 'planned' | 'active' | 'completed' | 'cancelled';

export type AwarenessCampaign = {
  id: string;
  workspaceId: string;
  title: string;
  topic: string; // e.g. Phishing, Passwords, Social Engineering
  channel: 'email' | 'poster' | 'event' | 'phishing_sim' | 'video' | 'portal';
  startDate: string;
  endDate?: string;
  status: CampaignStatus;
  participants: number;
  completionRate?: number;
  clickRate?: number; // for phishing simulations
};

export type TrainingDashboard = {
  overallCompletionRate: number | null;
  overdueAssignments: number;
  activeCampaigns: number;
  totalCourses: number;
  totalAssignments: number;
  lastCampaignSummary?: {
    title: string;
    topic: string;
    completionRate?: number;
    clickRate?: number;
  };
};

// ============================================
// Training Practice & Engagements Types
// ============================================

export type EngagementType =
  | 'one_off'
  | 'ongoing_program'
  | 'managed_service'
  | 'retainer';

export type EngagementStatus =
  | 'draft'
  | 'proposed'
  | 'signed'
  | 'in_delivery'
  | 'completed'
  | 'archived';

export type BillingBasis = 'per_user' | 'per_department' | 'per_year' | 'fixed_fee';

export interface PricingModel {
  id: string;
  code: string;
  name: string;
  billingBasis: BillingBasis;
  currency: string;
  unitPrice: number;
  minUnits?: number;
  maxUnits?: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePricingModelInput {
  code: string;
  name: string;
  billingBasis: BillingBasis;
  currency: string;
  unitPrice: number;
  minUnits?: number;
  maxUnits?: number;
  notes?: string;
}

export interface TrainingEngagement {
  id: string;
  workspaceId: string;
  title: string;
  clientName?: string;
  engagementType: EngagementType;
  status: EngagementStatus;
  pricingModelId?: string;
  estimatedUsers?: number;
  startDate?: string;
  endDate?: string;
  primaryContact?: string;
  proposalUrl?: string;
  sowUrl?: string;
  createdAt: string;
  updatedAt: string;
  frameworkCodes?: string[];
}

export interface CreateTrainingEngagementInput {
  title: string;
  clientName?: string;
  engagementType: EngagementType;
  status?: EngagementStatus;
  pricingModelId?: string;
  estimatedUsers?: number;
  startDate?: string;
  endDate?: string;
  primaryContact?: string;
  proposalUrl?: string;
  sowUrl?: string;
  frameworkCodes?: string[];
}

// ============================================
// Awareness Content Library Types
// ============================================

export type AwarenessContentType =
  | 'proposal_template'
  | 'sow_template'
  | 'breach_report'
  | 'regulatory_case'
  | 'incident_summary'
  | 'risk_assessment'
  | 'audit_finding_template'
  | 'statistic'
  | 'board_expectation'
  | 'training_deck'
  | 'outline';

export type AwarenessContentSource = 'internal' | 'external' | 'regulator' | 'news';

export interface AwarenessContent {
  id: string;
  workspaceId: string | null; // null = global content
  type: AwarenessContentType;
  title: string;
  summary?: string;
  source?: AwarenessContentSource;
  linkUrl?: string;
  createdAt: string;
  updatedAt: string;
  frameworkCodes?: string[];
}

export interface CreateAwarenessContentInput {
  type: AwarenessContentType;
  title: string;
  summary?: string;
  source?: AwarenessContentSource;
  linkUrl?: string;
  frameworkCodes?: string[];
}

// ============================================
// KPI Types
// ============================================

export type KpiCategory = 'training' | 'phishing' | 'behavior' | 'audit';
export type KpiTargetDirection = 'up' | 'down';

export interface KpiDefinition {
  id: string;
  code: string;
  name: string;
  description?: string;
  category: KpiCategory;
  targetDirection: KpiTargetDirection;
  createdAt: string;
  updatedAt: string;
}

export interface CreateKpiDefinitionInput {
  code: string;
  name: string;
  description?: string;
  category: KpiCategory;
  targetDirection: KpiTargetDirection;
}

export interface KpiSnapshot {
  id: string;
  workspaceId: string;
  engagementId?: string;
  kpiId: string;
  periodStart: string;
  periodEnd: string;
  value: number;
  createdAt: string;
}

export interface CreateKpiSnapshotInput {
  engagementId?: string;
  kpiId: string;
  periodStart: string;
  periodEnd: string;
  value: number;
}

// ============================================
// Risk Management Types
// ============================================

export type RiskStatus = 'identified' | 'assessed' | 'treated' | 'new' | 'open' | 'under_review' | 'treatment_planned' | 'treatment_in_progress' | 'accepted' | 'monitored' | 'closed' | 'deferred' | 'cancelled';
export type RiskTreatmentStrategy = 'mitigate' | 'accept' | 'transfer' | 'avoid' | 'monitor';
export type RiskTreatmentStatus = 'not_started' | 'planned' | 'in_progress' | 'awaiting_evidence' | 'under_review' | 'completed' | 'overdue' | 'accepted' | 'deferred' | 'cancelled';
export type RiskReviewStatus = 'not_reviewed' | 'review_due' | 'in_review' | 'reviewed' | 'overdue' | 'reassessment_required';

export type RiskCategory = 'information_security' | 'privacy' | 'vendor' | 'operational' | 'compliance' | 'strategic';
export type RiskCiaImpact = 'Confidentiality' | 'Integrity' | 'Availability';

  export type Risk = {
    riskRef?: string;
    libraryRiskId?: string;
    legacyCompatibility?: boolean;
    treatmentRequired?: boolean | null;
    escalationRequired?: boolean | null;
  methodologyId?: string | null; methodologyVersion?: number | null;
  methodology?: import('../repositories/riskMethodologyRepo.js').Methodology | null;
  inherentScore?: number | null; inherentRating?: string | null;
  residualScore?: number | null; residualRating?: string | null;
  targetScore?: number | null; targetRating?: string | null; methodologyOutsideAppetite?: boolean | null;
  inherentFactors?: Record<string, number> | null; residualFactors?: Record<string, number> | null; targetFactors?: Record<string, number> | null;
  id: string;
  workspaceId: string;
  title: string;
  description: string;
  owner: string;
  category: RiskCategory;
  status: RiskStatus;
  inherentLikelihood: number; // 1-5
  inherentImpact: number; // 1-5
  residualLikelihood: number; // 1-5
  residualImpact: number; // 1-5
  ciaImpacts: RiskCiaImpact[];
  dueDate?: string;
  treatmentPlan?: string;
  treatmentStrategy?: RiskTreatmentStrategy;
  treatmentOwner?: string;
  treatmentStatus?: RiskTreatmentStatus;
  treatmentProgress?: number;
  treatmentDueDate?: string;
  targetLikelihood?: number;
  targetImpact?: number;
  acceptanceRationale?: string;
  acceptedBy?: string;
  acceptedAt?: string;
  nextReviewDate?: string;
  lastReviewedAt?: string;
  reviewStatus?: RiskReviewStatus;
  reviewNotes?: string;
  reviewOwner?: string;
  reassessmentRequired?: boolean;
  controlIds?: string[];
  createdAt: string;
  updatedAt: string;
};

export type CreateRiskInput = {
  title: string;
  description?: string;
  owner: string;
  category: RiskCategory;
  inherentLikelihood: number;
  inherentImpact: number;
  residualLikelihood?: number;
  residualImpact?: number;
  ciaImpacts: RiskCiaImpact[];
  dueDate?: string;
  treatmentPlan?: string;
  treatmentStrategy?: RiskTreatmentStrategy;
  treatmentOwner?: string;
  treatmentStatus?: RiskTreatmentStatus;
  treatmentProgress?: number;
  treatmentDueDate?: string;
  targetLikelihood?: number;
  targetImpact?: number;
  inherentFactors?: Record<string, number>;
  residualFactors?: Record<string, number>;
  targetFactors?: Record<string, number> | null;
  acceptanceRationale?: string;
  nextReviewDate?: string;
  reviewStatus?: RiskReviewStatus;
  reviewNotes?: string;
  reviewOwner?: string;
  reassessmentRequired?: boolean;
  status?: RiskStatus;
};

// ============================================
// Control Library Types
// ============================================

export type ControlStatus =
  | 'not_implemented'
  | 'in_progress'
  | 'implemented'
  | 'not_applicable';

export type Control = {
  id: string;
  workspaceId: string;
  title: string;
  description: string;
  owner: string;
  status: ControlStatus;
  domain?: string; // e.g. "Access Control", "Data Protection"
  primaryFramework?: ControlFramework;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
};

export type ControlFrameworkMapping = {
  id: string;
  controlId: string;
  framework: ControlFramework;
  reference: string; // e.g. "A.9.1.1" for ISO27001, "CC6.1" for SOC2
  type?: 'TYPE_I' | 'TYPE_II' | null; // Only for SOC1/SOC2
};

export type CreateControlInput = {
  title: string;
  description?: string;
  owner: string;
  status?: ControlStatus;
  domain?: string;
  primaryFramework?: ControlFramework;
};

export type CreateControlMappingInput = {
  controlId: string;
  framework: ControlFramework;
  reference: string;
  type?: 'TYPE_I' | 'TYPE_II' | null;
};

// Enriched control with frameworks array for API responses
export type ControlWithFrameworks = Control & {
  frameworks: ControlFramework[];
};

// ============================================
// Evidence Types
// ============================================

export type EvidenceType = 'policy' | 'configuration' | 'log' | 'screenshot' | 'report' | 'other';

export type EvidenceItem = {
  id: string;
  workspaceId: string;
  name: string;
  description?: string;
  type: EvidenceType;
  locationUrl?: string;
  controlId?: string;
  riskId?: string;
  collectedBy: string;
  collectedAt: string;
  lastReviewedAt?: string;
  reviewStatus?: 'draft' | 'pending_review' | 'approved' | 'rejected';
  createdBy?: string;
  submittedBy?: string;
  submittedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  reviewNotes?: string;
  sourceType?: 'manual_reference' | 'automated_collection' | 'external_system';
  sourceSystem?: string;
  sourceReference?: string;
  attachmentStatus?: 'none' | 'external_reference' | 'stored';
  expiresAt?: string;
};

export type CreateEvidenceInput = {
  name: string;
  description?: string;
  type: EvidenceType;
  locationUrl?: string;
  controlId?: string;
  riskId?: string;
  collectedBy: string;
  collectedAt?: string;
  sourceType?: 'manual_reference' | 'automated_collection' | 'external_system';
  sourceSystem?: string;
  sourceReference?: string;
  expiresAt?: string;
};

// ============================================
// Derived Dashboard Issue Types
// ============================================

export type DashboardIssueStatus = 'Open' | 'In Progress' | 'Blocked' | 'Awaiting Evidence' | 'Awaiting Review' | 'Completed' | 'Deferred' | 'Cancelled' | 'Pending' | 'Resolved';
export type DashboardIssuePriority = 'Critical' | 'High' | 'Medium' | 'Low';
export type DashboardIssueSourceType = 'Risk' | 'Treatment' | 'Control' | 'Evidence' | 'Audit Readiness' | 'Regulatory' | 'Workflow' | 'Incident' | 'Vulnerability' | 'Access Review' | 'Asset Review' | 'Vendor' | 'Review Task' | 'Training' | 'Manual';
export type CiaImpact = 'Confidentiality' | 'Integrity' | 'Availability';

export interface DashboardIssueRecord {
  id: string;
  actionRef?: string;
  workspaceId: string;
  title: string;
  description?: string;
  owner: string;
  status: DashboardIssueStatus;
  priority: DashboardIssuePriority;
  dueDate?: string;
  domain: string;
  sourceType: DashboardIssueSourceType;
  sourceReference?: string;
  sourceStatus?: string;
  isOverdue: boolean;
  linkedRiskId?: string;
  linkedRiskRef?: string;
    linkedLibraryRiskId?: string;
    linkedTreatmentPlanId?: string;
  linkedControlIds: string[];
  linkedEvidenceIds: string[];
  linkedReviewTaskIds: string[];
  linkedTrainingAssignmentIds: string[];
  ciaImpacts: CiaImpact[];
    updatedAt?: string;
    completedAt?: string;
    notes?: string;
    outsideAppetite?: boolean;
    blockerReason?: string;
    evidenceRequired?: string;
    sourceManaged?: boolean;
    treatmentProgress?: number;
    targetRiskScore?: number | null;
    targetRiskRating?: string | null;
    expectedResidualScore?: number | null;
    expectedResidualRating?: string | null;
    activityHistory?: import('./activityLedger.js').ActivityLedgerEntry[];
}

// ============================================
// ============================================
// Asset Management Types
// ============================================

export type AssetType =
  | "information_asset"
  | "hardware_asset"
  | "software_asset"
  | "cloud_asset"
  | "application"
  | "database"
  | "network_device"
  | "facility"
  | "ai_system"
  | "vendor_owned_asset"
  | "mobile_device"
  | "infrastructure"
  | "saas"
  | "endpoint"
  | "data_store"
  | "other";

export type AssetCriticality = "low" | "medium" | "high" | "critical";

export type AssetStatus =
  | "requested"
  | "approved"
  | "procured"
  | "received"
  | "assigned"
  | "active"
  | "under_maintenance"
  | "retired"
  | "disposed"
  | "planned";

export type AssetClassification = "Public" | "Internal" | "Confidential" | "Restricted";
export type AssetRiskRating = "low" | "medium" | "high" | "critical";
export type AssetBarcodeType = "code128" | "code39" | "ean13";

export type AssetLifecycleEventType =
  | 'created'
  | 'assigned'
  | 'scanned'
  | 'location_updated'
  | 'verified'
  | 'retired'
  | 'disposed'
  | 'classified'
  | 'risk_updated'
  | 'linked_to_risk'
  | 'review_completed'
  | 'qr_generated'
  | 'barcode_generated'
  | 'status_changed'
  | 'updated';

export interface AssetLocationSnapshot {
  latitude: number;
  longitude: number;
  capturedAt: string;
  address?: string;
  building?: string;
  floor?: string;
  room?: string;
  rack?: string;
}

export interface Asset {
  id: string;
  workspaceId: string;
  assetTag?: string;
  name: string;
  description?: string;
  type: AssetType;
  owner: string;
  assetCategory?: string;
  assetOwner?: string;
  businessOwner?: string;
  technicalOwner?: string;
  custodian?: string;
  reviewer?: string;
  approver?: string;
  department?: string;
  businessUnit?: string;
  location?: string;
  criticality: AssetCriticality;
  classification?: AssetClassification;
  dataClassification?: string;
  lifecycleStatus?: AssetStatus;
  status: AssetStatus;
  purchaseDate?: string;
  warrantyDate?: string;
  endOfLifeDate?: string;
  lastReviewDate?: string;
  nextReviewDate?: string;
  vendorDependency?: AssetRiskRating;
  vulnerabilities?: number;
  riskRating?: AssetRiskRating;
  riskScore?: number;
  riskTrend?: 'down' | 'flat' | 'up';
  openIssuesCount?: number;
  openFindingsCount?: number;
  missingControlsCount?: number;
  evidenceGapCount?: number;
  missingOwner?: boolean;
  complianceStatus?: string;
  frameworkCodes?: string[];
  linkedRiskIds?: string[];
  linkedControlIds?: string[];
  linkedEvidenceIds?: string[];
  linkedPolicyIds?: string[];
  linkedIssueIds?: string[];
  linkedAuditIds?: string[];
  notes?: string;
  linkedVendorId?: string;
  qrCodeValue?: string;
  qrCodeDataUrl?: string;
  barcodeValue?: string;
  barcodeType?: AssetBarcodeType;
  barcodeDataUrl?: string;
  lastKnownLocation?: AssetLocationSnapshot | null;
  createdAt: string;
  updatedAt: string;
}

export interface AssetLocationHistoryEntry extends AssetLocationSnapshot {
  id: string;
  workspaceId: string;
  assetId: string;
  capturedByUserId?: string;
  capturedByEmail?: string;
  device?: string;
  source?: string;
  notes?: string;
}

export interface AssetRelationship {
  id: string;
  workspaceId: string;
  assetId: string;
  relationshipType: 'risk' | 'control' | 'evidence' | 'policy' | 'vendor' | 'issue' | 'audit';
  targetId: string;
  targetName: string;
  createdAt: string;
}

export interface AssetReviewRecord {
  id: string;
  workspaceId: string;
  assetId: string;
  reviewType: 'quarterly' | 'annual' | 'ad_hoc';
  status: 'pending' | 'completed' | 'overdue';
  ownerConfirmed: boolean;
  classificationValidated: boolean;
  riskValidated: boolean;
  locationValidated: boolean;
  reviewer: string;
  completedAt?: string;
  dueAt?: string;
  notes?: string;
}

export interface AssetLifecycleEvent {
  id: string;
  workspaceId: string;
  assetId: string;
  eventType: AssetLifecycleEventType;
  summary: string;
  notes?: string;
  actorUserId?: string;
  actorEmail?: string;
  device?: string;
  ipAddress?: string;
  location?: AssetLocationSnapshot | null;
  createdAt: string;
}

// ============================================
// Vendor Management Types
// ============================================

export type VendorRiskLevel = "low" | "medium" | "high" | "critical";

export type VendorStatus = "onboarding" | "pending_approval" | "active" | "suspended" | "offboarded" | "archived";

export interface Vendor {
  id: string;
  workspaceId: string;
  name: string;
  category: string;
  owner: string;
  riskLevel: VendorRiskLevel;
  status: VendorStatus;
  supplierRef?: string;
  businessService?: string;
  criticality?: VendorRiskLevel;
  informationAccess?: 'none' | 'limited' | 'full';
  businessLocations?: string[];
  onboardingStatus?: string;
  dueDiligenceStatus?: string;
  approvalStatus?: string;
  approvedBy?: string;
  approvedAt?: string;
  suspendedAt?: string;
  offboardedAt?: string;
  archivedAt?: string;
  nextReviewDate?: string;
  hasDPA?: boolean;
  regions?: string[];
  dataTypesProcessed?: string[];
  createdAt: string;
  updatedAt: string;
}

// ============================================
// Governance Document & Review Types
// ============================================

export type GovernanceDocumentType =
  | 'policy'
  | 'standard'
  | 'procedure'
  | 'guideline'
  | 'framework_document'
  | 'risk_document'
  | 'control_document'
  | 'evidence_document'
  | 'audit_document'
  | 'training_material'
  | 'incident_document'
  | 'vendor_document'
  | 'compliance_register'
  | 'management_review_document'
  | 'custom';

export type GovernanceDocumentStatus =
  | 'draft'
  | 'under_review'
  | 'approved'
  | 'published'
  | 'active'
  | 'expired'
  | 'superseded'
  | 'archived'
  | 'retired'
  | 'rejected'
  | 'pending_attestation';

export type GovernanceDocumentClassification =
  | 'public'
  | 'internal'
  | 'confidential'
  | 'restricted';

export interface GovernanceDocument {
  id: string;
  workspaceId: string;
  title: string;
  description?: string;
  docType: GovernanceDocumentType;
  owner: string;
  status: GovernanceDocumentStatus;
  classification?: GovernanceDocumentClassification;
  currentVersion?: string;
  locationUrl?: string;
  reviewFrequencyMonths?: number;
  nextReviewDate?: string;
  lastReviewedAt?: string;
  publishedAt?: string;
  effectiveDate?: string;
  expiryDate?: string;
  archivedAt?: string;
  supersededById?: string;
  attestationRequired: boolean;
  fileName?: string;
  fileSizeBytes?: number;
  mimeType?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateGovernanceDocumentInput {
  title: string;
  description?: string;
  docType: GovernanceDocumentType;
  owner: string;
  status?: GovernanceDocumentStatus;
  classification?: GovernanceDocumentClassification;
  currentVersion?: string;
  locationUrl?: string;
  reviewFrequencyMonths?: number;
  nextReviewDate?: string;
  publishedAt?: string;
  effectiveDate?: string;
  expiryDate?: string;
  archivedAt?: string;
  supersededById?: string;
  attestationRequired?: boolean;
  fileName?: string;
  fileSizeBytes?: number;
  mimeType?: string;
}

export type PolicyRuleOperator = 'equals' | 'contains' | 'in';
export type PolicyRuleField = 'data_classification' | 'business_unit' | 'system_type' | 'location' | 'provider';
export type PolicyRuleResponseMode = 'monitor' | 'review';

export interface PolicyRuleCriterion {
  field: PolicyRuleField;
  operator: PolicyRuleOperator;
  value: string;
}

export interface GovernancePolicyRule {
  id: string;
  workspaceId: string;
  documentId: string;
  name: string;
  description?: string;
  scopeSummary: string;
  matchCriteria: PolicyRuleCriterion[];
  excludeCriteria: PolicyRuleCriterion[];
  severity: 'low' | 'medium' | 'high' | 'critical';
  responseMode: PolicyRuleResponseMode;
  plainLanguageSummary: string;
  status: 'draft' | 'pending_review' | 'active' | 'rejected' | 'archived';
  createdBy?: string;
  submittedBy?: string;
  submittedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  decisionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateGovernancePolicyRuleInput {
  name: string;
  description?: string;
  scopeSummary: string;
  matchCriteria: PolicyRuleCriterion[];
  excludeCriteria: PolicyRuleCriterion[];
  severity: GovernancePolicyRule['severity'];
  responseMode: PolicyRuleResponseMode;
  plainLanguageSummary: string;
}

export interface GovernancePolicyRuleEvent {
  id: string;
  eventType: 'created' | 'updated' | 'submitted' | 'activated' | 'rejected' | 'returned' | 'archived';
  actorUserId?: string;
  actorEmail?: string;
  snapshot: Record<string, unknown>;
  createdAt: string;
}

export type ReviewTaskStatus =
  | 'open'
  | 'in_progress'
  | 'completed'
  | 'overdue'
  | 'cancelled';

export interface ReviewTask {
  id: string;
  workspaceId: string;
  documentId: string;
  title: string;
  description?: string;
  assignee: string;
  assigneeEmail?: string;
  status: ReviewTaskStatus;
  dueAt: string;
  reminderDaysBefore: number[];
  lastReminderSentAt?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

export interface CreateReviewTaskInput {
  documentId: string;
  title: string;
  description?: string;
  assignee: string;
  assigneeEmail?: string;
  dueAt: string;
  reminderDaysBefore?: number[];
}

export type DocumentReviewDecision =
  | 'no_change'
  | 'update_required'
  | 'retire';

export interface DocumentReviewLog {
  id: string;
  workspaceId: string;
  documentId: string;
  reviewTaskId: string;
  reviewedBy: string;
  reviewedAt: string;
  decision: DocumentReviewDecision;
  comments?: string;
  newVersion?: string;
}

export interface CreateDocumentReviewLogInput {
  documentId: string;
  reviewTaskId: string;
  reviewedBy: string;
  decision: DocumentReviewDecision;
  comments?: string;
  newVersion?: string;
}

// ============================================
// Control-Governance-Training Link Types
// ============================================

export type ControlRelationType = 'supports' | 'implements' | 'references';
export type ControlTrainingRelationType = 'reinforces' | 'introduces' | 'advanced';
export type DocumentTrainingRelationType = 'enforces' | 'explains';

export interface ControlGovernanceDocumentLink {
  id: string;
  workspaceId: string;
  controlId: string;
  documentId: string;
  relationType: ControlRelationType;
  createdAt: string;
}

export interface ControlTrainingCourseLink {
  id: string;
  workspaceId: string;
  controlId: string;
  courseId: string;
  relationType: ControlTrainingRelationType;
  createdAt: string;
}

export interface GovernanceDocumentTrainingLink {
  id: string;
  workspaceId: string;
  documentId: string;
  courseId: string;
  relationType: DocumentTrainingRelationType;
  createdAt: string;
}

// ============================================
// Authentication & Authorization Types
// ============================================

export type WorkspaceRole = 'owner' | 'admin' | 'grc' | 'auditor' | 'viewer';

export interface User {
  id: string;
  email: string;
  fullName?: string;
  isActive: boolean;
  mfaEnabled?: boolean;
  mfaLoginRequired?: boolean;
  sensitiveActionMfaRequired?: boolean;
  emailVerified?: boolean;
  failedLoginAttempts?: number;
  lockedUntil?: string | null;
  lastLoginAt?: string | null;
  emailOtpLastSentAt?: string | null;
  emailOtpExpiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserWithPassword extends User {
  passwordHash: string;
  totpSecretEncrypted?: string | null;
  mfaTempSecretEncrypted?: string | null;
  recoveryCodeHashes?: string[];
  emailOtpCodeHash?: string | null;
}

export interface UserPasskey {
  id: string;
  userId: string;
  name: string;
  credentialId: string;
  publicKey: string;
  counter: number;
  transports: string[];
  deviceType?: string | null;
  backedUp?: boolean;
  createdAt: string;
  lastUsedAt?: string | null;
}

export interface AuthSession {
  id: string;
  userId: string;
  workspaceId: string;
  role: WorkspaceRole;
  authMethod: string;
  deviceName?: string | null;
  browserName?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  lastStepUpAt?: string | null;
  lastSeenAt?: string | null;
  expiresAt?: string | null;
  createdAt: string;
  revokedAt?: string | null;
}

export interface WorkspaceUserMembership {
  id: string;
  userId: string;
  workspaceId: string;
  role: WorkspaceRole;
  workspaceName?: string;
  organizationId?: string;
  organizationName?: string;
  tenantId?: string;
  tenantName?: string;
  workspaceStatus?: string;
  createdAt: string;
}

export interface AuthenticatedUserContext {
  user: User;
  workspaceId: string;
  role: WorkspaceRole;
}

// ============================================
// Activity Log Types
// ============================================

export type ActivityEntityType =
  | 'control'
  | 'risk'
  | 'governance_document'
  | 'soa_document'
  | 'training_course'
  | 'training_engagement'
  | 'training_assignment'
  | 'awareness_campaign'
  | 'evidence'
  | 'link'
  | 'asset'
  | 'vendor'
  | 'vendor_assessment'
  | 'vendor_questionnaire'
  | 'vendor_subprocessor'
  | 'vendor_contract'
  | 'vendor_incident';

export type ActivityActionType =
  | 'create'
  | 'update'
  | 'delete'
  | 'status_change'
  | 'link'
  | 'unlink'
  | 'review'
  | 'other';

export interface ActivityLogEntry {
  id: string;
  workspaceId: string;
  userId: string;
  userEmail: string;
  entityType: ActivityEntityType;
  entityId: string;
  action: ActivityActionType;
  summary: string;
  details?: any;
  createdAt: string;
}

// ============================================
// TPRM (Third-Party Risk Management) Types
// ============================================

export type VendorAssessmentType = 'initial' | 'periodic' | 'triggered';
export type VendorAssessmentStatus = 'draft' | 'not_started' | 'in_progress' | 'pending_review' | 'submitted' | 'under_review' | 'completed' | 'approved' | 'approved_with_conditions' | 'rejected' | 'expired';
export type VendorRiskTier = 'critical' | 'high' | 'medium' | 'low';

export interface VendorRiskAssessment {
  id: string;
  workspaceId: string;
  vendorId: string;
  assessmentType: VendorAssessmentType;
  status: VendorAssessmentStatus;
  riskTier?: VendorRiskTier;
  inherentRiskScore?: number;
  residualRiskScore?: number;
  targetRiskScore?: number;
  dueDate?: string;
  completedDate?: string;
  nextReviewDate?: string;
  assessorId?: string;
  reviewerId?: string;
  createdBy?: string;
  submittedBy?: string;
  submittedAt?: string;
  reviewDecision?: string;
  reviewReason?: string;
  reviewedAt?: string;
  evidenceRequirements?: string[];
  evidenceReferences?: string[];
  remediationActions?: Array<Record<string, unknown>>;
  configuration?: Record<string, unknown>;
  findings: VendorAssessmentFinding[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
  // Joined fields
  vendorName?: string;
  assessorName?: string;
  reviewerName?: string;
}

export interface VendorAssessmentFinding {
  id: string;
  title: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  status: 'open' | 'remediated' | 'accepted';
  description?: string;
  recommendation?: string;
  dueDate?: string;
}

export interface CreateVendorRiskAssessmentInput {
  vendorId: string;
  assessmentType?: VendorAssessmentType;
  riskTier?: VendorRiskTier;
  dueDate?: string;
  assessorId?: string;
  notes?: string;
}

export type QuestionnaireType = 'security' | 'privacy' | 'compliance' | 'financial' | 'operational';
export type QuestionnaireStatus = 'draft' | 'sent' | 'in_progress' | 'submitted' | 'reviewed';

export interface VendorQuestionnaire {
  id: string;
  workspaceId: string;
  vendorId?: string;
  assessmentId?: string;
  name: string;
  description?: string;
  questionnaireType: QuestionnaireType;
  isTemplate: boolean;
  status: QuestionnaireStatus;
  sentDate?: string;
  dueDate?: string;
  submittedDate?: string;
  reviewedDate?: string;
  completionPercentage: number;
  riskScore?: number;
  createdBy?: string;
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
  // Joined fields
  vendorName?: string;
  questionCount?: number;
  respondedCount?: number;
}

export interface CreateVendorQuestionnaireInput {
  vendorId?: string;
  assessmentId?: string;
  name: string;
  description?: string;
  questionnaireType?: QuestionnaireType;
  isTemplate?: boolean;
  dueDate?: string;
}

export type QuestionType = 'text' | 'yes_no' | 'multiple_choice' | 'file_upload' | 'rating';

export interface VendorQuestionnaireQuestion {
  id: string;
  questionnaireId: string;
  category: string;
  questionText: string;
  questionType: QuestionType;
  options?: string[];
  isRequired: boolean;
  weight: number;
  riskIfNegative: 'high' | 'medium' | 'low';
  displayOrder: number;
  guidance?: string;
  createdAt: string;
  // Response data (when fetched with response)
  response?: VendorQuestionnaireResponse;
}

export interface CreateVendorQuestionnaireQuestionInput {
  questionnaireId: string;
  category: string;
  questionText: string;
  questionType?: QuestionType;
  options?: string[];
  isRequired?: boolean;
  weight?: number;
  riskIfNegative?: 'high' | 'medium' | 'low';
  displayOrder?: number;
  guidance?: string;
}

export type RiskFlag = 'high' | 'medium' | 'low' | 'none';

export interface VendorQuestionnaireResponse {
  id: string;
  questionId: string;
  responseText?: string;
  responseValue?: Record<string, unknown>;
  fileUrl?: string;
  isCompliant?: boolean;
  riskFlag?: RiskFlag;
  reviewerNotes?: string;
  respondedAt?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateVendorQuestionnaireResponseInput {
  questionId: string;
  responseText?: string;
  responseValue?: Record<string, unknown>;
  fileUrl?: string;
}

export type SubprocessorDataAccess = 'none' | 'limited' | 'full';
export type SubprocessorStatus = 'active' | 'inactive' | 'pending_review';

export interface VendorSubprocessor {
  id: string;
  workspaceId: string;
  vendorId: string;
  name: string;
  description?: string;
  serviceType?: string;
  dataAccess: SubprocessorDataAccess;
  dataTypes: string[];
  location?: string;
  riskTier: VendorRiskTier;
  status: SubprocessorStatus;
  contractEndDate?: string;
  lastReviewed?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  // Joined fields
  vendorName?: string;
}

export interface CreateVendorSubprocessorInput {
  vendorId: string;
  name: string;
  description?: string;
  serviceType?: string;
  dataAccess?: SubprocessorDataAccess;
  dataTypes?: string[];
  location?: string;
  riskTier?: VendorRiskTier;
  contractEndDate?: string;
  notes?: string;
}

export type ContractType = 'msa' | 'dpa' | 'nda' | 'sla' | 'sow' | 'amendment';
export type ContractStatus = 'draft' | 'pending_review' | 'under_review' | 'approved' | 'active' | 'renewal_due' | 'expired' | 'terminated' | 'archived';
export type RenewalType = 'auto' | 'manual' | 'none';

export interface VendorContract {
  id: string;
  workspaceId: string;
  vendorId: string;
  contractName: string;
  contractType: ContractType;
  status: ContractStatus;
  contractRef?: string;
  contractOwner?: string;
  effectiveDate?: string;
  expirationDate?: string;
  renewalDate?: string;
  noticeDate?: string;
  renewalType: RenewalType;
  renewalNoticeDays: number;
  contractValue?: number;
  currency: string;
  keyTerms: Record<string, unknown>;
  relatedBusinessService?: string;
  securityObligations?: string;
  dataProtectionObligations?: string;
  slaRequirements?: string;
  auditRights?: string;
  terminationProvisions?: string;
  exitRequirements?: string;
  renewalDecision?: string;
  documentUrl?: string;
  ownerId?: string;
  approvedBy?: string;
  createdBy?: string;
  approvedAt?: string;
  archivedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
  // Joined fields
  vendorName?: string;
  ownerName?: string;
}

export interface CreateVendorContractInput {
  vendorId: string;
  contractName: string;
  contractType?: ContractType;
  effectiveDate?: string;
  expirationDate?: string;
  renewalDate?: string;
  renewalType?: RenewalType;
  renewalNoticeDays?: number;
  contractValue?: number;
  currency?: string;
  keyTerms?: Record<string, unknown>;
  contractOwner?: string;
  relatedBusinessService?: string;
  securityObligations?: string;
  dataProtectionObligations?: string;
  slaRequirements?: string;
  auditRights?: string;
  terminationProvisions?: string;
  exitRequirements?: string;
  documentUrl?: string;
  ownerId?: string;
  notes?: string;
}

export type IncidentType = 'security_breach' | 'service_outage' | 'compliance_violation' | 'data_loss';
export type IncidentSeverity = 'critical' | 'high' | 'medium' | 'low';
export type IncidentStatus = 'open' | 'investigating' | 'mitigating' | 'resolved' | 'closed';

export interface VendorIncident {
  id: string;
  workspaceId: string;
  vendorId: string;
  incidentType: IncidentType;
  severity: IncidentSeverity;
  status: IncidentStatus;
  title: string;
  description?: string;
  impact?: string;
  dataAffected: boolean;
  dataTypesAffected: string[];
  recordsAffected?: number;
  occurredAt?: string;
  detectedAt?: string;
  reportedAt: string;
  resolvedAt?: string;
  rootCause?: string;
  remediation?: string;
  lessonsLearned?: string;
  reportedBy?: string;
  assignedTo?: string;
  createdAt: string;
  updatedAt: string;
  // Joined fields
  vendorName?: string;
  reportedByName?: string;
  assignedToName?: string;
}

export interface CreateVendorIncidentInput {
  vendorId: string;
  incidentType: IncidentType;
  severity?: IncidentSeverity;
  title: string;
  description?: string;
  impact?: string;
  dataAffected?: boolean;
  dataTypesAffected?: string[];
  recordsAffected?: number;
  occurredAt?: string;
  detectedAt?: string;
  assignedTo?: string;
}

// TPRM Summary Types for Executive Dashboard
export interface TPRMSummary {
  totalVendors: number;
  vendorsByRiskTier: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  assessmentsDue: number;
  overdueAssessments: number;
  openIncidents: number;
  criticalIncidents: number;
  contractsExpiringSoon: number;
  pendingQuestionnaires: number;
  averageRiskScore: number;
}

// ============================================
// API Response Types
// ============================================

export type ApiResponse<T> = {
  data: T | null;
  error: ApiError | null;
};

export type ApiError = {
  code: string;
  message: string;
};
