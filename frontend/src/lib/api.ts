/**
 * API helper that automatically includes authentication and workspace ID in requests
 */

export interface FetchOptions extends RequestInit {
  skipWorkspace?: boolean;
  skipAuth?: boolean;
}

// Storage keys (must match AuthContext)
const AUTH_TOKEN_KEY = 'authToken';
const WORKSPACE_ID_KEY = 'workspaceId';

let currentWorkspaceIdOverride: string | null = null;

export function setCurrentWorkspaceId(workspaceId: string | null) {
  currentWorkspaceIdOverride = workspaceId;
}

/**
 * Get the current auth token from localStorage
 */
function getAuthToken(): string | null {
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

/**
 * Get the current workspace ID from localStorage/auth state
 */
function getCurrentWorkspaceId(): string | null {
  return localStorage.getItem(WORKSPACE_ID_KEY) || currentWorkspaceIdOverride;
}

export async function apiCall<T = unknown>(
  url: string,
  options: FetchOptions = {}
): Promise<T> {
  const { skipWorkspace = false, skipAuth = false, ...fetchOptions } = options;

  const headers = new Headers(fetchOptions.headers || {});

  // Add Authorization header unless explicitly skipped
  if (!skipAuth) {
    const token = getAuthToken();
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  // Add workspace header unless explicitly skipped
  if (!skipWorkspace) {
    const workspaceId = getCurrentWorkspaceId();
    if (!workspaceId) {
      throw new Error('No workspace selected for request');
    }
    headers.set('X-Workspace-Id', workspaceId);
  }

  const response = await fetch(url, {
    ...fetchOptions,
    headers,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));

    // Handle authentication errors
    // A response from a superseded workspace session must not clear the new session.
    if (response.status === 401 && headers.get('Authorization') === `Bearer ${getAuthToken()}`) {
      // Clear auth state on unauthorized
      localStorage.removeItem(AUTH_TOKEN_KEY);
      // Optionally redirect to login
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
    }

    throw new Error(
      errorData.error?.message || `HTTP Error: ${response.status}`
    );
  }

  return response.json();
}

// ============================================
// Board Report API Helpers
// ============================================

import type {
  BoardReportData,
  BoardReportAudience,
  BoardReportNarrativeResponse,
} from '../types/boardReport';
import type {
  AnnualAuditPlanItem,
  AuditEngagementRecord,
  AuditEvidenceRequestRecord,
  AuditEvidenceRequestReviewEvent,
  AuditFindingRecord,
  AuditManagementState,
  AuditRecommendationRecord,
  AuditTestRecord,
  AuditTestReviewEvent,
  AuditWorkpaperRecord,
  AuditWorkpaperReviewEvent,
  CorrectiveActionRecord,
} from '../types/auditManagement';
import type {
  AttestationDecision,
  DeliveryMethod,
  GeneratedReportRecord,
  RecipientType,
  ReportFormat,
  ReportingCenterState,
  ReportScopeType,
  ReportScheduleRecord,
  ReportSectionKey,
  ReportTemplateRecord,
  ScheduleFrequency,
} from '../types/reportingCenter';
import type { FrameworkAssessmentScope, ScopeInclusionStatus, ScopeExclusionReason } from '../types/frameworkAssessmentScope';

const DEFAULT_API_ORIGIN = 'https://enterprise-grc-tool-backend.up.railway.app';

// Use backend URL in production, relative path for Vite proxy in development
const BACKEND_URL = import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? DEFAULT_API_ORIGIN : '');
export const API_BASE = `${BACKEND_URL}/api/v1`;

export async function listFrameworkAssessmentScopes(frameworkCode?: string) {
  const query = frameworkCode ? `?frameworkCode=${encodeURIComponent(frameworkCode)}` : '';
  return (await apiCall<{ data: Array<Omit<FrameworkAssessmentScope, 'controls' | 'summary'>>; error: null }>(`${API_BASE}/framework-assessment-scopes${query}`)).data;
}
export async function fetchFrameworkAssessmentScope(id: string) {
  return (await apiCall<{ data: FrameworkAssessmentScope; error: null }>(`${API_BASE}/framework-assessment-scopes/${id}`)).data;
}
export async function createFrameworkAssessmentScope(input: { frameworkCode: string; frameworkName: string; name: string; description?: string }) {
  return (await apiCall<{ data: FrameworkAssessmentScope; error: null }>(`${API_BASE}/framework-assessment-scopes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) })).data;
}
export async function updateFrameworkScopeControl(scopeId: string, controlId: string, input: { inclusionStatus: ScopeInclusionStatus; exclusionReason?: ScopeExclusionReason; justification?: string; evidenceReference?: string; reviewDate?: string }) {
  return (await apiCall<{ data: unknown; error: null }>(`${API_BASE}/framework-assessment-scopes/${scopeId}/controls/${controlId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) })).data;
}
export async function includeAllFrameworkScopeControls(scopeId: string) {
  return (await apiCall<{ data: FrameworkAssessmentScope; error: null }>(`${API_BASE}/framework-assessment-scopes/${scopeId}/include-all`, { method: 'POST' })).data;
}
export async function approveFrameworkAssessmentScope(scopeId: string) {
  return (await apiCall<{ data: FrameworkAssessmentScope; error: null }>(`${API_BASE}/framework-assessment-scopes/${scopeId}/approve`, { method: 'POST' })).data;
}

// ============================================
// Audit Management API Helpers
// ============================================

export async function fetchAuditManagementState(): Promise<AuditManagementState> {
  const result = await apiCall<{ data: AuditManagementState; error: null }>(
    `${API_BASE}/audit-readiness/state`
  );
  return result.data;
}

export async function createAuditPlanItem(payload: Partial<AnnualAuditPlanItem>): Promise<AnnualAuditPlanItem> {
  const result = await apiCall<{ data: AnnualAuditPlanItem; error: null }>(
    `${API_BASE}/audit-readiness/annual-plan`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createAuditEngagement(payload: Partial<AuditEngagementRecord>): Promise<AuditEngagementRecord> {
  const result = await apiCall<{ data: AuditEngagementRecord; error: null }>(
    `${API_BASE}/audit-readiness/engagements`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createAuditWorkpaper(payload: Partial<AuditWorkpaperRecord>): Promise<AuditWorkpaperRecord> {
  const result = await apiCall<{ data: AuditWorkpaperRecord; error: null }>(
    `${API_BASE}/audit-readiness/workpapers`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function fetchAuditWorkpaperHistory(id:string):Promise<AuditWorkpaperReviewEvent[]>{return (await apiCall<{data:AuditWorkpaperReviewEvent[];error:null}>(`${API_BASE}/audit-readiness/workpapers/${id}/history`)).data;}
export async function submitAuditWorkpaper(id:string,rationale:string):Promise<AuditWorkpaperRecord>{return (await apiCall<{data:AuditWorkpaperRecord;error:null}>(`${API_BASE}/audit-readiness/workpapers/${id}/submit`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({rationale})})).data;}
export async function decideAuditWorkpaper(id:string,decision:'approved'|'rejected',rationale:string):Promise<AuditWorkpaperRecord>{return (await apiCall<{data:AuditWorkpaperRecord;error:null}>(`${API_BASE}/audit-readiness/workpapers/${id}/decision`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({decision,rationale})})).data;}
export async function createAuditTest(input:Record<string,unknown>):Promise<AuditTestRecord>{return (await apiCall<{data:AuditTestRecord;error:null}>(`${API_BASE}/audit-readiness/tests`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)})).data;}
export async function fetchAuditTestHistory(id:string):Promise<AuditTestReviewEvent[]>{return(await apiCall<{data:AuditTestReviewEvent[];error:null}>(`${API_BASE}/audit-readiness/tests/${id}/history`)).data;}
export async function submitAuditTest(id:string,input:{testingResult:string;conclusion:string;rationale:string}):Promise<AuditTestRecord>{return(await apiCall<{data:AuditTestRecord;error:null}>(`${API_BASE}/audit-readiness/tests/${id}/submit`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)})).data;}
export async function decideAuditTest(id:string,decision:'approved'|'rejected',rationale:string):Promise<AuditTestRecord>{return(await apiCall<{data:AuditTestRecord;error:null}>(`${API_BASE}/audit-readiness/tests/${id}/decision`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({decision,rationale})})).data;}

export async function createAuditFinding(payload: Partial<AuditFindingRecord>): Promise<AuditFindingRecord> {
  const result = await apiCall<{ data: AuditFindingRecord; error: null }>(
    `${API_BASE}/audit-readiness/findings`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createAuditRecommendation(payload: Partial<AuditRecommendationRecord>): Promise<AuditRecommendationRecord> {
  const result = await apiCall<{ data: AuditRecommendationRecord; error: null }>(
    `${API_BASE}/audit-readiness/recommendations`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createAuditCorrectiveAction(payload: Partial<CorrectiveActionRecord>): Promise<CorrectiveActionRecord> {
  const result = await apiCall<{ data: CorrectiveActionRecord; error: null }>(
    `${API_BASE}/audit-readiness/actions`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}
export async function submitAuditActionForVerification(id:string,evidenceIds:string[]){return (await apiCall<{data:{actionId:string;verificationReference:string;status:string}}>(`${API_BASE}/audit-readiness/actions/${id}/submit-verification`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({evidenceIds})})).data;}
export async function decideAuditActionVerification(id:string,input:{outcome:'verified_closed'|'verification_failed'|'changes_required'|'reopened';method:string;comments:string;evidenceIds:string[]}){return (await apiCall<{data:CorrectiveActionRecord}>(`${API_BASE}/audit-readiness/actions/${id}/verification`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input)})).data;}

export async function createAuditEvidenceRequest(payload: Partial<AuditEvidenceRequestRecord>): Promise<AuditEvidenceRequestRecord> {
  const result = await apiCall<{ data: AuditEvidenceRequestRecord; error: null }>(
    `${API_BASE}/audit-readiness/evidence-requests`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}
export async function fetchAuditEvidenceRequestHistory(id:string):Promise<AuditEvidenceRequestReviewEvent[]>{return(await apiCall<{data:AuditEvidenceRequestReviewEvent[];error:null}>(`${API_BASE}/audit-readiness/evidence-requests/${id}/history`)).data;}
export async function submitAuditEvidenceRequest(id:string,evidenceIds:string[],rationale:string):Promise<AuditEvidenceRequestRecord>{return(await apiCall<{data:AuditEvidenceRequestRecord;error:null}>(`${API_BASE}/audit-readiness/evidence-requests/${id}/submit`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({evidenceIds,rationale})})).data;}
export async function decideAuditEvidenceRequest(id:string,decision:'approved'|'rejected',rationale:string):Promise<AuditEvidenceRequestRecord>{return(await apiCall<{data:AuditEvidenceRequestRecord;error:null}>(`${API_BASE}/audit-readiness/evidence-requests/${id}/decision`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({decision,rationale})})).data;}

export async function fetchBoardReportOverview(): Promise<BoardReportData> {
  const result = await apiCall<{ data: BoardReportData; error: null }>(
    `${API_BASE}/reports/board/overview`
  );
  return result.data;
}

export async function generateBoardReportNarrative(
  audience: BoardReportAudience = 'board'
): Promise<BoardReportNarrativeResponse> {
  const result = await apiCall<{ data: BoardReportNarrativeResponse; error: null }>(
    `${API_BASE}/ai/board-report/generate`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ audience }),
    }
  );
  return result.data;
}

// ============================================
// Board Report Export API Helpers
// ============================================

export async function downloadBoardReportMarkdown(
  audience: BoardReportAudience = 'board'
): Promise<string> {
  const result = await apiCall<{ data: { markdown: string; generatedAt: string }; error: null }>(
    `${API_BASE}/reports/board/export/markdown`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ audience }),
    }
  );
  return result.data.markdown;
}

export async function downloadBoardReportHtml(
  audience: BoardReportAudience = 'board'
): Promise<string> {
  const result = await apiCall<{ data: { html: string; generatedAt: string }; error: null }>(
    `${API_BASE}/reports/board/export/html`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ audience }),
    }
  );
  return result.data.html;
}

export async function downloadBoardReportPdf(
  audience: BoardReportAudience = 'board'
): Promise<Blob> {
  const workspaceId = getCurrentWorkspaceId();
  if (!workspaceId) {
    throw new Error('No workspace selected for request');
  }

  // For PDF, we call fetch directly because we receive a binary Blob
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Workspace-Id': workspaceId,
  };

  const token = getAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}/reports/board/export/pdf`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ audience }),
  });

  if (!response.ok) {
    throw new Error('Failed to download PDF');
  }

  return await response.blob();
}

// ============================================
// Reporting Center API Helpers
// ============================================

export async function fetchReportingCenterState(): Promise<ReportingCenterState> {
  const result = await apiCall<{ data: ReportingCenterState; error: null }>(
    `${API_BASE}/reporting-center/state`
  );
  return result.data;
}

export async function updateReportingTemplate(
  templateId: string,
  sections: ReportSectionKey[]
): Promise<ReportTemplateRecord> {
  const result = await apiCall<{ data: ReportTemplateRecord; error: null }>(
    `${API_BASE}/reporting-center/templates/${templateId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sections }),
    }
  );
  return result.data;
}

export async function generateExecutiveReport(payload: {
  templateId: string;
  scopeType: ReportScopeType;
  scopeValue: string;
  format?: ReportFormat;
}): Promise<GeneratedReportRecord> {
  const result = await apiCall<{ data: GeneratedReportRecord; error: null }>(
    `${API_BASE}/reporting-center/reports/generate`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createReportSchedule(payload: {
  templateId: string;
  name: string;
  frequency: ScheduleFrequency;
  recipients: Array<{ type: RecipientType; value: string }>;
  deliveryMethods: DeliveryMethod[];
  scopeType: ReportScopeType;
  scopeValue: string;
  nextRunAt: string;
}): Promise<ReportScheduleRecord> {
  const result = await apiCall<{ data: ReportScheduleRecord; error: null }>(
    `${API_BASE}/reporting-center/schedules`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function updateReportSchedule(
  scheduleId: string,
  updates: Partial<ReportScheduleRecord>
): Promise<ReportScheduleRecord> {
  const result = await apiCall<{ data: ReportScheduleRecord; error: null }>(
    `${API_BASE}/reporting-center/schedules/${scheduleId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    }
  );
  return result.data;
}

export async function distributeExecutiveReport(
  reportId: string,
  payload: {
    recipientType: RecipientType;
    recipientValue: string;
    deliveryMethod: DeliveryMethod;
  }
): Promise<unknown> {
  const result = await apiCall<{ data: unknown; error: null }>(
    `${API_BASE}/reporting-center/reports/${reportId}/distribute`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function attestExecutiveReport(
  reportId: string,
  payload: { decision: AttestationDecision; comments?: string }
): Promise<unknown> {
  const result = await apiCall<{ data: unknown; error: null }>(
    `${API_BASE}/reporting-center/reports/${reportId}/attest`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

// ============================================
// Activity Log API Helpers
// ============================================

import type {
  ActivityLogEntry,
  ActivityLogFilters,
} from '../types/activity';
import type {
  ActivityLedgerEntry,
  ActivityLedgerExportResponse,
  ActivityLedgerFilters,
  ActivityLedgerListResponse,
} from '../types/activityLedger';
import {
  exportLocalActivity,
  getLocalActivity,
  getLocalActivityForTarget,
  getLocalActivityForUser,
  listLocalActivity,
  mergeActivityEntries,
} from './localActivityLedger';

export async function fetchActivityLog(
  filters: ActivityLogFilters = {}
): Promise<ActivityLogEntry[]> {
  const params = new URLSearchParams();

  if (filters.entityType) params.set('entityType', filters.entityType);
  if (filters.entityId) params.set('entityId', filters.entityId);
  if (filters.userId) params.set('userId', filters.userId);
  if (filters.before) params.set('before', filters.before);
  if (filters.limit) params.set('limit', String(filters.limit));

  const queryString = params.toString();
  const url = `${API_BASE}/activity${queryString ? `?${queryString}` : ''}`;

  const result = await apiCall<{ data: ActivityLogEntry[]; error: null }>(url);
  return result.data;
}

export async function fetchActivityLogEntry(
  entryId: string
): Promise<ActivityLogEntry | null> {
  const result = await apiCall<{ data: ActivityLogEntry | null; error: null }>(
    `${API_BASE}/activity/${entryId}`
  );
  return result.data;
}

// ============================================
// Workspace API Helpers
// ============================================

import type {
  Workspace,
  WorkspaceMember,
  WorkspaceInvitation,
  SeedProfile,
  CreateWorkspacePayload,
  CreateInvitationPayload,
  WorkspaceRole,
} from '../types/workspace';
import type {
  RegulatoryChangeLogEntry,
  RegulatoryImpactAssessment,
  RegulatoryObligation,
  RegulatoryRequirement,
  RegulatoryTask,
  RegulatoryWorkspaceState,
} from '../types/regulatory';
import type {
  BcmReportRecord,
  BcmReportType,
  BcmCorrectiveActionRecord,
  BiaProcessRecord,
  BusinessContinuityState,
  CriticalServiceRecord,
  CrisisEventRecord,
  DependencyMappingRecord,
  OperationalResilienceScenarioRecord,
  RecoveryExerciseRecord,
  RecoveryPlanRecord,
} from '../types/resilience';
import type {
  EmergingRiskRecord,
  KriDefinition,
  LossEventRecord,
  NearMissRecord,
  RiskCapacityProfile,
  RiskIntelligenceState,
  RiskQuantificationWeightSet,
  RiskReportPack,
  RiskToleranceProfile,
  RiskTreatmentEffectiveness,
} from '../types/riskIntelligence';
import type {
  AiComplianceProgramRecord,
  AiControlRecord,
  AiGovernanceState,
  AiIncidentRecord,
  AiModelRecord,
  AiReportRecord,
  AiReportType,
  AiRiskAssessmentRecord,
  AiSystemRecord,
  AiTrainingProgramRecord,
  AiVendorRecord,
} from '../types/aiGovernance';
import type {
  CarbonRecord,
  EnvironmentalMetricRecord,
  EsgIncidentRecord,
  EsgIncidentTransitionEvent,
  EsgKpiRecord,
  EsgKpiMeasurementEvent,
  EsgMaturityAssessmentInput,
  EsgMaturityAssessmentRecord,
  EsgReportRecord,
  EsgReportType,
  EsgRiskRecord,
  EsgRiskTransitionEvent,
  EsgState,
  EsgTargetRecord,
  EsgTargetMeasurementEvent,
  EsgTargetTransitionEvent,
  GovernanceMetricRecord,
  SocialMetricRecord,
  SupplierEsgRecord,
  SupplierEsgTransitionEvent,
} from '../types/esg';
import type {
  ConsentRecord,
  PrivacyConsentDecisionEvent,
  DataClassificationEvent,
  DataDiscoveryRecord,
  PrivacyDiscoveryLifecycleEvent,
  DataGovernanceRecord,
  PrivacyGovernanceLifecycleEvent,
  DataInventoryRecord,
  DataLineageRecord,
  PrivacyLineageReviewEvent,
  DataQualityRecord,
  PrivacyQualityLifecycleEvent,
  DataTransferRecord,
  DpiaRecord,
  DsarLifecycleEvent,
  DsarRecord,
  PrivacyAuditRecord,
  PrivacyAuditLifecycleEvent,
  PrivacyBreachRecord,
  PrivacyBreachLifecycleEvent,
  PrivacyReportRecord,
  PrivacyReportType,
  PrivacyComplianceAssessmentEvent,
  PrivacyComplianceProgramRecord,
  PrivacyFrameworkLifecycleEvent,
  PrivacyFrameworkRecord,
  PrivacyRopaLifecycleEvent,
  PrivacyRiskRecord,
  PrivacyRiskLifecycleEvent,
  PrivacyTransferDecisionEvent,
  PrivacyState,
  RetentionRecord,
  PrivacyRetentionDecisionEvent,
  RopaRecord,
  ThirdPartyPrivacyRecord,
  ThirdPartyPrivacyAssessmentEvent,
} from '../types/privacy';
import type {
  EnterpriseEntity360,
  EnterpriseEntityNode,
  EnterpriseOpsState,
} from '../types/enterpriseOps';
import {
  normalizeActivityLedgerEntries,
  normalizeActivityLedgerEntry,
  normalizeActivityLedgerSummary,
} from './activityLedgerUtils';

export async function fetchWorkspacesForUser(): Promise<Workspace[]> {
  const result = await apiCall<{ data: Workspace[]; error: null }>(
    `${API_BASE}/workspaces`,
    { skipWorkspace: true }
  );
  return result.data;
}

export async function fetchActivityLedger(
  filters: ActivityLedgerFilters = {},
  options: { requireRemote?: boolean } = {},
): Promise<ActivityLedgerListResponse> {
  const params = new URLSearchParams();

  if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) params.set('dateTo', filters.dateTo);
  if (filters.category) params.set('category', filters.category);
  if (filters.action) params.set('action', filters.action);
  if (filters.actor) params.set('actor', filters.actor);
  if (filters.targetType) params.set('targetType', filters.targetType);
  if (filters.severity) params.set('severity', filters.severity);
  if (filters.outcome) params.set('outcome', filters.outcome);
  if (filters.framework) params.set('framework', filters.framework);
  if (filters.limit) params.set('limit', String(filters.limit));

  const queryString = params.toString();
  const url = `${API_BASE}/activity-ledger${queryString ? `?${queryString}` : ''}`;
  try {
    const result = await apiCall<{ data: ActivityLedgerListResponse; error: null }>(url);
    const local = listLocalActivity(filters);
    const remoteEntries = normalizeActivityLedgerEntries(result.data?.entries);
    const remoteSummary = normalizeActivityLedgerSummary(result.data?.summary);
    return {
      entries: mergeActivityEntries(remoteEntries, local.entries).slice(0, filters.limit ?? Number.MAX_SAFE_INTEGER),
      summary: {
        totalEvents: remoteSummary.totalEvents + local.summary.totalEvents,
        criticalEvents: remoteSummary.criticalEvents + local.summary.criticalEvents,
        failedOrBlockedEvents: remoteSummary.failedOrBlockedEvents + local.summary.failedOrBlockedEvents,
        authSecurityEvents: remoteSummary.authSecurityEvents + local.summary.authSecurityEvents,
        changesThisWeek: remoteSummary.changesThisWeek + local.summary.changesThisWeek,
      },
    };
  } catch (error) {
    if (options.requireRemote) throw error;
    return listLocalActivity(filters);
  }
}

export async function fetchActivityLedgerEntry(entryId: string): Promise<ActivityLedgerEntry | null> {
  try {
    const result = await apiCall<{ data: ActivityLedgerEntry | null; error: null }>(
      `${API_BASE}/activity-ledger/${entryId}`
    );
    return normalizeActivityLedgerEntry(result.data) ?? getLocalActivity(entryId);
  } catch {
    return getLocalActivity(entryId);
  }
}

export async function fetchActivityLedgerForTarget(targetType: string, targetId: string): Promise<ActivityLedgerEntry[]> {
  try {
    const result = await apiCall<{ data: ActivityLedgerEntry[]; error: null }>(
      `${API_BASE}/activity-ledger/target/${targetType}/${targetId}`
    );
    return mergeActivityEntries(normalizeActivityLedgerEntries(result.data), getLocalActivityForTarget(targetType, targetId));
  } catch {
    return getLocalActivityForTarget(targetType, targetId);
  }
}

export async function fetchActivityLedgerForUser(userId: string): Promise<ActivityLedgerEntry[]> {
  try {
    const result = await apiCall<{ data: ActivityLedgerEntry[]; error: null }>(
      `${API_BASE}/activity-ledger/user/${userId}`
    );
    return mergeActivityEntries(normalizeActivityLedgerEntries(result.data), getLocalActivityForUser(userId));
  } catch {
    return getLocalActivityForUser(userId);
  }
}

export async function exportActivityLedger(
  filters: ActivityLedgerFilters = {},
  options: { requireRemote?: boolean } = {},
): Promise<ActivityLedgerExportResponse> {
  try {
    const result = await apiCall<{ data: ActivityLedgerExportResponse; error: null }>(
      `${API_BASE}/activity-ledger/export`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(filters),
      }
    );
    const local = exportLocalActivity(filters);
    return {
      exportedAt: result.data.exportedAt,
      count: Number(result.data?.count || 0) + local.count,
      entries: mergeActivityEntries(normalizeActivityLedgerEntries(result.data?.entries), local.entries),
    };
  } catch (error) {
    if (options.requireRemote) throw error;
    return exportLocalActivity(filters);
  }
}

export async function fetchSeedProfiles(): Promise<SeedProfile[]> {
  const result = await apiCall<{ data: SeedProfile[]; error: null }>(
    `${API_BASE}/workspaces/seed-profiles`,
    { skipWorkspace: true }
  );
  return result.data;
}

export async function createWorkspace(
  payload: CreateWorkspacePayload
): Promise<{ workspace: Workspace; role: WorkspaceRole }> {
  const result = await apiCall<{ data: { workspace: Workspace; role: WorkspaceRole }; error: null }>(
    `${API_BASE}/workspaces`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      skipWorkspace: true,
    }
  );
  return result.data;
}

export async function updateWorkspaceSettings(
  workspaceId: string,
  payload: Partial<Pick<Workspace, 'displayName' | 'industry' | 'region' | 'status'>>
): Promise<Workspace> {
  const result = await apiCall<{ data: Workspace; error: null }>(
    `${API_BASE}/workspaces/${workspaceId}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function archiveWorkspace(workspaceId: string): Promise<void> {
  await apiCall<{ data: { success: boolean }; error: null }>(
    `${API_BASE}/workspaces/${workspaceId}/archive`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }
  );
}

export async function fetchWorkspaceMembers(workspaceId: string): Promise<WorkspaceMember[]> {
  const result = await apiCall<{ data: WorkspaceMember[]; error: null }>(
    `${API_BASE}/workspaces/${workspaceId}/members`
  );
  return result.data;
}

export async function fetchWorkspaceInvitations(workspaceId: string): Promise<WorkspaceInvitation[]> {
  const result = await apiCall<{ data: WorkspaceInvitation[]; error: null }>(
    `${API_BASE}/workspaces/${workspaceId}/invitations`
  );
  return result.data;
}

export async function createWorkspaceInvitation(
  workspaceId: string,
  payload: CreateInvitationPayload
): Promise<WorkspaceInvitation> {
  const result = await apiCall<{ data: WorkspaceInvitation; error: null }>(
    `${API_BASE}/workspaces/${workspaceId}/invitations`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function deleteWorkspaceInvitation(
  workspaceId: string,
  invitationId: string
): Promise<void> {
  await apiCall<{ data: { success: boolean }; error: null }>(
    `${API_BASE}/workspaces/${workspaceId}/invitations/${invitationId}`,
    { method: 'DELETE' }
  );
}

// ============================================
// Regulatory Change Management API Helpers
// ============================================

export async function fetchRegulatoryWorkspaceState(): Promise<RegulatoryWorkspaceState> {
  const result = await apiCall<{ data: RegulatoryWorkspaceState; error: null }>(
    `${API_BASE}/regulatory/state`
  );
  return result.data;
}

export async function createRegulatoryRequirement(payload: Partial<RegulatoryRequirement>): Promise<RegulatoryRequirement> {
  const result = await apiCall<{ data: RegulatoryRequirement; error: null }>(
    `${API_BASE}/regulatory/requirements`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function updateRegulatoryRequirement(id: string, payload: Partial<RegulatoryRequirement>): Promise<RegulatoryRequirement> {
  const result = await apiCall<{ data: RegulatoryRequirement; error: null }>(
    `${API_BASE}/regulatory/requirements/${id}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createRegulatoryObligation(payload: Partial<RegulatoryObligation>): Promise<RegulatoryObligation> {
  const result = await apiCall<{ data: RegulatoryObligation; error: null }>(
    `${API_BASE}/regulatory/obligations`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function updateRegulatoryObligation(id: string, payload: Partial<RegulatoryObligation>): Promise<RegulatoryObligation> {
  const result = await apiCall<{ data: RegulatoryObligation; error: null }>(
    `${API_BASE}/regulatory/obligations/${id}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createRegulatoryChange(payload: Partial<RegulatoryChangeLogEntry>): Promise<RegulatoryChangeLogEntry> {
  const result = await apiCall<{ data: RegulatoryChangeLogEntry; error: null }>(
    `${API_BASE}/regulatory/changes`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function updateRegulatoryChange(id: string, payload: Partial<RegulatoryChangeLogEntry>): Promise<RegulatoryChangeLogEntry> {
  const result = await apiCall<{ data: RegulatoryChangeLogEntry; error: null }>(
    `${API_BASE}/regulatory/changes/${id}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function runRegulatoryImpactAssessment(changeId: string): Promise<RegulatoryImpactAssessment> {
  const result = await apiCall<{ data: RegulatoryImpactAssessment; error: null }>(
    `${API_BASE}/regulatory/changes/${changeId}/impact-assessment`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }
  );
  return result.data;
}

export async function submitRegulatoryChange(changeId: string): Promise<RegulatoryChangeLogEntry> {
  const result = await apiCall<{ data: RegulatoryChangeLogEntry; error: null }>(`${API_BASE}/regulatory/changes/${changeId}/submit`, { method: 'POST' });
  return result.data;
}

export async function decideRegulatoryChange(changeId: string, decision: 'approved' | 'rejected', notes: string): Promise<RegulatoryChangeLogEntry> {
  const result = await apiCall<{ data: RegulatoryChangeLogEntry; error: null }>(`${API_BASE}/regulatory/changes/${changeId}/decision`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, notes }) });
  return result.data;
}

export async function createRegulatoryTask(payload: Partial<RegulatoryTask>): Promise<RegulatoryTask> {
  const result = await apiCall<{ data: RegulatoryTask; error: null }>(
    `${API_BASE}/regulatory/tasks`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function updateRegulatoryTaskStatus(id: string, status: RegulatoryTask['status']): Promise<RegulatoryTask> {
  const result = await apiCall<{ data: RegulatoryTask; error: null }>(`${API_BASE}/regulatory/tasks/${id}/status`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
  return result.data;
}

export async function fetchRegulatoryReportSummary(): Promise<Record<string, unknown>> {
  const result = await apiCall<{ data: Record<string, unknown>; error: null }>(
    `${API_BASE}/regulatory/reports/summary`
  );
  return result.data;
}

// ============================================
// Business Continuity / Operational Resilience API Helpers
// ============================================

export async function fetchBusinessContinuityState(): Promise<BusinessContinuityState> {
  const result = await apiCall<{ data: BusinessContinuityState; error: null }>(
    `${API_BASE}/business-continuity/state`
  );
  return result.data;
}

export async function createBcmBiaProcess(payload: Partial<BiaProcessRecord>): Promise<BiaProcessRecord> {
  const result = await apiCall<{ data: BiaProcessRecord; error: null }>(
    `${API_BASE}/business-continuity/bia-processes`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function updateBcmBiaProcess(id: string, payload: Partial<BiaProcessRecord>): Promise<BiaProcessRecord> {
  const result = await apiCall<{ data: BiaProcessRecord; error: null }>(
    `${API_BASE}/business-continuity/bia-processes/${id}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createBcmCriticalService(payload: Partial<CriticalServiceRecord>): Promise<CriticalServiceRecord> {
  const result = await apiCall<{ data: CriticalServiceRecord; error: null }>(
    `${API_BASE}/business-continuity/critical-services`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createBcmRecoveryPlan(payload: Partial<RecoveryPlanRecord>): Promise<RecoveryPlanRecord> {
  const result = await apiCall<{ data: RecoveryPlanRecord; error: null }>(
    `${API_BASE}/business-continuity/recovery-plans`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function updateBcmRecoveryPlan(id: string, payload: Partial<RecoveryPlanRecord>): Promise<RecoveryPlanRecord> {
  const result = await apiCall<{ data: RecoveryPlanRecord; error: null }>(
    `${API_BASE}/business-continuity/recovery-plans/${id}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function approveBcmRecoveryPlan(id: string, stepUpToken?: string): Promise<RecoveryPlanRecord> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (stepUpToken) {
    headers['X-Step-Up-Token'] = stepUpToken;
  }
  const result = await apiCall<{ data: RecoveryPlanRecord; error: null }>(
    `${API_BASE}/business-continuity/recovery-plans/${id}/approve`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(stepUpToken ? { stepUpToken } : {}),
    }
  );
  return result.data;
}

export async function submitBcmRecoveryPlan(id: string): Promise<RecoveryPlanRecord> {
  const result = await apiCall<{ data: RecoveryPlanRecord; error: null }>(`${API_BASE}/business-continuity/recovery-plans/${id}/submit`, { method: 'POST' });
  return result.data;
}

export async function createBcmExercise(payload: Partial<RecoveryExerciseRecord>): Promise<RecoveryExerciseRecord> {
  const result = await apiCall<{ data: RecoveryExerciseRecord; error: null }>(
    `${API_BASE}/business-continuity/exercises`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createBcmCorrectiveAction(payload: Partial<BcmCorrectiveActionRecord>): Promise<BcmCorrectiveActionRecord> {
  const result = await apiCall<{ data: BcmCorrectiveActionRecord; error: null }>(`${API_BASE}/business-continuity/corrective-actions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  return result.data;
}

export async function transitionBcmCorrectiveAction(id: string, status: BcmCorrectiveActionRecord['status']): Promise<BcmCorrectiveActionRecord> {
  const result = await apiCall<{ data: BcmCorrectiveActionRecord; error: null }>(`${API_BASE}/business-continuity/corrective-actions/${id}/status`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
  return result.data;
}

export async function closeBcmCorrectiveAction(id: string, evidenceIds: string[], closureNotes: string): Promise<BcmCorrectiveActionRecord> {
  const result = await apiCall<{ data: BcmCorrectiveActionRecord; error: null }>(`${API_BASE}/business-continuity/corrective-actions/${id}/close`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ evidenceIds, closureNotes }) });
  return result.data;
}

export async function createBcmCrisisEvent(payload: Partial<CrisisEventRecord>): Promise<CrisisEventRecord> {
  const result = await apiCall<{ data: CrisisEventRecord; error: null }>(
    `${API_BASE}/business-continuity/crisis-events`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createBcmDependency(payload: Partial<DependencyMappingRecord>): Promise<DependencyMappingRecord> {
  const result = await apiCall<{ data: DependencyMappingRecord; error: null }>(
    `${API_BASE}/business-continuity/dependencies`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createBcmResilienceScenario(payload: Partial<OperationalResilienceScenarioRecord>): Promise<OperationalResilienceScenarioRecord> {
  const result = await apiCall<{ data: OperationalResilienceScenarioRecord; error: null }>(
    `${API_BASE}/business-continuity/resilience-scenarios`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function generateBcmReport(reportType: BcmReportType): Promise<BcmReportRecord> {
  const result = await apiCall<{ data: BcmReportRecord; error: null }>(
    `${API_BASE}/business-continuity/reports/${reportType}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }
  );
  return result.data;
}

// ============================================
// ESG Management API Helpers
// ============================================

export async function fetchEsgState(): Promise<EsgState> {
  const result = await apiCall<{ data: EsgState; error: null }>(
    `${API_BASE}/esg/state`
  );
  return result.data;
}

export async function createEnvironmentalMetricRecord(payload: Partial<EnvironmentalMetricRecord>): Promise<EnvironmentalMetricRecord> {
  const result = await apiCall<{ data: EnvironmentalMetricRecord; error: null }>(
    `${API_BASE}/esg/environmental-metrics`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createCarbonRecordEntry(payload: Partial<CarbonRecord>): Promise<CarbonRecord> {
  const result = await apiCall<{ data: CarbonRecord; error: null }>(
    `${API_BASE}/esg/carbon-records`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createSocialMetricRecord(payload: Partial<SocialMetricRecord>): Promise<SocialMetricRecord> {
  const result = await apiCall<{ data: SocialMetricRecord; error: null }>(
    `${API_BASE}/esg/social-metrics`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createGovernanceMetricRecord(payload: Partial<GovernanceMetricRecord>): Promise<GovernanceMetricRecord> {
  const result = await apiCall<{ data: GovernanceMetricRecord; error: null }>(
    `${API_BASE}/esg/governance-metrics`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createEsgRiskRecord(payload: Partial<EsgRiskRecord>): Promise<EsgRiskRecord> {
  const result = await apiCall<{ data: EsgRiskRecord; error: null }>(
    `${API_BASE}/esg/risks`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionEsgRiskRecord(id: string, status: EsgRiskRecord['status'], rationale: string): Promise<EsgRiskRecord> {
  const result = await apiCall<{ data: EsgRiskRecord; error: null }>(
    `${API_BASE}/esg/risks/${encodeURIComponent(id)}/transition`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, rationale }),
    }
  );
  return result.data;
}

export async function fetchEsgRiskHistory(id: string): Promise<EsgRiskTransitionEvent[]> {
  const result = await apiCall<{ data: EsgRiskTransitionEvent[]; error: null }>(
    `${API_BASE}/esg/risks/${encodeURIComponent(id)}/history`
  );
  return result.data;
}

export async function createEsgKpiRecord(payload: Partial<EsgKpiRecord>): Promise<EsgKpiRecord> {
  const result = await apiCall<{ data: EsgKpiRecord; error: null }>(
    `${API_BASE}/esg/kpis`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function recordEsgKpiMeasurement(
  id: string,
  payload: Pick<EsgKpiRecord, 'actualValue' | 'trend' | 'status'> & { rationale: string },
): Promise<EsgKpiRecord> {
  const result = await apiCall<{ data: EsgKpiRecord; error: null }>(
    `${API_BASE}/esg/kpis/${encodeURIComponent(id)}/measurements`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
  );
  return result.data;
}

export async function fetchEsgKpiHistory(id: string): Promise<EsgKpiMeasurementEvent[]> {
  const result = await apiCall<{ data: EsgKpiMeasurementEvent[]; error: null }>(
    `${API_BASE}/esg/kpis/${encodeURIComponent(id)}/history`,
  );
  return result.data;
}

export async function createEsgTargetRecord(payload: Partial<EsgTargetRecord>): Promise<EsgTargetRecord> {
  const result = await apiCall<{ data: EsgTargetRecord; error: null }>(
    `${API_BASE}/esg/targets`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionEsgTargetRecord(id: string, status: EsgTargetRecord['status'], rationale: string): Promise<EsgTargetRecord> {
  const result = await apiCall<{ data: EsgTargetRecord; error: null }>(
    `${API_BASE}/esg/targets/${encodeURIComponent(id)}/transition`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, rationale }) }
  );
  return result.data;
}

export async function fetchEsgTargetHistory(id: string): Promise<EsgTargetTransitionEvent[]> {
  const result = await apiCall<{ data: EsgTargetTransitionEvent[]; error: null }>(
    `${API_BASE}/esg/targets/${encodeURIComponent(id)}/history`
  );
  return result.data;
}

export async function recordEsgTargetMeasurement(id: string, currentValue: number, rationale: string): Promise<EsgTargetRecord> {
  const result = await apiCall<{ data: EsgTargetRecord; error: null }>(
    `${API_BASE}/esg/targets/${encodeURIComponent(id)}/measurements`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ currentValue, rationale }) },
  );
  return result.data;
}

export async function fetchEsgTargetMeasurements(id: string): Promise<EsgTargetMeasurementEvent[]> {
  const result = await apiCall<{ data: EsgTargetMeasurementEvent[]; error: null }>(
    `${API_BASE}/esg/targets/${encodeURIComponent(id)}/measurements`,
  );
  return result.data;
}

export async function createSupplierEsgReview(payload: Partial<SupplierEsgRecord>): Promise<SupplierEsgRecord> {
  const result = await apiCall<{ data: SupplierEsgRecord; error: null }>(
    `${API_BASE}/esg/suppliers`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionSupplierEsgReview(id: string, status: SupplierEsgRecord['assessmentStatus'], rationale: string): Promise<SupplierEsgRecord> {
  const result = await apiCall<{ data: SupplierEsgRecord; error: null }>(
    `${API_BASE}/esg/suppliers/${encodeURIComponent(id)}/transition`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, rationale }) },
  );
  return result.data;
}

export async function fetchSupplierEsgHistory(id: string): Promise<SupplierEsgTransitionEvent[]> {
  const result = await apiCall<{ data: SupplierEsgTransitionEvent[]; error: null }>(
    `${API_BASE}/esg/suppliers/${encodeURIComponent(id)}/history`,
  );
  return result.data;
}

export async function createEsgIncidentRecord(payload: Partial<EsgIncidentRecord>): Promise<EsgIncidentRecord> {
  const result = await apiCall<{ data: EsgIncidentRecord; error: null }>(
    `${API_BASE}/esg/incidents`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionEsgIncidentRecord(id: string, status: EsgIncidentRecord['status'], rationale: string): Promise<EsgIncidentRecord> {
  const result = await apiCall<{ data: EsgIncidentRecord; error: null }>(
    `${API_BASE}/esg/incidents/${encodeURIComponent(id)}/transition`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, rationale }),
    }
  );
  return result.data;
}

export async function fetchEsgIncidentHistory(id: string): Promise<EsgIncidentTransitionEvent[]> {
  const result = await apiCall<{ data: EsgIncidentTransitionEvent[]; error: null }>(
    `${API_BASE}/esg/incidents/${encodeURIComponent(id)}/history`
  );
  return result.data;
}

export async function generateEsgReport(reportType: EsgReportType): Promise<EsgReportRecord> {
  const result = await apiCall<{ data: EsgReportRecord; error: null }>(
    `${API_BASE}/esg/reports/${reportType}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }
  );
  return result.data;
}

export async function recordEsgMaturityAssessment(
  payload: EsgMaturityAssessmentInput,
): Promise<EsgMaturityAssessmentRecord> {
  const result = await apiCall<{ data: EsgMaturityAssessmentRecord; error: null }>(
    `${API_BASE}/esg/maturity-assessments`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
  return result.data;
}

// ============================================
// Privacy & Data Governance API Helpers
// ============================================

export async function fetchPrivacyState(): Promise<PrivacyState> {
  const result = await apiCall<{ data: PrivacyState; error: null }>(
    `${API_BASE}/privacy/state`
  );
  return result.data;
}

export async function fetchPrivacyFrameworkCatalog(): Promise<Array<{ code: string; name: string; description: string | null }>> {
  const result = await apiCall<{ data: Array<{ code: string; name: string; description: string | null }>; error: null }>(`${API_BASE}/privacy/framework-catalog`);
  return result.data;
}

export async function adoptPrivacyFramework(payload: { code: string; rationale: string }): Promise<PrivacyFrameworkRecord> {
  const result = await apiCall<{ data: PrivacyFrameworkRecord; error: null }>(`${API_BASE}/privacy/framework-adoptions`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  return result.data;
}

export async function decidePrivacyFramework(id: string, payload: { action: 'activate' | 'retire' | 'reactivate'; rationale: string }): Promise<PrivacyFrameworkRecord> {
  const result = await apiCall<{ data: PrivacyFrameworkRecord; error: null }>(`${API_BASE}/privacy/framework-adoptions/${encodeURIComponent(id)}/decision`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
  return result.data;
}

export async function fetchPrivacyFrameworkHistory(id: string): Promise<PrivacyFrameworkLifecycleEvent[]> {
  const result = await apiCall<{ data: PrivacyFrameworkLifecycleEvent[]; error: null }>(`${API_BASE}/privacy/framework-adoptions/${encodeURIComponent(id)}/history`);
  return result.data;
}

export async function recordPrivacyComplianceAssessment(payload: {
  frameworkCode: string;
  score: number;
  targetScore: number;
  gapCount: number;
  evidenceCoveragePercent: number;
  riskExposureScore: number;
  controlCoveragePercent: number;
  readinessPercent: number;
  rationale: string;
  evidence: string[];
}): Promise<PrivacyComplianceProgramRecord> {
  const result = await apiCall<{ data: PrivacyComplianceProgramRecord; error: null }>(
    `${API_BASE}/privacy/compliance-programs/assess`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
  );
  return result.data;
}

export async function fetchPrivacyComplianceAssessmentHistory(id: string): Promise<PrivacyComplianceAssessmentEvent[]> {
  const result = await apiCall<{ data: PrivacyComplianceAssessmentEvent[]; error: null }>(
    `${API_BASE}/privacy/compliance-programs/${encodeURIComponent(id)}/history`,
  );
  return result.data;
}

export async function createDataInventoryEntry(payload: Partial<DataInventoryRecord>): Promise<DataInventoryRecord> {
  const result = await apiCall<{ data: DataInventoryRecord; error: null }>(
    `${API_BASE}/privacy/data-inventory`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function fetchDataClassificationHistory(id: string): Promise<DataClassificationEvent[]> {
  const result = await apiCall<{ data: DataClassificationEvent[]; error: null }>(`${API_BASE}/privacy/data-inventory/${encodeURIComponent(id)}/classification-history`);
  return result.data;
}

export async function reviseDataClassificationEntry(id: string, payload: Partial<DataInventoryRecord>): Promise<DataInventoryRecord> {
  const result = await apiCall<{ data: DataInventoryRecord; error: null }>(
    `${API_BASE}/privacy/data-inventory/${encodeURIComponent(id)}/classification`,
    { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) },
  );
  return result.data;
}

export async function createRopaEntry(payload: Partial<RopaRecord>): Promise<RopaRecord> {
  const result = await apiCall<{ data: RopaRecord; error: null }>(
    `${API_BASE}/privacy/ropa`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionRopaEntry(id: string, action: 'start' | 'complete', payload: { rationale: string; evidence: string[] }): Promise<RopaRecord> {
  const result = await apiCall<{ data: RopaRecord; error: null }>(`${API_BASE}/privacy/ropa/${encodeURIComponent(id)}/transition`, {
    method: 'POST', body: JSON.stringify({ action, ...payload }),
  });
  return result.data;
}

export async function fetchRopaHistory(id: string): Promise<PrivacyRopaLifecycleEvent[]> {
  const result = await apiCall<{ data: PrivacyRopaLifecycleEvent[]; error: null }>(`${API_BASE}/privacy/ropa/${encodeURIComponent(id)}/history`);
  return result.data;
}

export async function createDpiaEntry(payload: Partial<DpiaRecord>): Promise<DpiaRecord> {
  const result = await apiCall<{ data: DpiaRecord; error: null }>(
    `${API_BASE}/privacy/dpias`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function fetchDpiaHistory(id: string): Promise<import('../types/privacy').DpiaLifecycleEvent[]> {
  const result = await apiCall<{ data: import('../types/privacy').DpiaLifecycleEvent[]; error: null }>(`${API_BASE}/privacy/dpias/${id}/history`);
  return result.data;
}

export async function submitDpiaEntry(id: string): Promise<DpiaRecord> {
  const result = await apiCall<{ data: DpiaRecord; error: null }>(`${API_BASE}/privacy/dpias/${id}/submit`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  return result.data;
}

export async function decideDpiaEntry(id: string, decision: 'approved' | 'rejected', notes?: string): Promise<DpiaRecord> {
  const result = await apiCall<{ data: DpiaRecord; error: null }>(`${API_BASE}/privacy/dpias/${id}/decision`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, notes }) });
  return result.data;
}

export async function createPrivacyRiskEntry(payload: Partial<PrivacyRiskRecord>): Promise<PrivacyRiskRecord> {
  const result = await apiCall<{ data: PrivacyRiskRecord; error: null }>(
    `${API_BASE}/privacy/risks`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionPrivacyRiskEntry(id: string, action: PrivacyRiskLifecycleEvent['action'], payload: { riskScore: number; mitigation: string; linkedEnterpriseRiskId: string | null; rationale: string; evidence: string[] }): Promise<PrivacyRiskRecord> {
  const result = await apiCall<{ data: PrivacyRiskRecord; error: null }>(`${API_BASE}/privacy/risks/${encodeURIComponent(id)}/transition`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...payload }) });
  return result.data;
}

export async function fetchPrivacyRiskHistory(id: string): Promise<PrivacyRiskLifecycleEvent[]> {
  const result = await apiCall<{ data: PrivacyRiskLifecycleEvent[]; error: null }>(`${API_BASE}/privacy/risks/${encodeURIComponent(id)}/history`);
  return result.data;
}

export async function createConsentEntry(payload: Partial<ConsentRecord>): Promise<ConsentRecord> {
  const result = await apiCall<{ data: ConsentRecord; error: null }>(
    `${API_BASE}/privacy/consents`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function decideConsentEntry(id: string, action: PrivacyConsentDecisionEvent['action'], payload: { expirationDate?: string | null; rationale: string; evidence: string[] }): Promise<ConsentRecord> {
  const result = await apiCall<{ data: ConsentRecord; error: null }>(
    `${API_BASE}/privacy/consents/${encodeURIComponent(id)}/decision`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...payload }) },
  );
  return result.data;
}

export async function fetchConsentDecisionHistory(id: string): Promise<PrivacyConsentDecisionEvent[]> {
  const result = await apiCall<{ data: PrivacyConsentDecisionEvent[]; error: null }>(`${API_BASE}/privacy/consents/${encodeURIComponent(id)}/history`);
  return result.data;
}

export async function createDsarEntry(payload: Partial<DsarRecord>): Promise<DsarRecord> {
  const result = await apiCall<{ data: DsarRecord; error: null }>(
    `${API_BASE}/privacy/dsars`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionDsarEntry(id: string, action: 'start' | 'complete' | 'reject', evidence: string[] = [], rationale?: string): Promise<DsarRecord> {
  const result = await apiCall<{ data: DsarRecord; error: null }>(
    `${API_BASE}/privacy/dsars/${encodeURIComponent(id)}/transition`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, evidence, rationale }) },
  );
  return result.data;
}

export async function fetchDsarHistory(id: string): Promise<DsarLifecycleEvent[]> {
  const result = await apiCall<{ data: DsarLifecycleEvent[]; error: null }>(`${API_BASE}/privacy/dsars/${encodeURIComponent(id)}/history`);
  return result.data;
}

export async function createPrivacyBreachEntry(payload: Partial<PrivacyBreachRecord>): Promise<PrivacyBreachRecord> {
  const result = await apiCall<{ data: PrivacyBreachRecord; error: null }>(
    `${API_BASE}/privacy/breaches`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionPrivacyBreachEntry(
  id: string,
  action: 'investigate' | 'remediate' | 'close',
  payload: { rationale: string; evidence: string[]; regulatorNotificationStatus: PrivacyBreachRecord['regulatorNotificationStatus']; customerNotificationStatus: PrivacyBreachRecord['customerNotificationStatus'] },
): Promise<PrivacyBreachRecord> {
  const result = await apiCall<{ data: PrivacyBreachRecord; error: null }>(
    `${API_BASE}/privacy/breaches/${encodeURIComponent(id)}/transition`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...payload }) },
  );
  return result.data;
}

export async function fetchPrivacyBreachHistory(id: string): Promise<PrivacyBreachLifecycleEvent[]> {
  const result = await apiCall<{ data: PrivacyBreachLifecycleEvent[]; error: null }>(`${API_BASE}/privacy/breaches/${encodeURIComponent(id)}/history`);
  return result.data;
}

export async function createRetentionEntry(payload: Partial<RetentionRecord>): Promise<RetentionRecord> {
  const result = await apiCall<{ data: RetentionRecord; error: null }>(
    `${API_BASE}/privacy/retention`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function decideRetentionEntry(id: string, action: PrivacyRetentionDecisionEvent['action'], payload: { rationale: string; evidence: string[]; violationStatus?: 'watch' | 'critical' }): Promise<RetentionRecord> {
  const result = await apiCall<{ data: RetentionRecord; error: null }>(`${API_BASE}/privacy/retention/${encodeURIComponent(id)}/decision`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...payload }) });
  return result.data;
}

export async function fetchRetentionDecisionHistory(id: string): Promise<PrivacyRetentionDecisionEvent[]> {
  const result = await apiCall<{ data: PrivacyRetentionDecisionEvent[]; error: null }>(`${API_BASE}/privacy/retention/${encodeURIComponent(id)}/history`);
  return result.data;
}

export async function createTransferEntry(payload: Partial<DataTransferRecord>): Promise<DataTransferRecord> {
  const result = await apiCall<{ data: DataTransferRecord; error: null }>(
    `${API_BASE}/privacy/transfers`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function decidePrivacyTransferEntry(id: string, action: 'approve' | 'reject', payload: { rationale: string; evidence: string[] }): Promise<DataTransferRecord> {
  const result = await apiCall<{ data: DataTransferRecord; error: null }>(`${API_BASE}/privacy/transfers/${encodeURIComponent(id)}/decision`, {
    method: 'POST', body: JSON.stringify({ action, ...payload }),
  });
  return result.data;
}

export async function fetchPrivacyTransferHistory(id: string): Promise<PrivacyTransferDecisionEvent[]> {
  const result = await apiCall<{ data: PrivacyTransferDecisionEvent[]; error: null }>(`${API_BASE}/privacy/transfers/${encodeURIComponent(id)}/history`);
  return result.data;
}

export async function createThirdPartyPrivacyEntry(payload: Partial<ThirdPartyPrivacyRecord>): Promise<ThirdPartyPrivacyRecord> {
  const result = await apiCall<{ data: ThirdPartyPrivacyRecord; error: null }>(
    `${API_BASE}/privacy/third-parties`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionThirdPartyPrivacyAssessmentEntry(
  id: string,
  action: 'start' | 'complete',
  payload: { rationale: string; dpaStatus: 'healthy' | 'watch' | 'critical'; complianceRating: number; contractClauses: string[]; evidence: string[] },
): Promise<ThirdPartyPrivacyRecord> {
  const result = await apiCall<{ data: ThirdPartyPrivacyRecord; error: null }>(
    `${API_BASE}/privacy/third-parties/${encodeURIComponent(id)}/assessment`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...payload }) },
  );
  return result.data;
}

export async function fetchThirdPartyPrivacyAssessmentHistory(id: string): Promise<ThirdPartyPrivacyAssessmentEvent[]> {
  const result = await apiCall<{ data: ThirdPartyPrivacyAssessmentEvent[]; error: null }>(`${API_BASE}/privacy/third-parties/${encodeURIComponent(id)}/history`);
  return result.data;
}

export async function createDataGovernanceEntry(payload: Partial<DataGovernanceRecord>): Promise<DataGovernanceRecord> {
  const result = await apiCall<{ data: DataGovernanceRecord; error: null }>(
    `${API_BASE}/privacy/governance`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionDataGovernanceEntry(id: string, action: 'start' | 'complete', payload: Partial<DataGovernanceRecord> & { rationale: string; evidence: string[] }): Promise<DataGovernanceRecord> {
  const result = await apiCall<{ data: DataGovernanceRecord; error: null }>(`${API_BASE}/privacy/governance/${encodeURIComponent(id)}/transition`, {
    method: 'POST', body: JSON.stringify({ action, ...payload }),
  });
  return result.data;
}

export async function fetchDataGovernanceHistory(id: string): Promise<PrivacyGovernanceLifecycleEvent[]> {
  const result = await apiCall<{ data: PrivacyGovernanceLifecycleEvent[]; error: null }>(`${API_BASE}/privacy/governance/${encodeURIComponent(id)}/history`);
  return result.data;
}

export async function createDataLineageEntry(payload: Partial<DataLineageRecord>): Promise<DataLineageRecord> {
  const result = await apiCall<{ data: DataLineageRecord; error: null }>(
    `${API_BASE}/privacy/lineage`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function reviewDataLineageEntry(id: string, payload: Partial<DataLineageRecord> & { rationale: string; evidence: string[] }): Promise<DataLineageRecord> {
  const result = await apiCall<{ data: DataLineageRecord; error: null }>(`${API_BASE}/privacy/lineage/${encodeURIComponent(id)}/review`, {
    method: 'POST', body: JSON.stringify(payload),
  });
  return result.data;
}

export async function fetchDataLineageHistory(id: string): Promise<PrivacyLineageReviewEvent[]> {
  const result = await apiCall<{ data: PrivacyLineageReviewEvent[]; error: null }>(`${API_BASE}/privacy/lineage/${encodeURIComponent(id)}/history`);
  return result.data;
}

export async function createDataQualityEntry(payload: Partial<DataQualityRecord>): Promise<DataQualityRecord> {
  const result = await apiCall<{ data: DataQualityRecord; error: null }>(
    `${API_BASE}/privacy/quality`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionDataQualityEntry(id: string, action: 'start' | 'complete', payload: Partial<DataQualityRecord> & { rationale: string; evidence: string[] }): Promise<DataQualityRecord> {
  const result = await apiCall<{ data: DataQualityRecord; error: null }>(`${API_BASE}/privacy/quality/${encodeURIComponent(id)}/transition`, {
    method: 'POST', body: JSON.stringify({ action, ...payload }),
  });
  return result.data;
}

export async function fetchDataQualityHistory(id: string): Promise<PrivacyQualityLifecycleEvent[]> {
  const result = await apiCall<{ data: PrivacyQualityLifecycleEvent[]; error: null }>(`${API_BASE}/privacy/quality/${encodeURIComponent(id)}/history`);
  return result.data;
}

export async function createDataDiscoveryEntry(payload: Partial<DataDiscoveryRecord>): Promise<DataDiscoveryRecord> {
  const result = await apiCall<{ data: DataDiscoveryRecord; error: null }>(
    `${API_BASE}/privacy/discovery`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionDataDiscoveryEntry(id: string, action: 'start' | 'complete', payload: { rationale: string; piiLocations: string[]; sensitiveDataLocations: string[]; dataFlowMapping: string[]; evidence: string[] }): Promise<DataDiscoveryRecord> {
  const result = await apiCall<{ data: DataDiscoveryRecord; error: null }>(`${API_BASE}/privacy/discovery/${encodeURIComponent(id)}/transition`, {
    method: 'POST', body: JSON.stringify({ action, ...payload }),
  });
  return result.data;
}

export async function fetchDataDiscoveryHistory(id: string): Promise<PrivacyDiscoveryLifecycleEvent[]> {
  const result = await apiCall<{ data: PrivacyDiscoveryLifecycleEvent[]; error: null }>(`${API_BASE}/privacy/discovery/${encodeURIComponent(id)}/history`);
  return result.data;
}

export async function createPrivacyAuditEntry(payload: Partial<PrivacyAuditRecord>): Promise<PrivacyAuditRecord> {
  const result = await apiCall<{ data: PrivacyAuditRecord; error: null }>(
    `${API_BASE}/privacy/audits`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionPrivacyAuditEntry(id: string, action: 'start' | 'complete', payload: { findingsCount: number; recommendationsCount: number; rationale: string; evidence: string[] }): Promise<PrivacyAuditRecord> {
  const result = await apiCall<{ data: PrivacyAuditRecord; error: null }>(`${API_BASE}/privacy/audits/${encodeURIComponent(id)}/transition`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...payload }) });
  return result.data;
}

export async function fetchPrivacyAuditHistory(id: string): Promise<PrivacyAuditLifecycleEvent[]> {
  const result = await apiCall<{ data: PrivacyAuditLifecycleEvent[]; error: null }>(`${API_BASE}/privacy/audits/${encodeURIComponent(id)}/history`);
  return result.data;
}

export async function generatePrivacyReport(reportType: PrivacyReportType): Promise<PrivacyReportRecord> {
  const result = await apiCall<{ data: PrivacyReportRecord; error: null }>(
    `${API_BASE}/privacy/reports/${reportType}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }
  );
  return result.data;
}

// ============================================
// Enterprise Operating System API Helpers
// ============================================

export async function fetchEnterpriseOpsState(): Promise<EnterpriseOpsState> {
  const result = await apiCall<{ data: EnterpriseOpsState; error: null }>(
    `${API_BASE}/enterprise-ops/state`
  );
  return result.data;
}

export async function searchEnterpriseOpsEntities(query: string): Promise<EnterpriseEntityNode[]> {
  const result = await apiCall<{ data: EnterpriseEntityNode[]; error: null }>(
    `${API_BASE}/enterprise-ops/search?q=${encodeURIComponent(query)}`
  );
  return result.data;
}

export async function fetchEnterpriseEntity360(entityType: string, entityId: string): Promise<EnterpriseEntity360> {
  const result = await apiCall<{ data: EnterpriseEntity360; error: null }>(
    `${API_BASE}/enterprise-ops/entity/${entityType}/${entityId}`
  );
  return result.data;
}

// ============================================
// AI Governance / Model Risk Management API Helpers
// ============================================

export async function fetchAiGovernanceState(): Promise<AiGovernanceState> {
  const result = await apiCall<{ data: AiGovernanceState; error: null }>(
    `${API_BASE}/ai-governance/state`
  );
  return result.data;
}

export async function createAiInventoryRecord(payload: Partial<AiSystemRecord>): Promise<AiSystemRecord> {
  const result = await apiCall<{ data: AiSystemRecord; error: null }>(
    `${API_BASE}/ai-governance/inventory`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function updateAiInventoryRecord(id: string, payload: Partial<AiSystemRecord>): Promise<AiSystemRecord> {
  const result = await apiCall<{ data: AiSystemRecord; error: null }>(
    `${API_BASE}/ai-governance/inventory/${id}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function decideAiInventoryRecord(id: string, decision: 'approved' | 'rejected'): Promise<AiSystemRecord> {
  const result = await apiCall<{ data: AiSystemRecord; error: null }>(`${API_BASE}/ai-governance/inventory/${id}/decision`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision }),
  });
  return result.data;
}

export async function createAiModelRecord(payload: Partial<AiModelRecord>): Promise<AiModelRecord> {
  const result = await apiCall<{ data: AiModelRecord; error: null }>(
    `${API_BASE}/ai-governance/models`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function updateAiModelRecord(id: string, payload: Partial<AiModelRecord>): Promise<AiModelRecord> {
  const result = await apiCall<{ data: AiModelRecord; error: null }>(
    `${API_BASE}/ai-governance/models/${id}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function fetchAiModelHistory(id: string): Promise<import('../types/aiGovernance').AiModelEvent[]> {
  const result = await apiCall<{ data: import('../types/aiGovernance').AiModelEvent[]; error: null }>(`${API_BASE}/ai-governance/models/${id}/history`);
  return result.data;
}

export async function submitAiModelRecord(id: string): Promise<AiModelRecord> {
  const result = await apiCall<{ data: AiModelRecord; error: null }>(`${API_BASE}/ai-governance/models/${id}/submit`, { method: 'POST' });
  return result.data;
}

export async function decideAiModelRecord(id: string, decision: 'approved' | 'rejected', notes?: string): Promise<AiModelRecord> {
  const result = await apiCall<{ data: AiModelRecord; error: null }>(`${API_BASE}/ai-governance/models/${id}/decision`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, notes }) });
  return result.data;
}

export async function createAiAssessmentRecord(payload: Partial<AiRiskAssessmentRecord>): Promise<AiRiskAssessmentRecord> {
  const result = await apiCall<{ data: AiRiskAssessmentRecord; error: null }>(
    `${API_BASE}/ai-governance/assessments`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionAiAssessmentRecord(id: string, status: AiRiskAssessmentRecord['status']): Promise<AiRiskAssessmentRecord> {
  const result = await apiCall<{ data: AiRiskAssessmentRecord; error: null }>(`${API_BASE}/ai-governance/assessments/${id}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return result.data;
}

export async function decideAiAssessmentRecord(id: string, decision: 'approved' | 'rejected'): Promise<AiRiskAssessmentRecord> {
  const result = await apiCall<{ data: AiRiskAssessmentRecord; error: null }>(`${API_BASE}/ai-governance/assessments/${id}/decision`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision }),
  });
  return result.data;
}

export async function createAiControlRecord(payload: Partial<AiControlRecord>): Promise<AiControlRecord> {
  const result = await apiCall<{ data: AiControlRecord; error: null }>(
    `${API_BASE}/ai-governance/controls`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionAiControlRecord(id: string, status: AiControlRecord['status']): Promise<AiControlRecord> {
  const result = await apiCall<{ data: AiControlRecord; error: null }>(`${API_BASE}/ai-governance/controls/${id}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return result.data;
}

export async function createAiIncidentRecord(payload: Partial<AiIncidentRecord>): Promise<AiIncidentRecord> {
  const result = await apiCall<{ data: AiIncidentRecord; error: null }>(
    `${API_BASE}/ai-governance/incidents`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function transitionAiIncidentRecord(id: string, status: AiIncidentRecord['status']): Promise<AiIncidentRecord> {
  const result = await apiCall<{ data: AiIncidentRecord; error: null }>(`${API_BASE}/ai-governance/incidents/${id}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status }),
  });
  return result.data;
}

export async function createAiVendorRecord(payload: Partial<AiVendorRecord>): Promise<AiVendorRecord> {
  const result = await apiCall<{ data: AiVendorRecord; error: null }>(
    `${API_BASE}/ai-governance/vendors`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createAiTrainingProgramRecord(payload: Partial<AiTrainingProgramRecord>): Promise<AiTrainingProgramRecord> {
  const result = await apiCall<{ data: AiTrainingProgramRecord; error: null }>(
    `${API_BASE}/ai-governance/training-programs`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function updateAiComplianceProgramRecord(payload: Partial<AiComplianceProgramRecord>): Promise<AiComplianceProgramRecord> {
  const result = await apiCall<{ data: AiComplianceProgramRecord; error: null }>(
    `${API_BASE}/ai-governance/compliance-programs`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function generateAiGovernanceReport(reportType: AiReportType): Promise<AiReportRecord> {
  const result = await apiCall<{ data: AiReportRecord; error: null }>(
    `${API_BASE}/ai-governance/reports/${reportType}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    }
  );
  return result.data;
}

// ============================================
// Risk Intelligence API Helpers
// ============================================

export async function fetchRiskIntelligenceState(): Promise<RiskIntelligenceState> {
  const result = await apiCall<{ data: RiskIntelligenceState; error: null }>(
    `${API_BASE}/risk-intelligence/state`
  );
  return result.data;
}

export async function updateRiskToleranceProfile(
  category: string,
  payload: Pick<RiskToleranceProfile, 'appetite' | 'tolerance' | 'capacity'>
): Promise<RiskToleranceProfile> {
  const result = await apiCall<{ data: RiskToleranceProfile; error: null }>(
    `${API_BASE}/risk-intelligence/tolerance/${category}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function updateRiskCapacityProfile(
  capacityType: string,
  payload: Pick<RiskCapacityProfile, 'currentExposure' | 'capacityLimit' | 'utilizationPercent'>
): Promise<RiskCapacityProfile> {
  const result = await apiCall<{ data: RiskCapacityProfile; error: null }>(
    `${API_BASE}/risk-intelligence/capacity/${capacityType}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createRiskKri(payload: Partial<KriDefinition>): Promise<KriDefinition> {
  const result = await apiCall<{ data: KriDefinition; error: null }>(
    `${API_BASE}/risk-intelligence/kris`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function updateRiskKri(id: string, payload: Partial<KriDefinition>): Promise<KriDefinition> {
  const result = await apiCall<{ data: KriDefinition; error: null }>(
    `${API_BASE}/risk-intelligence/kris/${id}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function updateRiskQuantificationWeights(payload: Partial<RiskQuantificationWeightSet>): Promise<RiskQuantificationWeightSet> {
  const result = await apiCall<{ data: RiskQuantificationWeightSet; error: null }>(
    `${API_BASE}/risk-intelligence/weights`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createLossEvent(payload: Partial<LossEventRecord>): Promise<LossEventRecord> {
  const result = await apiCall<{ data: LossEventRecord; error: null }>(
    `${API_BASE}/risk-intelligence/loss-events`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createNearMiss(payload: Partial<NearMissRecord>): Promise<NearMissRecord> {
  const result = await apiCall<{ data: NearMissRecord; error: null }>(
    `${API_BASE}/risk-intelligence/near-misses`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createEmergingRisk(payload: Partial<EmergingRiskRecord>): Promise<EmergingRiskRecord> {
  const result = await apiCall<{ data: EmergingRiskRecord; error: null }>(
    `${API_BASE}/risk-intelligence/emerging-risks`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

export async function createRiskTreatment(payload: Partial<RiskTreatmentEffectiveness>): Promise<RiskTreatmentEffectiveness> {
  const result = await apiCall<{ data: RiskTreatmentEffectiveness; error: null }>(
    `${API_BASE}/risk-intelligence/treatments`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }
  );
  return result.data;
}

import type { RiskTreatmentPlan, RiskTreatmentPlanInput, RiskTreatmentSummary } from '../types/riskTreatment';

export async function listRiskTreatmentPlans(riskId?: string): Promise<RiskTreatmentPlan[]> {
  const query = riskId ? `?riskId=${encodeURIComponent(riskId)}` : '';
  const result = await apiCall<{ data: RiskTreatmentPlan[]; error: null }>(`${API_BASE}/risk-treatments${query}`);
  return result.data;
}
export async function createRiskTreatmentPlan(riskId: string, payload: RiskTreatmentPlanInput): Promise<RiskTreatmentPlan> {
  const result = await apiCall<{ data: RiskTreatmentPlan; error: null }>(`${API_BASE}/risk-treatments/risk/${encodeURIComponent(riskId)}`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) });
  return result.data;
}
export async function updateRiskTreatmentPlan(id: string, payload: Partial<RiskTreatmentPlanInput>): Promise<RiskTreatmentPlan> {
  const result = await apiCall<{ data: RiskTreatmentPlan; error: null }>(`${API_BASE}/risk-treatments/${encodeURIComponent(id)}`, { method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) });
  return result.data;
}
export async function submitRiskTreatmentApproval(id: string): Promise<RiskTreatmentPlan> {
  const result = await apiCall<{data:RiskTreatmentPlan;error:null}>(`${API_BASE}/risk-treatments/${encodeURIComponent(id)}/submit-approval`, {method:'POST'});
  return result.data;
}
export async function decideRiskTreatmentApproval(id: string, decision: 'approved'|'rejected', rationale: string): Promise<RiskTreatmentPlan> {
  const result = await apiCall<{data:RiskTreatmentPlan;error:null}>(`${API_BASE}/risk-treatments/${encodeURIComponent(id)}/approval-decision`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({decision,rationale})});
  return result.data;
}
export async function completeRiskTreatmentPlan(id:string):Promise<RiskTreatmentPlan>{
  const result=await apiCall<{data:RiskTreatmentPlan;error:null}>(`${API_BASE}/risk-treatments/${encodeURIComponent(id)}/complete`,{method:'POST'});
  return result.data;
}
export async function getRiskTreatmentSummary(): Promise<RiskTreatmentSummary> {
  const result = await apiCall<{ data: RiskTreatmentSummary; error: null }>(`${API_BASE}/risk-treatments/summary`);
  return result.data;
}

export async function generateRiskReport(
  reportType: RiskReportPack['reportType'],
  format: RiskReportPack['format']
): Promise<RiskReportPack> {
  const result = await apiCall<{ data: RiskReportPack; error: null }>(
    `${API_BASE}/risk-intelligence/reports/${reportType}?format=${format}`
  );
  return result.data;
}

// ============================================
// TPRM (Third-Party Risk Management) API Helpers
// ============================================

import type {
  TPRMSummary,
  VendorRiskAssessment,
  VendorQuestionnaire,
  VendorQuestionnaireQuestion,
  VendorQuestionnaireResponse,
  VendorSubprocessor,
  VendorContract,
  VendorIncident,
} from '../types/tprm';

export async function fetchTPRMSummary(): Promise<TPRMSummary> {
  const result = await apiCall<{ data: TPRMSummary; error: null }>(
    `${API_BASE}/tprm/summary`
  );
  return result.data;
}

export async function fetchVendorAssessments(
  filter?: { vendorId?: string; status?: string; riskTier?: string }
): Promise<VendorRiskAssessment[]> {
  const params = new URLSearchParams();
  if (filter?.vendorId) params.set('vendorId', filter.vendorId);
  if (filter?.status) params.set('status', filter.status);
  if (filter?.riskTier) params.set('riskTier', filter.riskTier);

  const queryString = params.toString();
  const url = `${API_BASE}/tprm/assessments${queryString ? `?${queryString}` : ''}`;

  const result = await apiCall<{ data: VendorRiskAssessment[]; error: null }>(url);
  return result.data;
}

export async function fetchVendorQuestionnaires(
  filter?: { vendorId?: string; isTemplate?: boolean; status?: string }
): Promise<VendorQuestionnaire[]> {
  const params = new URLSearchParams();
  if (filter?.vendorId) params.set('vendorId', filter.vendorId);
  if (filter?.isTemplate !== undefined) params.set('isTemplate', String(filter.isTemplate));
  if (filter?.status) params.set('status', filter.status);

  const queryString = params.toString();
  const url = `${API_BASE}/tprm/questionnaires${queryString ? `?${queryString}` : ''}`;

  const result = await apiCall<{ data: VendorQuestionnaire[]; error: null }>(url);
  return result.data;
}

export async function fetchVendorQuestionnaire(
  id: string,
): Promise<VendorQuestionnaire & { questions: VendorQuestionnaireQuestion[] }> {
  const result = await apiCall<{ data: VendorQuestionnaire & { questions: VendorQuestionnaireQuestion[] }; error: null }>(
    `${API_BASE}/tprm/questionnaires/${encodeURIComponent(id)}?includeQuestions=true`,
  );
  return result.data;
}

export async function fetchVendorQuestionnaireResponses(id: string): Promise<VendorQuestionnaireResponse[]> {
  const result = await apiCall<{ data: VendorQuestionnaireResponse[]; error: null }>(
    `${API_BASE}/tprm/questionnaires/${encodeURIComponent(id)}/responses`,
  );
  return result.data;
}

export async function fetchVendorSubprocessors(
  filter?: { vendorId?: string; riskTier?: string; status?: string }
): Promise<VendorSubprocessor[]> {
  const params = new URLSearchParams();
  if (filter?.vendorId) params.set('vendorId', filter.vendorId);
  if (filter?.riskTier) params.set('riskTier', filter.riskTier);
  if (filter?.status) params.set('status', filter.status);

  const queryString = params.toString();
  const url = `${API_BASE}/tprm/subprocessors${queryString ? `?${queryString}` : ''}`;

  const result = await apiCall<{ data: VendorSubprocessor[]; error: null }>(url);
  return result.data;
}

export async function fetchVendorContracts(
  filter?: { vendorId?: string; status?: string; contractType?: string }
): Promise<VendorContract[]> {
  const params = new URLSearchParams();
  if (filter?.vendorId) params.set('vendorId', filter.vendorId);
  if (filter?.status) params.set('status', filter.status);
  if (filter?.contractType) params.set('contractType', filter.contractType);

  const queryString = params.toString();
  const url = `${API_BASE}/tprm/contracts${queryString ? `?${queryString}` : ''}`;

  const result = await apiCall<{ data: VendorContract[]; error: null }>(url);
  return result.data;
}

export async function fetchVendorIncidents(
  filter?: { vendorId?: string; severity?: string; status?: string }
): Promise<VendorIncident[]> {
  const params = new URLSearchParams();
  if (filter?.vendorId) params.set('vendorId', filter.vendorId);
  if (filter?.severity) params.set('severity', filter.severity);
  if (filter?.status) params.set('status', filter.status);

  const queryString = params.toString();
  const url = `${API_BASE}/tprm/incidents${queryString ? `?${queryString}` : ''}`;

  const result = await apiCall<{ data: VendorIncident[]; error: null }>(url);
  return result.data;
}

