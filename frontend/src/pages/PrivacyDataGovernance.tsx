import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ActivityFeed,
  Badge,
  Button,
  Card,
  ControlGovernanceSummary,
  DataTableShell,
  EmptyStatePanel,
  EvidenceMetadataSelector,
  Modal,
  PageHeader,
  PageSectionCard,
  PageToolbar,
  PrivacyDpiaModal,
  PrivacyRegisterModal,
  PrivacyClassificationModal,
  SummaryMetricStrip,
} from '../components';
import {
  createDpiaEntry,
  createDataInventoryEntry,
  createRopaEntry,
  transitionRopaEntry,
  fetchRopaHistory,
  createDsarEntry,
  fetchDsarHistory,
  transitionDsarEntry,
  createPrivacyBreachEntry,
  fetchPrivacyBreachHistory,
  transitionPrivacyBreachEntry,
  createRetentionEntry,
  decideRetentionEntry,
  fetchRetentionDecisionHistory,
  createTransferEntry,
  decidePrivacyTransferEntry,
  fetchPrivacyTransferHistory,
  createConsentEntry,
  decideConsentEntry,
  fetchConsentDecisionHistory,
  createThirdPartyPrivacyEntry,
  fetchThirdPartyPrivacyAssessmentHistory,
  transitionThirdPartyPrivacyAssessmentEntry,
  createDataGovernanceEntry,
  transitionDataGovernanceEntry,
  fetchDataGovernanceHistory,
  createDataLineageEntry,
  reviewDataLineageEntry,
  fetchDataLineageHistory,
  createDataQualityEntry,
  transitionDataQualityEntry,
  fetchDataQualityHistory,
  createPrivacyAuditEntry,
  transitionPrivacyAuditEntry,
  fetchPrivacyAuditHistory,
  createPrivacyRiskEntry,
  transitionPrivacyRiskEntry,
  fetchPrivacyRiskHistory,
  createDataDiscoveryEntry,
  transitionDataDiscoveryEntry,
  fetchDataDiscoveryHistory,
  decideDpiaEntry,
  fetchDpiaHistory,
  fetchDataClassificationHistory,
  fetchPrivacyState,
  fetchPrivacyFrameworkCatalog,
  adoptPrivacyFramework,
  decidePrivacyFramework,
  fetchPrivacyFrameworkHistory,
  recordPrivacyComplianceAssessment,
  fetchPrivacyComplianceAssessmentHistory,
  generatePrivacyReport,
  submitDpiaEntry,
  reviseDataClassificationEntry,
} from '../lib/api';
import { useWorkspace } from '../context/WorkspaceContext';
import { useAuth } from '../context/AuthContext';
import { theme } from '../theme';
import type {
  DpiaLifecycleEvent,
  DpiaRecord,
  DsarLifecycleEvent,
  DsarRecord,
  PrivacyBreachRecord,
  PrivacyBreachLifecycleEvent,
  RetentionRecord,
  PrivacyRetentionDecisionEvent,
  DataTransferRecord,
  PrivacyTransferDecisionEvent,
  ConsentRecord,
  PrivacyConsentDecisionEvent,
  ThirdPartyPrivacyRecord,
  ThirdPartyPrivacyAssessmentEvent,
  DataGovernanceRecord,
  PrivacyGovernanceLifecycleEvent,
  DataLineageRecord,
  PrivacyLineageReviewEvent,
  DataQualityRecord,
  PrivacyQualityLifecycleEvent,
  PrivacyAuditRecord,
  PrivacyAuditLifecycleEvent,
  PrivacyRiskRecord,
  PrivacyRiskLifecycleEvent,
  DataDiscoveryRecord,
  PrivacyDiscoveryLifecycleEvent,
  DataInventoryRecord,
  DataClassificationEvent,
  PrivacyClassification,
  PrivacySeverity,
  PrivacyState,
  RopaRecord,
  PrivacyRopaLifecycleEvent,
  PrivacyComplianceProgramRecord,
  PrivacyComplianceAssessmentEvent,
  PrivacyFrameworkRecord,
  PrivacyFrameworkLifecycleEvent,
} from '../types/privacy';
import { EsgRiskLinkSelector } from '../components/EsgRiskLinkSelector';

const pageStyle = {
  maxWidth: '1400px',
  margin: '0 auto',
  display: 'grid',
  gap: theme.spacing[5],
  overflowX: 'hidden' as const,
};

type PrivacyActivityTargetType = 'privacy_framework' | 'privacy_data_inventory' | 'privacy_ropa' | 'privacy_dpia' | 'privacy_risk' | 'privacy_consent' | 'privacy_dsar' | 'privacy_breach' | 'privacy_retention' | 'privacy_transfer' | 'privacy_third_party' | 'privacy_data_governance' | 'privacy_lineage' | 'privacy_quality' | 'privacy_discovery' | 'privacy_audit' | 'privacy_compliance_program' | 'privacy_report';
const privacyActivityTargetTypes: PrivacyActivityTargetType[] = ['privacy_framework', 'privacy_data_inventory', 'privacy_ropa', 'privacy_dpia', 'privacy_risk', 'privacy_consent', 'privacy_dsar', 'privacy_breach', 'privacy_retention', 'privacy_transfer', 'privacy_third_party', 'privacy_data_governance', 'privacy_lineage', 'privacy_quality', 'privacy_discovery', 'privacy_audit', 'privacy_compliance_program', 'privacy_report'];

function isPrivacyActivityTargetType(value: string | null): value is PrivacyActivityTargetType {
  return Boolean(value && privacyActivityTargetTypes.includes(value as PrivacyActivityTargetType));
}

function hasPrivacyActivityRecord(state: PrivacyState, type: PrivacyActivityTargetType, id: string) {
  if (type === 'privacy_framework') return state.frameworks.some((item) => item.id === id);
  if (type === 'privacy_data_inventory') return state.dataInventory.some((item) => item.id === id);
  if (type === 'privacy_ropa') return state.ropaRecords.some((item) => item.id === id);
  if (type === 'privacy_dpia') return state.dpias.some((item) => item.id === id);
  if (type === 'privacy_risk') return state.risks.some((item) => item.id === id);
  if (type === 'privacy_consent') return state.consents.some((item) => item.id === id);
  if (type === 'privacy_dsar') return state.dsars.some((item) => item.id === id);
  if (type === 'privacy_breach') return state.breaches.some((item) => item.id === id);
  if (type === 'privacy_retention') return state.retentionRecords.some((item) => item.id === id);
  if (type === 'privacy_transfer') return state.transfers.some((item) => item.id === id);
  if (type === 'privacy_third_party') return state.thirdParties.some((item) => item.id === id);
  if (type === 'privacy_data_governance') return state.governanceRecords.some((item) => item.id === id);
  if (type === 'privacy_lineage') return state.lineages.some((item) => item.id === id);
  if (type === 'privacy_quality') return state.qualityRecords.some((item) => item.id === id);
  if (type === 'privacy_discovery') return state.discoveryRecords.some((item) => item.id === id);
  if (type === 'privacy_audit') return state.audits.some((item) => item.id === id);
  if (type === 'privacy_compliance_program') return state.compliancePrograms.some((item) => item.id === id);
  return state.reports.some((item) => item.id === id);
}

function previewWithTarget<T extends { id: string }>(records: T[], limit: number, targetId?: string) {
  const visible = records.slice(0, limit);
  const requested = targetId ? records.find((item) => item.id === targetId) : null;
  if (requested && !visible.some((item) => item.id === requested.id)) visible.push(requested);
  return visible;
}

function statusVariant(status: string) {
  if (status === 'healthy' || status === 'complete' || status === 'approved' || status === 'granted' || status === 'completed') return 'success';
  if (status === 'critical' || status === 'open' || status === 'rejected' || status === 'overdue') return 'danger';
  if (status === 'watch' || status === 'in_progress' || status === 'in_review' || status === 'investigating' || status === 'planned' || status === 'submitted') return 'warning';
  return 'default';
}

function severityVariant(level: PrivacySeverity) {
  if (level === 'critical' || level === 'high') return 'danger';
  if (level === 'medium') return 'warning';
  return 'default';
}

function classificationVariant(classification: PrivacyClassification) {
  if (classification === 'Protected Health Information' || classification === 'Payment Card Data' || classification === 'Special Category Data') return 'danger';
  if (classification === 'Sensitive Personal Data' || classification === 'Highly Restricted' || classification === 'Personal Data') return 'warning';
  return 'default';
}

function formatDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : 'Not scheduled';
}

function riskBadge(score: number) {
  if (score >= 75) return 'danger';
  if (score >= 50) return 'warning';
  return 'success';
}

export function PrivacyDataGovernance() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { currentWorkspace } = useWorkspace();
  const { user, hasPermission } = useAuth();
  const can = useCallback((moduleName: string, action: string) => hasPermission(moduleName, action), [hasPermission]);
  const permissionTitle = 'Your effective workspace permissions do not allow this action.';
  const [state, setState] = useState<PrivacyState | null>(null);
  const [stateWorkspaceId, setStateWorkspaceId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const actionLock = useRef(false);
  const actionSequence = useRef(0);
  const stateRequestSequence = useRef(0);
  const classificationRequestSequence = useRef(0);
  const dsarHistoryRequestSequence = useRef(0);
  const breachHistoryRequestSequence = useRef(0);
  const processorHistoryRequestSequence = useRef(0);
  const retentionHistoryRequestSequence = useRef(0);
  const auditHistoryRequestSequence = useRef(0);
  const privacyRiskHistoryRequestSequence = useRef(0);
  const transferHistoryRequestSequence = useRef(0);
  const discoveryHistoryRequestSequence = useRef(0);
  const qualityHistoryRequestSequence = useRef(0);
  const governanceHistoryRequestSequence = useRef(0);
  const lineageHistoryRequestSequence = useRef(0);
  const ropaHistoryRequestSequence = useRef(0);
  const complianceHistoryRequestSequence = useRef(0);
  const consentHistoryRequestSequence = useRef(0);
  const frameworkHistoryRequestSequence = useRef(0);
  const currentWorkspaceIdRef = useRef(currentWorkspace.id);
  const stateWorkspaceIdRef = useRef('');
  const selectedInventoryIdRef = useRef<string | null>(null);
  currentWorkspaceIdRef.current = currentWorkspace.id;
  const [isDpiaModalOpen, setIsDpiaModalOpen] = useState(false);
  const [registerEntry, setRegisterEntry] = useState<'inventory' | 'ropa' | 'dsar' | 'breach' | 'retention' | 'transfer' | 'consent' | 'processor' | 'governance' | 'lineage' | 'quality' | 'audit' | 'risk' | 'discovery' | null>(null);
  const canSubmitRegister = registerEntry === null
    || (['inventory', 'ropa', 'discovery'].includes(registerEntry) && can('Reports', 'create'))
    || (registerEntry === 'quality' && can('Reports', 'edit'))
    || (['dsar', 'consent'].includes(registerEntry) && can('Users', 'edit'))
    || (['breach', 'audit'].includes(registerEntry) && can('Audits', 'create'))
    || (['retention', 'governance', 'lineage'].includes(registerEntry) && can('Policies', 'edit'))
    || (['transfer', 'processor'].includes(registerEntry) && can('Vendors', 'assign'))
    || (registerEntry === 'risk' && can('Risks', 'create'));
  const [dpiaHistory, setDpiaHistory] = useState<Record<string, DpiaLifecycleEvent[]>>({});
  const [selectedDpia, setSelectedDpia] = useState<DpiaRecord | null>(null);
  const [activityTarget, setActivityTarget] = useState<{ type: PrivacyActivityTargetType; id: string } | null>(null);
  const [routeRecordUnavailable, setRouteRecordUnavailable] = useState(false);
  const [selectedInventory, setSelectedInventory] = useState<DataInventoryRecord | null>(null);
  const [classificationHistory, setClassificationHistory] = useState<DataClassificationEvent[]>([]);
  const [loadingClassificationHistory, setLoadingClassificationHistory] = useState(false);
  const [rejectingDpia, setRejectingDpia] = useState<DpiaRecord | null>(null);
  const [rejectionRationale, setRejectionRationale] = useState('');
  const [rejectionError, setRejectionError] = useState<string | null>(null);
  const [dsarTransition, setDsarTransition] = useState<{ record: DsarRecord; action: 'start' | 'complete' | 'reject' } | null>(null);
  const [dsarEvidence, setDsarEvidence] = useState('');
  const [dsarRationale, setDsarRationale] = useState('');
  const [dsarAcknowledged, setDsarAcknowledged] = useState(false);
  const [historyDsar, setHistoryDsar] = useState<DsarRecord | null>(null);
  const [dsarHistory, setDsarHistory] = useState<DsarLifecycleEvent[]>([]);
  const [dsarHistoryLoading, setDsarHistoryLoading] = useState(false);
  const [dsarHistoryError, setDsarHistoryError] = useState<string | null>(null);
  const [breachTransition, setBreachTransition] = useState<{ record: PrivacyBreachRecord; action: 'investigate' | 'remediate' | 'close' } | null>(null);
  const [breachRationale, setBreachRationale] = useState('');
  const [breachEvidence, setBreachEvidence] = useState('');
  const [breachRegulatorStatus, setBreachRegulatorStatus] = useState<PrivacyBreachRecord['regulatorNotificationStatus']>('not_required');
  const [breachCustomerStatus, setBreachCustomerStatus] = useState<PrivacyBreachRecord['customerNotificationStatus']>('not_required');
  const [breachAcknowledged, setBreachAcknowledged] = useState(false);
  const [historyBreach, setHistoryBreach] = useState<PrivacyBreachRecord | null>(null);
  const [breachHistory, setBreachHistory] = useState<PrivacyBreachLifecycleEvent[]>([]);
  const [breachHistoryLoading, setBreachHistoryLoading] = useState(false);
  const [breachHistoryError, setBreachHistoryError] = useState<string | null>(null);
  const [processorAssessment, setProcessorAssessment] = useState<{ record: ThirdPartyPrivacyRecord; action: 'start' | 'complete' } | null>(null);
  const [processorRationale, setProcessorRationale] = useState('');
  const [processorDpaStatus, setProcessorDpaStatus] = useState<'healthy' | 'watch' | 'critical'>('watch');
  const [processorComplianceRating, setProcessorComplianceRating] = useState(0);
  const [processorClauses, setProcessorClauses] = useState('');
  const [processorEvidence, setProcessorEvidence] = useState('');
  const [processorAcknowledged, setProcessorAcknowledged] = useState(false);
  const [historyProcessor, setHistoryProcessor] = useState<ThirdPartyPrivacyRecord | null>(null);
  const [processorHistory, setProcessorHistory] = useState<ThirdPartyPrivacyAssessmentEvent[]>([]);
  const [processorHistoryLoading, setProcessorHistoryLoading] = useState(false);
  const [processorHistoryError, setProcessorHistoryError] = useState<string | null>(null);
  const [retentionDecision, setRetentionDecision] = useState<{ record: RetentionRecord; action: PrivacyRetentionDecisionEvent['action'] } | null>(null);
  const [retentionRationale, setRetentionRationale] = useState('');
  const [retentionEvidence, setRetentionEvidence] = useState('');
  const [retentionViolationStatus, setRetentionViolationStatus] = useState<'watch' | 'critical'>('watch');
  const [retentionAcknowledged, setRetentionAcknowledged] = useState(false);
  const [historyRetention, setHistoryRetention] = useState<RetentionRecord | null>(null);
  const [retentionHistory, setRetentionHistory] = useState<PrivacyRetentionDecisionEvent[]>([]);
  const [retentionHistoryLoading, setRetentionHistoryLoading] = useState(false);
  const [retentionHistoryError, setRetentionHistoryError] = useState<string | null>(null);
  const [auditTransition, setAuditTransition] = useState<{ record: PrivacyAuditRecord; action: 'start' | 'complete' } | null>(null);
  const [auditFindingsCount, setAuditFindingsCount] = useState(0);
  const [auditRecommendationsCount, setAuditRecommendationsCount] = useState(0);
  const [auditRationale, setAuditRationale] = useState('');
  const [auditEvidence, setAuditEvidence] = useState('');
  const [auditAcknowledged, setAuditAcknowledged] = useState(false);
  const [historyAudit, setHistoryAudit] = useState<PrivacyAuditRecord | null>(null);
  const [auditHistory, setAuditHistory] = useState<PrivacyAuditLifecycleEvent[]>([]);
  const [auditHistoryLoading, setAuditHistoryLoading] = useState(false);
  const [auditHistoryError, setAuditHistoryError] = useState<string | null>(null);
  const [privacyRiskTransition, setPrivacyRiskTransition] = useState<{ record: PrivacyRiskRecord; action: PrivacyRiskLifecycleEvent['action'] } | null>(null);
  const [privacyRiskScore, setPrivacyRiskScore] = useState(0);
  const [privacyRiskMitigation, setPrivacyRiskMitigation] = useState('');
  const [privacyRiskLink, setPrivacyRiskLink] = useState('');
  const [privacyRiskRationale, setPrivacyRiskRationale] = useState('');
  const [privacyRiskEvidence, setPrivacyRiskEvidence] = useState('');
  const [privacyRiskAcknowledged, setPrivacyRiskAcknowledged] = useState(false);
  const [historyPrivacyRisk, setHistoryPrivacyRisk] = useState<PrivacyRiskRecord | null>(null);
  const [privacyRiskHistory, setPrivacyRiskHistory] = useState<PrivacyRiskLifecycleEvent[]>([]);
  const [privacyRiskHistoryLoading, setPrivacyRiskHistoryLoading] = useState(false);
  const [privacyRiskHistoryError, setPrivacyRiskHistoryError] = useState<string | null>(null);
  const [transferDecision, setTransferDecision] = useState<{ record: DataTransferRecord; action: 'approve' | 'reject' } | null>(null);
  const [transferRationale, setTransferRationale] = useState('');
  const [transferEvidence, setTransferEvidence] = useState('');
  const [transferAcknowledged, setTransferAcknowledged] = useState(false);
  const [historyTransfer, setHistoryTransfer] = useState<DataTransferRecord | null>(null);
  const [transferHistory, setTransferHistory] = useState<PrivacyTransferDecisionEvent[]>([]);
  const [transferHistoryLoading, setTransferHistoryLoading] = useState(false);
  const [transferHistoryError, setTransferHistoryError] = useState<string | null>(null);
  const [discoveryTransition, setDiscoveryTransition] = useState<{ record: DataDiscoveryRecord; action: 'start' | 'complete' } | null>(null);
  const [discoveryRationale, setDiscoveryRationale] = useState('');
  const [discoveryPiiLocations, setDiscoveryPiiLocations] = useState('');
  const [discoverySensitiveLocations, setDiscoverySensitiveLocations] = useState('');
  const [discoveryFlows, setDiscoveryFlows] = useState('');
  const [discoveryEvidence, setDiscoveryEvidence] = useState('');
  const [discoveryAcknowledged, setDiscoveryAcknowledged] = useState(false);
  const [historyDiscovery, setHistoryDiscovery] = useState<DataDiscoveryRecord | null>(null);
  const [discoveryHistory, setDiscoveryHistory] = useState<PrivacyDiscoveryLifecycleEvent[]>([]);
  const [discoveryHistoryLoading, setDiscoveryHistoryLoading] = useState(false);
  const [discoveryHistoryError, setDiscoveryHistoryError] = useState<string | null>(null);
  const [qualityTransition, setQualityTransition] = useState<{ record: DataQualityRecord; action: 'start' | 'complete' } | null>(null);
  const [qualityDimensions, setQualityDimensions] = useState({ completeness: 0, accuracy: 0, consistency: 0, timeliness: 0, validity: 0, uniqueness: 0 });
  const [qualityRemediation, setQualityRemediation] = useState('');
  const [qualityRationale, setQualityRationale] = useState('');
  const [qualityEvidence, setQualityEvidence] = useState('');
  const [qualityAcknowledged, setQualityAcknowledged] = useState(false);
  const [historyQuality, setHistoryQuality] = useState<DataQualityRecord | null>(null);
  const [qualityHistory, setQualityHistory] = useState<PrivacyQualityLifecycleEvent[]>([]);
  const [qualityHistoryLoading, setQualityHistoryLoading] = useState(false);
  const [qualityHistoryError, setQualityHistoryError] = useState<string | null>(null);
  const [governanceTransition, setGovernanceTransition] = useState<{ record: DataGovernanceRecord; action: 'start' | 'complete' } | null>(null);
  const [governanceDraft, setGovernanceDraft] = useState({ dataOwner: '', dataSteward: '', dataCustodian: '', lifecycleStage: '', glossaryTerm: '' });
  const [governanceRationale, setGovernanceRationale] = useState('');
  const [governanceEvidence, setGovernanceEvidence] = useState('');
  const [governanceAcknowledged, setGovernanceAcknowledged] = useState(false);
  const [historyGovernance, setHistoryGovernance] = useState<DataGovernanceRecord | null>(null);
  const [governanceHistory, setGovernanceHistory] = useState<PrivacyGovernanceLifecycleEvent[]>([]);
  const [governanceHistoryLoading, setGovernanceHistoryLoading] = useState(false);
  const [governanceHistoryError, setGovernanceHistoryError] = useState<string | null>(null);
  const [lineageReview, setLineageReview] = useState<DataLineageRecord | null>(null);
  const [lineageDraft, setLineageDraft] = useState({ lineageName: '', source: '', transformation: '', processing: '', storage: '', sharing: '', retention: '', disposal: '' });
  const [lineageRationale, setLineageRationale] = useState('');
  const [lineageEvidence, setLineageEvidence] = useState('');
  const [lineageAcknowledged, setLineageAcknowledged] = useState(false);
  const [historyLineage, setHistoryLineage] = useState<DataLineageRecord | null>(null);
  const [lineageHistory, setLineageHistory] = useState<PrivacyLineageReviewEvent[]>([]);
  const [lineageHistoryLoading, setLineageHistoryLoading] = useState(false);
  const [lineageHistoryError, setLineageHistoryError] = useState<string | null>(null);
  const [consentDecision, setConsentDecision] = useState<{ record: ConsentRecord; action: 'renew' | 'withdraw' } | null>(null);
  const [consentWithdrawalRationale, setConsentWithdrawalRationale] = useState('');
  const [consentEvidence, setConsentEvidence] = useState('');
  const [consentExpirationDate, setConsentExpirationDate] = useState('');
  const [consentWithdrawalAcknowledged, setConsentWithdrawalAcknowledged] = useState(false);
  const [historyConsent, setHistoryConsent] = useState<ConsentRecord | null>(null);
  const [consentHistory, setConsentHistory] = useState<PrivacyConsentDecisionEvent[]>([]);
  const [consentHistoryLoading, setConsentHistoryLoading] = useState(false);
  const [consentHistoryError, setConsentHistoryError] = useState<string | null>(null);
  const [ropaTransition, setRopaTransition] = useState<{ record: RopaRecord; action: 'start' | 'complete' } | null>(null);
  const [ropaRationale, setRopaRationale] = useState('');
  const [ropaEvidence, setRopaEvidence] = useState('');
  const [ropaAcknowledged, setRopaAcknowledged] = useState(false);
  const [historyRopa, setHistoryRopa] = useState<RopaRecord | null>(null);
  const [ropaHistory, setRopaHistory] = useState<PrivacyRopaLifecycleEvent[]>([]);
  const [ropaHistoryLoading, setRopaHistoryLoading] = useState(false);
  const [ropaHistoryError, setRopaHistoryError] = useState<string | null>(null);
  const [complianceAssessment, setComplianceAssessment] = useState<PrivacyComplianceProgramRecord | 'new' | null>(null);
  const [complianceDraft, setComplianceDraft] = useState({ frameworkCode: '', score: 0, targetScore: 80, gapCount: 0, evidenceCoveragePercent: 0, riskExposureScore: 0, controlCoveragePercent: 0, readinessPercent: 0 });
  const [complianceRationale, setComplianceRationale] = useState('');
  const [complianceEvidence, setComplianceEvidence] = useState<string[]>([]);
  const [complianceAcknowledged, setComplianceAcknowledged] = useState(false);
  const [historyCompliance, setHistoryCompliance] = useState<PrivacyComplianceProgramRecord | null>(null);
  const [complianceHistory, setComplianceHistory] = useState<PrivacyComplianceAssessmentEvent[]>([]);
  const [complianceHistoryLoading, setComplianceHistoryLoading] = useState(false);
  const [complianceHistoryError, setComplianceHistoryError] = useState<string | null>(null);
  const [frameworkManagerOpen, setFrameworkManagerOpen] = useState(false);
  const [frameworkCatalog, setFrameworkCatalog] = useState<Array<{ code: string; name: string; description: string | null }>>([]);
  const [frameworkCatalogLoading, setFrameworkCatalogLoading] = useState(false);
  const [frameworkCatalogError, setFrameworkCatalogError] = useState<string | null>(null);
  const [frameworkCode, setFrameworkCode] = useState('');
  const [frameworkRationale, setFrameworkRationale] = useState('');
  const [frameworkAdoptionAcknowledged, setFrameworkAdoptionAcknowledged] = useState(false);
  const [frameworkDecision, setFrameworkDecision] = useState<{ record: PrivacyFrameworkRecord; action: 'activate' | 'retire' | 'reactivate' } | null>(null);
  const [frameworkDecisionRationale, setFrameworkDecisionRationale] = useState('');
  const [frameworkDecisionAcknowledged, setFrameworkDecisionAcknowledged] = useState(false);
  const [frameworkHistoryRecord, setFrameworkHistoryRecord] = useState<PrivacyFrameworkRecord | null>(null);
  const [frameworkHistory, setFrameworkHistory] = useState<PrivacyFrameworkLifecycleEvent[]>([]);
  const [frameworkHistoryLoading, setFrameworkHistoryLoading] = useState(false);
  const [frameworkHistoryError, setFrameworkHistoryError] = useState<string | null>(null);
  const routeRecordId = searchParams.get('record') || '';
  const requestedRecordType = searchParams.get('recordType');
  const routeRecordType = isPrivacyActivityTargetType(requestedRecordType) ? requestedRecordType : null;

  const loadState = useCallback(async () => {
    const sequence = ++stateRequestSequence.current;
    const requestedWorkspaceId = currentWorkspaceIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const nextState = await fetchPrivacyState();
      if (sequence !== stateRequestSequence.current || requestedWorkspaceId !== currentWorkspaceIdRef.current) return;
      setState(nextState);
      stateWorkspaceIdRef.current = requestedWorkspaceId;
      setStateWorkspaceId(requestedWorkspaceId);
    } catch (err) {
      if (sequence === stateRequestSequence.current && requestedWorkspaceId === currentWorkspaceIdRef.current) {
        if (stateWorkspaceIdRef.current !== requestedWorkspaceId) setState(null);
        stateWorkspaceIdRef.current = requestedWorkspaceId;
        setStateWorkspaceId(requestedWorkspaceId);
        setError(err instanceof Error ? err.message : 'Unable to load privacy data governance state');
      }
    } finally {
      if (sequence === stateRequestSequence.current && requestedWorkspaceId === currentWorkspaceIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const sequenceRef = stateRequestSequence;
    actionSequence.current++;
    actionLock.current = false;
    setWorking(null);
    classificationRequestSequence.current++;
    dsarHistoryRequestSequence.current++;
    breachHistoryRequestSequence.current++;
    processorHistoryRequestSequence.current++;
    retentionHistoryRequestSequence.current++;
    auditHistoryRequestSequence.current++;
    privacyRiskHistoryRequestSequence.current++;
    governanceHistoryRequestSequence.current++;
    lineageHistoryRequestSequence.current++;
    selectedInventoryIdRef.current = null;
    setIsDpiaModalOpen(false);
    setRegisterEntry(null);
    setSelectedDpia(null);
    setActivityTarget(null);
    setRouteRecordUnavailable(false);
    setSelectedInventory(null);
    setClassificationHistory([]);
    setLoadingClassificationHistory(false);
    setRejectingDpia(null);
    setRejectionRationale('');
    setRejectionError(null);
    setDsarTransition(null);
    setDsarEvidence('');
    setDsarRationale('');
    setDsarAcknowledged(false);
    setHistoryDsar(null);
    setDsarHistory([]);
    setDsarHistoryLoading(false);
    setDsarHistoryError(null);
    setBreachTransition(null);
    setBreachRationale('');
    setBreachEvidence('');
    setBreachAcknowledged(false);
    setHistoryBreach(null);
    setBreachHistory([]);
    setBreachHistoryLoading(false);
    setBreachHistoryError(null);
    setProcessorAssessment(null);
    setProcessorRationale('');
    setProcessorEvidence('');
    setProcessorAcknowledged(false);
    setHistoryProcessor(null);
    setProcessorHistory([]);
    setProcessorHistoryLoading(false);
    setProcessorHistoryError(null);
    setRetentionDecision(null);
    setRetentionRationale('');
    setRetentionEvidence('');
    setRetentionAcknowledged(false);
    setHistoryRetention(null);
    setRetentionHistory([]);
    setRetentionHistoryLoading(false);
    setRetentionHistoryError(null);
    setAuditTransition(null); setAuditRationale(''); setAuditEvidence(''); setAuditAcknowledged(false); setHistoryAudit(null); setAuditHistory([]); setAuditHistoryLoading(false); setAuditHistoryError(null);
    setPrivacyRiskTransition(null); setPrivacyRiskRationale(''); setPrivacyRiskEvidence(''); setPrivacyRiskAcknowledged(false); setHistoryPrivacyRisk(null); setPrivacyRiskHistory([]); setPrivacyRiskHistoryLoading(false); setPrivacyRiskHistoryError(null);
    setTransferDecision(null); setTransferRationale(''); setTransferEvidence(''); setTransferAcknowledged(false); setHistoryTransfer(null); setTransferHistory([]); setTransferHistoryLoading(false); setTransferHistoryError(null);
    setDiscoveryTransition(null); setDiscoveryRationale(''); setDiscoveryPiiLocations(''); setDiscoverySensitiveLocations(''); setDiscoveryFlows(''); setDiscoveryEvidence(''); setDiscoveryAcknowledged(false); setHistoryDiscovery(null); setDiscoveryHistory([]); setDiscoveryHistoryLoading(false); setDiscoveryHistoryError(null);
    setQualityTransition(null); setQualityRationale(''); setQualityEvidence(''); setQualityAcknowledged(false); setHistoryQuality(null); setQualityHistory([]); setQualityHistoryLoading(false); setQualityHistoryError(null);
    setGovernanceTransition(null); setGovernanceRationale(''); setGovernanceEvidence(''); setGovernanceAcknowledged(false); setHistoryGovernance(null); setGovernanceHistory([]); setGovernanceHistoryLoading(false); setGovernanceHistoryError(null);
    setLineageReview(null); setLineageRationale(''); setLineageEvidence(''); setLineageAcknowledged(false); setHistoryLineage(null); setLineageHistory([]); setLineageHistoryLoading(false); setLineageHistoryError(null);
    setConsentDecision(null);
    setConsentWithdrawalRationale('');
    setConsentEvidence('');
    setConsentExpirationDate('');
    setConsentWithdrawalAcknowledged(false);
    setHistoryConsent(null); setConsentHistory([]); setConsentHistoryLoading(false); setConsentHistoryError(null);
    ropaHistoryRequestSequence.current++;
    consentHistoryRequestSequence.current++;
    complianceHistoryRequestSequence.current++;
    frameworkHistoryRequestSequence.current++;
    setRopaTransition(null); setRopaRationale(''); setRopaEvidence(''); setRopaAcknowledged(false); setHistoryRopa(null); setRopaHistory([]); setRopaHistoryLoading(false); setRopaHistoryError(null);
    setComplianceAssessment(null); setComplianceRationale(''); setComplianceEvidence([]); setComplianceAcknowledged(false); setHistoryCompliance(null); setComplianceHistory([]); setComplianceHistoryLoading(false); setComplianceHistoryError(null);
    setFrameworkManagerOpen(false); setFrameworkCatalog([]); setFrameworkCatalogError(null); setFrameworkCode(''); setFrameworkRationale(''); setFrameworkAdoptionAcknowledged(false); setFrameworkDecision(null); setFrameworkDecisionRationale(''); setFrameworkDecisionAcknowledged(false); setFrameworkHistoryRecord(null); setFrameworkHistory([]); setFrameworkHistoryError(null);
    setDpiaHistory({});
    void loadState();
    return () => { sequenceRef.current++; };
  }, [currentWorkspace.id, loadState]);

  useEffect(() => {
    if (!routeRecordId || !routeRecordType || !state || stateWorkspaceId !== currentWorkspace.id) return;
    const available = hasPrivacyActivityRecord(state, routeRecordType, routeRecordId);
    setActivityTarget(available ? { type: routeRecordType, id: routeRecordId } : null);
    setSelectedDpia(routeRecordType === 'privacy_dpia' && available ? state.dpias.find((item) => item.id === routeRecordId) || null : null);
    setRouteRecordUnavailable(!available);
  }, [currentWorkspace.id, routeRecordId, routeRecordType, state, stateWorkspaceId]);

  useEffect(() => {
    if (!activityTarget) return;
    const frame = requestAnimationFrame(() => document.getElementById(`privacy-activity-${activityTarget.type}-${activityTarget.id}`)?.scrollIntoView({ block: 'center' }));
    return () => cancelAnimationFrame(frame);
  }, [activityTarget]);

  const clearRouteRecord = () => {
    if (!routeRecordId) return;
    const next = new URLSearchParams(searchParams);
    next.delete('record');
    next.delete('recordType');
    setSearchParams(next, { replace: true });
    setActivityTarget(null);
    setRouteRecordUnavailable(false);
  };

  const handleAction = async <T,>(key: string, action: () => Promise<T>, onSuccess?: (result: T) => void) => {
    if (actionLock.current) return;
    const operation = ++actionSequence.current;
    actionLock.current = true;
    try {
      setWorking(key);
      const result = await action();
      if (operation !== actionSequence.current) return;
      onSuccess?.(result);
      await loadState();
      if (operation !== actionSequence.current) return;
    } catch (err) {
      if (operation === actionSequence.current) setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      if (operation === actionSequence.current) {
        actionLock.current = false;
        setWorking(null);
      }
    }
  };

  const metrics = useMemo(() => {
    if (!state) {
      return [
        { label: 'Privacy Score', value: '0%', detail: 'Loading command center', tone: 'default' as const },
        { label: 'PII Assets', value: 0, detail: 'Loading inventory', tone: 'default' as const },
        { label: 'Open Risks', value: 0, detail: 'Loading risk exposure', tone: 'default' as const },
        { label: 'DSAR Queue', value: 0, detail: 'Loading requests', tone: 'default' as const },
        { label: 'Retention', value: '0%', detail: 'Loading lifecycle posture', tone: 'default' as const },
      ];
    }
    return [
      { label: 'Privacy Score', value: state.summary.complianceScore === null ? 'Not assessed' : `${state.summary.complianceScore}%`, detail: state.executiveView.complianceStatus, tone: state.summary.complianceScore === null ? 'default' as const : state.summary.complianceScore >= 80 ? 'success' as const : 'warning' as const },
      { label: 'PII Assets', value: state.summary.piiAssets, detail: `${state.summary.sensitiveDataAssets} sensitive assets`, tone: 'primary' as const },
      { label: 'Open Risks', value: state.summary.openPrivacyRisks, detail: `${state.summary.dataBreaches} open breaches`, tone: state.summary.openPrivacyRisks > 3 ? 'danger' as const : 'warning' as const },
      { label: 'DSAR Queue', value: state.summary.dsarRequests, detail: `${state.summary.openDsars} open · ${state.summary.overdueDsars} overdue`, tone: state.summary.overdueDsars > 0 ? 'warning' as const : 'default' as const },
      { label: 'Retention', value: state.summary.retentionCompliance === null ? 'Not assessed' : `${state.summary.retentionCompliance}%`, detail: `${state.summary.thirdPartyProcessors} processors in scope`, tone: state.summary.retentionCompliance === null ? 'default' as const : state.summary.retentionCompliance >= 80 ? 'success' as const : 'warning' as const },
    ];
  }, [state]);

  const addDpia = async (draft: Partial<DpiaRecord>) => {
    await createDpiaEntry(draft);
    await loadState();
  };

  const addInventory = async (draft: Partial<DataInventoryRecord>) => {
    await createDataInventoryEntry(draft);
    await loadState();
  };

  const selectInventory = async (record: DataInventoryRecord) => {
    const sequence = ++classificationRequestSequence.current;
    const requestedWorkspaceId = currentWorkspaceIdRef.current;
    selectedInventoryIdRef.current = record.id;
    setSelectedInventory(record);
    setClassificationHistory([]);
    setLoadingClassificationHistory(true);
    try {
      const history = await fetchDataClassificationHistory(record.id);
      if (sequence === classificationRequestSequence.current
        && requestedWorkspaceId === currentWorkspaceIdRef.current
        && selectedInventoryIdRef.current === record.id) {
        setClassificationHistory(history);
      }
    } catch (err) {
      if (sequence === classificationRequestSequence.current
        && requestedWorkspaceId === currentWorkspaceIdRef.current
        && selectedInventoryIdRef.current === record.id) {
        setError(err instanceof Error ? err.message : 'Classification history could not be loaded');
      }
    } finally {
      if (sequence === classificationRequestSequence.current
        && requestedWorkspaceId === currentWorkspaceIdRef.current
        && selectedInventoryIdRef.current === record.id) {
        setLoadingClassificationHistory(false);
      }
    }
  };

  const reviseClassification = async (draft: Partial<DataInventoryRecord>) => {
    if (!selectedInventory) return;
    await reviseDataClassificationEntry(selectedInventory.id, draft);
    classificationRequestSequence.current++;
    selectedInventoryIdRef.current = null;
    setSelectedInventory(null);
    await loadState();
  };

  const closeClassification = () => {
    classificationRequestSequence.current++;
    selectedInventoryIdRef.current = null;
    setSelectedInventory(null);
    setClassificationHistory([]);
    setLoadingClassificationHistory(false);
  };

  const addRopa = async (draft: Partial<RopaRecord>) => {
    await createRopaEntry(draft);
    await loadState();
  };
  const openRopaTransition = (record: RopaRecord) => {
    if (working || actionLock.current || record.status === 'complete') return;
    setError(null); setRopaTransition({ record, action: record.status === 'planned' ? 'start' : 'complete' }); setRopaRationale(''); setRopaEvidence(''); setRopaAcknowledged(false);
  };
  const closeRopaTransition = () => { if (!working && !actionLock.current) { setRopaTransition(null); setRopaRationale(''); setRopaEvidence(''); setRopaAcknowledged(false); } };
  const confirmRopaTransition = async () => {
    if (!ropaTransition || !ropaAcknowledged) return;
    await handleAction(`ropa-${ropaTransition.record.id}-${ropaTransition.action}`, () => transitionRopaEntry(ropaTransition.record.id, ropaTransition.action, { rationale: ropaRationale.trim(), evidence: ropaEvidence.split(',').map((item) => item.trim()).filter(Boolean) }), () => { setRopaTransition(null); setRopaRationale(''); setRopaEvidence(''); setRopaAcknowledged(false); });
  };
  const openRopaHistory = async (record: RopaRecord) => {
    const sequence = ++ropaHistoryRequestSequence.current; const workspaceId = currentWorkspace.id;
    setHistoryRopa(record); setRopaHistory([]); setRopaHistoryError(null); setRopaHistoryLoading(true);
    try { const history = await fetchRopaHistory(record.id); if (sequence === ropaHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setRopaHistory(history); }
    catch (requestError) { if (sequence === ropaHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setRopaHistoryError(requestError instanceof Error ? requestError.message : 'Failed to load RoPA review history.'); }
    finally { if (sequence === ropaHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setRopaHistoryLoading(false); }
  };
  const closeRopaHistory = () => { ropaHistoryRequestSequence.current++; setHistoryRopa(null); setRopaHistory([]); setRopaHistoryLoading(false); setRopaHistoryError(null); };

  const addDsar = async (draft: Partial<DsarRecord>) => {
    await createDsarEntry(draft);
    await loadState();
  };

  const openDsarTransition = (record: DsarRecord, action: 'start' | 'complete' | 'reject') => {
    if (working || actionLock.current) return;
    clearRouteRecord();
    setError(null);
    setDsarTransition({ record, action });
    setDsarEvidence('');
    setDsarRationale('');
    setDsarAcknowledged(false);
  };

  const closeDsarTransition = () => {
    if (working || actionLock.current) return;
    setDsarTransition(null);
    setDsarEvidence('');
    setDsarRationale('');
    setDsarAcknowledged(false);
  };

  const confirmDsarTransition = async () => {
    if (!dsarTransition || !dsarAcknowledged) return;
    const { record, action } = dsarTransition;
    const evidence = dsarEvidence.split(',').map((value) => value.trim()).filter(Boolean);
    if (action === 'complete' && evidence.length === 0) {
      setError('At least one evidence reference is required to complete a DSAR.');
      return;
    }
    if (action === 'reject' && (dsarRationale.trim().length < 10 || dsarRationale.trim().length > 1000)) {
      setError('Rejection rationale must be between 10 and 1000 characters.');
      return;
    }
    await handleAction(`dsar-${record.id}-${action}`, () => transitionDsarEntry(record.id, action, evidence, dsarRationale.trim() || undefined), () => {
      setDsarTransition(null);
      setDsarEvidence('');
      setDsarRationale('');
      setDsarAcknowledged(false);
    });
  };

  const openDsarHistory = async (record: DsarRecord) => {
    const sequence = ++dsarHistoryRequestSequence.current;
    const workspaceId = currentWorkspace.id;
    setHistoryDsar(record);
    setDsarHistory([]);
    setDsarHistoryError(null);
    setDsarHistoryLoading(true);
    try {
      const history = await fetchDsarHistory(record.id);
      if (sequence !== dsarHistoryRequestSequence.current || currentWorkspaceIdRef.current !== workspaceId) return;
      setDsarHistory(history);
    } catch (requestError) {
      if (sequence !== dsarHistoryRequestSequence.current || currentWorkspaceIdRef.current !== workspaceId) return;
      setDsarHistoryError(requestError instanceof Error ? requestError.message : 'Failed to load DSAR history.');
    } finally {
      if (sequence === dsarHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setDsarHistoryLoading(false);
    }
  };

  const closeDsarHistory = () => {
    dsarHistoryRequestSequence.current++;
    setHistoryDsar(null);
    setDsarHistory([]);
    setDsarHistoryLoading(false);
    setDsarHistoryError(null);
  };

  const addBreach = async (draft: Partial<PrivacyBreachRecord>) => {
    await createPrivacyBreachEntry(draft);
    await loadState();
  };

  const openBreachTransition = (record: PrivacyBreachRecord) => {
    if (working || actionLock.current || record.status === 'closed') return;
    const action = record.status === 'open' ? 'investigate' : record.status === 'investigating' ? 'remediate' : 'close';
    setError(null);
    setBreachTransition({ record, action });
    setBreachRationale('');
    setBreachEvidence('');
    setBreachRegulatorStatus(record.regulatorNotificationStatus);
    setBreachCustomerStatus(record.customerNotificationStatus);
    setBreachAcknowledged(false);
  };

  const closeBreachTransition = () => {
    if (working || actionLock.current) return;
    setBreachTransition(null);
    setBreachRationale('');
    setBreachEvidence('');
    setBreachAcknowledged(false);
  };

  const confirmBreachTransition = async () => {
    if (!breachTransition) return;
    const evidence = breachEvidence.split(',').map((item) => item.trim()).filter(Boolean);
    await handleAction(`breach-${breachTransition.record.id}-${breachTransition.action}`, () => transitionPrivacyBreachEntry(breachTransition.record.id, breachTransition.action, {
      rationale: breachRationale.trim(),
      evidence,
      regulatorNotificationStatus: breachRegulatorStatus,
      customerNotificationStatus: breachCustomerStatus,
    }), () => {
      setBreachTransition(null);
      setBreachRationale('');
      setBreachEvidence('');
      setBreachAcknowledged(false);
    });
  };

  const openBreachHistory = async (record: PrivacyBreachRecord) => {
    const sequence = ++breachHistoryRequestSequence.current;
    const workspaceId = currentWorkspace.id;
    setHistoryBreach(record);
    setBreachHistory([]);
    setBreachHistoryError(null);
    setBreachHistoryLoading(true);
    try {
      const history = await fetchPrivacyBreachHistory(record.id);
      if (sequence !== breachHistoryRequestSequence.current || currentWorkspaceIdRef.current !== workspaceId) return;
      setBreachHistory(history);
    } catch (requestError) {
      if (sequence !== breachHistoryRequestSequence.current || currentWorkspaceIdRef.current !== workspaceId) return;
      setBreachHistoryError(requestError instanceof Error ? requestError.message : 'Failed to load privacy breach history.');
    } finally {
      if (sequence === breachHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setBreachHistoryLoading(false);
    }
  };

  const closeBreachHistory = () => {
    breachHistoryRequestSequence.current++;
    setHistoryBreach(null);
    setBreachHistory([]);
    setBreachHistoryLoading(false);
    setBreachHistoryError(null);
  };

  const addRetention = async (draft: Partial<RetentionRecord>) => {
    await createRetentionEntry(draft);
    await loadState();
  };

  const openRetentionDecision = (record: RetentionRecord, action: PrivacyRetentionDecisionEvent['action']) => {
    if (working || actionLock.current) return;
    setError(null); setRetentionDecision({ record, action }); setRetentionRationale(''); setRetentionEvidence(''); setRetentionViolationStatus('watch'); setRetentionAcknowledged(false);
  };
  const closeRetentionDecision = () => { if (!working && !actionLock.current) { setRetentionDecision(null); setRetentionRationale(''); setRetentionEvidence(''); setRetentionAcknowledged(false); } };
  const confirmRetentionDecision = async () => {
    if (!retentionDecision) return;
    await handleAction(`retention-${retentionDecision.record.id}-${retentionDecision.action}`, () => decideRetentionEntry(retentionDecision.record.id, retentionDecision.action, { rationale: retentionRationale.trim(), evidence: retentionEvidence.split(',').map((item) => item.trim()).filter(Boolean), ...(retentionDecision.action === 'record_violation' ? { violationStatus: retentionViolationStatus } : {}) }), () => { setRetentionDecision(null); setRetentionRationale(''); setRetentionEvidence(''); setRetentionAcknowledged(false); });
  };
  const openRetentionHistory = async (record: RetentionRecord) => {
    const sequence = ++retentionHistoryRequestSequence.current; const workspaceId = currentWorkspace.id;
    setHistoryRetention(record); setRetentionHistory([]); setRetentionHistoryError(null); setRetentionHistoryLoading(true);
    try { const history = await fetchRetentionDecisionHistory(record.id); if (sequence === retentionHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setRetentionHistory(history); }
    catch (requestError) { if (sequence === retentionHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setRetentionHistoryError(requestError instanceof Error ? requestError.message : 'Failed to load retention history.'); }
    finally { if (sequence === retentionHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setRetentionHistoryLoading(false); }
  };
  const closeRetentionHistory = () => { retentionHistoryRequestSequence.current++; setHistoryRetention(null); setRetentionHistory([]); setRetentionHistoryLoading(false); setRetentionHistoryError(null); };

  const addTransfer = async (draft: Partial<DataTransferRecord>) => {
    await createTransferEntry(draft);
    await loadState();
  };

  const openTransferDecision = (record: DataTransferRecord, action: 'approve' | 'reject') => {
    if (working || actionLock.current) return;
    setError(null); setTransferDecision({ record, action }); setTransferRationale(''); setTransferEvidence(''); setTransferAcknowledged(false);
  };
  const closeTransferDecision = () => { if (!working && !actionLock.current) { setTransferDecision(null); setTransferRationale(''); setTransferEvidence(''); setTransferAcknowledged(false); } };
  const confirmTransferDecision = async () => {
    if (!transferDecision) return;
    await handleAction(`transfer-${transferDecision.record.id}-${transferDecision.action}`, () => decidePrivacyTransferEntry(transferDecision.record.id, transferDecision.action, { rationale: transferRationale.trim(), evidence: transferEvidence.split(',').map((item) => item.trim()).filter(Boolean) }), () => { setTransferDecision(null); setTransferRationale(''); setTransferEvidence(''); setTransferAcknowledged(false); });
  };
  const openTransferHistory = async (record: DataTransferRecord) => {
    const sequence = ++transferHistoryRequestSequence.current; const workspaceId = currentWorkspace.id;
    setHistoryTransfer(record); setTransferHistory([]); setTransferHistoryError(null); setTransferHistoryLoading(true);
    try { const history = await fetchPrivacyTransferHistory(record.id); if (sequence === transferHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setTransferHistory(history); }
    catch (requestError) { if (sequence === transferHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setTransferHistoryError(requestError instanceof Error ? requestError.message : 'Failed to load transfer review history.'); }
    finally { if (sequence === transferHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setTransferHistoryLoading(false); }
  };
  const closeTransferHistory = () => { transferHistoryRequestSequence.current++; setHistoryTransfer(null); setTransferHistory([]); setTransferHistoryLoading(false); setTransferHistoryError(null); };

  const addConsent = async (draft: Partial<ConsentRecord>) => {
    await createConsentEntry(draft);
    await loadState();
  };

  const openConsentDecision = (record: ConsentRecord, action: 'renew' | 'withdraw') => {
    if (working || actionLock.current) return;
    clearRouteRecord();
    setError(null);
    setConsentDecision({ record, action });
    setConsentWithdrawalRationale('');
    setConsentEvidence('');
    setConsentExpirationDate('');
    setConsentWithdrawalAcknowledged(false);
  };

  const closeConsentDecision = () => {
    if (working || actionLock.current) return;
    setConsentDecision(null);
    setConsentWithdrawalRationale('');
    setConsentEvidence('');
    setConsentExpirationDate('');
    setConsentWithdrawalAcknowledged(false);
  };

  const confirmConsentDecision = async () => {
    if (!consentDecision || !consentWithdrawalAcknowledged) return;
    const rationale = consentWithdrawalRationale.trim();
    const evidence = consentEvidence.split(',').map((item) => item.trim()).filter(Boolean);
    if (rationale.length < 10 || rationale.length > 1000) {
      setError('Consent decision rationale must be between 10 and 1000 characters.');
      return;
    }
    if (evidence.length < 1) { setError('At least one evidence reference is required.'); return; }
    if (consentDecision.action === 'renew' && !consentExpirationDate) { setError('A future renewal expiration date is required.'); return; }
    const { record, action } = consentDecision;
    await handleAction(`consent-${record.id}-${action}`, () => decideConsentEntry(record.id, action, { expirationDate: action === 'renew' ? consentExpirationDate : null, rationale, evidence }), () => {
      setConsentDecision(null);
      setConsentWithdrawalRationale('');
      setConsentEvidence('');
      setConsentExpirationDate('');
      setConsentWithdrawalAcknowledged(false);
    });
  };

  const openConsentHistory = async (record: ConsentRecord) => {
    const sequence = ++consentHistoryRequestSequence.current; const workspaceId = currentWorkspace.id;
    setHistoryConsent(record); setConsentHistory([]); setConsentHistoryError(null); setConsentHistoryLoading(true);
    try { const history = await fetchConsentDecisionHistory(record.id); if (sequence === consentHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setConsentHistory(history); }
    catch (requestError) { if (sequence === consentHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setConsentHistoryError(requestError instanceof Error ? requestError.message : 'Failed to load consent decision history.'); }
    finally { if (sequence === consentHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setConsentHistoryLoading(false); }
  };
  const closeConsentHistory = () => { consentHistoryRequestSequence.current++; setHistoryConsent(null); setConsentHistory([]); setConsentHistoryLoading(false); setConsentHistoryError(null); };

  const addProcessor = async (draft: Partial<ThirdPartyPrivacyRecord>) => {
    await createThirdPartyPrivacyEntry(draft);
    await loadState();
  };

  const openProcessorAssessment = (record: ThirdPartyPrivacyRecord) => {
    if (working || actionLock.current || (record.privacyAssessmentStatus !== 'planned' && record.privacyAssessmentStatus !== 'in_progress')) return;
    setError(null);
    setProcessorAssessment({ record, action: record.privacyAssessmentStatus === 'planned' ? 'start' : 'complete' });
    setProcessorRationale('');
    setProcessorDpaStatus(record.dpaStatus === 'healthy' || record.dpaStatus === 'critical' ? record.dpaStatus : 'watch');
    setProcessorComplianceRating(record.complianceRating);
    setProcessorClauses(record.contractClauses.join(', '));
    setProcessorEvidence('');
    setProcessorAcknowledged(false);
  };

  const closeProcessorAssessment = () => {
    if (working || actionLock.current) return;
    setProcessorAssessment(null);
    setProcessorRationale('');
    setProcessorEvidence('');
    setProcessorAcknowledged(false);
  };

  const confirmProcessorAssessment = async () => {
    if (!processorAssessment) return;
    await handleAction(`processor-${processorAssessment.record.id}-${processorAssessment.action}`, () => transitionThirdPartyPrivacyAssessmentEntry(processorAssessment.record.id, processorAssessment.action, {
      rationale: processorRationale.trim(),
      dpaStatus: processorDpaStatus,
      complianceRating: processorComplianceRating,
      contractClauses: processorClauses.split(',').map((item) => item.trim()).filter(Boolean),
      evidence: processorEvidence.split(',').map((item) => item.trim()).filter(Boolean),
    }), () => {
      setProcessorAssessment(null);
      setProcessorRationale('');
      setProcessorEvidence('');
      setProcessorAcknowledged(false);
    });
  };

  const openProcessorHistory = async (record: ThirdPartyPrivacyRecord) => {
    const sequence = ++processorHistoryRequestSequence.current;
    const workspaceId = currentWorkspace.id;
    setHistoryProcessor(record);
    setProcessorHistory([]);
    setProcessorHistoryError(null);
    setProcessorHistoryLoading(true);
    try {
      const history = await fetchThirdPartyPrivacyAssessmentHistory(record.id);
      if (sequence !== processorHistoryRequestSequence.current || currentWorkspaceIdRef.current !== workspaceId) return;
      setProcessorHistory(history);
    } catch (requestError) {
      if (sequence !== processorHistoryRequestSequence.current || currentWorkspaceIdRef.current !== workspaceId) return;
      setProcessorHistoryError(requestError instanceof Error ? requestError.message : 'Failed to load processor assessment history.');
    } finally {
      if (sequence === processorHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setProcessorHistoryLoading(false);
    }
  };

  const closeProcessorHistory = () => {
    processorHistoryRequestSequence.current++;
    setHistoryProcessor(null);
    setProcessorHistory([]);
    setProcessorHistoryLoading(false);
    setProcessorHistoryError(null);
  };

  const addGovernance = async (draft: Partial<DataGovernanceRecord>) => {
    await createDataGovernanceEntry(draft);
    await loadState();
  };
  const openGovernanceTransition = (record: DataGovernanceRecord) => {
    if (working || actionLock.current || record.status === 'complete') return;
    setError(null);
    setGovernanceTransition({ record, action: record.status === 'planned' ? 'start' : 'complete' });
    setGovernanceDraft({ dataOwner: record.dataOwner, dataSteward: record.dataSteward, dataCustodian: record.dataCustodian, lifecycleStage: record.lifecycleStage, glossaryTerm: record.glossaryTerm });
    setGovernanceRationale(''); setGovernanceEvidence(''); setGovernanceAcknowledged(false);
  };
  const closeGovernanceTransition = () => { if (!working && !actionLock.current) { setGovernanceTransition(null); setGovernanceRationale(''); setGovernanceEvidence(''); setGovernanceAcknowledged(false); } };
  const confirmGovernanceTransition = async () => {
    if (!governanceTransition) return;
    await handleAction(`governance-${governanceTransition.record.id}-${governanceTransition.action}`, () => transitionDataGovernanceEntry(governanceTransition.record.id, governanceTransition.action, { ...governanceDraft, rationale: governanceRationale.trim(), evidence: governanceEvidence.split(',').map((item) => item.trim()).filter(Boolean) }), () => { setGovernanceTransition(null); setGovernanceRationale(''); setGovernanceEvidence(''); setGovernanceAcknowledged(false); });
  };
  const openGovernanceHistory = async (record: DataGovernanceRecord) => {
    const sequence = ++governanceHistoryRequestSequence.current; const workspaceId = currentWorkspace.id;
    setHistoryGovernance(record); setGovernanceHistory([]); setGovernanceHistoryError(null); setGovernanceHistoryLoading(true);
    try { const history = await fetchDataGovernanceHistory(record.id); if (sequence === governanceHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setGovernanceHistory(history); }
    catch (requestError) { if (sequence === governanceHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setGovernanceHistoryError(requestError instanceof Error ? requestError.message : 'Failed to load governance review history.'); }
    finally { if (sequence === governanceHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setGovernanceHistoryLoading(false); }
  };
  const closeGovernanceHistory = () => { governanceHistoryRequestSequence.current++; setHistoryGovernance(null); setGovernanceHistory([]); setGovernanceHistoryLoading(false); setGovernanceHistoryError(null); };

  const addLineage = async (draft: Partial<DataLineageRecord>) => {
    await createDataLineageEntry(draft);
    await loadState();
  };
  const openLineageReview = (record: DataLineageRecord) => {
    if (working || actionLock.current) return;
    setError(null); setLineageReview(record);
    setLineageDraft({ lineageName: record.lineageName, source: record.source, transformation: record.transformation, processing: record.processing, storage: record.storage, sharing: record.sharing, retention: record.retention, disposal: record.disposal });
    setLineageRationale(''); setLineageEvidence(''); setLineageAcknowledged(false);
  };
  const closeLineageReview = () => { if (!working && !actionLock.current) { setLineageReview(null); setLineageRationale(''); setLineageEvidence(''); setLineageAcknowledged(false); } };
  const confirmLineageReview = async () => {
    if (!lineageReview) return;
    await handleAction(`lineage-${lineageReview.id}-review`, () => reviewDataLineageEntry(lineageReview.id, { ...lineageDraft, rationale: lineageRationale.trim(), evidence: lineageEvidence.split(',').map((item) => item.trim()).filter(Boolean) }), () => { setLineageReview(null); setLineageRationale(''); setLineageEvidence(''); setLineageAcknowledged(false); });
  };
  const openLineageHistory = async (record: DataLineageRecord) => {
    const sequence = ++lineageHistoryRequestSequence.current; const workspaceId = currentWorkspace.id;
    setHistoryLineage(record); setLineageHistory([]); setLineageHistoryError(null); setLineageHistoryLoading(true);
    try { const history = await fetchDataLineageHistory(record.id); if (sequence === lineageHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setLineageHistory(history); }
    catch (requestError) { if (sequence === lineageHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setLineageHistoryError(requestError instanceof Error ? requestError.message : 'Failed to load lineage review history.'); }
    finally { if (sequence === lineageHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setLineageHistoryLoading(false); }
  };
  const closeLineageHistory = () => { lineageHistoryRequestSequence.current++; setHistoryLineage(null); setLineageHistory([]); setLineageHistoryLoading(false); setLineageHistoryError(null); };

  const addQuality = async (draft: Partial<DataQualityRecord>) => {
    await createDataQualityEntry(draft);
    await loadState();
  };
  const openQualityTransition = (record: DataQualityRecord) => {
    if (working || actionLock.current || record.status === 'complete') return;
    setError(null); setQualityTransition({ record, action: record.status === 'planned' ? 'start' : 'complete' });
    setQualityDimensions({ completeness: record.completeness, accuracy: record.accuracy, consistency: record.consistency, timeliness: record.timeliness, validity: record.validity, uniqueness: record.uniqueness });
    setQualityRemediation(record.remediationAction); setQualityRationale(''); setQualityEvidence(''); setQualityAcknowledged(false);
  };
  const closeQualityTransition = () => { if (!working && !actionLock.current) { setQualityTransition(null); setQualityRationale(''); setQualityEvidence(''); setQualityAcknowledged(false); } };
  const confirmQualityTransition = async () => {
    if (!qualityTransition) return;
    await handleAction(`quality-${qualityTransition.record.id}-${qualityTransition.action}`, () => transitionDataQualityEntry(qualityTransition.record.id, qualityTransition.action, { ...qualityDimensions, remediationAction: qualityRemediation.trim(), rationale: qualityRationale.trim(), evidence: qualityEvidence.split(',').map((item) => item.trim()).filter(Boolean) }), () => { setQualityTransition(null); setQualityRationale(''); setQualityEvidence(''); setQualityAcknowledged(false); });
  };
  const openQualityHistory = async (record: DataQualityRecord) => {
    const sequence = ++qualityHistoryRequestSequence.current; const workspaceId = currentWorkspace.id;
    setHistoryQuality(record); setQualityHistory([]); setQualityHistoryError(null); setQualityHistoryLoading(true);
    try { const history = await fetchDataQualityHistory(record.id); if (sequence === qualityHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setQualityHistory(history); }
    catch (requestError) { if (sequence === qualityHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setQualityHistoryError(requestError instanceof Error ? requestError.message : 'Failed to load data quality history.'); }
    finally { if (sequence === qualityHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setQualityHistoryLoading(false); }
  };
  const closeQualityHistory = () => { qualityHistoryRequestSequence.current++; setHistoryQuality(null); setQualityHistory([]); setQualityHistoryLoading(false); setQualityHistoryError(null); };

  const addAudit = async (draft: Partial<PrivacyAuditRecord>) => {
    await createPrivacyAuditEntry(draft);
    await loadState();
  };

  const openAuditTransition = (record: PrivacyAuditRecord) => {
    if (working || actionLock.current || record.status === 'complete') return;
    setError(null); setAuditTransition({ record, action: record.status === 'planned' ? 'start' : 'complete' }); setAuditFindingsCount(record.findingsCount); setAuditRecommendationsCount(record.recommendationsCount); setAuditRationale(''); setAuditEvidence(''); setAuditAcknowledged(false);
  };
  const closeAuditTransition = () => { if (!working && !actionLock.current) { setAuditTransition(null); setAuditRationale(''); setAuditEvidence(''); setAuditAcknowledged(false); } };
  const confirmAuditTransition = async () => {
    if (!auditTransition) return;
    await handleAction(`privacy-audit-${auditTransition.record.id}-${auditTransition.action}`, () => transitionPrivacyAuditEntry(auditTransition.record.id, auditTransition.action, { findingsCount: auditFindingsCount, recommendationsCount: auditRecommendationsCount, rationale: auditRationale.trim(), evidence: auditEvidence.split(',').map((item) => item.trim()).filter(Boolean) }), () => { setAuditTransition(null); setAuditRationale(''); setAuditEvidence(''); setAuditAcknowledged(false); });
  };
  const openAuditHistory = async (record: PrivacyAuditRecord) => {
    const sequence = ++auditHistoryRequestSequence.current; const workspaceId = currentWorkspace.id;
    setHistoryAudit(record); setAuditHistory([]); setAuditHistoryError(null); setAuditHistoryLoading(true);
    try { const history = await fetchPrivacyAuditHistory(record.id); if (sequence === auditHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setAuditHistory(history); }
    catch (requestError) { if (sequence === auditHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setAuditHistoryError(requestError instanceof Error ? requestError.message : 'Failed to load privacy audit history.'); }
    finally { if (sequence === auditHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setAuditHistoryLoading(false); }
  };
  const closeAuditHistory = () => { auditHistoryRequestSequence.current++; setHistoryAudit(null); setAuditHistory([]); setAuditHistoryLoading(false); setAuditHistoryError(null); };

  const addRisk = async (draft: Partial<PrivacyRiskRecord>) => {
    await createPrivacyRiskEntry(draft);
    await loadState();
  };

  const openPrivacyRiskTransition = (record: PrivacyRiskRecord, action?: PrivacyRiskLifecycleEvent['action']) => {
    if (working || actionLock.current || record.status === 'closed') return;
    const nextAction = action || (record.status === 'identified' ? 'assess' : record.status === 'assessed' ? 'mitigate' : 'close');
    setError(null); setPrivacyRiskTransition({ record, action: nextAction }); setPrivacyRiskScore(record.riskScore); setPrivacyRiskMitigation(record.mitigation); setPrivacyRiskLink(record.linkedEnterpriseRiskId || ''); setPrivacyRiskRationale(''); setPrivacyRiskEvidence(''); setPrivacyRiskAcknowledged(false);
  };
  const closePrivacyRiskTransition = () => { if (!working && !actionLock.current) { setPrivacyRiskTransition(null); setPrivacyRiskRationale(''); setPrivacyRiskEvidence(''); setPrivacyRiskAcknowledged(false); } };
  const confirmPrivacyRiskTransition = async () => {
    if (!privacyRiskTransition) return;
    await handleAction(`privacy-risk-${privacyRiskTransition.record.id}-${privacyRiskTransition.action}`, () => transitionPrivacyRiskEntry(privacyRiskTransition.record.id, privacyRiskTransition.action, { riskScore: privacyRiskScore, mitigation: privacyRiskMitigation.trim(), linkedEnterpriseRiskId: privacyRiskLink || null, rationale: privacyRiskRationale.trim(), evidence: privacyRiskEvidence.split(',').map((item) => item.trim()).filter(Boolean) }), () => { setPrivacyRiskTransition(null); setPrivacyRiskRationale(''); setPrivacyRiskEvidence(''); setPrivacyRiskAcknowledged(false); });
  };
  const openPrivacyRiskHistory = async (record: PrivacyRiskRecord) => {
    const sequence = ++privacyRiskHistoryRequestSequence.current; const workspaceId = currentWorkspace.id;
    setHistoryPrivacyRisk(record); setPrivacyRiskHistory([]); setPrivacyRiskHistoryError(null); setPrivacyRiskHistoryLoading(true);
    try { const history = await fetchPrivacyRiskHistory(record.id); if (sequence === privacyRiskHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setPrivacyRiskHistory(history); }
    catch (requestError) { if (sequence === privacyRiskHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setPrivacyRiskHistoryError(requestError instanceof Error ? requestError.message : 'Failed to load privacy risk history.'); }
    finally { if (sequence === privacyRiskHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setPrivacyRiskHistoryLoading(false); }
  };
  const closePrivacyRiskHistory = () => { privacyRiskHistoryRequestSequence.current++; setHistoryPrivacyRisk(null); setPrivacyRiskHistory([]); setPrivacyRiskHistoryLoading(false); setPrivacyRiskHistoryError(null); };

  const addDiscovery = async (draft: Partial<DataDiscoveryRecord>) => {
    await createDataDiscoveryEntry(draft);
    await loadState();
  };
  const openDiscoveryTransition = (record: DataDiscoveryRecord) => {
    if (working || actionLock.current || record.status === 'complete') return;
    setError(null); setDiscoveryTransition({ record, action: record.status === 'planned' ? 'start' : 'complete' }); setDiscoveryRationale(''); setDiscoveryPiiLocations(record.piiLocations.join(', ')); setDiscoverySensitiveLocations(record.sensitiveDataLocations.join(', ')); setDiscoveryFlows(record.dataFlowMapping.join(', ')); setDiscoveryEvidence(''); setDiscoveryAcknowledged(false);
  };
  const closeDiscoveryTransition = () => { if (!working && !actionLock.current) { setDiscoveryTransition(null); setDiscoveryRationale(''); setDiscoveryEvidence(''); setDiscoveryAcknowledged(false); } };
  const confirmDiscoveryTransition = async () => {
    if (!discoveryTransition) return;
    const split = (value: string) => value.split(',').map((item) => item.trim()).filter(Boolean);
    await handleAction(`discovery-${discoveryTransition.record.id}-${discoveryTransition.action}`, () => transitionDataDiscoveryEntry(discoveryTransition.record.id, discoveryTransition.action, { rationale: discoveryRationale.trim(), piiLocations: split(discoveryPiiLocations), sensitiveDataLocations: split(discoverySensitiveLocations), dataFlowMapping: split(discoveryFlows), evidence: split(discoveryEvidence) }), () => { setDiscoveryTransition(null); setDiscoveryRationale(''); setDiscoveryEvidence(''); setDiscoveryAcknowledged(false); });
  };
  const openDiscoveryHistory = async (record: DataDiscoveryRecord) => {
    const sequence = ++discoveryHistoryRequestSequence.current; const workspaceId = currentWorkspace.id;
    setHistoryDiscovery(record); setDiscoveryHistory([]); setDiscoveryHistoryError(null); setDiscoveryHistoryLoading(true);
    try { const history = await fetchDataDiscoveryHistory(record.id); if (sequence === discoveryHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setDiscoveryHistory(history); }
    catch (requestError) { if (sequence === discoveryHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setDiscoveryHistoryError(requestError instanceof Error ? requestError.message : 'Failed to load discovery review history.'); }
    finally { if (sequence === discoveryHistoryRequestSequence.current && currentWorkspaceIdRef.current === workspaceId) setDiscoveryHistoryLoading(false); }
  };
  const closeDiscoveryHistory = () => { discoveryHistoryRequestSequence.current++; setHistoryDiscovery(null); setDiscoveryHistory([]); setDiscoveryHistoryLoading(false); setDiscoveryHistoryError(null); };

  const transitionDpia = async (item: DpiaRecord, action: 'submit' | 'approved') => {
    await handleAction(`dpia-${item.id}-${action}`, async () => {
      if (action === 'submit') await submitDpiaEntry(item.id);
      else await decideDpiaEntry(item.id, action);
    });
  };

  const rejectDpia = async () => {
    if (actionLock.current) return;
    if (!rejectingDpia || !rejectionRationale.trim()) { setRejectionError('A rejection rationale is required.'); return; }
    const operation = ++actionSequence.current;
    const reviewedDpiaId = rejectingDpia.id;
    const reviewedRationale = rejectionRationale.trim();
    actionLock.current = true;
    try {
      setWorking(`dpia-${reviewedDpiaId}-rejected`); setRejectionError(null);
      await decideDpiaEntry(reviewedDpiaId, 'rejected', reviewedRationale);
      if (operation !== actionSequence.current) return;
      await loadState();
      if (operation !== actionSequence.current) return;
      setRejectingDpia(null); setRejectionRationale('');
    } catch (cause) { if (operation === actionSequence.current) setRejectionError(cause instanceof Error ? cause.message : 'Unable to reject the DPIA.'); }
    finally { if (operation === actionSequence.current) { actionLock.current = false; setWorking(null); } }
  };

  const openDpiaRejection = (item: DpiaRecord) => {
    if (working || actionLock.current) return;
    setRejectingDpia(item);
    setRejectionRationale('');
    setRejectionError(null);
  };

  const closeDpiaRejection = () => {
    if (working || actionLock.current) return;
    setRejectingDpia(null);
    setRejectionRationale('');
    setRejectionError(null);
  };

  const toggleDpiaHistory = async (id: string) => {
    if (dpiaHistory[id]) {
      setDpiaHistory((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      return;
    }
    await handleAction(
      `dpia-${id}-history`,
      () => fetchDpiaHistory(id),
      (history) => setDpiaHistory((current) => ({ ...current, [id]: history })),
    );
  };

  if (loading || stateWorkspaceId !== currentWorkspace.id) {
    return (
      <div style={pageStyle}>
        <PageHeader title="Privacy & Data Governance Platform" description="Unified command center for privacy, data governance, records of processing, DPIAs, DSARs, breaches, retention, transfers, and executive oversight." />
        <PageSectionCard title="Loading privacy command center">
          <div style={{ padding: theme.spacing[8], textAlign: 'center', color: theme.colors.text.secondary }}>
            Loading privacy frameworks, inventory, RoPA, DPIAs, DSARs, breach management, and governance signals...
          </div>
        </PageSectionCard>
      </div>
    );
  }

  if (error && (!state || stateWorkspaceId !== currentWorkspace.id)) {
    return (
      <div style={pageStyle}>
        <PageHeader title="Privacy & Data Governance Platform" description="Unified command center for privacy, data governance, records of processing, DPIAs, DSARs, breaches, retention, transfers, and executive oversight." />
        <EmptyStatePanel
          eyebrow="Privacy"
          title="Unable to load privacy data governance"
          description={error}
          actions={<Button variant="primary" onClick={() => void loadState()}>Retry</Button>}
        />
      </div>
    );
  }

  const stateData = stateWorkspaceId === currentWorkspace.id ? state : null;
  const activityStyle = (type: PrivacyActivityTargetType, id: string) => activityTarget?.type === type && activityTarget.id === id ? { outline: `2px solid ${theme.colors.primary}`, outlineOffset: 2 } : {};
  const targetIdFor = (type: PrivacyActivityTargetType) => activityTarget?.type === type ? activityTarget.id : undefined;

  const openComplianceAssessment = (record?: PrivacyComplianceProgramRecord) => {
    setComplianceAssessment(record || 'new');
    setComplianceDraft(record ? {
      frameworkCode: record.frameworkCode, score: record.score,
      targetScore: record.targetScore, gapCount: record.gapCount, evidenceCoveragePercent: record.evidenceCoveragePercent,
      riskExposureScore: record.riskExposureScore, controlCoveragePercent: record.controlCoveragePercent,
      readinessPercent: record.readinessPercent,
    } : { frameworkCode: state?.frameworks.find((item) => item.status === 'active')?.code || '', score: 0, targetScore: 80, gapCount: 0, evidenceCoveragePercent: 0, riskExposureScore: 0, controlCoveragePercent: 0, readinessPercent: 0 });
    setComplianceRationale(''); setComplianceEvidence([]); setComplianceAcknowledged(false); setError(null);
  };
  const openFrameworkManager = async () => {
    setFrameworkManagerOpen(true); setFrameworkCatalog([]); setFrameworkCatalogError(null); setFrameworkCatalogLoading(true); setFrameworkCode(''); setFrameworkRationale(''); setFrameworkAdoptionAcknowledged(false);
    try { setFrameworkCatalog(await fetchPrivacyFrameworkCatalog()); }
    catch (err) { setFrameworkCatalogError(err instanceof Error ? err.message : 'Unable to load the canonical Privacy framework catalog'); }
    finally { setFrameworkCatalogLoading(false); }
  };
  const confirmFrameworkAdoption = async () => {
    await handleAction('framework-adoption', () => adoptPrivacyFramework({ code: frameworkCode, rationale: frameworkRationale.trim() }), () => { setFrameworkCode(''); setFrameworkRationale(''); setFrameworkAdoptionAcknowledged(false); setFrameworkManagerOpen(false); });
  };
  const confirmFrameworkDecision = async () => {
    if (!frameworkDecision) return;
    await handleAction(`framework-${frameworkDecision.action}`, () => decidePrivacyFramework(frameworkDecision.record.id, { action: frameworkDecision.action, rationale: frameworkDecisionRationale.trim() }), () => { setFrameworkDecision(null); setFrameworkDecisionRationale(''); setFrameworkDecisionAcknowledged(false); });
  };
  const openFrameworkHistory = async (record: PrivacyFrameworkRecord) => {
    const sequence = ++frameworkHistoryRequestSequence.current;
    const workspaceId = currentWorkspace.id;
    setFrameworkHistoryRecord(record); setFrameworkHistory([]); setFrameworkHistoryError(null); setFrameworkHistoryLoading(true);
    try {
      const history = await fetchPrivacyFrameworkHistory(record.id);
      if (sequence === frameworkHistoryRequestSequence.current && workspaceId === currentWorkspaceIdRef.current) setFrameworkHistory(history);
    } catch (err) {
      if (sequence === frameworkHistoryRequestSequence.current && workspaceId === currentWorkspaceIdRef.current) setFrameworkHistoryError(err instanceof Error ? err.message : 'Unable to load framework history');
    } finally {
      if (sequence === frameworkHistoryRequestSequence.current && workspaceId === currentWorkspaceIdRef.current) setFrameworkHistoryLoading(false);
    }
  };
  const closeFrameworkHistory = () => {
    frameworkHistoryRequestSequence.current++;
    setFrameworkHistoryRecord(null);
    setFrameworkHistory([]);
    setFrameworkHistoryLoading(false);
    setFrameworkHistoryError(null);
  };
  const closeComplianceAssessment = () => { if (!working) setComplianceAssessment(null); };
  const confirmComplianceAssessment = async () => {
    await handleAction('compliance-assessment', () => recordPrivacyComplianceAssessment({
      ...complianceDraft,
      evidence: [...complianceEvidence],
      rationale: complianceRationale.trim(),
    }), () => setComplianceAssessment(null));
  };
  const openComplianceHistory = async (record: PrivacyComplianceProgramRecord) => {
    const sequence = ++complianceHistoryRequestSequence.current;
    const workspaceId = currentWorkspace.id;
    setHistoryCompliance(record); setComplianceHistory([]); setComplianceHistoryError(null); setComplianceHistoryLoading(true);
    try {
      const events = await fetchPrivacyComplianceAssessmentHistory(record.id);
      if (sequence === complianceHistoryRequestSequence.current && workspaceId === currentWorkspaceIdRef.current) setComplianceHistory(events);
    } catch (err) {
      if (sequence === complianceHistoryRequestSequence.current && workspaceId === currentWorkspaceIdRef.current) setComplianceHistoryError(err instanceof Error ? err.message : 'Unable to load assessment history');
    } finally {
      if (sequence === complianceHistoryRequestSequence.current && workspaceId === currentWorkspaceIdRef.current) setComplianceHistoryLoading(false);
    }
  };
  const closeComplianceHistory = () => { complianceHistoryRequestSequence.current++; setHistoryCompliance(null); setComplianceHistory([]); setComplianceHistoryError(null); setComplianceHistoryLoading(false); };
  const displayedConsents = stateData ? previewWithTarget(stateData.consents, 4, targetIdFor('privacy_consent')) : [];
  const displayedDsars = stateData ? previewWithTarget(stateData.dsars, 4, targetIdFor('privacy_dsar')) : [];
  const displayedGovernance = stateData ? previewWithTarget(stateData.governanceRecords, 3, targetIdFor('privacy_data_governance')) : [];
  const displayedQuality = stateData ? previewWithTarget(stateData.qualityRecords, 2, targetIdFor('privacy_quality')) : [];
  const displayedRetention = stateData ? previewWithTarget(stateData.retentionRecords, 3, targetIdFor('privacy_retention')) : [];
  const displayedTransfers = stateData ? previewWithTarget(stateData.transfers, 3, targetIdFor('privacy_transfer')) : [];
  const displayedThirdParties = stateData ? previewWithTarget(stateData.thirdParties, 3, targetIdFor('privacy_third_party')) : [];
  const displayedLineages = stateData ? previewWithTarget(stateData.lineages, 3, targetIdFor('privacy_lineage')) : [];
  const displayedDiscovery = stateData ? previewWithTarget(stateData.discoveryRecords, 3, targetIdFor('privacy_discovery')) : [];

  return (
    <div style={pageStyle}>
      <PageHeader
        title="Privacy & Data Governance Platform"
        description="Run data inventory, classification, RoPA, DPIAs, privacy risk, consent, DSAR, breach, retention, transfer, third-party privacy, and board-ready reporting from one enterprise privacy console."
        action={<Button variant="primary" onClick={() => void handleAction('report-board-privacy', async () => { await generatePrivacyReport('board_privacy_pack'); })} disabled={!can('Reports', 'export')} title={!can('Reports', 'export') ? permissionTitle : undefined}>Generate Board Privacy Pack</Button>}
      />

      <SummaryMetricStrip metrics={metrics} />

      <PageToolbar
        actions={
          <>
            <Button variant="secondary" onClick={() => void loadState()}>Refresh</Button>
            <Button variant="outline" onClick={() => void handleAction('report-gdpr', async () => { await generatePrivacyReport('gdpr_report'); })} disabled={Boolean(working) || !can('Reports', 'export')} title={!can('Reports', 'export') ? permissionTitle : undefined}>GDPR Report</Button>
            <Button variant="outline" onClick={() => void handleAction('report-dsar', async () => { await generatePrivacyReport('dsar_report'); })} disabled={Boolean(working) || !can('Reports', 'export')} title={!can('Reports', 'export') ? permissionTitle : undefined}>DSAR Report</Button>
          </>
        }
      >
        <Button variant="primary" onClick={() => setRegisterEntry('inventory')} disabled={Boolean(working) || !can('Reports', 'create')} title={!can('Reports', 'create') ? permissionTitle : undefined}>Add Data Asset</Button>
        <Button variant="outline" onClick={() => setIsDpiaModalOpen(true)} disabled={Boolean(working) || !can('Risks', 'create')} title={!can('Risks', 'create') ? permissionTitle : undefined}>Launch DPIA</Button>
        <Button variant="outline" onClick={() => setRegisterEntry('breach')} disabled={Boolean(working) || !can('Audits', 'create')} title={!can('Audits', 'create') ? permissionTitle : undefined}>Log Breach</Button>
      </PageToolbar>

      {error ? (
        <Card style={{ padding: theme.spacing[3], backgroundColor: theme.colors.semantic.warningLight, color: theme.colors.text.main }}>
          {error}
        </Card>
      ) : null}

      {routeRecordUnavailable ? (
        <Card role="alert" style={{ padding: theme.spacing[3], backgroundColor: theme.colors.semantic.warningLight, color: theme.colors.text.main }}>
          The requested privacy record is not available in this workspace. Confirm that the activity belongs to this workspace or choose a record from the current register.
        </Card>
      ) : null}

      {stateData ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.05fr) minmax(340px, 0.95fr)', gap: theme.spacing[4] }}>
            <PageSectionCard
              title="Privacy Command Center"
              subtitle="Board-facing privacy score across inventory, data subject rights, risk, transfers, retention, incidents, and audits."
              action={<Badge variant={stateData.summary.complianceScore === null ? 'default' : stateData.summary.complianceScore >= 80 ? 'success' : 'warning'} size="sm">{stateData.summary.complianceScore === null ? 'Privacy score not assessed' : `${stateData.summary.complianceScore}% privacy score`}</Badge>}
            >
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: theme.spacing[3] }}>
                {[
                  { label: 'Inventory', value: stateData.dataInventory.length, detail: `${stateData.summary.piiAssets} PII assets` },
                  { label: 'RoPA', value: stateData.ropaRecords.length, detail: `${stateData.frameworks.length} frameworks` },
                  { label: 'DPIAs', value: stateData.summary.openDpias, detail: `${stateData.dpias.length} assessments` },
                  { label: 'DSARs', value: stateData.summary.dsarRequests, detail: stateData.executiveView.dsarPerformance },
                  { label: 'Transfers', value: stateData.transfers.length, detail: stateData.executiveView.dataTransferRisk },
                ].map((item) => (
                  <Card key={item.label} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}>
                    <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase' }}>{item.label}</div>
                    <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold }}>{item.value}</div>
                    <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.detail}</div>
                  </Card>
                ))}
              </div>
              <div style={{ marginTop: theme.spacing[4], display: 'grid', gridTemplateColumns: 'minmax(120px, 180px) minmax(0, 1fr)', alignItems: 'end', gap: theme.spacing[3] }}>
                {stateData.analytics.privacyTrend.map((point) => (
                  <div key={point.month} style={{ textAlign: 'center' }}>
                    <div style={{ height: 72, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                      <div style={{ width: 18, height: `${Math.max(point.score, 10)}%`, borderRadius: theme.borderRadius.sm, backgroundColor: point.score >= 80 ? theme.colors.semantic.success : theme.colors.primary }} />
                    </div>
                    <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{point.month}</div>
                  </div>
                ))}
                <div role="status" style={{ padding: theme.spacing[3], borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surfaceHover, color: theme.colors.text.secondary, fontSize: theme.typography.sizes.sm }}>
                  {stateData.summary.complianceScore === null ? 'No current privacy score is recorded. Historical trend is unavailable.' : 'Historical privacy trend is unavailable. This chart shows the current recorded workspace snapshot only.'}
                </div>
              </div>
            </PageSectionCard>

            <PageSectionCard
              title="Executive Privacy View"
              subtitle="Compact decision view for privacy risk, incidents, transfers, processors, and retention posture."
              action={<Badge variant={stateData.summary.dataBreaches > 0 ? 'warning' : 'success'} size="sm">{stateData.summary.dataBreaches} active incidents</Badge>}
            >
              <div style={{ display: 'grid', gap: theme.spacing[2] }}>
                {[
                  ['Open privacy risks', `${stateData.executiveView.openPrivacyRisks}`],
                  ['DSAR performance', stateData.executiveView.dsarPerformance],
                  ['Third-party exposure', stateData.executiveView.thirdPartyExposure],
                  ['Transfers', stateData.executiveView.dataTransferRisk],
                  ['Retention', stateData.executiveView.retentionCompliance],
                ].map(([label, value]) => (
                  <Card key={label} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}>
                    <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase' }}>{label}</div>
                    <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.main, fontWeight: theme.typography.weights.semibold }}>{value}</div>
                  </Card>
                ))}
              </div>
            </PageSectionCard>
          </div>

          <DataTableShell
            title="Data Inventory & Classification"
            subtitle="Business-owned catalog of personal and sensitive data with location, legal basis, retention, and classification risk."
            action={<Badge variant="default" size="sm">{stateData.dataInventory.length} assets</Badge>}
          >
            <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
              <colgroup>
                <col style={{ width: '22%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '13%' }} />
                <col style={{ width: '13%' }} />
                <col style={{ width: '8%' }} />
                <col style={{ width: '10%' }} />
              </colgroup>
              <thead>
                <tr style={{ textAlign: 'left', fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>
                  <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Data Asset</th>
                  <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Owner</th>
                  <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>System</th>
                  <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Region</th>
                  <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Classification</th>
                  <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Legal Basis</th>
                  <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Risk</th>
                  <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {stateData.dataInventory.map((item) => (
                  <tr id={`privacy-activity-privacy_data_inventory-${item.id}`} key={item.id} style={{ borderTop: `1px solid ${theme.colors.borderLight}`, ...activityStyle('privacy_data_inventory', item.id) }}>
                    <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>
                      <button type="button" onClick={() => { clearRouteRecord(); void selectInventory(item); }} style={{ border: 0, padding: 0, background: 'transparent', color: theme.colors.primary, font: 'inherit', fontWeight: theme.typography.weights.semibold, cursor: 'pointer', textAlign: 'left' }}>{item.dataAssetName}</button>
                      <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.dataCategory} · {item.retentionRequirement}</div>
                    </td>
                    <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{item.businessOwner}</td>
                    <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{item.systemName}</td>
                    <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{item.jurisdiction}</td>
                    <td style={{ padding: theme.spacing[3] }}><Badge variant={classificationVariant(item.classification)} size="sm">{item.classification}</Badge></td>
                    <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{item.legalBasis}</td>
                    <td style={{ padding: theme.spacing[3] }}><Badge variant={riskBadge(item.classificationRiskScore)} size="sm">{item.classificationRiskScore}</Badge></td>
                    <td style={{ padding: theme.spacing[3] }}><Badge variant={statusVariant(item.status)} size="sm">{item.status.replace(/_/g, ' ')}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ marginTop: theme.spacing[3], display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
              <Button variant="outline" onClick={() => setRegisterEntry('inventory')} disabled={Boolean(working) || !can('Reports', 'create')} title={!can('Reports', 'create') ? permissionTitle : undefined}>Add Inventory Record</Button>
              <Button variant="outline" onClick={() => setRegisterEntry('discovery')} disabled={Boolean(working) || !can('Reports', 'create')} title={!can('Reports', 'create') ? permissionTitle : undefined}>Register Discovery Scope</Button>
            </div>
          </DataTableShell>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: theme.spacing[4] }}>
            <PageSectionCard
              title="RoPA Register"
              subtitle="Processing activities, purposes, legal basis, recipients, controllers, processors, and transfer context."
              action={<Button variant="outline" onClick={() => setRegisterEntry('ropa')} disabled={Boolean(working) || !can('Reports', 'create')} title={!can('Reports', 'create') ? permissionTitle : undefined}>Add Processing Activity</Button>}
            >
              <div style={{ display: 'grid', gap: theme.spacing[2] }}>
                {stateData.ropaRecords.map((item) => (
                  <div id={`privacy-activity-privacy_ropa-${item.id}`} key={item.id}><Card style={{ padding: theme.spacing[3], ...activityStyle('privacy_ropa', item.id) }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'flex-start' }}>
                      <div>
                        <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{item.processingActivity}</div>
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.purpose} · review {formatDate(item.reviewDate)}</div>
                      </div>
                      <Badge variant={statusVariant(item.status)} size="sm">{item.status.replace(/_/g, ' ')}</Badge>
                    </div>
                    <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
                      {item.legalBasis} · {item.recipients.join(', ')} · transfers {item.crossBorderTransfers.join(', ') || 'None'}
                    </div>
                    <div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'flex-end', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                      <Button variant="outline" onClick={() => void openRopaHistory(item)} disabled={Boolean(working) || !can('Reports', 'view')} title={!can('Reports', 'view') ? permissionTitle : undefined}>View History</Button>
                      {item.status === 'planned' || item.status === 'in_progress' ? <Button variant="outline" onClick={() => openRopaTransition(item)} disabled={Boolean(working) || !can('Reports', 'edit')} title={!can('Reports', 'edit') ? permissionTitle : undefined}>{item.status === 'planned' ? 'Start Review' : 'Complete Review'}</Button> : null}
                    </div>
                  </Card></div>
                ))}
              </div>
            </PageSectionCard>

            <PageSectionCard
              title="DPIA Workbench"
              subtitle="Risk-based DPIA queue with control evidence, residual risk, and approval state."
              action={<Button variant="outline" onClick={() => setIsDpiaModalOpen(true)} disabled={Boolean(working) || !can('Risks', 'create')} title={!can('Risks', 'create') ? permissionTitle : undefined}>Create DPIA</Button>}
            >
              <div style={{ display: 'grid', gap: theme.spacing[2] }}>
                {stateData.dpias.map((item) => { const missingCreator = !item.createdBy; const isCreator = Boolean(user?.id && item.createdBy === user.id); const decisionBlocked = missingCreator || isCreator; const decisionTitle = missingCreator ? 'DPIA decisions are unavailable because creator provenance was not recorded.' : isCreator ? 'An independent reviewer must approve or reject this DPIA.' : undefined; return (
                  <div id={`privacy-activity-privacy_dpia-${item.id}`} key={item.id}><Card style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover, ...activityStyle('privacy_dpia', item.id) }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'flex-start' }}>
                      <div>
                        <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{item.assessmentName}</div>
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.owner} · review {formatDate(item.reviewDate)}</div>
                      </div>
                      <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                        <Badge variant={severityVariant(item.riskRating)} size="sm">{item.riskRating}</Badge>
                        <Badge variant={statusVariant(item.approvalStatus)} size="sm">{item.approvalStatus.replace(/_/g, ' ')}</Badge>
                      </div>
                    </div>
                    <div style={{ marginTop: theme.spacing[2], display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: theme.spacing[2], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
                      <div>Likelihood {item.likelihood}</div>
                      <div>Impact {item.impact}</div>
                      <div>Residual {item.residualRisk}</div>
                    </div>
                    <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.linkedControlIds.length} controls · {item.linkedEvidenceIds.length} evidence records · {item.linkedRiskIds.length} risks</div>
                    <div style={{ marginTop: theme.spacing[2], display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                      <Button variant="ghost" onClick={() => { setSelectedDpia(item); clearRouteRecord(); }}>View details</Button>
                      <Button variant="outline" onClick={() => void toggleDpiaHistory(item.id)} disabled={Boolean(working) || !can('Risks', 'view')} title={!can('Risks', 'view') ? permissionTitle : undefined}>{dpiaHistory[item.id] ? 'Hide history' : 'View history'}</Button>
                      {(item.approvalStatus === 'draft' || item.approvalStatus === 'rejected') ? <Button variant="outline" onClick={() => void transitionDpia(item, 'submit')} disabled={Boolean(working) || !can('Risks', 'edit')} title={!can('Risks', 'edit') ? permissionTitle : undefined}>Submit for review</Button> : null}
                      {item.approvalStatus === 'in_review' ? <><Button variant="primary" onClick={() => void transitionDpia(item, 'approved')} disabled={Boolean(working) || decisionBlocked || !can('Risks', 'approve')} title={!can('Risks', 'approve') ? permissionTitle : decisionTitle}>Approve</Button><Button variant="outline" onClick={() => openDpiaRejection(item)} disabled={Boolean(working) || decisionBlocked || !can('Risks', 'approve')} title={!can('Risks', 'approve') ? permissionTitle : decisionTitle}>Reject</Button></> : null}
                    </div>
                    {item.approvalStatus === 'in_review' && decisionBlocked ? <div role="status" style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{missingCreator ? 'Decision unavailable: creator provenance not recorded' : 'Independent review required'}</div> : null}
                    {dpiaHistory[item.id] ? (
                      <div style={{ marginTop: theme.spacing[3], display: 'grid', gap: theme.spacing[2] }}>
                        {dpiaHistory[item.id].length === 0 ? <div>No lifecycle events recorded.</div> : dpiaHistory[item.id].map((event) => (
                          <div key={event.id} style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
                            <strong>{event.eventType.replaceAll('_', ' ')}</strong> · {new Date(event.createdAt).toLocaleString('en-GB')}{event.notes ? ` · ${event.notes}` : ''}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </Card></div>
                ); })}
              </div>
            </PageSectionCard>
          </div>

          {selectedDpia ? (
            <PageSectionCard title={selectedDpia.assessmentName} subtitle="Selected DPIA and its persisted control governance context." action={<Button variant="ghost" onClick={() => { setSelectedDpia(null); clearRouteRecord(); }}>Close</Button>}>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 0.8fr) minmax(0, 1.2fr)', gap: theme.spacing[4] }}>
                <div style={{ display: 'grid', gap: theme.spacing[2], alignContent: 'start' }}>
                  <div><strong>Owner</strong><div>{selectedDpia.owner}</div></div>
                  <div><strong>Approval</strong><div>{selectedDpia.approvalStatus.replace('_', ' ')}</div></div>
                  <div><strong>Residual risk</strong><div>{selectedDpia.residualRisk}</div></div>
                  <div><strong>Linked controls</strong><div>{selectedDpia.linkedControlIds.join(', ') || 'No controls linked'}</div></div>
                </div>
                <div><strong>RACI and SoA context</strong><div style={{ marginTop: theme.spacing[3] }}><ControlGovernanceSummary controlIds={selectedDpia.linkedControlIds} /></div></div>
              </div>
            </PageSectionCard>
          ) : null}

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(340px, 0.95fr)', gap: theme.spacing[4] }}>
            <DataTableShell
              title="Privacy Risk Register"
              subtitle="Unauthorized access, leakage, consent, transfer, retention, third-party, AI privacy, and data accuracy exposure."
              action={<Button variant="outline" onClick={() => setRegisterEntry('risk')} disabled={Boolean(working) || !can('Risks', 'create')} title={!can('Risks', 'create') ? permissionTitle : undefined}>Add Privacy Risk</Button>}
            >
              <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
                <colgroup>
                  <col style={{ width: '26%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '10%' }} />
                </colgroup>
                <thead>
                  <tr style={{ textAlign: 'left', fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Risk</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Category</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Severity</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Score</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Owner</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Status</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {stateData.risks.map((risk) => (
                    <tr id={`privacy-activity-privacy_risk-${risk.id}`} key={risk.id} style={{ borderTop: `1px solid ${theme.colors.borderLight}`, ...activityStyle('privacy_risk', risk.id) }}>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>
                        <div>{risk.title}</div>
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{risk.mitigation}</div>
                      </td>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{risk.category.replace(/_/g, ' ')}</td>
                      <td style={{ padding: theme.spacing[3] }}><Badge variant={severityVariant(risk.severity)} size="sm">{risk.severity}</Badge></td>
                      <td style={{ padding: theme.spacing[3] }}><Badge variant={riskBadge(risk.riskScore)} size="sm">{risk.riskScore}</Badge></td>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{risk.owner}</td>
                      <td style={{ padding: theme.spacing[3] }}><Badge variant={statusVariant(risk.status)} size="sm">{risk.status}</Badge></td>
                      <td style={{ padding: theme.spacing[2] }}><div style={{ display: 'flex', gap: theme.spacing[1], flexWrap: 'wrap' }}><Button size="sm" variant="outline" onClick={() => void openPrivacyRiskHistory(risk)} disabled={Boolean(working) || !can('Risks', 'view')} title={!can('Risks', 'view') ? permissionTitle : undefined}>History</Button>{risk.status !== 'closed' ? <Button size="sm" variant="outline" onClick={() => openPrivacyRiskTransition(risk)} disabled={Boolean(working) || !can('Risks', 'edit')} title={!can('Risks', 'edit') ? permissionTitle : undefined}>{risk.status === 'identified' ? 'Assess' : risk.status === 'assessed' ? 'Mitigate' : 'Close'}</Button> : null}{(risk.status === 'assessed' || risk.status === 'mitigating') ? <Button size="sm" variant="outline" onClick={() => openPrivacyRiskTransition(risk, 'accept')} disabled={Boolean(working) || !can('Risks', 'edit')} title={!can('Risks', 'edit') ? permissionTitle : undefined}>Accept</Button> : null}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DataTableShell>

            <ActivityFeed
              title="Consent & DSAR Operations"
              subtitle="Consent lifecycle and subject rights workflow with SLA visibility and evidence status."
              countLabel={`${stateData.consents.length + stateData.dsars.length} records`}
            >
              {displayedConsents.map((item) => (
                <div id={`privacy-activity-privacy_consent-${item.id}`} key={item.id}><Card style={{ padding: theme.spacing[3], ...activityStyle('privacy_consent', item.id) }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{item.dataSubject}</div>
                      <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.consentType} · {item.purpose}</div>
                      <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.expirationDate ? `Expires ${formatDate(item.expirationDate)}` : 'No expiration recorded'} · recorded evidence metadata</div>
                    </div>
                    <Badge variant={statusVariant(item.status)} size="sm">{item.status}</Badge>
                  </div>
                  <div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'flex-end', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                    <Button variant="outline" onClick={() => void openConsentHistory(item)} disabled={Boolean(working) || !can('Users', 'view')} title={!can('Users', 'view') ? permissionTitle : undefined}>View History</Button>
                    {item.status === 'granted' || item.status === 'renewed' || item.status === 'expired' ? <Button variant="outline" onClick={() => openConsentDecision(item, 'renew')} disabled={Boolean(working) || !can('Users', 'edit')} title={!can('Users', 'edit') ? permissionTitle : undefined}>Renew Consent</Button> : null}
                    {item.status === 'granted' || item.status === 'renewed' ? <Button variant="outline" onClick={() => openConsentDecision(item, 'withdraw')} disabled={Boolean(working) || !can('Users', 'edit')} title={!can('Users', 'edit') ? permissionTitle : undefined}>Withdraw Consent</Button> : null}
                  </div>
                </Card></div>
              ))}
              {displayedDsars.map((item) => (
                <div id={`privacy-activity-privacy_dsar-${item.id}`} key={item.id}><Card style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover, ...activityStyle('privacy_dsar', item.id) }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{item.requestId}</div>
                      <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.dataSubject} · due {formatDate(item.dueDate)}</div>
                    </div>
                    <Badge variant={statusVariant(item.status)} size="sm">{item.status.replace(/_/g, ' ')}</Badge>
                  </div>
                  {item.status === 'rejected' && item.rejectionRationale ? <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>Rejected {item.rejectedAt ? formatDate(item.rejectedAt) : 'with recorded provenance'}: {item.rejectionRationale}</div> : null}
                  <div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'flex-end', gap: theme.spacing[2], flexWrap: 'wrap' }}><Button variant="outline" onClick={() => void openDsarHistory(item)} disabled={Boolean(working) || !can('Users', 'view')} title={!can('Users', 'view') ? permissionTitle : undefined}>View History</Button>{item.status === 'submitted' || item.status === 'in_progress' ? <><Button variant="outline" onClick={() => openDsarTransition(item, 'reject')} disabled={Boolean(working) || !can('Users', 'edit')} title={!can('Users', 'edit') ? permissionTitle : undefined}>Reject Request</Button><Button variant="outline" onClick={() => openDsarTransition(item, item.status === 'submitted' ? 'start' : 'complete')} disabled={Boolean(working) || !can('Users', 'edit')} title={!can('Users', 'edit') ? permissionTitle : undefined}>{item.status === 'submitted' ? 'Start Request' : 'Complete Request'}</Button></> : null}</div>
                </Card></div>
              ))}
              <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                <Button variant="outline" onClick={() => setRegisterEntry('consent')} disabled={Boolean(working) || !can('Users', 'edit')} title={!can('Users', 'edit') ? permissionTitle : undefined}>Add Consent</Button>
                <Button variant="outline" onClick={() => setRegisterEntry('dsar')} disabled={Boolean(working) || !can('Users', 'edit')} title={!can('Users', 'edit') ? permissionTitle : undefined}>Open DSAR</Button>
              </div>
            </ActivityFeed>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: theme.spacing[4] }}>
            <ActivityFeed
              title="Breach, Transfer & Third-Party Privacy"
              subtitle="Incident response, regulator notifications, transfer mechanisms, processors, and privacy contract posture."
              countLabel={`${stateData.breaches.length + stateData.transfers.length + stateData.thirdParties.length} records`}
            >
              {stateData.breaches.map((item) => (
                <div id={`privacy-activity-privacy_breach-${item.id}`} key={item.id}><Card style={{ padding: theme.spacing[3], ...activityStyle('privacy_breach', item.id) }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{item.breachType}</div>
                      <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.affectedIndividuals} individuals · {formatDate(item.discoveryDate)}</div>
                    </div>
                    <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                      <Badge variant={severityVariant(item.riskLevel)} size="sm">{item.riskLevel}</Badge>
                      <Badge variant={statusVariant(item.status)} size="sm">{item.status}</Badge>
                    </div>
                  </div>
                  <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{item.remediation}</div>
                  <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>Regulator: {item.regulatorNotificationStatus.replace(/_/g, ' ')} · Customer: {item.customerNotificationStatus.replace(/_/g, ' ')}</div>
                  <div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'flex-end', gap: theme.spacing[2], flexWrap: 'wrap' }}><Button variant="outline" onClick={() => void openBreachHistory(item)} disabled={Boolean(working) || !can('Audits', 'view')} title={!can('Audits', 'view') ? permissionTitle : undefined}>View History</Button>{item.status !== 'closed' ? <Button variant="outline" onClick={() => openBreachTransition(item)} disabled={Boolean(working) || !can('Audits', 'edit')} title={!can('Audits', 'edit') ? permissionTitle : undefined}>{item.status === 'open' ? 'Start Investigation' : item.status === 'investigating' ? 'Start Remediation' : 'Close Breach'}</Button> : null}</div>
                </Card></div>
              ))}
              {displayedRetention.map((item) => (
                <div id={`privacy-activity-privacy_retention-${item.id}`} key={item.id}><Card style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover, ...activityStyle('privacy_retention', item.id) }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}><div><strong>{item.assetName}</strong><div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.retentionPeriod} · review {formatDate(item.reviewDate)}</div></div><Badge variant={statusVariant(item.violationStatus)} size="sm">{item.legalHold ? 'Legal hold' : item.archiveStatus}</Badge></div>
                  <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>Archive: {item.archiveStatus} · Disposal: {item.disposalStatus} · Violation: {item.violationStatus}</div>
                  <div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'flex-end', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                    <Button variant="outline" onClick={() => void openRetentionHistory(item)} disabled={Boolean(working) || !can('Policies', 'view')} title={!can('Policies', 'view') ? permissionTitle : undefined}>View History</Button>
                    <Button variant="outline" onClick={() => openRetentionDecision(item, item.legalHold ? 'release_hold' : 'place_hold')} disabled={Boolean(working) || !can('Policies', 'edit')} title={!can('Policies', 'edit') ? permissionTitle : undefined}>{item.legalHold ? 'Release Hold' : 'Place Hold'}</Button>
                    {item.archiveStatus === 'planned' ? <Button variant="outline" onClick={() => openRetentionDecision(item, 'record_archive')} disabled={Boolean(working) || !can('Policies', 'edit')} title={!can('Policies', 'edit') ? permissionTitle : undefined}>Record Archive</Button> : null}
                    {item.disposalStatus === 'planned' && item.archiveStatus === 'complete' && !item.legalHold ? <Button variant="outline" onClick={() => openRetentionDecision(item, 'record_disposal')} disabled={Boolean(working) || !can('Policies', 'edit')} title={!can('Policies', 'edit') ? permissionTitle : undefined}>Record Disposal</Button> : null}
                    <Button variant="outline" onClick={() => openRetentionDecision(item, item.violationStatus === 'healthy' ? 'record_violation' : 'resolve_violation')} disabled={Boolean(working) || !can('Policies', 'edit')} title={!can('Policies', 'edit') ? permissionTitle : undefined}>{item.violationStatus === 'healthy' ? 'Record Violation' : 'Resolve Violation'}</Button>
                  </div>
                </Card></div>
              ))}
              {displayedTransfers.map((item) => (
                <div id={`privacy-activity-privacy_transfer-${item.id}`} key={item.id}><Card style={{ padding: theme.spacing[3], ...activityStyle('privacy_transfer', item.id) }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}><div><strong>{item.transferName}</strong><div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.jurisdiction} · {item.transferMechanism}</div></div><div style={{ display: 'flex', gap: theme.spacing[1], flexWrap: 'wrap' }}><Badge variant={severityVariant(item.transferRiskRating)} size="sm">{item.transferRiskRating}</Badge><Badge variant={statusVariant(item.reviewStatus)} size="sm">{item.reviewStatus.replace('_', ' ')}</Badge></div></div>
                  <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>Safeguards recorded: SCC {item.sccInPlace ? 'yes' : 'no'} · BCR {item.bcrInPlace ? 'yes' : 'no'}. Recorded safeguards and review decisions do not independently establish legal adequacy.</div>
                  <div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'flex-end', gap: theme.spacing[2], flexWrap: 'wrap' }}><Button variant="outline" onClick={() => void openTransferHistory(item)} disabled={Boolean(working) || !can('Vendors', 'view')} title={!can('Vendors', 'view') ? permissionTitle : undefined}>View History</Button>{item.reviewStatus === 'pending_review' ? <><Button variant="outline" onClick={() => openTransferDecision(item, 'reject')} disabled={Boolean(working) || !can('Vendors', 'approve')} title={!can('Vendors', 'approve') ? permissionTitle : undefined}>Reject</Button><Button variant="outline" onClick={() => openTransferDecision(item, 'approve')} disabled={Boolean(working) || !can('Vendors', 'approve')} title={!can('Vendors', 'approve') ? permissionTitle : undefined}>Approve</Button></> : null}</div>
                </Card></div>
              ))}
              {displayedThirdParties.map((item) => (
                <div id={`privacy-activity-privacy_third_party-${item.id}`} key={item.id}><Card style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover, ...activityStyle('privacy_third_party', item.id) }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}><div><strong>{item.vendorName}</strong><div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.role} · {item.privacyIncidentCount} incidents</div></div><Badge variant={statusVariant(item.privacyAssessmentStatus)} size="sm">{item.complianceRating}%</Badge></div>
                  <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>DPA posture: {item.dpaStatus} · {item.contractClauses.length} reviewed clause{item.contractClauses.length === 1 ? '' : 's'}</div>
                  <div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'flex-end', gap: theme.spacing[2], flexWrap: 'wrap' }}><Button variant="outline" onClick={() => void openProcessorHistory(item)} disabled={Boolean(working) || !can('Vendors', 'view')} title={!can('Vendors', 'view') ? permissionTitle : undefined}>View History</Button>{item.privacyAssessmentStatus === 'planned' || item.privacyAssessmentStatus === 'in_progress' ? <Button variant="outline" onClick={() => openProcessorAssessment(item)} disabled={Boolean(working) || !can('Vendors', 'assign')} title={!can('Vendors', 'assign') ? permissionTitle : undefined}>{item.privacyAssessmentStatus === 'planned' ? 'Start Assessment' : 'Complete Assessment'}</Button> : null}</div>
                </Card></div>
              ))}
              <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                <Button variant="outline" onClick={() => setRegisterEntry('breach')} disabled={Boolean(working) || !can('Audits', 'create')} title={!can('Audits', 'create') ? permissionTitle : undefined}>Add Breach</Button>
                <Button variant="outline" onClick={() => setRegisterEntry('retention')} disabled={Boolean(working) || !can('Policies', 'edit')} title={!can('Policies', 'edit') ? permissionTitle : undefined}>Add Retention Schedule</Button>
                <Button variant="outline" onClick={() => setRegisterEntry('transfer')} disabled={Boolean(working) || !can('Vendors', 'assign')} title={!can('Vendors', 'assign') ? permissionTitle : undefined}>Add Transfer</Button>
                <Button variant="outline" onClick={() => setRegisterEntry('processor')} disabled={Boolean(working) || !can('Vendors', 'assign')} title={!can('Vendors', 'assign') ? permissionTitle : undefined}>Add Processor</Button>
              </div>
            </ActivityFeed>

            <PageSectionCard
              title="Data Governance Center"
              subtitle="Governance ownership, lineage, quality, discovery, and lifecycle operating context."
              action={<div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}><Button variant="outline" onClick={() => setRegisterEntry('governance')} disabled={Boolean(working) || !can('Policies', 'edit')} title={!can('Policies', 'edit') ? permissionTitle : undefined}>Add Governance Record</Button><Button variant="outline" onClick={() => setRegisterEntry('lineage')} disabled={Boolean(working) || !can('Policies', 'edit')} title={!can('Policies', 'edit') ? permissionTitle : undefined}>Record Lineage</Button><Button variant="outline" onClick={() => setRegisterEntry('quality')} disabled={Boolean(working) || !can('Reports', 'edit')} title={!can('Reports', 'edit') ? permissionTitle : undefined}>Record Quality Assessment</Button></div>}
            >
              <div style={{ display: 'grid', gap: theme.spacing[2] }}>
                {displayedGovernance.map((item) => (
                  <div id={`privacy-activity-privacy_data_governance-${item.id}`} key={item.id}><Card style={{ padding: theme.spacing[3], ...activityStyle('privacy_data_governance', item.id) }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{item.dataDomain}</div>
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.dataOwner} · {item.lifecycleStage}</div>
                      </div>
                      <div style={{ display: 'flex', gap: theme.spacing[1], flexWrap: 'wrap' }}><Badge variant={statusVariant(item.status)} size="sm">{item.status.replace('_', ' ')}</Badge><Badge variant="info" size="sm">Quality {item.dataQualityScore}%</Badge></div>
                    </div>
                    <div style={{ marginTop: theme.spacing[2], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Owner, steward and custodian are reviewed assignments. LAFLO does not verify employment or authority.</div>
                    <div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'flex-end', gap: theme.spacing[2], flexWrap: 'wrap' }}><Button variant="outline" onClick={() => void openGovernanceHistory(item)} disabled={Boolean(working) || !can('Policies', 'view')} title={!can('Policies', 'view') ? permissionTitle : undefined}>View History</Button>{item.status !== 'complete' ? <Button variant="outline" onClick={() => openGovernanceTransition(item)} disabled={Boolean(working) || !can('Policies', 'edit')} title={!can('Policies', 'edit') ? permissionTitle : undefined}>{item.status === 'planned' ? 'Start Review' : 'Complete Review'}</Button> : null}</div>
                  </Card></div>
                ))}
                {displayedQuality.map((item) => (
                  <div id={`privacy-activity-privacy_quality-${item.id}`} key={item.id}><Card style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover, ...activityStyle('privacy_quality', item.id) }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{item.datasetName}</div>
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.remediationAction}</div>
                      </div>
                      <div style={{ display: 'flex', gap: theme.spacing[1], flexWrap: 'wrap' }}><Badge variant={item.qualityScore >= 80 ? 'success' : 'warning'} size="sm">{item.qualityScore}%</Badge><Badge variant={statusVariant(item.status)} size="sm">{item.status.replace('_', ' ')}</Badge></div>
                    </div>
                    <div style={{ marginTop: theme.spacing[2], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Recorded dimensions are human-supplied assessment facts; LAFLO does not perform automated measurement or remediation.</div>
                    <div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'flex-end', gap: theme.spacing[2], flexWrap: 'wrap' }}><Button variant="outline" onClick={() => void openQualityHistory(item)} disabled={Boolean(working) || !can('Reports', 'view')} title={!can('Reports', 'view') ? permissionTitle : undefined}>View History</Button>{item.status !== 'complete' ? <Button variant="outline" onClick={() => openQualityTransition(item)} disabled={Boolean(working) || !can('Reports', 'edit')} title={!can('Reports', 'edit') ? permissionTitle : undefined}>{item.status === 'planned' ? 'Start Review' : 'Complete Reassessment'}</Button> : null}</div>
                  </Card></div>
                ))}
                {displayedLineages.map((item) => (
                  <div id={`privacy-activity-privacy_lineage-${item.id}`} key={item.id}><Card style={{ padding: theme.spacing[3], ...activityStyle('privacy_lineage', item.id) }}><strong>{item.lineageName}</strong><div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.source} → {item.processing} → {item.storage}</div><div style={{ marginTop: theme.spacing[2], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Recorded lineage context is human supplied; LAFLO does not observe or verify provider data movement.</div><div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'flex-end', gap: theme.spacing[2], flexWrap: 'wrap' }}><Button variant="outline" onClick={() => void openLineageHistory(item)} disabled={Boolean(working) || !can('Policies', 'view')} title={!can('Policies', 'view') ? permissionTitle : undefined}>View History</Button><Button variant="outline" onClick={() => openLineageReview(item)} disabled={Boolean(working) || !can('Policies', 'edit')} title={!can('Policies', 'edit') ? permissionTitle : undefined}>Review Lineage</Button></div></Card></div>
                ))}
                {displayedDiscovery.map((item) => (
                  <div id={`privacy-activity-privacy_discovery-${item.id}`} key={item.id}><Card style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover, ...activityStyle('privacy_discovery', item.id) }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2] }}><div><strong>{item.repositoryName}</strong><div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.repositoryType.replace(/_/g, ' ')} · {item.owner}</div></div><Badge variant={statusVariant(item.status)} size="sm">{item.status.replace('_', ' ')}</Badge></div><div style={{ marginTop: theme.spacing[2], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{item.piiLocations.length} PII location{item.piiLocations.length === 1 ? '' : 's'} · {item.sensitiveDataLocations.length} sensitive location{item.sensitiveDataLocations.length === 1 ? '' : 's'} · {item.dataFlowMapping.length} reviewed flow{item.dataFlowMapping.length === 1 ? '' : 's'}. No automated scan is claimed.</div><div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'flex-end', gap: theme.spacing[2], flexWrap: 'wrap' }}><Button variant="outline" onClick={() => void openDiscoveryHistory(item)} disabled={Boolean(working) || !can('Reports', 'view')} title={!can('Reports', 'view') ? permissionTitle : undefined}>View History</Button>{item.status !== 'complete' ? <Button variant="outline" onClick={() => openDiscoveryTransition(item)} disabled={Boolean(working) || !can('Reports', 'edit')} title={!can('Reports', 'edit') ? permissionTitle : undefined}>{item.status === 'planned' ? 'Start Review' : 'Complete Review'}</Button> : null}</div></Card></div>
                ))}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: theme.spacing[2], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
                  <div>Lineage maps: <strong style={{ color: theme.colors.text.main }}>{stateData.lineages.length}</strong></div>
                  <div>Discovery scopes: <strong style={{ color: theme.colors.text.main }}>{stateData.discoveryRecords.length}</strong></div>
                </div>
              </div>
            </PageSectionCard>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: theme.spacing[4] }}>
            <PageSectionCard
              title="Privacy Compliance Engine"
              subtitle="Framework readiness for GDPR, POPIA, ISO 27701, NIST Privacy Framework, HIPAA Privacy, and related obligations."
              action={<div style={{ display: 'flex', gap: theme.spacing[2], alignItems: 'center', flexWrap: 'wrap' }}><Badge variant={stateData.summary.complianceScore === null ? 'default' : stateData.summary.complianceScore >= 80 ? 'success' : 'warning'} size="sm">{stateData.summary.complianceScore === null ? 'Readiness not assessed' : `${stateData.summary.complianceScore}% readiness`}</Badge><Button variant="outline" onClick={() => void openFrameworkManager()} disabled={Boolean(working) || !can('Policies', 'edit')} title={!can('Policies', 'edit') ? permissionTitle : undefined}>Manage frameworks</Button><Button variant="outline" onClick={() => openComplianceAssessment()} disabled={Boolean(working) || !can('Reports', 'edit') || !can('Evidence', 'view') || !stateData.frameworks.some((item) => item.status === 'active')} title={!can('Reports', 'edit') || !can('Evidence', 'view') ? permissionTitle : stateData.frameworks.some((item) => item.status === 'active') ? undefined : 'No active Privacy framework is configured'}>Record assessment</Button></div>}
            >
              <div style={{ display: 'grid', gap: theme.spacing[2] }}>
                {stateData.frameworks.length ? <div style={{ display: 'grid', gap: theme.spacing[2] }}>{stateData.frameworks.map((framework) => { const missingAdopter = !framework.createdBy; const isAdopter = Boolean(user?.id && framework.createdBy === user.id); const lacksApproval = !can('Policies', 'approve'); const decisionBlocked = missingAdopter || isAdopter || lacksApproval; const decisionTitle = lacksApproval ? permissionTitle : missingAdopter ? 'Lifecycle decisions are unavailable because adopter provenance was not recorded.' : isAdopter ? 'An independent approver must record this lifecycle decision.' : undefined; return <Card id={`privacy-activity-privacy_framework-${framework.id}`} key={framework.id} style={{ padding: theme.spacing[2], display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: theme.spacing[2], flexWrap: 'wrap', ...activityStyle('privacy_framework', framework.id) }}><div><strong>{framework.name}</strong><div style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{framework.code} · {framework.status}</div>{decisionBlocked ? <div role="status" style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{lacksApproval ? 'Lifecycle decision unavailable: approval permission required' : missingAdopter ? 'Lifecycle decision unavailable: adopter provenance not recorded' : 'Independent approval required'}</div> : null}</div><div style={{ display: 'flex', gap: theme.spacing[1], flexWrap: 'wrap' }}><Button variant="ghost" size="sm" onClick={() => void openFrameworkHistory(framework)} disabled={!can('Policies', 'view')} title={!can('Policies', 'view') ? permissionTitle : undefined}>History</Button>{framework.status === 'planned' ? <Button variant="outline" size="sm" disabled={decisionBlocked} title={decisionTitle} onClick={() => { setFrameworkDecision({ record: framework, action: 'activate' }); setFrameworkDecisionRationale(''); setFrameworkDecisionAcknowledged(false); }}>Activate</Button> : null}{framework.status === 'active' ? <Button variant="outline" size="sm" disabled={decisionBlocked} title={decisionTitle} onClick={() => { setFrameworkDecision({ record: framework, action: 'retire' }); setFrameworkDecisionRationale(''); setFrameworkDecisionAcknowledged(false); }}>Retire</Button> : null}{framework.status === 'retired' ? <Button variant="outline" size="sm" disabled={decisionBlocked} title={decisionTitle} onClick={() => { setFrameworkDecision({ record: framework, action: 'reactivate' }); setFrameworkDecisionRationale(''); setFrameworkDecisionAcknowledged(false); }}>Reactivate</Button> : null}</div></Card>; })}</div> : <div role="status" style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.sm }}>No Privacy framework has been adopted for this workspace.</div>}
                {stateData.compliancePrograms.length === 0 ? (
                  <div role="status" style={{ padding: theme.spacing[3], borderRadius: theme.borderRadius.md, backgroundColor: theme.colors.surfaceHover, color: theme.colors.text.secondary, fontSize: theme.typography.sizes.sm }}>
                    No privacy compliance assessments are recorded. Readiness remains not assessed until a governed assessment workflow records reviewed evidence.
                  </div>
                ) : null}
                {stateData.compliancePrograms.map((item) => (
                  <Card id={`privacy-activity-privacy_compliance_program-${item.id}`} key={item.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover, ...activityStyle('privacy_compliance_program', item.id) }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{item.frameworkName}</div>
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.gapCount} gaps · target {item.targetScore}%</div>
                      </div>
                      <Badge variant={statusVariant(item.status)} size="sm">{item.score}%</Badge>
                    </div>
                    <div style={{ marginTop: theme.spacing[2], display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: theme.spacing[2], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
                      <div>Evidence {item.evidenceCoveragePercent}%</div>
                      <div>Controls {item.controlCoveragePercent}%</div>
                      <div>Risk {item.riskExposureScore}%</div>
                      <div>Readiness {item.readinessPercent}%</div>
                    </div>
                    <div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'flex-end', gap: theme.spacing[2], flexWrap: 'wrap' }}><Button variant="outline" onClick={() => void openComplianceHistory(item)} disabled={Boolean(working) || !can('Reports', 'view') || !can('Evidence', 'view')} title={!can('Reports', 'view') || !can('Evidence', 'view') ? permissionTitle : undefined}>View history</Button><Button variant="outline" onClick={() => openComplianceAssessment(item)} disabled={Boolean(working) || !can('Reports', 'edit') || !can('Evidence', 'view') || !stateData.frameworks.some((framework) => framework.status === 'active' && framework.code === item.frameworkCode)} title={!can('Reports', 'edit') || !can('Evidence', 'view') ? permissionTitle : stateData.frameworks.some((framework) => framework.status === 'active' && framework.code === item.frameworkCode) ? undefined : 'The framework is not active in this workspace'}>Reassess</Button></div>
                  </Card>
                ))}
              </div>
            </PageSectionCard>

            <PageSectionCard
              title="Privacy Audit & Reporting"
              subtitle="Audit center and reporting packs for board, executive, regulatory, DPIA, DSAR, and governance oversight."
              action={<Badge variant="default" size="sm">{stateData.reports.length} reports</Badge>}
            >
              <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap', marginBottom: theme.spacing[3] }}>
                <Button variant="outline" onClick={() => void handleAction('report-iso27701', async () => { await generatePrivacyReport('iso27701_report'); })} disabled={Boolean(working) || !can('Reports', 'export')} title={!can('Reports', 'export') ? permissionTitle : undefined}>ISO 27701 Report</Button>
                <Button variant="outline" onClick={() => void handleAction('report-risk', async () => { await generatePrivacyReport('privacy_risk_report'); })} disabled={Boolean(working) || !can('Reports', 'export')} title={!can('Reports', 'export') ? permissionTitle : undefined}>Privacy Risk Report</Button>
                <Button variant="outline" onClick={() => void handleAction('report-governance', async () => { await generatePrivacyReport('data_governance_report'); })} disabled={Boolean(working) || !can('Reports', 'export')} title={!can('Reports', 'export') ? permissionTitle : undefined}>Data Governance Report</Button>
                <Button variant="outline" onClick={() => setRegisterEntry('audit')} disabled={Boolean(working) || !can('Audits', 'create')} title={!can('Audits', 'create') ? permissionTitle : undefined}>Add Audit</Button>
              </div>
              <div style={{ display: 'grid', gap: theme.spacing[2] }}>
                {stateData.audits.map((item) => (
                  <div id={`privacy-activity-privacy_audit-${item.id}`} key={item.id}><Card style={{ padding: theme.spacing[3], ...activityStyle('privacy_audit', item.id) }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{item.auditName}</div>
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.auditType} · due {formatDate(item.dueDate)}</div>
                      </div>
                      <Badge variant={statusVariant(item.status)} size="sm">{item.findingsCount} findings</Badge>
                    </div>
                    <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.status.replace('_', ' ')} · {item.recommendationsCount} recommendations · Owner: {item.owner}</div>
                    <div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'flex-end', gap: theme.spacing[2], flexWrap: 'wrap' }}><Button variant="outline" onClick={() => void openAuditHistory(item)} disabled={Boolean(working) || !can('Audits', 'view')} title={!can('Audits', 'view') ? permissionTitle : undefined}>View History</Button>{item.status !== 'complete' ? <Button variant="outline" onClick={() => openAuditTransition(item)} disabled={Boolean(working) || !can('Audits', 'edit')} title={!can('Audits', 'edit') ? permissionTitle : undefined}>{item.status === 'planned' ? 'Start Audit' : 'Complete Audit'}</Button> : null}</div>
                  </Card></div>
                ))}
                {stateData.reports.map((item) => (
                  <div id={`privacy-activity-privacy_report-${item.id}`} key={item.id}><Card style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover, ...activityStyle('privacy_report', item.id) }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{item.title}</div>
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.generatedBy} · {formatDate(item.generatedAt)}</div>
                      </div>
                      <Badge variant={statusVariant(item.status)} size="sm">{item.status}</Badge>
                    </div>
                    <div style={{ marginTop: theme.spacing[2], display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                      <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
                        {item.reportingCenterReportId ? 'Governed workflow available in Reporting Center.' : 'Legacy snapshot; governed approval and distribution are unavailable.'}
                      </span>
                      {item.reportingCenterReportId ? (
                        <Button variant="outline" onClick={() => navigate(`/reports?recordType=executive_report&record=${encodeURIComponent(item.reportingCenterReportId || '')}`)}>
                          Open Reporting Center
                        </Button>
                      ) : null}
                    </div>
                  </Card></div>
                ))}
              </div>
            </PageSectionCard>
          </div>
        </>
      ) : (
        <EmptyStatePanel
          eyebrow="Privacy"
          title="No privacy program data available"
          description="Register a data asset, launch a DPIA, or create a DSAR record to activate the privacy and data governance command center."
          actions={<Button variant="primary" onClick={() => setRegisterEntry('inventory')} disabled={!can('Reports', 'create')} title={!can('Reports', 'create') ? permissionTitle : undefined}>Register First Data Asset</Button>}
        />
      )}
      <PrivacyDpiaModal isOpen={isDpiaModalOpen} onClose={() => setIsDpiaModalOpen(false)} onSubmit={addDpia} />
      <PrivacyClassificationModal key={`${currentWorkspace.id}-${selectedInventory?.id || 'closed'}`} record={selectedInventory} history={classificationHistory} loadingHistory={loadingClassificationHistory} onClose={closeClassification} onSave={reviseClassification} />
      <Modal accessibleDialog isOpen={Boolean(rejectingDpia)} onClose={closeDpiaRejection} title="Reject DPIA" width="600px" footer={<><Button variant="secondary" onClick={closeDpiaRejection} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void rejectDpia()} disabled={Boolean(working) || !can('Risks', 'approve') || !rejectionRationale.trim()} title={!can('Risks', 'approve') ? permissionTitle : undefined}>{working ? 'Rejecting...' : 'Confirm rejection'}</Button></>}>
        <fieldset disabled={Boolean(working)} aria-busy={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}>
          <p style={{ margin: 0, color: theme.colors.text.secondary }}>Record the review basis for rejecting <strong>{rejectingDpia?.assessmentName}</strong>. The decision will be retained in DPIA history.</p>
          <label style={{ display: 'grid', gap: theme.spacing[1] }}>Rejection rationale<textarea rows={4} value={rejectionRationale} onChange={(event) => setRejectionRationale(event.target.value)} required style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }} /></label>
          {rejectionError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{rejectionError}</div> : null}
        </fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(dsarTransition)} onClose={closeDsarTransition} title={dsarTransition?.action === 'complete' ? 'Complete data subject request' : dsarTransition?.action === 'reject' ? 'Reject data subject request' : 'Start data subject request'} width="620px" footer={<><Button variant="secondary" onClick={closeDsarTransition} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmDsarTransition()} disabled={Boolean(working) || !can('Users', 'edit') || !dsarAcknowledged || (dsarTransition?.action === 'complete' && !dsarEvidence.trim()) || (dsarTransition?.action === 'reject' && dsarRationale.trim().length < 10)} title={!can('Users', 'edit') ? permissionTitle : undefined}>{working ? 'Saving...' : dsarTransition?.action === 'complete' ? 'Complete Request' : dsarTransition?.action === 'reject' ? 'Reject Request' : 'Start Request'}</Button></>}>
        <fieldset disabled={Boolean(working)} aria-busy={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}>
          <p style={{ margin: 0, color: theme.colors.text.secondary }}>Review the lifecycle change for <strong>{dsarTransition?.record.requestId}</strong>. {dsarTransition?.action === 'reject' ? 'Rejection is terminal and retains the reviewer, time, and rationale.' : 'Completion time and SLA outcome are calculated by the server.'}</p>
          {error ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{error}</div> : null}
          {dsarTransition?.action === 'complete' ? <label style={{ display: 'grid', gap: theme.spacing[1] }}>Evidence references<textarea rows={4} value={dsarEvidence} onChange={(event) => setDsarEvidence(event.target.value)} placeholder="Comma-separated evidence IDs or approved locations" required style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }} /><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>References metadata only; this does not upload or verify a binary attachment.</span></label> : null}
          {dsarTransition?.action === 'reject' ? <label style={{ display: 'grid', gap: theme.spacing[1] }}>Rejection rationale<textarea rows={4} minLength={10} maxLength={1000} value={dsarRationale} onChange={(event) => setDsarRationale(event.target.value)} required style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }} /><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Record the reviewed legal or operational basis. This does not notify the data subject.</span></label> : null}
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: theme.spacing[2] }}><input type="checkbox" checked={dsarAcknowledged} onChange={(event) => setDsarAcknowledged(event.target.checked)} /> <span>I confirm this lifecycle change reflects the reviewed request record.</span></label>
        </fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(historyDsar)} onClose={closeDsarHistory} title="Data subject request history" width="680px" footer={<Button variant="secondary" onClick={closeDsarHistory}>Close</Button>}>
        <div style={{ display: 'grid', gap: theme.spacing[3] }}>
          <p style={{ margin: 0, color: theme.colors.text.secondary }}>Immutable lifecycle events recorded for <strong>{historyDsar?.requestId}</strong>.</p>
          {dsarHistoryLoading ? <div role="status">Loading lifecycle history...</div> : null}
          {dsarHistoryError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{dsarHistoryError}</div> : null}
          {!dsarHistoryLoading && !dsarHistoryError && dsarHistory.length === 0 ? <div role="status" style={{ color: theme.colors.text.secondary }}>No lifecycle events are recorded. This may be a legacy request created before governed history was enabled.</div> : null}
          {dsarHistory.map((event) => <Card key={event.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], flexWrap: 'wrap' }}><strong>{event.action}</strong><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{formatDate(event.createdAt)}</span></div><div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm }}>{event.fromStatus.replace(/_/g, ' ')} to {event.toStatus.replace(/_/g, ' ')}</div><div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>Actor: {event.actorId}</div>{event.rationale ? <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.sm }}>{event.rationale}</div> : null}{event.evidence.length > 0 ? <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{event.evidence.length} evidence reference{event.evidence.length === 1 ? '' : 's'} recorded</div> : null}</Card>)}
        </div>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(breachTransition)} onClose={closeBreachTransition} title={breachTransition?.action === 'close' ? 'Close privacy breach' : breachTransition?.action === 'remediate' ? 'Start breach remediation' : 'Start breach investigation'} width="680px" footer={<><Button variant="secondary" onClick={closeBreachTransition} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmBreachTransition()} disabled={Boolean(working) || !can('Audits', 'edit') || !breachAcknowledged || breachRationale.trim().length < 10 || ((breachTransition?.action === 'close' || breachRegulatorStatus === 'sent' || breachCustomerStatus === 'sent') && !breachEvidence.trim()) || (breachTransition?.action === 'close' && (breachRegulatorStatus === 'required' || breachCustomerStatus === 'required'))} title={!can('Audits', 'edit') ? permissionTitle : undefined}>{working ? 'Saving...' : 'Confirm Transition'}</Button></>}>
        <fieldset disabled={Boolean(working)} aria-busy={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}>
          <p style={{ margin: 0, color: theme.colors.text.secondary }}>Review the forward-only lifecycle change for <strong>{breachTransition?.record.breachType}</strong>. Notification values are recorded human decisions; LAFLO does not send regulator or customer notifications.</p>
          {error ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{error}</div> : null}
          <label style={{ display: 'grid', gap: theme.spacing[1] }}>Transition rationale<textarea rows={4} minLength={10} maxLength={2000} value={breachRationale} onChange={(event) => setBreachRationale(event.target.value)} required style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }} /></label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: theme.spacing[3] }}>
            <label style={{ display: 'grid', gap: theme.spacing[1] }}>Regulator notification decision<select value={breachRegulatorStatus} onChange={(event) => setBreachRegulatorStatus(event.target.value as PrivacyBreachRecord['regulatorNotificationStatus'])}><option value="required">Required</option><option value="sent">Recorded as sent</option><option value="not_required">Not required</option></select></label>
            <label style={{ display: 'grid', gap: theme.spacing[1] }}>Customer notification decision<select value={breachCustomerStatus} onChange={(event) => setBreachCustomerStatus(event.target.value as PrivacyBreachRecord['customerNotificationStatus'])}><option value="required">Required</option><option value="sent">Recorded as sent</option><option value="not_required">Not required</option></select></label>
          </div>
          <label style={{ display: 'grid', gap: theme.spacing[1] }}>Evidence references<textarea rows={3} value={breachEvidence} onChange={(event) => setBreachEvidence(event.target.value)} placeholder="Comma-separated evidence IDs or approved locations" style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }} /><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>References metadata only. Evidence is required when recording a notification as sent and when closing the breach.</span></label>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: theme.spacing[2] }}><input type="checkbox" checked={breachAcknowledged} onChange={(event) => setBreachAcknowledged(event.target.checked)} /> <span>I confirm these lifecycle and notification decisions reflect the reviewed breach record.</span></label>
        </fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(historyBreach)} onClose={closeBreachHistory} title="Privacy breach history" width="720px" footer={<Button variant="secondary" onClick={closeBreachHistory}>Close</Button>}>
        <div style={{ display: 'grid', gap: theme.spacing[3] }}>
          <p style={{ margin: 0, color: theme.colors.text.secondary }}>Immutable reviewed lifecycle events for <strong>{historyBreach?.breachType}</strong>.</p>
          {breachHistoryLoading ? <div role="status">Loading breach history...</div> : null}
          {breachHistoryError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{breachHistoryError}</div> : null}
          {!breachHistoryLoading && !breachHistoryError && breachHistory.length === 0 ? <div role="status" style={{ color: theme.colors.text.secondary }}>No lifecycle events are recorded. This may be a legacy breach created before governed history was enabled.</div> : null}
          {breachHistory.map((event) => <Card key={event.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], flexWrap: 'wrap' }}><strong>{event.action}</strong><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{formatDate(event.createdAt)}</span></div><div style={{ marginTop: theme.spacing[1] }}>{event.fromStatus} to {event.toStatus}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Regulator: {event.priorRegulatorNotificationStatus.replace(/_/g, ' ')} to {event.regulatorNotificationStatus.replace(/_/g, ' ')} · Customer: {event.priorCustomerNotificationStatus.replace(/_/g, ' ')} to {event.customerNotificationStatus.replace(/_/g, ' ')}</div><div style={{ marginTop: theme.spacing[2] }}>{event.rationale}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Actor: {event.actorId} · {event.evidence.length} evidence reference{event.evidence.length === 1 ? '' : 's'}</div></Card>)}
        </div>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(retentionDecision)} onClose={closeRetentionDecision} title="Record retention decision" width="680px" footer={<><Button variant="secondary" onClick={closeRetentionDecision} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmRetentionDecision()} disabled={Boolean(working) || !can('Policies', 'edit') || !retentionAcknowledged || retentionRationale.trim().length < 10 || !retentionEvidence.trim()} title={!can('Policies', 'edit') ? permissionTitle : undefined}>{working ? 'Saving...' : 'Record Decision'}</Button></>}>
        <fieldset disabled={Boolean(working)} aria-busy={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}>
          <p style={{ margin: 0, color: theme.colors.text.secondary }}>Record <strong>{retentionDecision?.action.replaceAll('_', ' ')}</strong> for <strong>{retentionDecision?.record.assetName}</strong>. This records a reviewed decision only; LAFLO does not archive or delete data in an external system.</p>
          {error ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{error}</div> : null}
          {retentionDecision?.action === 'record_violation' ? <label style={{ display: 'grid', gap: theme.spacing[1] }}>Violation posture<select value={retentionViolationStatus} onChange={(event) => setRetentionViolationStatus(event.target.value as 'watch' | 'critical')}><option value="watch">Watch</option><option value="critical">Critical</option></select></label> : null}
          <label style={{ display: 'grid', gap: theme.spacing[1] }}>Decision rationale<textarea rows={4} minLength={10} maxLength={2000} value={retentionRationale} onChange={(event) => setRetentionRationale(event.target.value)} required /></label>
          <label style={{ display: 'grid', gap: theme.spacing[1] }}>Evidence references<textarea rows={3} value={retentionEvidence} onChange={(event) => setRetentionEvidence(event.target.value)} placeholder="Comma-separated evidence IDs or approved locations" required /><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>References metadata only; no attachment is uploaded or independently verified.</span></label>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: theme.spacing[2] }}><input type="checkbox" checked={retentionAcknowledged} onChange={(event) => setRetentionAcknowledged(event.target.checked)} /> <span>I confirm this decision reflects reviewed retention evidence.</span></label>
        </fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(historyRetention)} onClose={closeRetentionHistory} title="Retention decision history" width="720px" footer={<Button variant="secondary" onClick={closeRetentionHistory}>Close</Button>}>
        <div style={{ display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Immutable reviewed decisions for <strong>{historyRetention?.assetName}</strong>.</p>{retentionHistoryLoading ? <div role="status">Loading retention history...</div> : null}{retentionHistoryError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{retentionHistoryError}</div> : null}{!retentionHistoryLoading && !retentionHistoryError && retentionHistory.length === 0 ? <div role="status" style={{ color: theme.colors.text.secondary }}>No decisions are recorded. This may be a legacy schedule created before governed history was enabled.</div> : null}{retentionHistory.map((event) => <Card key={event.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2] }}><strong>{event.action.replaceAll('_', ' ')}</strong><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{formatDate(event.createdAt)}</span></div><div style={{ marginTop: theme.spacing[2] }}>{event.rationale}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Actor: {event.actorId} · {event.evidence.length} evidence reference{event.evidence.length === 1 ? '' : 's'}</div></Card>)}</div>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(processorAssessment)} onClose={closeProcessorAssessment} title={processorAssessment?.action === 'complete' ? 'Complete processor assessment' : 'Start processor assessment'} width="700px" footer={<><Button variant="secondary" onClick={closeProcessorAssessment} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmProcessorAssessment()} disabled={Boolean(working) || !can('Vendors', 'assign') || !processorAcknowledged || processorRationale.trim().length < 10 || processorComplianceRating < 0 || processorComplianceRating > 100 || (processorAssessment?.action === 'complete' && !processorEvidence.trim()) || (processorDpaStatus === 'healthy' && !processorClauses.trim())} title={!can('Vendors', 'assign') ? permissionTitle : undefined}>{working ? 'Saving...' : 'Confirm Assessment'}</Button></>}>
        <fieldset disabled={Boolean(working)} aria-busy={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}>
          <p style={{ margin: 0, color: theme.colors.text.secondary }}>Review the assessment for <strong>{processorAssessment?.record.vendorName}</strong>. These are recorded human decisions and evidence references; LAFLO does not independently verify the processor or its contract.</p>
          {error ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{error}</div> : null}
          <label style={{ display: 'grid', gap: theme.spacing[1] }}>Assessment rationale<textarea rows={4} minLength={10} maxLength={2000} value={processorRationale} onChange={(event) => setProcessorRationale(event.target.value)} required style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }} /></label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: theme.spacing[3] }}>
            <label style={{ display: 'grid', gap: theme.spacing[1] }}>DPA posture<select value={processorDpaStatus} onChange={(event) => setProcessorDpaStatus(event.target.value as 'healthy' | 'watch' | 'critical')}><option value="watch">Watch</option><option value="healthy">Healthy</option><option value="critical">Critical</option></select></label>
            <label style={{ display: 'grid', gap: theme.spacing[1] }}>Compliance rating<input type="number" min="0" max="100" step="0.01" value={processorComplianceRating} onChange={(event) => setProcessorComplianceRating(Number(event.target.value))} /></label>
          </div>
          <label style={{ display: 'grid', gap: theme.spacing[1] }}>Reviewed contract clauses<textarea rows={3} value={processorClauses} onChange={(event) => setProcessorClauses(event.target.value)} placeholder="Comma-separated clause references" style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }} /><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>A healthy DPA posture requires at least one reviewed clause reference.</span></label>
          <label style={{ display: 'grid', gap: theme.spacing[1] }}>Evidence references<textarea rows={3} value={processorEvidence} onChange={(event) => setProcessorEvidence(event.target.value)} placeholder="Comma-separated evidence IDs or approved locations" style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }} /><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>References metadata only. At least one is required to complete the assessment.</span></label>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: theme.spacing[2] }}><input type="checkbox" checked={processorAcknowledged} onChange={(event) => setProcessorAcknowledged(event.target.checked)} /> <span>I confirm this assessment reflects reviewed processor and contractual evidence.</span></label>
        </fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(historyProcessor)} onClose={closeProcessorHistory} title="Processor assessment history" width="720px" footer={<Button variant="secondary" onClick={closeProcessorHistory}>Close</Button>}>
        <div style={{ display: 'grid', gap: theme.spacing[3] }}>
          <p style={{ margin: 0, color: theme.colors.text.secondary }}>Immutable reviewed assessment events for <strong>{historyProcessor?.vendorName}</strong>.</p>
          {processorHistoryLoading ? <div role="status">Loading processor history...</div> : null}
          {processorHistoryError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{processorHistoryError}</div> : null}
          {!processorHistoryLoading && !processorHistoryError && processorHistory.length === 0 ? <div role="status" style={{ color: theme.colors.text.secondary }}>No assessment events are recorded. This may be a legacy processor created before governed history was enabled.</div> : null}
          {processorHistory.map((event) => <Card key={event.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], flexWrap: 'wrap' }}><strong>{event.action}</strong><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{formatDate(event.createdAt)}</span></div><div style={{ marginTop: theme.spacing[1] }}>{event.fromStatus.replace(/_/g, ' ')} to {event.toStatus.replace(/_/g, ' ')}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>DPA: {event.priorDpaStatus} to {event.dpaStatus} · Rating: {event.priorComplianceRating}% to {event.complianceRating}%</div><div style={{ marginTop: theme.spacing[2] }}>{event.rationale}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{event.contractClauses.length} clause reference{event.contractClauses.length === 1 ? '' : 's'} · {event.evidence.length} evidence reference{event.evidence.length === 1 ? '' : 's'} · Actor: {event.actorId}</div></Card>)}
        </div>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(consentDecision)} onClose={closeConsentDecision} title={consentDecision?.action === 'renew' ? 'Renew consent' : 'Withdraw consent'} width="620px" footer={<><Button variant="secondary" onClick={closeConsentDecision} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmConsentDecision()} disabled={Boolean(working) || !can('Users', 'edit') || !consentWithdrawalAcknowledged || consentWithdrawalRationale.trim().length < 10 || !consentEvidence.trim() || (consentDecision?.action === 'renew' && !consentExpirationDate)} title={!can('Users', 'edit') ? permissionTitle : undefined}>{working ? 'Saving...' : 'Record Consent Decision'}</Button></>}>
        <fieldset disabled={Boolean(working)} aria-busy={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}>
          <p style={{ margin: 0, color: theme.colors.text.secondary }}>Record a reviewed {consentDecision?.action} decision for <strong>{consentDecision?.record.dataSubject}</strong>. LAFLO records the supplied instruction and evidence references but does not independently verify the data subject decision.</p>
          {error ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{error}</div> : null}
          {consentDecision?.action === 'renew' ? <label style={{ display: 'grid', gap: theme.spacing[1] }}>Renewal expiration date<input type="date" value={consentExpirationDate} onChange={(event) => setConsentExpirationDate(event.target.value)} required /></label> : null}
          <label style={{ display: 'grid', gap: theme.spacing[1] }}>Decision rationale<textarea rows={4} minLength={10} maxLength={1000} value={consentWithdrawalRationale} onChange={(event) => setConsentWithdrawalRationale(event.target.value)} required style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md }} /></label>
          <label style={{ display: 'grid', gap: theme.spacing[1] }}>Evidence references<textarea rows={3} value={consentEvidence} onChange={(event) => setConsentEvidence(event.target.value)} placeholder="Comma-separated evidence IDs or approved locations" required /><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>References metadata only; this does not upload or verify an attachment.</span></label>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: theme.spacing[2] }}><input type="checkbox" checked={consentWithdrawalAcknowledged} onChange={(event) => setConsentWithdrawalAcknowledged(event.target.checked)} /> <span>I confirm this decision reflects a reviewed consent instruction.</span></label>
        </fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(historyConsent)} onClose={closeConsentHistory} title="Consent decision history" width="720px" footer={<Button variant="secondary" onClick={closeConsentHistory}>Close</Button>}>
        <div style={{ display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Immutable reviewed decisions for <strong>{historyConsent?.dataSubject}</strong>.</p>{consentHistoryLoading ? <div role="status">Loading consent history...</div> : null}{consentHistoryError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{consentHistoryError}</div> : null}{!consentHistoryLoading && !consentHistoryError && consentHistory.length === 0 ? <div role="status" style={{ color: theme.colors.text.secondary }}>No decision events are recorded. This may be a legacy consent record created before governed history was enabled.</div> : null}{consentHistory.map((event) => <Card key={event.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2] }}><strong>{event.action}</strong><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{formatDate(event.createdAt)}</span></div><div style={{ marginTop: theme.spacing[1] }}>{event.fromStatus} to {event.toStatus}{event.expirationDate ? ` · expires ${formatDate(event.expirationDate)}` : ''}</div><div style={{ marginTop: theme.spacing[2] }}>{event.rationale}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Actor: {event.actorId} · {event.evidence.length} evidence reference{event.evidence.length === 1 ? '' : 's'}</div></Card>)}</div>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(privacyRiskTransition)} onClose={closePrivacyRiskTransition} title="Record privacy risk decision" width="720px" footer={<><Button variant="secondary" onClick={closePrivacyRiskTransition} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmPrivacyRiskTransition()} disabled={Boolean(working) || !can('Risks', 'edit') || !privacyRiskAcknowledged || privacyRiskRationale.trim().length < 10 || privacyRiskMitigation.trim().length < 2 || privacyRiskScore < 0 || privacyRiskScore > 100 || (privacyRiskTransition?.action === 'close' && !privacyRiskEvidence.trim())} title={!can('Risks', 'edit') ? permissionTitle : undefined}>{working ? 'Saving...' : 'Confirm Risk Decision'}</Button></>}>
        <fieldset disabled={Boolean(working)} aria-busy={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Record <strong>{privacyRiskTransition?.action}</strong> for <strong>{privacyRiskTransition?.record.title}</strong>. Score, treatment and optional enterprise Risk linkage are reviewed facts; LAFLO does not infer a relationship.</p>{error ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{error}</div> : null}<label style={{ display: 'grid', gap: theme.spacing[1] }}>Risk score<input type="number" min="0" max="100" step="0.01" value={privacyRiskScore} onChange={(event) => setPrivacyRiskScore(Number(event.target.value))} /></label><label style={{ display: 'grid', gap: theme.spacing[1] }}>Mitigation<textarea rows={3} minLength={2} maxLength={2000} value={privacyRiskMitigation} onChange={(event) => setPrivacyRiskMitigation(event.target.value)} required /></label><EsgRiskLinkSelector value={privacyRiskLink} onChange={setPrivacyRiskLink} disabled={Boolean(working)} contextLabel="Privacy risk" /><label style={{ display: 'grid', gap: theme.spacing[1] }}>Decision rationale<textarea rows={4} minLength={10} maxLength={2000} value={privacyRiskRationale} onChange={(event) => setPrivacyRiskRationale(event.target.value)} required /></label><label style={{ display: 'grid', gap: theme.spacing[1] }}>Evidence references<textarea rows={3} value={privacyRiskEvidence} onChange={(event) => setPrivacyRiskEvidence(event.target.value)} placeholder="Comma-separated evidence IDs or approved locations" /><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>References metadata only. Evidence is required for closure.</span></label><label style={{ display: 'flex', alignItems: 'flex-start', gap: theme.spacing[2] }}><input type="checkbox" checked={privacyRiskAcknowledged} onChange={(event) => setPrivacyRiskAcknowledged(event.target.checked)} /> <span>I confirm this assessment, treatment and linkage decision reflects reviewed records.</span></label></fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(historyPrivacyRisk)} onClose={closePrivacyRiskHistory} title="Privacy risk history" width="720px" footer={<Button variant="secondary" onClick={closePrivacyRiskHistory}>Close</Button>}><div style={{ display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Immutable reviewed decisions for <strong>{historyPrivacyRisk?.title}</strong>.</p>{privacyRiskHistoryLoading ? <div role="status">Loading risk history...</div> : null}{privacyRiskHistoryError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{privacyRiskHistoryError}</div> : null}{!privacyRiskHistoryLoading && !privacyRiskHistoryError && privacyRiskHistory.length === 0 ? <div role="status" style={{ color: theme.colors.text.secondary }}>No lifecycle events are recorded. This may be a legacy risk created before governed history was enabled.</div> : null}{privacyRiskHistory.map((event) => <Card key={event.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2] }}><strong>{event.action}</strong><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{formatDate(event.createdAt)}</span></div><div style={{ marginTop: theme.spacing[1] }}>{event.fromStatus} to {event.toStatus} · Score {event.priorRiskScore} to {event.riskScore}</div><div style={{ marginTop: theme.spacing[2] }}>{event.rationale}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Actor: {event.actorId} · {event.evidence.length} evidence reference{event.evidence.length === 1 ? '' : 's'}{event.linkedEnterpriseRiskId ? ` · Linked Risk ${event.linkedEnterpriseRiskId}` : ''}</div></Card>)}</div></Modal>
      <Modal accessibleDialog isOpen={Boolean(auditTransition)} onClose={closeAuditTransition} title={auditTransition?.action === 'complete' ? 'Complete privacy audit' : 'Start privacy audit'} width="680px" footer={<><Button variant="secondary" onClick={closeAuditTransition} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmAuditTransition()} disabled={Boolean(working) || !can('Audits', 'edit') || !auditAcknowledged || auditRationale.trim().length < 10 || auditFindingsCount < 0 || auditRecommendationsCount < 0 || (auditTransition?.action === 'complete' && !auditEvidence.trim())} title={!can('Audits', 'edit') ? permissionTitle : undefined}>{working ? 'Saving...' : 'Confirm Audit Decision'}</Button></>}>
        <fieldset disabled={Boolean(working)} aria-busy={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Record the reviewed audit decision for <strong>{auditTransition?.record.auditName}</strong>. Completion records outcome counts and evidence references; it does not constitute an independent assurance opinion.</p>{error ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{error}</div> : null}<div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: theme.spacing[3] }}><label style={{ display: 'grid', gap: theme.spacing[1] }}>Findings count<input type="number" min="0" max="100000" step="1" value={auditFindingsCount} onChange={(event) => setAuditFindingsCount(Number(event.target.value))} /></label><label style={{ display: 'grid', gap: theme.spacing[1] }}>Recommendations count<input type="number" min="0" max="100000" step="1" value={auditRecommendationsCount} onChange={(event) => setAuditRecommendationsCount(Number(event.target.value))} /></label></div><label style={{ display: 'grid', gap: theme.spacing[1] }}>Decision rationale<textarea rows={4} minLength={10} maxLength={2000} value={auditRationale} onChange={(event) => setAuditRationale(event.target.value)} required /></label><label style={{ display: 'grid', gap: theme.spacing[1] }}>Evidence references<textarea rows={3} value={auditEvidence} onChange={(event) => setAuditEvidence(event.target.value)} placeholder="Comma-separated evidence IDs or approved locations" /><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>References metadata only. Evidence is required to complete the audit.</span></label><label style={{ display: 'flex', alignItems: 'flex-start', gap: theme.spacing[2] }}><input type="checkbox" checked={auditAcknowledged} onChange={(event) => setAuditAcknowledged(event.target.checked)} /> <span>I confirm the lifecycle and outcome counts reflect the reviewed audit record.</span></label></fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(historyAudit)} onClose={closeAuditHistory} title="Privacy audit history" width="720px" footer={<Button variant="secondary" onClick={closeAuditHistory}>Close</Button>}><div style={{ display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Immutable reviewed lifecycle events for <strong>{historyAudit?.auditName}</strong>.</p>{auditHistoryLoading ? <div role="status">Loading audit history...</div> : null}{auditHistoryError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{auditHistoryError}</div> : null}{!auditHistoryLoading && !auditHistoryError && auditHistory.length === 0 ? <div role="status" style={{ color: theme.colors.text.secondary }}>No lifecycle events are recorded. This may be a legacy audit created before governed history was enabled.</div> : null}{auditHistory.map((event) => <Card key={event.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2] }}><strong>{event.action}</strong><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{formatDate(event.createdAt)}</span></div><div style={{ marginTop: theme.spacing[1] }}>{event.fromStatus.replace('_', ' ')} to {event.toStatus.replace('_', ' ')}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Findings: {event.priorFindingsCount} to {event.findingsCount} · Recommendations: {event.priorRecommendationsCount} to {event.recommendationsCount}</div><div style={{ marginTop: theme.spacing[2] }}>{event.rationale}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Actor: {event.actorId} · {event.evidence.length} evidence reference{event.evidence.length === 1 ? '' : 's'}</div></Card>)}</div></Modal>
      <Modal accessibleDialog isOpen={Boolean(transferDecision)} onClose={closeTransferDecision} title={`${transferDecision?.action === 'approve' ? 'Approve' : 'Reject'} privacy transfer`} width="680px" footer={<><Button variant="secondary" onClick={closeTransferDecision} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmTransferDecision()} disabled={Boolean(working) || !can('Vendors', 'approve') || !transferAcknowledged || transferRationale.trim().length < 10 || !transferEvidence.trim()} title={!can('Vendors', 'approve') ? permissionTitle : undefined}>{working ? 'Saving...' : 'Record Review Decision'}</Button></>}>
        <fieldset disabled={Boolean(working)} aria-busy={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Record an authorised governance decision for <strong>{transferDecision?.record.transferName}</strong>. This decision does not itself establish legal adequacy or execute the transfer.</p>{error ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{error}</div> : null}<label style={{ display: 'grid', gap: theme.spacing[1] }}>Decision rationale<textarea rows={4} minLength={10} maxLength={2000} value={transferRationale} onChange={(event) => setTransferRationale(event.target.value)} required /></label><label style={{ display: 'grid', gap: theme.spacing[1] }}>Evidence references<textarea rows={3} value={transferEvidence} onChange={(event) => setTransferEvidence(event.target.value)} placeholder="Comma-separated evidence IDs or approved locations" required /><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>References metadata only; no attachment or legal opinion is independently verified.</span></label><label style={{ display: 'flex', alignItems: 'flex-start', gap: theme.spacing[2] }}><input type="checkbox" checked={transferAcknowledged} onChange={(event) => setTransferAcknowledged(event.target.checked)} /> <span>I confirm this review decision reflects the recorded transfer facts and referenced evidence.</span></label></fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(historyTransfer)} onClose={closeTransferHistory} title="Privacy transfer review history" width="720px" footer={<Button variant="secondary" onClick={closeTransferHistory}>Close</Button>}><div style={{ display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Immutable reviewed decisions for <strong>{historyTransfer?.transferName}</strong>.</p>{transferHistoryLoading ? <div role="status">Loading transfer review history...</div> : null}{transferHistoryError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{transferHistoryError}</div> : null}{!transferHistoryLoading && !transferHistoryError && transferHistory.length === 0 ? <div role="status" style={{ color: theme.colors.text.secondary }}>No review decisions are recorded. This may be a legacy transfer created before governed history was enabled.</div> : null}{transferHistory.map((event) => <Card key={event.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2] }}><strong>{event.action}</strong><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{formatDate(event.createdAt)}</span></div><div style={{ marginTop: theme.spacing[1] }}>{event.fromStatus.replace('_', ' ')} to {event.toStatus}</div><div style={{ marginTop: theme.spacing[2] }}>{event.rationale}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Actor: {event.actorId} · {event.evidence.length} evidence reference{event.evidence.length === 1 ? '' : 's'}</div></Card>)}</div></Modal>
      <Modal accessibleDialog isOpen={Boolean(discoveryTransition)} onClose={closeDiscoveryTransition} title={discoveryTransition?.action === 'complete' ? 'Complete discovery review' : 'Start discovery review'} width="720px" footer={<><Button variant="secondary" onClick={closeDiscoveryTransition} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmDiscoveryTransition()} disabled={Boolean(working) || !can('Reports', 'edit') || !discoveryAcknowledged || discoveryRationale.trim().length < 10 || (discoveryTransition?.action === 'complete' && !discoveryEvidence.trim())} title={!can('Reports', 'edit') ? permissionTitle : undefined}>{working ? 'Saving...' : 'Confirm Review'}</Button></>}>
        <fieldset disabled={Boolean(working)} aria-busy={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Record a human-reviewed discovery step for <strong>{discoveryTransition?.record.repositoryName}</strong>. LAFLO does not scan this repository or infer locations and flows.</p>{error ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{error}</div> : null}{discoveryTransition?.action === 'complete' ? <><label style={{ display: 'grid', gap: theme.spacing[1] }}>PII locations<textarea rows={2} value={discoveryPiiLocations} onChange={(event) => setDiscoveryPiiLocations(event.target.value)} placeholder="Comma-separated reviewed locations" /></label><label style={{ display: 'grid', gap: theme.spacing[1] }}>Sensitive-data locations<textarea rows={2} value={discoverySensitiveLocations} onChange={(event) => setDiscoverySensitiveLocations(event.target.value)} placeholder="Comma-separated reviewed locations" /></label><label style={{ display: 'grid', gap: theme.spacing[1] }}>Data-flow mapping<textarea rows={2} value={discoveryFlows} onChange={(event) => setDiscoveryFlows(event.target.value)} placeholder="Comma-separated reviewed flow references" /></label></> : null}<label style={{ display: 'grid', gap: theme.spacing[1] }}>Review rationale<textarea rows={4} minLength={10} maxLength={2000} value={discoveryRationale} onChange={(event) => setDiscoveryRationale(event.target.value)} required /></label>{discoveryTransition?.action === 'complete' ? <label style={{ display: 'grid', gap: theme.spacing[1] }}>Evidence references<textarea rows={3} value={discoveryEvidence} onChange={(event) => setDiscoveryEvidence(event.target.value)} placeholder="Comma-separated evidence IDs or approved locations" required /><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Evidence references are metadata only; no repository content is uploaded or scanned.</span></label> : null}<label style={{ display: 'flex', alignItems: 'flex-start', gap: theme.spacing[2] }}><input type="checkbox" checked={discoveryAcknowledged} onChange={(event) => setDiscoveryAcknowledged(event.target.checked)} /> <span>I confirm this lifecycle step and any findings reflect a manual review.</span></label></fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(historyDiscovery)} onClose={closeDiscoveryHistory} title="Discovery review history" width="720px" footer={<Button variant="secondary" onClick={closeDiscoveryHistory}>Close</Button>}><div style={{ display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Immutable human-reviewed events for <strong>{historyDiscovery?.repositoryName}</strong>.</p>{discoveryHistoryLoading ? <div role="status">Loading discovery history...</div> : null}{discoveryHistoryError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{discoveryHistoryError}</div> : null}{!discoveryHistoryLoading && !discoveryHistoryError && discoveryHistory.length === 0 ? <div role="status" style={{ color: theme.colors.text.secondary }}>No review events are recorded. This may be a legacy scope created before governed history was enabled.</div> : null}{discoveryHistory.map((event) => <Card key={event.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2] }}><strong>{event.action}</strong><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{formatDate(event.createdAt)}</span></div><div style={{ marginTop: theme.spacing[1] }}>{event.fromStatus.replace('_', ' ')} to {event.toStatus.replace('_', ' ')}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{event.piiLocations.length} PII · {event.sensitiveDataLocations.length} sensitive · {event.dataFlowMapping.length} flow references</div><div style={{ marginTop: theme.spacing[2] }}>{event.rationale}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Actor: {event.actorId} · {event.evidence.length} evidence reference{event.evidence.length === 1 ? '' : 's'}</div></Card>)}</div></Modal>
      <Modal accessibleDialog isOpen={Boolean(lineageReview)} onClose={closeLineageReview} title="Review data lineage" width="760px" footer={<><Button variant="secondary" onClick={closeLineageReview} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmLineageReview()} disabled={Boolean(working) || !can('Policies', 'edit') || !lineageAcknowledged || lineageRationale.trim().length < 10 || !lineageEvidence.trim() || Object.values(lineageDraft).some((value) => value.trim().length < 2)} title={!can('Policies', 'edit') ? permissionTitle : undefined}>{working ? 'Saving...' : 'Record Review'}</Button></>}>
        <fieldset disabled={Boolean(working)} aria-busy={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Review the recorded flow context for <strong>{lineageReview?.lineageName}</strong>. These are human-reviewed facts; LAFLO does not scan systems or observe provider data movement.</p>{error ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{error}</div> : null}<label style={{ display: 'grid', gap: theme.spacing[1] }}>Lineage name<input minLength={2} maxLength={200} value={lineageDraft.lineageName} onChange={(event) => setLineageDraft((current) => ({ ...current, lineageName: event.target.value }))} required /></label><div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: theme.spacing[2] }}>{(['source', 'transformation', 'processing', 'storage', 'sharing', 'retention', 'disposal'] as const).map((field) => <label key={field} style={{ display: 'grid', gap: theme.spacing[1] }}>{field[0].toUpperCase() + field.slice(1)}<textarea rows={2} minLength={2} maxLength={2000} value={lineageDraft[field]} onChange={(event) => setLineageDraft((current) => ({ ...current, [field]: event.target.value }))} required /></label>)}</div><label style={{ display: 'grid', gap: theme.spacing[1] }}>Review rationale<textarea rows={4} minLength={10} maxLength={2000} value={lineageRationale} onChange={(event) => setLineageRationale(event.target.value)} required /></label><label style={{ display: 'grid', gap: theme.spacing[1] }}>Evidence references<textarea rows={3} value={lineageEvidence} onChange={(event) => setLineageEvidence(event.target.value)} placeholder="Comma-separated evidence IDs or approved locations" required /><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>References metadata only; no source-system content is uploaded or independently observed.</span></label><label style={{ display: 'flex', alignItems: 'flex-start', gap: theme.spacing[2] }}><input type="checkbox" checked={lineageAcknowledged} onChange={(event) => setLineageAcknowledged(event.target.checked)} /> <span>I confirm the flow context and evidence references reflect a manual review.</span></label></fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(historyLineage)} onClose={closeLineageHistory} title="Data lineage review history" width="760px" footer={<Button variant="secondary" onClick={closeLineageHistory}>Close</Button>}><div style={{ display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Immutable reviewed snapshots for <strong>{historyLineage?.lineageName}</strong>.</p>{lineageHistoryLoading ? <div role="status">Loading lineage history...</div> : null}{lineageHistoryError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{lineageHistoryError}</div> : null}{!lineageHistoryLoading && !lineageHistoryError && lineageHistory.length === 0 ? <div role="status" style={{ color: theme.colors.text.secondary }}>No review events are recorded. This may be a legacy lineage created before governed history was enabled.</div> : null}{lineageHistory.map((event) => <Card key={event.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2] }}><strong>{event.reviewedContext.lineageName}</strong><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{formatDate(event.createdAt)}</span></div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{event.reviewedContext.source} → {event.reviewedContext.processing} → {event.reviewedContext.storage}</div><div style={{ marginTop: theme.spacing[2] }}>{event.rationale}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Actor: {event.actorId} · {event.evidence.length} evidence reference{event.evidence.length === 1 ? '' : 's'} · Previous snapshot retained</div></Card>)}</div></Modal>
      <Modal accessibleDialog isOpen={Boolean(governanceTransition)} onClose={closeGovernanceTransition} title={governanceTransition?.action === 'complete' ? 'Complete governance ownership review' : 'Start governance ownership review'} width="720px" footer={<><Button variant="secondary" onClick={closeGovernanceTransition} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmGovernanceTransition()} disabled={Boolean(working) || !can('Policies', 'edit') || !governanceAcknowledged || governanceRationale.trim().length < 10 || (governanceTransition?.action === 'complete' && (Object.values(governanceDraft).some((value) => value.trim().length < 2) || !governanceEvidence.trim()))} title={!can('Policies', 'edit') ? permissionTitle : undefined}>{working ? 'Saving...' : 'Confirm Review'}</Button></>}>
        <fieldset disabled={Boolean(working)} aria-busy={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Record a human-reviewed ownership decision for <strong>{governanceTransition?.record.dataDomain}</strong>. LAFLO records the decision but does not verify employment, authority or external data quality.</p>{error ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{error}</div> : null}{governanceTransition?.action === 'complete' ? <><div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: theme.spacing[2] }}>{(['dataOwner', 'dataSteward', 'dataCustodian'] as const).map((field) => <label key={field} style={{ display: 'grid', gap: theme.spacing[1] }}>{field === 'dataOwner' ? 'Data owner' : field === 'dataSteward' ? 'Data steward' : 'Data custodian'}<input minLength={2} maxLength={200} value={governanceDraft[field]} onChange={(event) => setGovernanceDraft((current) => ({ ...current, [field]: event.target.value }))} required /></label>)}</div><label style={{ display: 'grid', gap: theme.spacing[1] }}>Lifecycle stage<input minLength={2} maxLength={100} value={governanceDraft.lifecycleStage} onChange={(event) => setGovernanceDraft((current) => ({ ...current, lifecycleStage: event.target.value }))} required /></label><label style={{ display: 'grid', gap: theme.spacing[1] }}>Glossary term<textarea rows={2} minLength={2} maxLength={500} value={governanceDraft.glossaryTerm} onChange={(event) => setGovernanceDraft((current) => ({ ...current, glossaryTerm: event.target.value }))} required /></label></> : null}<label style={{ display: 'grid', gap: theme.spacing[1] }}>Review rationale<textarea rows={4} minLength={10} maxLength={2000} value={governanceRationale} onChange={(event) => setGovernanceRationale(event.target.value)} required /></label>{governanceTransition?.action === 'complete' ? <label style={{ display: 'grid', gap: theme.spacing[1] }}>Evidence references<textarea rows={3} value={governanceEvidence} onChange={(event) => setGovernanceEvidence(event.target.value)} placeholder="Comma-separated evidence IDs or approved locations" required /><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>References metadata only; no identity or authority is independently verified.</span></label> : null}<label style={{ display: 'flex', alignItems: 'flex-start', gap: theme.spacing[2] }}><input type="checkbox" checked={governanceAcknowledged} onChange={(event) => setGovernanceAcknowledged(event.target.checked)} /> <span>I confirm these ownership, stewardship and lifecycle facts reflect a manual review.</span></label></fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(historyGovernance)} onClose={closeGovernanceHistory} title="Governance ownership review history" width="720px" footer={<Button variant="secondary" onClick={closeGovernanceHistory}>Close</Button>}><div style={{ display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Immutable reviewed events for <strong>{historyGovernance?.dataDomain}</strong>.</p>{governanceHistoryLoading ? <div role="status">Loading governance history...</div> : null}{governanceHistoryError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{governanceHistoryError}</div> : null}{!governanceHistoryLoading && !governanceHistoryError && governanceHistory.length === 0 ? <div role="status" style={{ color: theme.colors.text.secondary }}>No review events are recorded. This may be a legacy record created before governed history was enabled.</div> : null}{governanceHistory.map((event) => <Card key={event.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2] }}><strong>{event.action}</strong><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{formatDate(event.createdAt)}</span></div><div style={{ marginTop: theme.spacing[1] }}>{event.fromStatus.replace('_', ' ')} to {event.toStatus.replace('_', ' ')}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Owner: {event.dataOwner} · Steward: {event.dataSteward} · Custodian: {event.dataCustodian} · {event.lifecycleStage}</div><div style={{ marginTop: theme.spacing[2] }}>{event.rationale}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Actor: {event.actorId} · {event.evidence.length} evidence reference{event.evidence.length === 1 ? '' : 's'}</div></Card>)}</div></Modal>
      <Modal accessibleDialog isOpen={Boolean(qualityTransition)} onClose={closeQualityTransition} title={qualityTransition?.action === 'complete' ? 'Complete data quality reassessment' : 'Start data quality review'} width="760px" footer={<><Button variant="secondary" onClick={closeQualityTransition} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmQualityTransition()} disabled={Boolean(working) || !can('Reports', 'edit') || !qualityAcknowledged || qualityRationale.trim().length < 10 || (qualityTransition?.action === 'complete' && (qualityRemediation.trim().length < 2 || !qualityEvidence.trim() || Object.values(qualityDimensions).some((value) => value < 0 || value > 100)))} title={!can('Reports', 'edit') ? permissionTitle : undefined}>{working ? 'Saving...' : 'Confirm Review'}</Button></>}>
        <fieldset disabled={Boolean(working)} aria-busy={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Record a human-reviewed quality step for <strong>{qualityTransition?.record.datasetName}</strong>. The aggregate is calculated by LAFLO from the six supplied dimensions; no automated measurement or remediation is performed.</p>{error ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{error}</div> : null}{qualityTransition?.action === 'complete' ? <><div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: theme.spacing[2] }}>{(['completeness', 'accuracy', 'consistency', 'timeliness', 'validity', 'uniqueness'] as const).map((field) => <label key={field} style={{ display: 'grid', gap: theme.spacing[1] }}>{field[0].toUpperCase() + field.slice(1)}<input type="number" min="0" max="100" step="0.01" value={qualityDimensions[field]} onChange={(event) => setQualityDimensions((current) => ({ ...current, [field]: Number(event.target.value) }))} /></label>)}</div><label style={{ display: 'grid', gap: theme.spacing[1] }}>Remediation action<textarea rows={3} minLength={2} maxLength={2000} value={qualityRemediation} onChange={(event) => setQualityRemediation(event.target.value)} required /></label></> : null}<label style={{ display: 'grid', gap: theme.spacing[1] }}>Review rationale<textarea rows={4} minLength={10} maxLength={2000} value={qualityRationale} onChange={(event) => setQualityRationale(event.target.value)} required /></label>{qualityTransition?.action === 'complete' ? <label style={{ display: 'grid', gap: theme.spacing[1] }}>Evidence references<textarea rows={3} value={qualityEvidence} onChange={(event) => setQualityEvidence(event.target.value)} placeholder="Comma-separated evidence IDs or approved locations" required /><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>References metadata only; no dataset content is uploaded or independently measured.</span></label> : null}<label style={{ display: 'flex', alignItems: 'flex-start', gap: theme.spacing[2] }}><input type="checkbox" checked={qualityAcknowledged} onChange={(event) => setQualityAcknowledged(event.target.checked)} /> <span>I confirm the dimensions, remediation context and evidence reflect a manual review.</span></label></fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(historyQuality)} onClose={closeQualityHistory} title="Data quality review history" width="720px" footer={<Button variant="secondary" onClick={closeQualityHistory}>Close</Button>}><div style={{ display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Immutable reviewed events for <strong>{historyQuality?.datasetName}</strong>.</p>{qualityHistoryLoading ? <div role="status">Loading quality history...</div> : null}{qualityHistoryError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{qualityHistoryError}</div> : null}{!qualityHistoryLoading && !qualityHistoryError && qualityHistory.length === 0 ? <div role="status" style={{ color: theme.colors.text.secondary }}>No review events are recorded. This may be a legacy assessment created before governed history was enabled.</div> : null}{qualityHistory.map((event) => <Card key={event.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2] }}><strong>{event.action}</strong><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{formatDate(event.createdAt)}</span></div><div style={{ marginTop: theme.spacing[1] }}>{event.fromStatus.replace('_', ' ')} to {event.toStatus.replace('_', ' ')} · Score {event.priorQualityScore}% to {event.qualityScore}%</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Completeness {event.completeness}% · Accuracy {event.accuracy}% · Consistency {event.consistency}% · Timeliness {event.timeliness}% · Validity {event.validity}% · Uniqueness {event.uniqueness}%</div><div style={{ marginTop: theme.spacing[2] }}>{event.rationale}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Actor: {event.actorId} · {event.evidence.length} evidence reference{event.evidence.length === 1 ? '' : 's'}</div></Card>)}</div></Modal>
      <Modal accessibleDialog isOpen={Boolean(ropaTransition)} onClose={closeRopaTransition} title={ropaTransition?.action === 'complete' ? 'Complete RoPA review' : 'Start RoPA review'} width="680px" footer={<><Button variant="secondary" onClick={closeRopaTransition} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmRopaTransition()} disabled={Boolean(working) || !can('Reports', 'edit') || !ropaAcknowledged || ropaRationale.trim().length < 10 || (ropaTransition?.action === 'complete' && !ropaEvidence.trim())} title={!can('Reports', 'edit') ? permissionTitle : undefined}>{working ? 'Saving...' : 'Confirm Review'}</Button></>}>
        <fieldset disabled={Boolean(working)} aria-busy={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}>
          <p style={{ margin: 0, color: theme.colors.text.secondary }}>Record a human-reviewed lifecycle step for <strong>{ropaTransition?.record.processingActivity}</strong>. Completion records review evidence but does not independently establish legal compliance.</p>
          {error ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{error}</div> : null}
          <label style={{ display: 'grid', gap: theme.spacing[1] }}>Review rationale<textarea rows={4} minLength={10} maxLength={2000} value={ropaRationale} onChange={(event) => setRopaRationale(event.target.value)} required /></label>
          {ropaTransition?.action === 'complete' ? <label style={{ display: 'grid', gap: theme.spacing[1] }}>Evidence references<textarea rows={3} value={ropaEvidence} onChange={(event) => setRopaEvidence(event.target.value)} placeholder="Comma-separated evidence IDs or approved locations" required /><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>References metadata only; no attachment is uploaded or independently verified.</span></label> : null}
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: theme.spacing[2] }}><input type="checkbox" checked={ropaAcknowledged} onChange={(event) => setRopaAcknowledged(event.target.checked)} /> <span>I confirm this status change reflects a manual review of the processing activity.</span></label>
        </fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(historyRopa)} onClose={closeRopaHistory} title="RoPA review history" width="680px" footer={<Button variant="secondary" onClick={closeRopaHistory}>Close</Button>}>
        <div style={{ display: 'grid', gap: theme.spacing[3] }}>
          <p style={{ margin: 0, color: theme.colors.text.secondary }}>Immutable reviewed events for <strong>{historyRopa?.processingActivity}</strong>.</p>
          {ropaHistoryLoading ? <div role="status">Loading RoPA review history...</div> : null}
          {ropaHistoryError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{ropaHistoryError}</div> : null}
          {!ropaHistoryLoading && !ropaHistoryError && ropaHistory.length === 0 ? <div role="status" style={{ color: theme.colors.text.secondary }}>No review events are recorded. This may be a legacy record created before governed history was enabled.</div> : null}
          {ropaHistory.map((event) => <Card key={event.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2] }}><strong>{event.action}</strong><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{formatDate(event.createdAt)}</span></div><div style={{ marginTop: theme.spacing[1] }}>{event.fromStatus.replace('_', ' ')} to {event.toStatus.replace('_', ' ')}</div><div style={{ marginTop: theme.spacing[2] }}>{event.rationale}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Actor: {event.actorId} · {event.evidence.length} evidence reference{event.evidence.length === 1 ? '' : 's'}</div></Card>)}
        </div>
      </Modal>
      <Modal accessibleDialog isOpen={frameworkManagerOpen} onClose={() => { if (!working) setFrameworkManagerOpen(false); }} title="Adopt Privacy framework" width="680px" footer={<><Button variant="secondary" onClick={() => setFrameworkManagerOpen(false)} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmFrameworkAdoption()} disabled={Boolean(working) || !can('Policies', 'edit') || frameworkCatalogLoading || !frameworkCode || frameworkRationale.trim().length < 10 || !frameworkAdoptionAcknowledged} title={!can('Policies', 'edit') ? permissionTitle : undefined}>{working ? 'Saving...' : 'Create planned adoption'}</Button></>}>
        <fieldset disabled={Boolean(working) || frameworkCatalogLoading} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Select a canonical Privacy framework. Adoption starts planned and requires an independent approver before assessments can use it.</p>{frameworkCatalogLoading ? <div role="status">Loading canonical Privacy frameworks...</div> : null}{frameworkCatalogError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{frameworkCatalogError}</div> : null}<label style={{ display: 'grid', gap: theme.spacing[1] }}>Canonical framework<select value={frameworkCode} onChange={(event) => setFrameworkCode(event.target.value)} required><option value="">Select framework</option>{frameworkCatalog.filter((item) => !(state?.frameworks ?? []).some((existing) => existing.code === item.code)).map((item) => <option key={item.code} value={item.code}>{item.name} ({item.code})</option>)}</select></label><label style={{ display: 'grid', gap: theme.spacing[1] }}>Adoption rationale<textarea minLength={10} maxLength={1000} rows={4} value={frameworkRationale} onChange={(event) => setFrameworkRationale(event.target.value)} required /></label><label style={{ display: 'flex', gap: theme.spacing[2], alignItems: 'flex-start' }}><input type="checkbox" checked={frameworkAdoptionAcknowledged} onChange={(event) => setFrameworkAdoptionAcknowledged(event.target.checked)} /><span>I confirm this is a proposed workspace adoption and not a certification claim.</span></label></fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(frameworkDecision)} onClose={() => { if (!working) setFrameworkDecision(null); }} title={`${frameworkDecision?.action || 'Framework'} Privacy framework`} width="620px" footer={<><Button variant="secondary" onClick={() => setFrameworkDecision(null)} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmFrameworkDecision()} disabled={Boolean(working) || !can('Policies', 'approve') || frameworkDecisionRationale.trim().length < 10 || !frameworkDecisionAcknowledged} title={!can('Policies', 'approve') ? permissionTitle : undefined}>{working ? 'Saving...' : 'Record decision'}</Button></>}>
        <fieldset disabled={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}><strong>{frameworkDecision?.record.name}</strong> is currently {frameworkDecision?.record.status}. The original adopter cannot approve this decision.</p><label style={{ display: 'grid', gap: theme.spacing[1] }}>Decision rationale<textarea minLength={10} maxLength={1000} rows={4} value={frameworkDecisionRationale} onChange={(event) => setFrameworkDecisionRationale(event.target.value)} required /></label><label style={{ display: 'flex', gap: theme.spacing[2], alignItems: 'flex-start' }}><input type="checkbox" checked={frameworkDecisionAcknowledged} onChange={(event) => setFrameworkDecisionAcknowledged(event.target.checked)} /><span>I confirm this lifecycle decision is independently reviewed and does not assert certification.</span></label></fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(frameworkHistoryRecord)} onClose={closeFrameworkHistory} title="Privacy framework history" width="680px" footer={<Button variant="secondary" onClick={closeFrameworkHistory}>Close</Button>}><div style={{ display: 'grid', gap: theme.spacing[2] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Immutable lifecycle for <strong>{frameworkHistoryRecord?.name}</strong>.</p>{frameworkHistoryLoading ? <div role="status">Loading framework history...</div> : null}{frameworkHistoryError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{frameworkHistoryError}</div> : null}{frameworkHistory.map((event) => <Card key={event.id} style={{ padding: theme.spacing[3] }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2] }}><strong>{event.action}</strong><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{formatDate(event.createdAt)}</span></div><div>{event.fromStatus || 'not adopted'} to {event.toStatus}</div><div style={{ marginTop: theme.spacing[1] }}>{event.rationale}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Actor: {event.actorId}</div></Card>)}</div></Modal>
      <Modal accessibleDialog isOpen={Boolean(complianceAssessment)} onClose={closeComplianceAssessment} title={complianceAssessment === 'new' ? 'Record privacy compliance assessment' : 'Reassess privacy compliance'} width="780px" footer={<><Button variant="secondary" onClick={closeComplianceAssessment} disabled={Boolean(working)}>Cancel</Button><Button variant="primary" onClick={() => void confirmComplianceAssessment()} disabled={Boolean(working) || !can('Reports', 'edit') || !can('Evidence', 'view') || !complianceAcknowledged || complianceRationale.trim().length < 10 || complianceEvidence.length === 0 || !complianceDraft.frameworkCode.trim()} title={!can('Reports', 'edit') || !can('Evidence', 'view') ? permissionTitle : undefined}>{working ? 'Saving...' : 'Record assessment'}</Button></>}>
        <fieldset disabled={Boolean(working)} aria-busy={Boolean(working)} style={{ margin: 0, padding: 0, border: 0, display: 'grid', gap: theme.spacing[3] }}>
          <p style={{ margin: 0, color: theme.colors.text.secondary }}>Record reviewed assessment facts and evidence references. LAFLO derives the status from the supplied score, target and gaps; this does not independently certify legal or framework compliance.</p>
          {error ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{error}</div> : null}
          <label style={{ display: 'grid', gap: theme.spacing[1] }}>Privacy framework<select value={complianceDraft.frameworkCode} onChange={(event) => setComplianceDraft((current) => ({ ...current, frameworkCode: event.target.value }))} disabled={complianceAssessment !== 'new'} required><option value="">Select an active framework</option>{state?.frameworks.filter((item) => item.status === 'active').map((item) => <option key={item.id} value={item.code}>{item.name} ({item.code})</option>)}</select><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Only active frameworks registered in this workspace can be assessed.</span></label>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: theme.spacing[2] }}>{(['score','targetScore','gapCount','evidenceCoveragePercent','riskExposureScore','controlCoveragePercent','readinessPercent'] as const).map((field) => <label key={field} style={{ display: 'grid', gap: theme.spacing[1] }}>{field.replace(/([A-Z])/g, ' $1').replace(/^./, (value) => value.toUpperCase())}<input type="number" min="0" max={field === 'gapCount' ? 100000 : 100} step={field === 'gapCount' ? 1 : 0.01} value={complianceDraft[field]} onChange={(event) => setComplianceDraft((current) => ({ ...current, [field]: Number(event.target.value) }))} required /></label>)}</div>
          <label style={{ display: 'grid', gap: theme.spacing[1] }}>Assessment rationale<textarea rows={4} minLength={10} maxLength={2000} value={complianceRationale} onChange={(event) => setComplianceRationale(event.target.value)} required /></label>
          <EvidenceMetadataSelector value={complianceEvidence} onChange={setComplianceEvidence} disabled={Boolean(working)} required approvedOnly />
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: theme.spacing[2] }}><input type="checkbox" checked={complianceAcknowledged} onChange={(event) => setComplianceAcknowledged(event.target.checked)} /> <span>I confirm these metrics and evidence references reflect a human review.</span></label>
        </fieldset>
      </Modal>
      <Modal accessibleDialog isOpen={Boolean(historyCompliance)} onClose={closeComplianceHistory} title="Privacy compliance assessment history" width="760px" footer={<Button variant="secondary" onClick={closeComplianceHistory}>Close</Button>}><div style={{ display: 'grid', gap: theme.spacing[3] }}><p style={{ margin: 0, color: theme.colors.text.secondary }}>Immutable reviewed assessments for <strong>{historyCompliance?.frameworkName}</strong>.</p>{complianceHistoryLoading ? <div role="status">Loading assessment history...</div> : null}{complianceHistoryError ? <div role="alert" style={{ color: theme.colors.semantic.danger }}>{complianceHistoryError}</div> : null}{!complianceHistoryLoading && !complianceHistoryError && complianceHistory.length === 0 ? <div role="status" style={{ color: theme.colors.text.secondary }}>No assessment events are recorded. This may be a legacy record created before governed history was enabled.</div> : null}{complianceHistory.map((event) => <Card key={event.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}><div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2] }}><strong>{historyCompliance?.frameworkName}</strong><span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>{formatDate(event.createdAt)}</span></div><div style={{ marginTop: theme.spacing[1] }}>Score {event.priorScore === null ? 'not assessed' : `${event.priorScore}%`} to {event.score}% · target {event.targetScore}% · {event.gapCount} gaps · <Badge variant={statusVariant(event.status)} size="sm">{event.status}</Badge></div><div style={{ marginTop: theme.spacing[2] }}>{event.rationale}</div><div style={{ marginTop: theme.spacing[1], color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>Actor: {event.actorId}</div><div aria-label="Assessment evidence" style={{ display: 'flex', gap: theme.spacing[1], flexWrap: 'wrap', marginTop: theme.spacing[2] }}>{event.evidence.map((evidenceId) => <Button key={evidenceId} variant="ghost" size="sm" onClick={() => navigate(`/evidence?record=${encodeURIComponent(evidenceId)}`)}>{evidenceId}</Button>)}</div></Card>)}</div></Modal>
      <PrivacyRegisterModal key={`${currentWorkspace.id}-${registerEntry || 'closed'}`} kind={registerEntry} canSubmit={canSubmitRegister} permissionMessage={permissionTitle} onClose={() => setRegisterEntry(null)} onInventory={addInventory} onRopa={addRopa} onDsar={addDsar} onBreach={addBreach} onRetention={addRetention} onTransfer={addTransfer} onConsent={addConsent} onProcessor={addProcessor} onGovernance={addGovernance} onLineage={addLineage} onQuality={addQuality} onAudit={addAudit} onRisk={addRisk} onDiscovery={addDiscovery} />
    </div>
  );
}

export default PrivacyDataGovernance;
