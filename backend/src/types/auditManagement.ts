export type AuditType =
  | 'internal_audit'
  | 'external_audit'
  | 'supplier_audit'
  | 'certification_audit'
  | 'sox_audit'
  | 'iso_audit'
  | 'regulatory_audit'
  | 'operational_audit'
  | 'it_audit'
  | 'cybersecurity_audit'
  | 'ai_audit';

export type AuditStatus =
  | 'planned'
  | 'scoping'
  | 'fieldwork'
  | 'reporting'
  | 'follow_up'
  | 'completed'
  | 'cancelled';

export type AuditPriority = 'low' | 'medium' | 'high' | 'critical';
export type AuditFindingStatus = 'open' | 'in_progress' | 'ready_for_validation' | 'closed' | 'overdue';
export type AuditRiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type AuditTestResult = 'not_tested' | 'pass' | 'fail' | 'exception' | 'observation';
export type AuditTestMethod = 'document_review' | 'interview' | 'observation' | 'walkthrough' | 'inspection' | 'reperformance' | 'sampling';
export type AuditUniverseEntityType =
  | 'business_unit'
  | 'application'
  | 'process'
  | 'asset'
  | 'supplier'
  | 'ai_system'
  | 'control'
  | 'location'
  | 'department'
  | 'risk_domain';

export interface AnnualAuditPlanItem {
  id: string;
  workspaceId: string;
  auditId: string;
  auditName: string;
  auditType: AuditType;
  department: string;
  framework: string;
  auditor: string;
  startDate: string;
  endDate: string;
  status: AuditStatus;
  priority: AuditPriority;
  riskRating: number;
  budget: number;
  hours: number;
  owner: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEngagementRecord {
  id: string;
  workspaceId: string;
  planItemId: string;
  auditName: string;
  auditType: AuditType;
  objectives: string[];
  scope: string[];
  outOfScope: string[];
  auditCriteria: string[];
  auditFramework: string;
  riskAreas: string[];
  testingStrategy: string;
  samplingApproach: string;
  leadAuditor: string;
  status: AuditStatus;
  createdAt: string;
  updatedAt: string;
}

export interface AuditUniverseEntity {
  id: string;
  workspaceId: string;
  entityType: AuditUniverseEntityType;
  name: string;
  owner: string;
  department: string;
  framework: string;
  criticality: AuditPriority;
  readinessScore: number;
  linkedReference: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditWorkpaperRecord {
  id: string;
  workspaceId: string;
  engagementId: string;
  title: string;
  testingProcedures: string[];
  samplingNotes: string;
  evidenceCollection: string[];
  notes: string;
  observations: string[];
  attachments: string[];
  reviewerSignoff: string | null;
  createdByUserId: string | null;
  reviewStatus: 'draft' | 'in_review' | 'approved' | 'rejected';
  submittedByUserId: string | null;
  submittedAt: string | null;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  reviewRationale: string | null;
  versionTag: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditWorkpaperReviewEvent {
  id: string;
  workspaceId: string;
  workpaperId: string;
  action: 'created' | 'submitted' | 'approved' | 'rejected';
  fromStatus: AuditWorkpaperRecord['reviewStatus'] | null;
  toStatus: AuditWorkpaperRecord['reviewStatus'];
  actorUserId: string;
  rationale: string;
  createdAt: string;
}

export interface AuditTestRecord {
  id: string;
  workspaceId: string;
  engagementId: string;
  controlTested: string;
  controlId: string | null;
  controlTitle: string | null;
  controlOwner: string;
  testObjective: string | null;
  testProcedure: string | null;
  testMethod: AuditTestMethod | null;
  samplingApproach: string | null;
  sampleReference: string | null;
  auditorUserId: string | null;
  executedByUserId: string | null;
  completedAt: string | null;
  conclusion: string | null;
  testingResult: AuditTestResult;
  evidence: string[];
  reviewer: string | null;
  reviewStatus: 'draft' | 'in_review' | 'approved' | 'rejected';
  reviewRationale: string | null;
  reviewDate: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditTestReviewEvent {
  id:string; workspaceId:string; auditTestId:string; action:'created'|'submitted'|'approved'|'rejected';
  fromStatus:AuditTestRecord['reviewStatus']|null; toStatus:AuditTestRecord['reviewStatus']; actorUserId:string;
  testingResult:Exclude<AuditTestResult,'not_tested'>|null; conclusionSnapshot:string|null; evidenceIdsSnapshot:string[]; rationale:string; createdAt:string;
}

export interface AuditFindingRecord {
  id: string;
  workspaceId: string;
  engagementId: string;
  findingId: string;
  title: string;
  description: string;
  rootCause: string;
  riskLevel: AuditRiskLevel;
  businessImpact: string;
  owner: string;
  targetDate: string;
  status: AuditFindingStatus;
  validationStatus: string;
  closureDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditRecommendationRecord {
  id: string;
  workspaceId: string;
  findingRecordId: string;
  recommendation: string;
  owner: string;
  priority: AuditPriority;
  dueDate: string;
  status: AuditFindingStatus;
  completionPercent: number;
  evidenceOfClosure: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CorrectiveActionRecord {
  id: string;
  workspaceId: string;
  findingRecordId: string;
  actionTitle: string;
  owner: string;
  deadline: string;
  dependencies: string[];
  progressPercent: number;
  verification: string;
  closureStatus: string;
  evidenceIds: string[];
  submittedByUserId: string | null;
  submittedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FollowUpAuditRecord {
  id: string;
  workspaceId: string;
  findingRecordId: string;
  followUpType: 'finding_validation' | 'remediation_verification' | 'retesting' | 'effectiveness_review' | 'closure_confirmation';
  scheduledDate: string;
  owner: string;
  status: AuditStatus;
  correctiveActionId: string | null;
  verificationReference: string | null;
  requestedByUserId: string | null;
  evidenceIds: string[];
  verificationMethod: string | null;
  decision: string | null;
  comments: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEvidenceRequestRecord {
  id: string;
  workspaceId: string;
  engagementId: string;
  requestTitle: string;
  owner: string;
  dueDate: string;
  status: 'requested' | 'submitted' | 'approved' | 'expired';
  evidenceReuseCount: number;
  linkedEvidence: string[];
  submittedByUserId: string | null;
  submittedAt: string | null;
  reviewedByUserId: string | null;
  reviewedAt: string | null;
  reviewRationale: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditEvidenceRequestReviewEvent {id:string;workspaceId:string;requestId:string;action:'created'|'submitted'|'approved'|'rejected';fromStatus:AuditEvidenceRequestRecord['status']|null;toStatus:AuditEvidenceRequestRecord['status'];actorUserId:string;evidenceIdsSnapshot:string[];rationale:string;createdAt:string;}

export interface AuditCalendarEvent {
  id: string;
  workspaceId: string;
  title: string;
  eventType: 'annual' | 'monthly' | 'weekly' | 'milestone' | 'deadline' | 'review';
  eventDate: string;
  relatedAuditId: string | null;
  owner: string;
}

export interface AuditFrameworkReadiness {
  framework: string;
  readinessPercent: number | null;
  approvedTests: number;
  eligibleTests: number;
  openFindings: number;
  evidenceReadiness: number;
}

export interface AuditAnalyticsSummary {
  findingsByDepartment: Array<{ department: string; count: number }>;
  findingsByFramework: Array<{ framework: string; count: number }>;
  repeatFindings: number | null;
  topRiskAreas: string[];
  controlFailureTrends: Array<{ label: string; value: number }>;
  auditEffectiveness: number | null;
  approvedTests: number;
  awaitingReviewTests: number;
  legacyTests: number;
  auditorProductivity: number | null;
}

export interface ThreeLinesView {
  firstLineOpenActions: number;
  secondLineOversightReviews: number;
  thirdLineAudits: number;
}

export interface AuditorWorkbenchSummary {
  assignedAudits: number;
  openWorkpapers: number;
  pendingReviews: number;
  evidenceRequests: number;
  findingsInDraft: number;
}

export interface AuditReportingSummary {
  availableReports: string[];
  boardPackStatus: string;
  certificationStatus: string;
}

export interface AuditCommandCenterSummary {
  annualAuditPlan: number;
  auditsInProgress: number;
  upcomingAudits: number;
  completedAudits: number;
  openFindings: number;
  overdueFindings: number;
  auditReadiness: number;
  controlCoverage: number;
  evidenceReadiness: number;
  approvedTests: number;
  awaitingReviewTests: number;
  legacyTests: number;
}

export interface AuditManagementState {
  summary: AuditCommandCenterSummary;
  annualPlan: AnnualAuditPlanItem[];
  engagements: AuditEngagementRecord[];
  auditUniverse: AuditUniverseEntity[];
  workpapers: AuditWorkpaperRecord[];
  tests: AuditTestRecord[];
  findings: AuditFindingRecord[];
  recommendations: AuditRecommendationRecord[];
  correctiveActions: CorrectiveActionRecord[];
  followUpAudits: FollowUpAuditRecord[];
  evidenceRequests: AuditEvidenceRequestRecord[];
  calendar: AuditCalendarEvent[];
  frameworkReadiness: AuditFrameworkReadiness[];
  analytics: AuditAnalyticsSummary;
  threeLines: ThreeLinesView;
  workbench: AuditorWorkbenchSummary;
  reporting: AuditReportingSummary;
}
