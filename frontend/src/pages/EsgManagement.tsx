import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ActivityFeed,
  Badge,
  Button,
  Card,
  DataTableShell,
  EmptyStatePanel,
  PageHeader,
  PageSectionCard,
  PageToolbar,
  SummaryMetricStrip,
} from '../components';
import { EsgEntryModal, type EsgEntryKind } from '../components/EsgEntryModal';
import { Modal } from '../components/Modal';
import { useWorkspace } from '../context/WorkspaceContext';
import { useAuth } from '../context/AuthContext';
import {
  fetchEsgIncidentHistory,
  fetchEsgKpiHistory,
  fetchEsgRiskHistory,
  fetchEsgTargetHistory,
  fetchEsgTargetMeasurements,
  fetchSupplierEsgHistory,
  fetchEsgState,
  generateEsgReport,
  recordEsgKpiMeasurement,
  recordEsgMaturityAssessment,
  recordEsgTargetMeasurement,
  transitionSupplierEsgReview,
  transitionEsgIncidentRecord,
  transitionEsgRiskRecord,
  transitionEsgTargetRecord,
} from '../lib/api';
import { theme } from '../theme';
import type {
  EsgReportType,
  EsgIncidentRecord,
  EsgIncidentTransitionEvent,
  EsgKpiMeasurementEvent,
  EsgKpiRecord,
  EsgMaturityLevel,
  EsgRiskRecord,
  EsgRiskTransitionEvent,
  EsgState,
  EsgStatus,
  EsgTargetRecord,
  EsgTargetMeasurementEvent,
  EsgTargetTransitionEvent,
  EsgTrend,
  SupplierEsgRecord,
  SupplierEsgTransitionEvent,
} from '../types/esg';
import './EsgManagement.css';

const pageStyle = {
  maxWidth: '1400px',
  margin: '0 auto',
  display: 'grid',
  gap: theme.spacing[5],
  overflowX: 'hidden' as const,
};

function statusVariant(status: EsgStatus) {
  if (status === 'healthy' || status === 'complete' || status === 'closed') return 'success';
  if (status === 'critical' || status === 'open') return 'danger';
  if (status === 'watch' || status === 'in_progress') return 'warning';
  return 'default';
}

function trendLabel(trend: EsgTrend) {
  if (trend === 'up') return 'Improving';
  if (trend === 'down') return 'Reducing';
  return 'Stable';
}

function severityVariant(value: number) {
  if (value >= 75) return 'danger';
  if (value >= 55) return 'warning';
  return 'success';
}

function formatDate(value?: string) {
  return value ? new Date(value).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : 'Not set';
}

function percent(value: number) {
  return `${Math.round(value)}%`;
}

const nextIncidentStatus: Partial<Record<EsgIncidentRecord['status'], EsgIncidentRecord['status']>> = {
  open: 'investigating',
  investigating: 'remediating',
  remediating: 'closed',
};

const nextRiskStatuses: Record<EsgRiskRecord['status'], EsgRiskRecord['status'][]> = {
  identified: ['assessed'],
  assessed: ['mitigating', 'accepted'],
  mitigating: ['closed'],
  accepted: ['closed'],
  closed: [],
};

const nextTargetStatus: Partial<Record<EsgStatus, EsgStatus>> = {
  planned: 'in_progress',
  in_progress: 'complete',
};
const nextSupplierAssessment: Partial<Record<EsgStatus, EsgStatus>> = { planned: 'in_progress', in_progress: 'complete' };
const maturityLevels: Array<{ value: EsgMaturityLevel; label: string }> = [
  { value: 'initial', label: 'Initial' },
  { value: 'developing', label: 'Developing' },
  { value: 'defined', label: 'Defined' },
  { value: 'managed', label: 'Managed' },
  { value: 'leading', label: 'Leading' },
];

export function EsgManagement() {
  const navigate = useNavigate();
  const { workspaceId } = useWorkspace();
  const { hasPermission } = useAuth();
  const canCreateReportRecord = hasPermission('Reports', 'create');
  const canEditReportRecord = hasPermission('Reports', 'edit');
  const canApproveReportRecord = hasPermission('Reports', 'approve');
  const canExportReport = hasPermission('Reports', 'export');
  const canCreateRisk = hasPermission('Risks', 'create');
  const canEditRisk = hasPermission('Risks', 'edit');
  const canApproveRisk = hasPermission('Risks', 'approve');
  const canAssignVendor = hasPermission('Vendors', 'assign');
  const canCreateAudit = hasPermission('Audits', 'create');
  const canEditAudit = hasPermission('Audits', 'edit');
  const [searchParams,setSearchParams] = useSearchParams();
  const requestedType = searchParams.get('recordType') || '';
  const requestedId = searchParams.get('record') || '';
  const requestedKey = requestedType && requestedId ? `${requestedType}:${requestedId}` : '';
  const activeWorkspaceId = workspaceId || '';
  const [state, setState] = useState<EsgState | null>(null);
  const [stateWorkspaceId, setStateWorkspaceId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);
  const [entryKind, setEntryKind] = useState<EsgEntryKind | null>(null);
  const [riskReview, setRiskReview] = useState<EsgRiskRecord | null>(null);
  const [riskNextStatus, setRiskNextStatus] = useState<EsgRiskRecord['status'] | ''>('');
  const [riskRationale, setRiskRationale] = useState('');
  const [riskAcknowledged, setRiskAcknowledged] = useState(false);
  const [riskHistory, setRiskHistory] = useState<EsgRiskTransitionEvent[]>([]);
  const [riskHistoryState, setRiskHistoryState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [targetReview, setTargetReview] = useState<EsgTargetRecord | null>(null);
  const [targetRationale, setTargetRationale] = useState('');
  const [targetAcknowledged, setTargetAcknowledged] = useState(false);
  const [targetHistory, setTargetHistory] = useState<EsgTargetTransitionEvent[]>([]);
  const [targetHistoryState, setTargetHistoryState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [targetMeasurementReview, setTargetMeasurementReview] = useState<EsgTargetRecord | null>(null);
  const [targetCurrentValue, setTargetCurrentValue] = useState('');
  const [targetMeasurementRationale, setTargetMeasurementRationale] = useState('');
  const [targetMeasurementAcknowledged, setTargetMeasurementAcknowledged] = useState(false);
  const [targetMeasurements, setTargetMeasurements] = useState<EsgTargetMeasurementEvent[]>([]);
  const [targetMeasurementsState, setTargetMeasurementsState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [kpiReview, setKpiReview] = useState<EsgKpiRecord | null>(null);
  const [kpiActualValue, setKpiActualValue] = useState('');
  const [kpiTrend, setKpiTrend] = useState<EsgTrend>('flat');
  const [kpiStatus, setKpiStatus] = useState<EsgKpiRecord['status']>('watch');
  const [kpiRationale, setKpiRationale] = useState('');
  const [kpiAcknowledged, setKpiAcknowledged] = useState(false);
  const [kpiHistory, setKpiHistory] = useState<EsgKpiMeasurementEvent[]>([]);
  const [kpiHistoryState, setKpiHistoryState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [supplierReview, setSupplierReview] = useState<SupplierEsgRecord | null>(null);
  const [supplierRationale, setSupplierRationale] = useState('');
  const [supplierAcknowledged, setSupplierAcknowledged] = useState(false);
  const [supplierHistory, setSupplierHistory] = useState<SupplierEsgTransitionEvent[]>([]);
  const [supplierHistoryState, setSupplierHistoryState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [incidentReview, setIncidentReview] = useState<EsgIncidentRecord | null>(null);
  const [incidentRationale, setIncidentRationale] = useState('');
  const [incidentAcknowledged, setIncidentAcknowledged] = useState(false);
  const [incidentHistory, setIncidentHistory] = useState<EsgIncidentTransitionEvent[]>([]);
  const [incidentHistoryState, setIncidentHistoryState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [maturityReviewOpen, setMaturityReviewOpen] = useState(false);
  const [maturityLevel, setMaturityLevel] = useState<EsgMaturityLevel>('initial');
  const [maturityScore, setMaturityScore] = useState('');
  const [maturityStrengths, setMaturityStrengths] = useState('');
  const [maturityPriorities, setMaturityPriorities] = useState('');
  const [maturityRationale, setMaturityRationale] = useState('');
  const [maturityAcknowledged, setMaturityAcknowledged] = useState(false);
  const [feedback, setFeedback] = useState('');
  const stateRequestSequence = useRef(0);
  const actionSequence = useRef(0);
  const incidentHistorySequence = useRef(0);
  const riskHistorySequence = useRef(0);
  const targetHistorySequence = useRef(0);
  const targetMeasurementSequence = useRef(0);
  const kpiHistorySequence = useRef(0);
  const supplierHistorySequence = useRef(0);
  const actionLock = useRef(false);
  const currentWorkspaceIdRef = useRef(activeWorkspaceId);
  const pageRef = useRef<HTMLDivElement|null>(null);
  currentWorkspaceIdRef.current = activeWorkspaceId;

  const loadState = useCallback(async () => {
    const sequence = ++stateRequestSequence.current;
    const requestedWorkspaceId = currentWorkspaceIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const next = await fetchEsgState();
      if (sequence !== stateRequestSequence.current || requestedWorkspaceId !== currentWorkspaceIdRef.current) return;
      setState(next);
      setStateWorkspaceId(requestedWorkspaceId);
    } catch (err) {
      if (sequence === stateRequestSequence.current && requestedWorkspaceId === currentWorkspaceIdRef.current) {
        setStateWorkspaceId(requestedWorkspaceId);
        setError(err instanceof Error ? err.message : 'Unable to load ESG program state');
      }
    } finally {
      if (sequence === stateRequestSequence.current && requestedWorkspaceId === currentWorkspaceIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const requestSequenceRef = stateRequestSequence;
    setState(null);
    setStateWorkspaceId('');
    setError(null);
    setFeedback('');
    setEntryKind(null);
    setRiskReview(null);
    setRiskNextStatus('');
    setRiskRationale('');
    setRiskAcknowledged(false);
    setRiskHistory([]);
    setRiskHistoryState('idle');
    riskHistorySequence.current++;
    setTargetReview(null);
    setTargetRationale('');
    setTargetAcknowledged(false);
    setTargetHistory([]);
    setTargetHistoryState('idle');
    targetHistorySequence.current++;
    setTargetMeasurementReview(null);
    setTargetCurrentValue('');
    setTargetMeasurementRationale('');
    setTargetMeasurementAcknowledged(false);
    setTargetMeasurements([]);
    setTargetMeasurementsState('idle');
    targetMeasurementSequence.current++;
    setKpiReview(null);
    setKpiActualValue('');
    setKpiTrend('flat');
    setKpiStatus('watch');
    setKpiRationale('');
    setKpiAcknowledged(false);
    setKpiHistory([]);
    setKpiHistoryState('idle');
    kpiHistorySequence.current++;
    setSupplierReview(null); setSupplierRationale(''); setSupplierAcknowledged(false); setSupplierHistory([]); setSupplierHistoryState('idle');
    supplierHistorySequence.current++;
    setIncidentReview(null);
    setIncidentRationale('');
    setIncidentAcknowledged(false);
    setIncidentHistory([]);
    setIncidentHistoryState('idle');
    setMaturityReviewOpen(false);
    setMaturityScore('');
    setMaturityStrengths('');
    setMaturityPriorities('');
    setMaturityRationale('');
    setMaturityAcknowledged(false);
    incidentHistorySequence.current++;
    setWorking(null);
    setLoading(true);
    actionSequence.current++;
    actionLock.current = false;
    void loadState();
    return () => { requestSequenceRef.current++; };
  }, [activeWorkspaceId, loadState]);

  const handleAction = async (key: string, action: () => Promise<void>) => {
    if (actionLock.current) return;
    actionLock.current = true;
    const sequence = ++actionSequence.current;
    const requestedWorkspaceId = currentWorkspaceIdRef.current;
    try {
      setWorking(key);
      await action();
      if (requestedWorkspaceId === currentWorkspaceIdRef.current) await loadState();
    } catch (err) {
      if (sequence === actionSequence.current && requestedWorkspaceId === currentWorkspaceIdRef.current) setError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      if (sequence === actionSequence.current) actionLock.current = false;
      if (sequence === actionSequence.current && requestedWorkspaceId === currentWorkspaceIdRef.current) setWorking(null);
    }
  };

  const handleEntrySaved = async (message: string) => {
    const requestedWorkspaceId = activeWorkspaceId;
    if (requestedWorkspaceId !== currentWorkspaceIdRef.current) return;
    await loadState();
    if (requestedWorkspaceId === currentWorkspaceIdRef.current) setFeedback(message);
  };

  const metrics = useMemo(() => {
    if (!state) {
      return [
        { label: 'Overall ESG', value: '0%', detail: 'Loading command center', tone: 'default' as const },
        { label: 'Carbon Footprint', value: 0, detail: 'Loading carbon inventory', tone: 'default' as const },
        { label: 'ESG Risk Exposure', value: 0, detail: 'Loading risk posture', tone: 'default' as const },
        { label: 'Supplier ESG', value: '0%', detail: 'Loading supplier coverage', tone: 'default' as const },
        { label: 'Board Readiness', value: '0%', detail: 'Loading board signals', tone: 'default' as const },
      ];
    }

    return [
      { label: 'Overall ESG', value: `${state.summary.overallScore}%`, detail: `${state.maturity.level} maturity`, tone: state.summary.overallScore >= 80 ? 'success' as const : 'warning' as const },
      { label: 'Carbon Footprint', value: `${state.summary.carbonFootprint} tCO2e`, detail: `${state.carbonRecords.length} carbon sources tracked`, tone: 'primary' as const },
      { label: 'ESG Risk Exposure', value: state.summary.esgRiskExposure, detail: `${state.risks.filter((risk) => risk.severity === 'high' || risk.severity === 'critical').length} elevated risks`, tone: state.summary.esgRiskExposure >= 70 ? 'danger' as const : 'warning' as const },
      { label: 'Supplier ESG', value: `${state.summary.supplierEsgRating}%`, detail: `${state.suppliers.length} suppliers in scope`, tone: state.summary.supplierEsgRating >= 80 ? 'success' as const : 'warning' as const },
      { label: 'Portfolio Indicator', value: `${state.summary.portfolioIndicator}%`, detail: 'Operational composite, not approval', tone: 'primary' as const },
    ];
  }, [state]);

  const generateReport = async (reportType: EsgReportType) => {
    if (!canExportReport) throw new Error('Reports.export permission is required to generate ESG reports.');
    await generateEsgReport(reportType);
  };

  const closeRiskReview = () => {
    if (working) return;
    setRiskReview(null);
    setRiskNextStatus('');
    setRiskRationale('');
    setRiskAcknowledged(false);
    setRiskHistory([]);
    setRiskHistoryState('idle');
    riskHistorySequence.current++;
  };

  const openRiskReview = (risk: EsgRiskRecord) => {
    const sequence = ++riskHistorySequence.current;
    const requestedWorkspaceId = currentWorkspaceIdRef.current;
    setRiskReview(risk);
    setRiskNextStatus(nextRiskStatuses[risk.status][0] || '');
    setRiskRationale('');
    setRiskAcknowledged(false);
    setRiskHistory([]);
    setRiskHistoryState('loading');
    void fetchEsgRiskHistory(risk.id).then((events) => {
      if (sequence !== riskHistorySequence.current || requestedWorkspaceId !== currentWorkspaceIdRef.current) return;
      setRiskHistory(events);
      setRiskHistoryState('ready');
    }).catch(() => {
      if (sequence !== riskHistorySequence.current || requestedWorkspaceId !== currentWorkspaceIdRef.current) return;
      setRiskHistoryState('error');
    });
  };

  const submitRiskTransition = async () => {
    const risk = riskReview;
    const next = riskNextStatus;
    const rationale = riskRationale.trim();
    const permitted = next === 'accepted' ? canApproveRisk : canEditRisk;
    if (!permitted) { setError(`Risks.${next === 'accepted' ? 'approve' : 'edit'} permission is required for this transition.`); return; }
    if (!risk || !next || !nextRiskStatuses[risk.status].includes(next) || !riskAcknowledged || rationale.length < 10) return;
    await handleAction(`risk-${risk.id}`, async () => {
      await transitionEsgRiskRecord(risk.id, next, rationale);
      if (risk.id === riskReview?.id) closeRiskReview();
      setFeedback(`ESG Risk moved to ${next.replace(/_/g, ' ')}.`);
    });
  };

  const closeTargetReview = () => {
    if (working) return;
    setTargetReview(null);
    setTargetRationale('');
    setTargetAcknowledged(false);
    setTargetHistory([]);
    setTargetHistoryState('idle');
    targetHistorySequence.current++;
  };

  const closeKpiReview = () => {
    if (working) return;
    setKpiReview(null);
    setKpiActualValue('');
    setKpiRationale('');
    setKpiAcknowledged(false);
    setKpiHistory([]);
    setKpiHistoryState('idle');
    kpiHistorySequence.current++;
  };

  const closeTargetMeasurement = () => {
    if (working) return;
    setTargetMeasurementReview(null);
    setTargetCurrentValue('');
    setTargetMeasurementRationale('');
    setTargetMeasurementAcknowledged(false);
    setTargetMeasurements([]);
    setTargetMeasurementsState('idle');
    targetMeasurementSequence.current++;
  };

  const openTargetMeasurement = (target: EsgTargetRecord) => {
    const sequence = ++targetMeasurementSequence.current;
    const requestedWorkspaceId = currentWorkspaceIdRef.current;
    setTargetMeasurementReview(target);
    setTargetCurrentValue(String(target.currentValue));
    setTargetMeasurementRationale('');
    setTargetMeasurementAcknowledged(false);
    setTargetMeasurements([]);
    setTargetMeasurementsState('loading');
    void fetchEsgTargetMeasurements(target.id).then((events) => {
      if (sequence !== targetMeasurementSequence.current || requestedWorkspaceId !== currentWorkspaceIdRef.current) return;
      setTargetMeasurements(events);
      setTargetMeasurementsState('ready');
    }).catch(() => {
      if (sequence !== targetMeasurementSequence.current || requestedWorkspaceId !== currentWorkspaceIdRef.current) return;
      setTargetMeasurementsState('error');
    });
  };

  const submitTargetMeasurement = async () => {
    if (!canEditReportRecord) { setError('Reports.edit permission is required to record ESG target observations.'); return; }
    const target = targetMeasurementReview;
    const currentValue = Number(targetCurrentValue);
    const rationale = targetMeasurementRationale.trim();
    if (!target || !targetMeasurementAcknowledged || !Number.isFinite(currentValue) || currentValue < 0 || rationale.length < 10) return;
    await handleAction(`target-measurement-${target.id}`, async () => {
      await recordEsgTargetMeasurement(target.id, currentValue, rationale);
      if (target.id === targetMeasurementReview?.id) closeTargetMeasurement();
      setFeedback('ESG target observation recorded.');
    });
  };

  const closeSupplierReview = () => {
    if (working) return;
    setSupplierReview(null); setSupplierRationale(''); setSupplierAcknowledged(false); setSupplierHistory([]); setSupplierHistoryState('idle');
    supplierHistorySequence.current++;
  };

  const openSupplierReview = (supplier: SupplierEsgRecord) => {
    const sequence = ++supplierHistorySequence.current;
    const requestedWorkspaceId = currentWorkspaceIdRef.current;
    setSupplierReview(supplier); setSupplierRationale(''); setSupplierAcknowledged(false); setSupplierHistory([]); setSupplierHistoryState('loading');
    void fetchSupplierEsgHistory(supplier.id).then((events) => {
      if (sequence !== supplierHistorySequence.current || requestedWorkspaceId !== currentWorkspaceIdRef.current) return;
      setSupplierHistory(events); setSupplierHistoryState('ready');
    }).catch(() => {
      if (sequence !== supplierHistorySequence.current || requestedWorkspaceId !== currentWorkspaceIdRef.current) return;
      setSupplierHistoryState('error');
    });
  };

  const submitSupplierTransition = async () => {
    if (!canAssignVendor) { setError('Vendors.assign permission is required to review supplier ESG posture.'); return; }
    const supplier = supplierReview;
    const next = supplier ? nextSupplierAssessment[supplier.assessmentStatus] : undefined;
    const rationale = supplierRationale.trim();
    if (!supplier || !next || !supplierAcknowledged || rationale.length < 10) return;
    await handleAction(`supplier-${supplier.id}`, async () => {
      await transitionSupplierEsgReview(supplier.id, next, rationale);
      if (supplier.id === supplierReview?.id) closeSupplierReview();
      setFeedback(`Supplier ESG assessment moved to ${next.replace(/_/g, ' ')}.`);
    });
  };

  const openKpiReview = (kpi: EsgKpiRecord) => {
    const sequence = ++kpiHistorySequence.current;
    const requestedWorkspaceId = currentWorkspaceIdRef.current;
    setKpiReview(kpi);
    setKpiActualValue(String(kpi.actualValue));
    setKpiTrend(kpi.trend);
    setKpiStatus(kpi.status);
    setKpiRationale('');
    setKpiAcknowledged(false);
    setKpiHistory([]);
    setKpiHistoryState('loading');
    void fetchEsgKpiHistory(kpi.id).then((events) => {
      if (sequence !== kpiHistorySequence.current || requestedWorkspaceId !== currentWorkspaceIdRef.current) return;
      setKpiHistory(events);
      setKpiHistoryState('ready');
    }).catch(() => {
      if (sequence !== kpiHistorySequence.current || requestedWorkspaceId !== currentWorkspaceIdRef.current) return;
      setKpiHistoryState('error');
    });
  };

  const submitKpiMeasurement = async () => {
    if (!canEditReportRecord) { setError('Reports.edit permission is required to record ESG KPI measurements.'); return; }
    const kpi = kpiReview;
    const actualValue = Number(kpiActualValue);
    const rationale = kpiRationale.trim();
    if (!kpi || !kpiAcknowledged || !Number.isFinite(actualValue) || actualValue < 0 || rationale.length < 10) return;
    await handleAction(`kpi-${kpi.id}`, async () => {
      await recordEsgKpiMeasurement(kpi.id, { actualValue, trend: kpiTrend, status: kpiStatus, rationale });
      if (kpi.id === kpiReview?.id) closeKpiReview();
      setFeedback('ESG KPI measurement recorded.');
    });
  };

  const openTargetReview = (target: EsgTargetRecord) => {
    const sequence = ++targetHistorySequence.current;
    const requestedWorkspaceId = currentWorkspaceIdRef.current;
    setTargetReview(target);
    setTargetRationale('');
    setTargetAcknowledged(false);
    setTargetHistory([]);
    setTargetHistoryState('loading');
    void fetchEsgTargetHistory(target.id).then((events) => {
      if (sequence !== targetHistorySequence.current || requestedWorkspaceId !== currentWorkspaceIdRef.current) return;
      setTargetHistory(events);
      setTargetHistoryState('ready');
    }).catch(() => {
      if (sequence !== targetHistorySequence.current || requestedWorkspaceId !== currentWorkspaceIdRef.current) return;
      setTargetHistoryState('error');
    });
  };

  const submitTargetTransition = async () => {
    if (!canEditReportRecord) { setError('Reports.edit permission is required to transition ESG targets.'); return; }
    const target = targetReview;
    const next = target ? nextTargetStatus[target.status] : undefined;
    const rationale = targetRationale.trim();
    if (!target || !next || !targetAcknowledged || rationale.length < 10) return;
    await handleAction(`target-${target.id}`, async () => {
      await transitionEsgTargetRecord(target.id, next, rationale);
      if (target.id === targetReview?.id) closeTargetReview();
      setFeedback(`ESG target moved to ${next.replace(/_/g, ' ')}.`);
    });
  };

  const closeIncidentReview = () => {
    if (working) return;
    setIncidentReview(null);
    setIncidentRationale('');
    setIncidentAcknowledged(false);
    setIncidentHistory([]);
    setIncidentHistoryState('idle');
    incidentHistorySequence.current++;
  };

  const openIncidentReview = (incident: EsgIncidentRecord) => {
    const sequence = ++incidentHistorySequence.current;
    const requestedWorkspaceId = currentWorkspaceIdRef.current;
    setIncidentReview(incident);
    setIncidentRationale('');
    setIncidentAcknowledged(false);
    setIncidentHistory([]);
    setIncidentHistoryState('loading');
    void fetchEsgIncidentHistory(incident.id).then((events) => {
      if (sequence !== incidentHistorySequence.current || requestedWorkspaceId !== currentWorkspaceIdRef.current) return;
      setIncidentHistory(events);
      setIncidentHistoryState('ready');
    }).catch(() => {
      if (sequence !== incidentHistorySequence.current || requestedWorkspaceId !== currentWorkspaceIdRef.current) return;
      setIncidentHistoryState('error');
    });
  };

  const submitIncidentTransition = async () => {
    if (!canEditAudit) { setError('Audits.edit permission is required to transition ESG incidents.'); return; }
    const incident = incidentReview;
    const next = incident ? nextIncidentStatus[incident.status] : undefined;
    const rationale = incidentRationale.trim();
    if (!incident || !next || !incidentAcknowledged || rationale.length < 10) return;
    await handleAction(`incident-${incident.id}`, async () => {
      await transitionEsgIncidentRecord(incident.id, next, rationale);
      if (incident.id === incidentReview?.id) closeIncidentReview();
      setFeedback(`Incident moved to ${next.replace(/_/g, ' ')}.`);
    });
  };

  const requestedCollections: Record<string, Array<{id:string}>> = {
    esg_environmental_metric: state?.environmentalMetrics || [],
    esg_carbon_record: state?.carbonRecords || [],
    esg_social_metric: state?.socialMetrics || [],
    esg_governance_metric: state?.governanceMetrics || [],
    esg_risk: state?.risks || [],
    esg_kpi: state?.kpis || [],
    esg_target: state?.targets || [],
    esg_supplier: state?.suppliers || [],
    esg_incident: state?.incidents || [],
    esg_report: state?.reports || [],
    esg_maturity_assessment: state?.maturity.assessmentHistory || [],
  };
  const requestedRecordAvailable = Boolean(requestedKey && requestedCollections[requestedType]?.some(item=>item.id===requestedId));
  const clearRequestedRecord = () => { if(!requestedKey)return;const next=new URLSearchParams(searchParams);next.delete('recordType');next.delete('record');setSearchParams(next,{replace:true}); };
  const entryPermission = (kind:EsgEntryKind) => {
    if (kind === 'risk') return { allowed: canCreateRisk, message: 'Requires Risks.create permission.' };
    if (kind === 'supplier') return { allowed: canAssignVendor, message: 'Requires Vendors.assign permission.' };
    if (kind === 'incident') return { allowed: canCreateAudit, message: 'Requires Audits.create permission.' };
    if (kind === 'target') return { allowed: canEditReportRecord, message: 'Requires Reports.edit permission.' };
    return { allowed: canCreateReportRecord, message: 'Requires Reports.create permission.' };
  };
  const openEntry = (kind:EsgEntryKind) => { const permission=entryPermission(kind);if(!permission.allowed){setError(permission.message);return;}clearRequestedRecord();setEntryKind(kind); };
  const targetProps = (type:string,id:string) => ({'data-esg-target':`${type}:${id}`,tabIndex:-1,className:requestedKey===`${type}:${id}`?'esgRequestedRecord':undefined});

  useEffect(()=>{if(!requestedRecordAvailable||!requestedKey)return;const frame=requestAnimationFrame(()=>{const target=pageRef.current?.querySelector<HTMLElement>(`[data-esg-target="${requestedKey}"]`);target?.scrollIntoView({block:'center'});target?.focus({preventScroll:true});});return()=>cancelAnimationFrame(frame);},[requestedKey,requestedRecordAvailable]);

  if (loading || stateWorkspaceId !== activeWorkspaceId) {
    return (
      <div style={pageStyle}>
        <PageHeader title="ESG Management Platform" description="Investor-ready and regulator-ready ESG command center across environmental, social, governance, carbon, supplier, audit, and compliance workflows." />
        <PageSectionCard title="Loading ESG command center">
          <div style={{ padding: theme.spacing[8], textAlign: 'center', color: theme.colors.text.secondary }}>
            Loading ESG scores, frameworks, carbon accounting, supplier ESG posture, and board reporting readiness...
          </div>
        </PageSectionCard>
      </div>
    );
  }

  if (error && !state) {
    return (
      <div style={pageStyle}>
        <PageHeader title="ESG Management Platform" description="Investor-ready and regulator-ready ESG command center across environmental, social, governance, carbon, supplier, audit, and compliance workflows." />
        <EmptyStatePanel
          eyebrow="ESG"
          title="Unable to load ESG program data"
          description={error}
          actions={<Button variant="primary" onClick={() => void loadState()}>Retry</Button>}
        />
      </div>
    );
  }

  const stateData = state;

  return (
    <div ref={pageRef} style={pageStyle}>
      <PageHeader
        title="ESG Management Platform"
        description="Run environmental management, carbon accounting, social and governance oversight, ESG risk, supplier posture, board readiness, and sustainability reporting from one enterprise command center."
        action={<Button variant="primary" disabled={!canExportReport || Boolean(working)} title={!canExportReport ? 'Requires Reports.export permission.' : undefined} onClick={() => void handleAction('report-board', async () => { await generateReport('board_esg_report'); })}>Generate Board ESG Report</Button>}
      />

      <SummaryMetricStrip metrics={metrics} />

      <PageToolbar
        actions={
          <>
            <Button variant="secondary" onClick={() => void loadState()}>Refresh</Button>
            <Button variant="outline" onClick={() => void handleAction('report-csrd', async () => { await generateReport('csrd_report'); })} disabled={!canExportReport || Boolean(working)} title={!canExportReport ? 'Requires Reports.export permission.' : undefined}>CSRD Report</Button>
            <Button variant="outline" onClick={() => void handleAction('report-carbon', async () => { await generateReport('carbon_report'); })} disabled={!canExportReport || Boolean(working)} title={!canExportReport ? 'Requires Reports.export permission.' : undefined}>Carbon Report</Button>
          </>
        }
      >
        <Button variant="primary" disabled={!canCreateReportRecord} title={!canCreateReportRecord ? 'Requires Reports.create permission.' : undefined} onClick={() => openEntry('environmental')}>Add Environmental Metric</Button>
        <Button variant="outline" disabled={!canCreateReportRecord} title={!canCreateReportRecord ? 'Requires Reports.create permission.' : undefined} onClick={() => openEntry('carbon')}>Capture Carbon Update</Button>
        <Button variant="outline" disabled={!canCreateAudit} title={!canCreateAudit ? 'Requires Audits.create permission.' : undefined} onClick={() => openEntry('incident')}>Log ESG Incident</Button>
      </PageToolbar>

      {error ? (
        <Card style={{ padding: theme.spacing[3], backgroundColor: theme.colors.semantic.warningLight, color: theme.colors.text.main }}>
          {error}
        </Card>
      ) : null}
      {feedback ? <div role="status" style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md, background: theme.colors.backgroundAlt, color: theme.colors.text.secondary }}>{feedback}</div> : null}
      {requestedKey&&!requestedRecordAvailable ? <div role="alert" style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.semantic.danger}`, borderRadius: theme.borderRadius.md, background: theme.colors.semantic.dangerLight, color: theme.colors.text.main }}>The requested ESG record is unavailable in this workspace or outside your permitted scope. No record from another workspace was opened.</div> : null}

      {stateData ? (
        <>
          <div className="esgPanelGrid esgPanelGridWeighted">
            <PageSectionCard
              title="ESG Command Center"
              subtitle="Unified view of environmental, social, governance, carbon, supplier, and compliance posture for executive and board reporting."
              action={<Badge variant={stateData.summary.overallScore >= 80 ? 'success' : 'warning'} size="sm">{stateData.summary.overallScore}% overall</Badge>}
            >
              <div className="esgScoreGrid">
                {[
                  { label: 'Environmental', value: stateData.summary.environmentalScore, detail: `${stateData.environmentalMetrics.length} tracked metrics` },
                  { label: 'Social', value: stateData.summary.socialScore, detail: `${stateData.socialMetrics.length} people metrics` },
                  { label: 'Governance', value: stateData.summary.governanceScore, detail: `${stateData.governanceMetrics.length} governance metrics` },
                  { label: 'Compliance', value: stateData.summary.complianceStatus, detail: `${stateData.compliancePrograms.length} active programs` },
                  { label: 'Targets', value: stateData.summary.sustainabilityTargetProgress, detail: `${stateData.targets.length} active commitments` },
                ].map((item) => (
                  <Card key={item.label} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}>
                    <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase' }}>{item.label}</div>
                    <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold }}>{item.value}%</div>
                    <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.detail}</div>
                  </Card>
                ))}
              </div>

              <div className="esgTrendGrid">
                {stateData.analytics.esgTrend.length === 0 ? <div style={{ gridColumn: '1 / -1', color: theme.colors.text.secondary }}>Historical ESG trend is unavailable until comparable recorded snapshots exist.</div> : stateData.analytics.esgTrend.map((point) => (
                  <div key={point.month} style={{ textAlign: 'center' }}>
                    <div style={{ height: 72, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
                      <div style={{ width: 18, height: `${Math.max(point.score, 10)}%`, borderRadius: theme.borderRadius.sm, backgroundColor: point.score >= 80 ? theme.colors.semantic.success : theme.colors.primary }} />
                    </div>
                    <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{point.month}</div>
                  </div>
                ))}
              </div>
            </PageSectionCard>

            <PageSectionCard
              title="Board ESG View"
              subtitle="Recorded management information for board review; this view does not prove approval or readiness."
              action={<Badge variant="default" size="sm">{stateData.summary.portfolioIndicator}% indicator</Badge>}
            >
              <div style={{ display: 'grid', gap: theme.spacing[2] }}>
                <Card style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}>
                  <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase' }}>Top ESG Risks</div>
                  <div style={{ marginTop: theme.spacing[2], display: 'grid', gap: theme.spacing[1] }}>
                    {stateData.boardView.topRisks.map((risk) => (
                      <div key={risk} style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.main }}>{risk}</div>
                    ))}
                  </div>
                </Card>
                <Card style={{ padding: theme.spacing[3] }}>
                  <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>Carbon Progress</div>
                  <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{stateData.boardView.carbonProgress}</div>
                </Card>
                <Card style={{ padding: theme.spacing[3] }}>
                  <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>Supplier ESG Exposure</div>
                  <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{stateData.boardView.supplierExposure}</div>
                </Card>
                <Card style={{ padding: theme.spacing[3] }}>
                  <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>Compliance & Targets</div>
                  <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{stateData.boardView.complianceStatus}</div>
                  <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{stateData.boardView.targetAchievement}</div>
                </Card>
              </div>
            </PageSectionCard>
          </div>

          <div className="esgPanelGrid">
            <DataTableShell
              title="Environmental Management"
              subtitle="Energy, water, waste, recycling, incident, renewable, and operational environmental KPIs."
              action={<Badge variant="default" size="sm">{stateData.environmentalMetrics.length} records</Badge>}
            >
              <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
                <colgroup>
                  <col style={{ width: '24%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '12%' }} />
                </colgroup>
                <thead>
                  <tr style={{ textAlign: 'left', fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Metric</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Category</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Current</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Target</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Trend</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Owner</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {stateData.environmentalMetrics.map((metric) => (
                    <tr key={metric.id} {...targetProps('esg_environmental_metric',metric.id)} style={{ borderTop: `1px solid ${theme.colors.borderLight}` }}>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{metric.metricName}</td>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{metric.category.replace(/_/g, ' ')}</td>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{metric.currentValue} {metric.unit}</td>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{metric.targetValue} {metric.unit}</td>
                      <td style={{ padding: theme.spacing[3] }}><Badge variant="default" size="sm">{trendLabel(metric.trend)}</Badge></td>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{metric.owner}</td>
                      <td style={{ padding: theme.spacing[3] }}><Badge variant={statusVariant(metric.status)} size="sm">{metric.status.replace(/_/g, ' ')}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DataTableShell>

            <DataTableShell
              title="Carbon Accounting"
              subtitle="Scope 1, 2, and 3 emissions, intensity, targets, and year-over-year reduction trajectory."
              action={<Badge variant="warning" size="sm">{stateData.summary.carbonFootprint} tCO2e</Badge>}
            >
              <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
                <colgroup>
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '26%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '18%' }} />
                </colgroup>
                <thead>
                  <tr style={{ textAlign: 'left', fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Scope</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Source</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>tCO2e</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Intensity</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Target</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Reduction</th>
                  </tr>
                </thead>
                <tbody>
                  {stateData.carbonRecords.map((record) => (
                    <tr key={record.id} {...targetProps('esg_carbon_record',record.id)} style={{ borderTop: `1px solid ${theme.colors.borderLight}` }}>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{record.scope.replace('_', ' ').toUpperCase()}</td>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{record.sourceName}</td>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{record.tonnesCo2e}</td>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{record.intensity}</td>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{record.targetTonnesCo2e}</td>
                      <td style={{ padding: theme.spacing[3] }}><Badge variant="default" size="sm">{record.reductionTargetPercent}%</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DataTableShell>
          </div>

          <div className="esgPanelGrid">
            <PageSectionCard
              title="Social Responsibility"
              subtitle="Diversity, wellbeing, health and safety, human rights, training, and engagement metrics."
              action={<Button variant="outline" disabled={!canCreateReportRecord} title={!canCreateReportRecord ? 'Requires Reports.create permission.' : undefined} onClick={() => openEntry('social')}>Add Social Metric</Button>}
            >
              <div style={{ display: 'grid', gap: theme.spacing[2] }}>
                {stateData.socialMetrics.map((metric) => (
                  <Card key={metric.id} {...targetProps('esg_social_metric',metric.id)} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{metric.metricName}</div>
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{metric.businessUnit} · {metric.owner}</div>
                      </div>
                      <Badge variant={statusVariant(metric.status)} size="sm">{metric.currentValue}{metric.unit}</Badge>
                    </div>
                  </Card>
                ))}
              </div>
            </PageSectionCard>

            <PageSectionCard
              title="Governance Management"
              subtitle="Board composition, ethics, conduct, policy governance, whistleblowing, and compliance culture indicators."
              action={<Button variant="outline" disabled={!canCreateReportRecord} title={!canCreateReportRecord ? 'Requires Reports.create permission.' : undefined} onClick={() => openEntry('governance')}>Add Governance Metric</Button>}
            >
              <div style={{ display: 'grid', gap: theme.spacing[2] }}>
                {stateData.governanceMetrics.map((metric) => (
                  <Card key={metric.id} {...targetProps('esg_governance_metric',metric.id)} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{metric.metricName}</div>
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{metric.owner} · {metric.category.replace(/_/g, ' ')}</div>
                      </div>
                      <Badge variant={statusVariant(metric.status)} size="sm">{metric.currentValue}{metric.unit}</Badge>
                    </div>
                  </Card>
                ))}
              </div>
            </PageSectionCard>
          </div>

          <div className="esgPanelGrid esgPanelGridWeighted">
            <DataTableShell
              title="ESG Risk Register"
              subtitle="Climate, environmental, human rights, labor, ethics, reputation, governance, and supply-chain risks mapped into enterprise risk management."
              action={<Button variant="outline" disabled={!canCreateRisk} title={!canCreateRisk ? 'Requires Risks.create permission.' : undefined} onClick={() => openEntry('risk')}>Add ESG Risk</Button>}
            >
              <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
                <colgroup>
                  <col style={{ width: '30%' }} />
                  <col style={{ width: '16%' }} />
                  <col style={{ width: '13%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '15%' }} />
                </colgroup>
                <thead>
                  <tr style={{ textAlign: 'left', fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Risk</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Category</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Severity</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Score</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Owner</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {stateData.risks.map((risk) => (
                    <tr key={risk.id} {...targetProps('esg_risk',risk.id)} style={{ borderTop: `1px solid ${theme.colors.borderLight}` }}>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>
                        {risk.linkedEnterpriseRiskId ? (
                          <button
                            type="button"
                            className="esgRecordLink"
                            onClick={() => navigate(`/risks?record=${encodeURIComponent(risk.linkedEnterpriseRiskId!)}`)}
                            aria-label={`Open canonical Enterprise Risk for ${risk.title}`}
                          >
                            {risk.title}
                          </button>
                        ) : (
                          <span className="esgLegacyRecord">
                            {risk.title}
                            <small>No canonical Enterprise Risk linked</small>
                          </span>
                        )}
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{risk.mitigation}</div>
                      </td>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{risk.category.replace(/_/g, ' ')}</td>
                      <td style={{ padding: theme.spacing[3] }}><Badge variant={risk.severity === 'critical' || risk.severity === 'high' ? 'danger' : 'warning'} size="sm">{risk.severity}</Badge></td>
                      <td style={{ padding: theme.spacing[3] }}><Badge variant={severityVariant(risk.riskScore)} size="sm">{risk.riskScore}</Badge></td>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>{risk.owner}</td>
                      <td style={{ padding: theme.spacing[3] }}>
                        <Badge variant={statusVariant(risk.status as EsgStatus)} size="sm">{risk.status}</Badge>
                        {nextRiskStatuses[risk.status].length ? (
                          <div className="esgRiskActions">
                            <Button variant="outline" size="sm" disabled={Boolean(working) || (!canEditRisk && !canApproveRisk)} title={!canEditRisk && !canApproveRisk ? 'Requires Risks.edit or Risks.approve permission.' : undefined} onClick={() => openRiskReview(risk)}>Review status</Button>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DataTableShell>

            <PageSectionCard
              title="ESG KPI & Target Management"
              subtitle="KPI library, variance management, target ownership, and sustainability commitment tracking."
              action={<Button variant="outline" disabled={!canCreateReportRecord} title={!canCreateReportRecord ? 'Requires Reports.create permission.' : undefined} onClick={() => openEntry('kpi')}>Add KPI</Button>}
            >
              <div style={{ display: 'grid', gap: theme.spacing[2] }}>
                {stateData.kpis.map((kpi) => (
                  <Card key={kpi.id} {...targetProps('esg_kpi',kpi.id)} style={{ padding: theme.spacing[3] }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{kpi.kpiName}</div>
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{kpi.businessUnit} · {kpi.reportingFrequency}</div>
                      </div>
                      <Badge variant={statusVariant(kpi.status)} size="sm">{kpi.actualValue}/{kpi.targetValue}</Badge>
                    </div>
                    <div className="esgIncidentActions">
                      <Button variant="outline" size="sm" disabled={Boolean(working) || !canEditReportRecord} title={!canEditReportRecord ? 'Requires Reports.edit permission.' : undefined} onClick={() => openKpiReview(kpi)}>Record measurement</Button>
                    </div>
                  </Card>
                ))}
                <div style={{ display: 'grid', gap: theme.spacing[2], marginTop: theme.spacing[1] }}>
                  {stateData.targets.map((target) => (
                    <Card key={target.id} {...targetProps('esg_target',target.id)} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                        <div>
                          <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{target.targetName}</div>
                          <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>Due {formatDate(target.dueDate)} · {target.owner}</div>
                        </div>
                        <Badge variant={statusVariant(target.status)} size="sm">{percent((target.currentValue / Math.max(target.targetValue, 1)) * 100)}</Badge>
                      </div>
                      {nextTargetStatus[target.status] ? (
                        <div className="esgIncidentActions">
                          <Button variant="outline" size="sm" disabled={Boolean(working) || !canEditReportRecord} title={!canEditReportRecord ? 'Requires Reports.edit permission.' : undefined} onClick={() => openTargetReview(target)}>
                            Review {nextTargetStatus[target.status]!.replace(/_/g, ' ')}
                          </Button>
                          <Button variant="outline" size="sm" disabled={Boolean(working) || !canEditReportRecord} title={!canEditReportRecord ? 'Requires Reports.edit permission.' : undefined} onClick={() => openTargetMeasurement(target)}>
                            Record observation
                          </Button>
                        </div>
                      ) : (
                        <div className="esgIncidentActions">
                          <Button variant="outline" size="sm" disabled={Boolean(working) || !canEditReportRecord} title={!canEditReportRecord ? 'Requires Reports.edit permission.' : undefined} onClick={() => openTargetMeasurement(target)}>Record observation</Button>
                        </div>
                      )}
                    </Card>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                  <Button variant="outline" disabled={!canEditReportRecord} title={!canEditReportRecord ? 'Requires Reports.edit permission.' : undefined} onClick={() => openEntry('target')}>Add Target</Button>
                </div>
              </div>
            </PageSectionCard>
          </div>

          <div className="esgPanelGrid">
            <DataTableShell
              title="Supplier ESG Management"
              subtitle="Supplier ESG rating, carbon performance, human rights compliance, sustainability practices, and third-party ESG risk."
              action={<Button variant="outline" disabled={!canAssignVendor} title={!canAssignVendor ? 'Requires Vendors.assign permission.' : undefined} onClick={() => openEntry('supplier')}>Add Supplier Review</Button>}
            >
              <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
                <colgroup>
                  <col style={{ width: '25%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '14%' }} />
                  <col style={{ width: '16%' }} />
                  <col style={{ width: '15%' }} />
                  <col style={{ width: '16%' }} />
                </colgroup>
                <thead>
                  <tr style={{ textAlign: 'left', fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Supplier</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>ESG Rating</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Carbon</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Human Rights</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Assessment</th>
                    <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[3]}` }}>Risk</th>
                  </tr>
                </thead>
                <tbody>
                  {stateData.suppliers.map((supplier) => (
                    <tr key={supplier.id} {...targetProps('esg_supplier',supplier.id)} style={{ borderTop: `1px solid ${theme.colors.borderLight}` }}>
                      <td style={{ padding: theme.spacing[3], fontSize: theme.typography.sizes.sm }}>
                        {supplier.vendorId ? (
                          <button
                            type="button"
                            className="esgRecordLink"
                            onClick={() => navigate(`/vendors?record=${encodeURIComponent(supplier.vendorId!)}`)}
                            aria-label={`Open canonical supplier record for ${supplier.supplierName}`}
                          >
                            {supplier.supplierName}
                          </button>
                        ) : (
                          <span className="esgLegacyRecord" title="This historical review predates canonical supplier linking.">
                            {supplier.supplierName}
                            <small>Canonical supplier link unavailable</small>
                          </span>
                        )}
                      </td>
                      <td style={{ padding: theme.spacing[3] }}><Badge variant={supplier.supplierEsgRating >= 80 ? 'success' : 'warning'} size="sm">{supplier.supplierEsgRating}%</Badge></td>
                      <td style={{ padding: theme.spacing[3] }}><Badge variant={supplier.supplierCarbonScore >= 75 ? 'success' : 'warning'} size="sm">{supplier.supplierCarbonScore}%</Badge></td>
                      <td style={{ padding: theme.spacing[3] }}><Badge variant={statusVariant(supplier.humanRightsCompliance)} size="sm">{supplier.humanRightsCompliance}</Badge></td>
                      <td style={{ padding: theme.spacing[3] }}>
                        <Badge variant={statusVariant(supplier.assessmentStatus)} size="sm">{supplier.assessmentStatus.replace(/_/g, ' ')}</Badge>
                        {nextSupplierAssessment[supplier.assessmentStatus] ? <Button variant="outline" size="sm" disabled={Boolean(working) || !canAssignVendor} title={!canAssignVendor ? 'Requires Vendors.assign permission.' : undefined} onClick={() => openSupplierReview(supplier)}>Review</Button> : null}
                      </td>
                      <td style={{ padding: theme.spacing[3] }}><Badge variant={supplier.supplierRiskLevel === 'high' || supplier.supplierRiskLevel === 'critical' ? 'danger' : 'warning'} size="sm">{supplier.supplierRiskLevel}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DataTableShell>

            <ActivityFeed
              title="ESG Incident & Audit Management"
              subtitle="Environmental incidents, health and safety events, ethics issues, supplier breaches, sustainability audits, findings, and remediation."
              countLabel={`${stateData.incidents.length + stateData.audits.length} records`}
            >
              <div className="esgCanonicalActions" aria-label="Canonical assurance workspaces">
                <Button variant="outline" onClick={() => navigate('/audit-readiness')}>Open Audit Command Center</Button>
                <Button variant="outline" onClick={() => navigate('/evidence')}>Open Evidence Register</Button>
              </div>
              {stateData.incidents.map((incident) => (
                <Card key={incident.id} {...targetProps('esg_incident',incident.id)} style={{ padding: theme.spacing[3] }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{incident.title}</div>
                      <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{formatDate(incident.occurredAt)} · {incident.owner}</div>
                    </div>
                    <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                      <Badge variant={incident.severity === 'high' || incident.severity === 'critical' ? 'danger' : 'warning'} size="sm">{incident.severity}</Badge>
                      <Badge variant={statusVariant(incident.status as EsgStatus)} size="sm">{incident.status}</Badge>
                    </div>
                  </div>
                  <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{incident.summary}</div>
                  {nextIncidentStatus[incident.status] ? (
                    <div className="esgIncidentActions">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={Boolean(working) || !canEditAudit}
                        title={!canEditAudit ? 'Requires Audits.edit permission.' : undefined}
                        onClick={() => openIncidentReview(incident)}
                      >
                        Review {nextIncidentStatus[incident.status]!.replace(/_/g, ' ')}
                      </Button>
                    </div>
                  ) : null}
                </Card>
              ))}
              {stateData.audits.map((audit) => (
                <Card key={audit.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{audit.auditName}</div>
                      <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{audit.auditType} · due {formatDate(audit.dueDate)}</div>
                    </div>
                    <Badge variant={statusVariant(audit.status as EsgStatus)} size="sm">{audit.findingsCount} findings</Badge>
                  </div>
                </Card>
              ))}
            </ActivityFeed>
          </div>

          <div className="esgPanelGrid">
            <PageSectionCard
              title="ESG Compliance Engine"
              subtitle="Framework coverage, control coverage, evidence coverage, assessment coverage, supplier coverage, and policy coverage."
              action={<Badge variant={stateData.summary.complianceStatus >= 80 ? 'success' : 'warning'} size="sm">{stateData.summary.complianceStatus}% readiness</Badge>}
            >
              <div style={{ display: 'grid', gap: theme.spacing[2] }}>
                {stateData.compliancePrograms.map((program) => (
                  <Card key={program.id} style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{program.frameworkName}</div>
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{program.gapCount} gaps · target {program.targetScore}%</div>
                      </div>
                      <Badge variant={statusVariant(program.status as EsgStatus)} size="sm">{program.score}%</Badge>
                    </div>
                    <div className="esgCoverageGrid" style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
                      <div>Controls {program.controlCoveragePercent}%</div>
                      <div>Evidence {program.evidenceCoveragePercent}%</div>
                      <div>Assessments {program.assessmentCoveragePercent}%</div>
                      <div>Suppliers {program.supplierCoveragePercent}%</div>
                      <div>Policies {program.policyCoveragePercent}%</div>
                    </div>
                  </Card>
                ))}
              </div>
            </PageSectionCard>

            <PageSectionCard
              title="ESG Reporting & Maturity"
              subtitle="Generate factual internal snapshots. Governed approval, scheduling and distribution remain in the canonical Reporting Center."
              action={<Badge variant="default" size="sm">{stateData.maturity.level}</Badge>}
            >
              <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap', marginBottom: theme.spacing[3] }}>
                <Button variant="outline" onClick={() => void handleAction('report-esg', async () => { await generateReport('esg_report'); })} disabled={!canExportReport || Boolean(working)} title={!canExportReport ? 'Requires Reports.export permission.' : undefined}>ESG Report</Button>
                <Button variant="outline" onClick={() => void handleAction('report-issb', async () => { await generateReport('issb_report'); })} disabled={!canExportReport || Boolean(working)} title={!canExportReport ? 'Requires Reports.export permission.' : undefined}>ISSB Report</Button>
                <Button variant="outline" onClick={() => void handleAction('report-gri', async () => { await generateReport('gri_report'); })} disabled={!canExportReport || Boolean(working)} title={!canExportReport ? 'Requires Reports.export permission.' : undefined}>GRI Report</Button>
                <Button variant="outline" onClick={() => void handleAction('report-supplier', async () => { await generateReport('supplier_esg_report'); })} disabled={!canExportReport || Boolean(working)} title={!canExportReport ? 'Requires Reports.export permission.' : undefined}>Supplier ESG Report</Button>
                <Button variant="outline" onClick={() => navigate('/reports')} disabled={Boolean(working)}>Open Reporting Center</Button>
                <Button variant="outline" onClick={() => { if(canApproveReportRecord)setMaturityReviewOpen(true); }} disabled={!canApproveReportRecord || Boolean(working)} title={!canApproveReportRecord ? 'Requires Reports.approve permission.' : undefined}>Record maturity assessment</Button>
              </div>
              <Card
                {...(stateData.maturity.latestAssessment ? targetProps('esg_maturity_assessment', stateData.maturity.latestAssessment.id) : {})}
                style={{ padding: theme.spacing[3], backgroundColor: theme.colors.surfaceHover }}
              >
                <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>
                  {stateData.maturity.latestAssessment ? `${stateData.maturity.level} maturity · ${stateData.maturity.score}/100` : 'Maturity assessment unavailable'}
                </div>
                {stateData.maturity.latestAssessment ? <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
                  Assessed by {stateData.maturity.latestAssessment.assessedByEmail} · {formatDate(stateData.maturity.latestAssessment.assessedAt)}. This is a reviewed assessment, not an inferred score.
                </div> : null}
                <div style={{ marginTop: theme.spacing[2], display: 'grid', gap: theme.spacing[1] }}>
                  {stateData.maturity.strengths.map((strength) => (
                    <div key={strength} style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{strength}</div>
                  ))}
                </div>
                {stateData.maturity.priorities.length ? <div style={{ marginTop: theme.spacing[2], display: 'grid', gap: theme.spacing[1] }}>
                  <strong style={{ fontSize: theme.typography.sizes.sm }}>Priorities</strong>
                  {stateData.maturity.priorities.map((priority) => <div key={priority} style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{priority}</div>)}
                </div> : null}
              </Card>
              <div style={{ marginTop: theme.spacing[3], display: 'grid', gap: theme.spacing[2] }}>
                {stateData.reports.map((report) => (
                  <Card key={report.id} {...targetProps('esg_report',report.id)} style={{ padding: theme.spacing[3] }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{report.title}</div>
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{report.generatedBy} · {formatDate(report.generatedAt)}</div>
                        <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>Internal ESG snapshot only. This record does not prove review, approval or distribution.</div>
                      </div>
                      <Badge variant="default" size="sm">{report.status === 'generated' ? 'Generated snapshot' : 'Legacy status unverified'}</Badge>
                    </div>
                  </Card>
                ))}
              </div>
            </PageSectionCard>
          </div>
        </>
      ) : (
        <EmptyStatePanel
          eyebrow="ESG"
          title="No ESG program data available"
          description="No persisted environmental, social, governance, carbon, supplier, or reporting records are available in this workspace."
          actions={<Button variant="primary" disabled={!canCreateReportRecord} title={!canCreateReportRecord ? 'Requires Reports.create permission.' : undefined} onClick={() => openEntry('environmental')}>Add first environmental metric</Button>}
        />
      )}
      <EsgEntryModal key={`${activeWorkspaceId}-${entryKind || 'closed'}`} kind={entryKind} allowed={entryKind ? entryPermission(entryKind).allowed : true} permissionMessage={entryKind ? entryPermission(entryKind).message : undefined} onClose={() => setEntryKind(null)} onSaved={handleEntrySaved} />
      <Modal
        isOpen={maturityReviewOpen}
        onClose={() => { if (!working) setMaturityReviewOpen(false); }}
        title="Record governed ESG maturity assessment"
        footer={<>
          <Button variant="outline" disabled={Boolean(working)} onClick={() => setMaturityReviewOpen(false)}>Cancel</Button>
          <Button
            disabled={!canApproveReportRecord || Boolean(working) || !maturityAcknowledged || !maturityScore || maturityRationale.trim().length < 10 || maturityStrengths.trim().length < 3 || maturityPriorities.trim().length < 3}
            title={!canApproveReportRecord ? 'Requires Reports.approve permission.' : undefined}
            onClick={() => void handleAction('maturity-assessment', async () => {
              if (!canApproveReportRecord) throw new Error('Reports.approve permission is required to record ESG maturity assessments.');
              await recordEsgMaturityAssessment({
                level: maturityLevel,
                score: Number(maturityScore),
                strengths: maturityStrengths.split('\n').map((item) => item.trim()).filter(Boolean),
                priorities: maturityPriorities.split('\n').map((item) => item.trim()).filter(Boolean),
                rationale: maturityRationale,
                acknowledged: maturityAcknowledged,
              });
              setMaturityReviewOpen(false);
              setMaturityScore(''); setMaturityStrengths(''); setMaturityPriorities(''); setMaturityRationale(''); setMaturityAcknowledged(false);
              setFeedback('Governed ESG maturity assessment recorded.');
            })}
          >{working === 'maturity-assessment' ? 'Recording...' : 'Record assessment'}</Button>
        </>}
      >
        <div className="esgIncidentReview">
          <p>Record a reviewed point-in-time assessment. LAFLO will not infer this level or score from operational metrics.</p>
          <label htmlFor="esg-maturity-level">Reviewed maturity level</label>
          <select id="esg-maturity-level" value={maturityLevel} disabled={Boolean(working)} onChange={(event) => setMaturityLevel(event.target.value as EsgMaturityLevel)}>
            {maturityLevels.map((level) => <option key={level.value} value={level.value}>{level.label}</option>)}
          </select>
          <label htmlFor="esg-maturity-score">Reviewed score (0-100)</label>
          <input id="esg-maturity-score" type="number" min="0" max="100" step="1" required disabled={Boolean(working)} value={maturityScore} onChange={(event) => setMaturityScore(event.target.value)} />
          <label htmlFor="esg-maturity-strengths">Strengths (one reviewed item per line)</label>
          <textarea id="esg-maturity-strengths" required minLength={3} maxLength={5000} disabled={Boolean(working)} value={maturityStrengths} onChange={(event) => setMaturityStrengths(event.target.value)} />
          <label htmlFor="esg-maturity-priorities">Priorities (one reviewed item per line)</label>
          <textarea id="esg-maturity-priorities" required minLength={3} maxLength={5000} disabled={Boolean(working)} value={maturityPriorities} onChange={(event) => setMaturityPriorities(event.target.value)} />
          <label htmlFor="esg-maturity-rationale">Assessment rationale and source context</label>
          <textarea id="esg-maturity-rationale" required minLength={10} maxLength={2000} disabled={Boolean(working)} value={maturityRationale} onChange={(event) => setMaturityRationale(event.target.value)} />
          <label className="esgIncidentAcknowledge"><input type="checkbox" checked={maturityAcknowledged} disabled={Boolean(working)} onChange={(event) => setMaturityAcknowledged(event.target.checked)} />I reviewed the maturity level, score, strengths, priorities and source context.</label>
          {state?.maturity.assessmentHistory.length ? <section className="esgIncidentHistory" aria-live="polite"><h3>Assessment history</h3>
            {state.maturity.assessmentHistory.map((assessment) => <article key={assessment.id} {...targetProps('esg_maturity_assessment', assessment.id)}><strong>{assessment.level} · {assessment.score}/100</strong><span>{assessment.assessedByEmail} · {formatDate(assessment.assessedAt)}</span><p>{assessment.rationale}</p></article>)}
          </section> : <p>No prior governed maturity assessments are recorded.</p>}
        </div>
      </Modal>
      <Modal
        isOpen={Boolean(riskReview)}
        onClose={closeRiskReview}
        title="Review ESG Risk lifecycle change"
        footer={(
          <>
            <Button variant="outline" disabled={Boolean(working)} onClick={closeRiskReview}>Cancel</Button>
            <Button
              disabled={Boolean(working) || !riskNextStatus || (riskNextStatus === 'accepted' ? !canApproveRisk : !canEditRisk) || !riskAcknowledged || riskRationale.trim().length < 10}
              title={riskNextStatus === 'accepted' ? (!canApproveRisk ? 'Requires Risks.approve permission.' : undefined) : (!canEditRisk ? 'Requires Risks.edit permission.' : undefined)}
              onClick={() => void submitRiskTransition()}
            >
              {working ? 'Saving...' : `Confirm ${riskNextStatus ? riskNextStatus.replace(/_/g, ' ') : 'decision'}`}
            </Button>
          </>
        )}
      >
        {riskReview ? (
          <div className="esgIncidentReview">
            <p>Confirm the exact ESG Risk and permitted lifecycle decision before saving.</p>
            <dl>
              <dt>ESG Risk</dt><dd>{riskReview.title}</dd>
              <dt>Current status</dt><dd>{riskReview.status}</dd>
            </dl>
            <label htmlFor="esg-risk-next-status">Proposed status</label>
            <select
              id="esg-risk-next-status"
              value={riskNextStatus}
              disabled={Boolean(working)}
              onChange={(event) => setRiskNextStatus(event.target.value as EsgRiskRecord['status'])}
            >
              {nextRiskStatuses[riskReview.status].map((status) => <option key={status} value={status}>{status.replace(/_/g, ' ')}</option>)}
            </select>
            <label htmlFor="esg-risk-rationale">Decision rationale</label>
            <textarea
              id="esg-risk-rationale"
              value={riskRationale}
              minLength={10}
              maxLength={2000}
              required
              disabled={Boolean(working)}
              onChange={(event) => setRiskRationale(event.target.value)}
              placeholder="Describe the reviewed assessment, treatment, acceptance or closure decision."
            />
            <label className="esgIncidentAcknowledge">
              <input type="checkbox" checked={riskAcknowledged} disabled={Boolean(working)} onChange={(event) => setRiskAcknowledged(event.target.checked)} />
              I reviewed the ESG Risk, current state and proposed lifecycle decision.
            </label>
            <section className="esgIncidentHistory" aria-live="polite">
              <h3>Lifecycle history</h3>
              {riskHistoryState === 'loading' ? <p>Loading recorded decisions...</p> : null}
              {riskHistoryState === 'error' ? <p>Lifecycle history is temporarily unavailable. No decision history is inferred.</p> : null}
              {riskHistoryState === 'ready' && riskHistory.length === 0 ? <p>No lifecycle decision has been recorded yet.</p> : null}
              {riskHistory.map((event) => (
                <article key={event.id}>
                  <strong>{event.previousStatus} to {event.newStatus}</strong>
                  <span>{formatDate(event.createdAt)}</span>
                  <p>{event.rationale}</p>
                </article>
              ))}
            </section>
          </div>
        ) : null}
      </Modal>
      <Modal
        isOpen={Boolean(kpiReview)}
        onClose={closeKpiReview}
        title="Record ESG KPI measurement"
        footer={(
          <>
            <Button variant="outline" disabled={Boolean(working)} onClick={closeKpiReview}>Cancel</Button>
            <Button
              disabled={!canEditReportRecord || Boolean(working) || !kpiAcknowledged || !Number.isFinite(Number(kpiActualValue)) || Number(kpiActualValue) < 0 || kpiRationale.trim().length < 10}
              title={!canEditReportRecord ? 'Requires Reports.edit permission.' : undefined}
              onClick={() => void submitKpiMeasurement()}
            >
              {working ? 'Saving...' : 'Record measurement'}
            </Button>
          </>
        )}
      >
        {kpiReview ? (
          <div className="esgIncidentReview">
            <p>Record a reviewed observation. LAFLO does not infer this value from live monitoring.</p>
            <dl>
              <dt>KPI</dt><dd>{kpiReview.kpiName}</dd>
              <dt>Target</dt><dd>{kpiReview.targetValue}</dd>
              <dt>Current actual</dt><dd>{kpiReview.actualValue}</dd>
            </dl>
            <label htmlFor="esg-kpi-actual">Observed actual value</label>
            <input id="esg-kpi-actual" type="number" min="0" step="any" required disabled={Boolean(working)} value={kpiActualValue} onChange={(event) => setKpiActualValue(event.target.value)} />
            <label htmlFor="esg-kpi-trend">Reviewed trend</label>
            <select id="esg-kpi-trend" value={kpiTrend} disabled={Boolean(working)} onChange={(event) => setKpiTrend(event.target.value as EsgTrend)}>
              <option value="up">Improving</option><option value="flat">Stable</option><option value="down">Reducing</option>
            </select>
            <label htmlFor="esg-kpi-status">Reviewed posture</label>
            <select id="esg-kpi-status" value={kpiStatus} disabled={Boolean(working)} onChange={(event) => setKpiStatus(event.target.value as EsgKpiRecord['status'])}>
              <option value="healthy">Healthy</option><option value="watch">Watch</option><option value="critical">Critical</option>
            </select>
            <label htmlFor="esg-kpi-rationale">Measurement rationale and source context</label>
            <textarea id="esg-kpi-rationale" minLength={10} maxLength={2000} required disabled={Boolean(working)} value={kpiRationale} onChange={(event) => setKpiRationale(event.target.value)} placeholder="Describe the observation and reviewed source context." />
            <label className="esgIncidentAcknowledge">
              <input type="checkbox" checked={kpiAcknowledged} disabled={Boolean(working)} onChange={(event) => setKpiAcknowledged(event.target.checked)} />
              I reviewed the observed value, trend, posture and source context.
            </label>
            <section className="esgIncidentHistory" aria-live="polite">
              <h3>Measurement history</h3>
              {kpiHistoryState === 'loading' ? <p>Loading recorded measurements...</p> : null}
              {kpiHistoryState === 'error' ? <p>Measurement history is temporarily unavailable. No history is inferred.</p> : null}
              {kpiHistoryState === 'ready' && kpiHistory.length === 0 ? <p>No later measurement has been recorded yet.</p> : null}
              {kpiHistory.map((event) => (
                <article key={event.id}>
                  <strong>{event.previousActualValue} to {event.actualValue} · {event.status}</strong>
                  <span>{formatDate(event.createdAt)}</span>
                  <p>{event.rationale}</p>
                </article>
              ))}
            </section>
          </div>
        ) : null}
      </Modal>
      <Modal
        isOpen={Boolean(supplierReview)}
        onClose={closeSupplierReview}
        title="Review Supplier ESG assessment"
        footer={<><Button variant="outline" disabled={Boolean(working)} onClick={closeSupplierReview}>Cancel</Button><Button disabled={!canAssignVendor || Boolean(working) || !supplierAcknowledged || supplierRationale.trim().length < 10} title={!canAssignVendor ? 'Requires Vendors.assign permission.' : undefined} onClick={() => void submitSupplierTransition()}>{working ? 'Saving...' : `Confirm ${supplierReview ? nextSupplierAssessment[supplierReview.assessmentStatus]?.replace(/_/g, ' ') : ''}`}</Button></>}
      >
        {supplierReview ? <div className="esgIncidentReview">
          <p>Confirm the exact canonical Supplier review and forward-only assessment decision.</p>
          <dl><dt>Supplier</dt><dd>{supplierReview.supplierName}</dd><dt>Current status</dt><dd>{supplierReview.assessmentStatus}</dd><dt>Proposed status</dt><dd>{nextSupplierAssessment[supplierReview.assessmentStatus]?.replace(/_/g, ' ')}</dd></dl>
          <label htmlFor="esg-supplier-rationale">Decision rationale</label>
          <textarea id="esg-supplier-rationale" minLength={10} maxLength={2000} required disabled={Boolean(working)} value={supplierRationale} onChange={(event) => setSupplierRationale(event.target.value)} placeholder="Describe the reviewed assessment decision." />
          <label className="esgIncidentAcknowledge"><input type="checkbox" checked={supplierAcknowledged} disabled={Boolean(working)} onChange={(event) => setSupplierAcknowledged(event.target.checked)} />I reviewed the Supplier, posture and proposed assessment decision.</label>
          <section className="esgIncidentHistory" aria-live="polite"><h3>Assessment history</h3>
            {supplierHistoryState === 'loading' ? <p>Loading recorded decisions...</p> : null}
            {supplierHistoryState === 'error' ? <p>Assessment history is temporarily unavailable. No history is inferred.</p> : null}
            {supplierHistoryState === 'ready' && supplierHistory.length === 0 ? <p>No assessment decision has been recorded yet.</p> : null}
            {supplierHistory.map((event) => <article key={event.id}><strong>{event.previousStatus} to {event.newStatus}</strong><span>{formatDate(event.createdAt)}</span><p>{event.rationale}</p></article>)}
          </section>
        </div> : null}
      </Modal>
      <Modal
        isOpen={Boolean(targetMeasurementReview)}
        onClose={closeTargetMeasurement}
        title="Record ESG target observation"
        footer={(
          <>
            <Button variant="outline" disabled={Boolean(working)} onClick={closeTargetMeasurement}>Cancel</Button>
            <Button
              disabled={!canEditReportRecord || Boolean(working) || !targetMeasurementAcknowledged || !Number.isFinite(Number(targetCurrentValue)) || Number(targetCurrentValue) < 0 || targetMeasurementRationale.trim().length < 10}
              title={!canEditReportRecord ? 'Requires Reports.edit permission.' : undefined}
              onClick={() => void submitTargetMeasurement()}
            >
              {working ? 'Saving...' : 'Record observation'}
            </Button>
          </>
        )}
      >
        {targetMeasurementReview ? (
          <div className="esgIncidentReview">
            <p>Record a reviewed target observation. LAFLO does not infer this value from live monitoring.</p>
            <dl>
              <dt>Target</dt><dd>{targetMeasurementReview.targetName}</dd>
              <dt>Target value</dt><dd>{targetMeasurementReview.targetValue}</dd>
              <dt>Current value</dt><dd>{targetMeasurementReview.currentValue}</dd>
            </dl>
            <label htmlFor="esg-target-current-value">Observed current value</label>
            <input id="esg-target-current-value" type="number" min="0" step="any" required disabled={Boolean(working)} value={targetCurrentValue} onChange={(event) => setTargetCurrentValue(event.target.value)} />
            <label htmlFor="esg-target-measurement-rationale">Observation rationale and source context</label>
            <textarea id="esg-target-measurement-rationale" minLength={10} maxLength={2000} required disabled={Boolean(working)} value={targetMeasurementRationale} onChange={(event) => setTargetMeasurementRationale(event.target.value)} placeholder="Describe the observation and reviewed source context." />
            <label className="esgIncidentAcknowledge">
              <input type="checkbox" checked={targetMeasurementAcknowledged} disabled={Boolean(working)} onChange={(event) => setTargetMeasurementAcknowledged(event.target.checked)} />
              I reviewed the observed value and its source context.
            </label>
            <section className="esgIncidentHistory" aria-live="polite">
              <h3>Observation history</h3>
              {targetMeasurementsState === 'loading' ? <p>Loading recorded observations...</p> : null}
              {targetMeasurementsState === 'error' ? <p>Observation history is temporarily unavailable. No history is inferred.</p> : null}
              {targetMeasurementsState === 'ready' && targetMeasurements.length === 0 ? <p>No later observation has been recorded yet.</p> : null}
              {targetMeasurements.map((event) => (
                <article key={event.id}>
                  <strong>{event.previousCurrentValue} to {event.currentValue}</strong>
                  <span>{formatDate(event.createdAt)}</span>
                  <p>{event.rationale}</p>
                </article>
              ))}
            </section>
          </div>
        ) : null}
      </Modal>
      <Modal
        isOpen={Boolean(targetReview)}
        onClose={closeTargetReview}
        title="Review ESG target progress"
        footer={(
          <>
            <Button variant="outline" disabled={Boolean(working)} onClick={closeTargetReview}>Cancel</Button>
            <Button
              disabled={!canEditReportRecord || Boolean(working) || !targetAcknowledged || targetRationale.trim().length < 10}
              title={!canEditReportRecord ? 'Requires Reports.edit permission.' : undefined}
              onClick={() => void submitTargetTransition()}
            >
              {working ? 'Saving...' : `Confirm ${targetReview ? nextTargetStatus[targetReview.status]?.replace(/_/g, ' ') : ''}`}
            </Button>
          </>
        )}
      >
        {targetReview ? (
          <div className="esgIncidentReview">
            <p>Confirm the exact target and forward-only progress decision before saving.</p>
            <dl>
              <dt>Target</dt><dd>{targetReview.targetName}</dd>
              <dt>Current status</dt><dd>{targetReview.status}</dd>
              <dt>Proposed status</dt><dd>{nextTargetStatus[targetReview.status]?.replace(/_/g, ' ')}</dd>
            </dl>
            <label htmlFor="esg-target-rationale">Decision rationale</label>
            <textarea
              id="esg-target-rationale"
              value={targetRationale}
              minLength={10}
              maxLength={2000}
              required
              disabled={Boolean(working)}
              onChange={(event) => setTargetRationale(event.target.value)}
              placeholder="Describe the reviewed start or completion decision."
            />
            <label className="esgIncidentAcknowledge">
              <input type="checkbox" checked={targetAcknowledged} disabled={Boolean(working)} onChange={(event) => setTargetAcknowledged(event.target.checked)} />
              I reviewed the target, current state and proposed progress decision.
            </label>
            <section className="esgIncidentHistory" aria-live="polite">
              <h3>Progress history</h3>
              {targetHistoryState === 'loading' ? <p>Loading recorded decisions...</p> : null}
              {targetHistoryState === 'error' ? <p>Progress history is temporarily unavailable. No decision history is inferred.</p> : null}
              {targetHistoryState === 'ready' && targetHistory.length === 0 ? <p>No progress decision has been recorded yet.</p> : null}
              {targetHistory.map((event) => (
                <article key={event.id}>
                  <strong>{event.previousStatus} to {event.newStatus}</strong>
                  <span>{formatDate(event.createdAt)}</span>
                  <p>{event.rationale}</p>
                </article>
              ))}
            </section>
          </div>
        ) : null}
      </Modal>
      <Modal
        isOpen={Boolean(incidentReview)}
        onClose={closeIncidentReview}
        title="Review ESG incident lifecycle change"
        footer={(
          <>
            <Button variant="outline" disabled={Boolean(working)} onClick={closeIncidentReview}>Cancel</Button>
            <Button
              disabled={!canEditAudit || Boolean(working) || !incidentAcknowledged || incidentRationale.trim().length < 10}
              title={!canEditAudit ? 'Requires Audits.edit permission.' : undefined}
              onClick={() => void submitIncidentTransition()}
            >
              {working ? 'Saving...' : `Confirm ${incidentReview ? nextIncidentStatus[incidentReview.status]?.replace(/_/g, ' ') : ''}`}
            </Button>
          </>
        )}
      >
        {incidentReview ? (
          <div className="esgIncidentReview">
            <p>Confirm the exact incident and forward-only lifecycle change before saving.</p>
            <dl>
              <dt>Incident</dt><dd>{incidentReview.title}</dd>
              <dt>Current status</dt><dd>{incidentReview.status}</dd>
              <dt>Proposed status</dt><dd>{nextIncidentStatus[incidentReview.status]?.replace(/_/g, ' ')}</dd>
            </dl>
            <label htmlFor="esg-incident-rationale">Decision rationale</label>
            <textarea
              id="esg-incident-rationale"
              value={incidentRationale}
              minLength={10}
              maxLength={2000}
              required
              disabled={Boolean(working)}
              onChange={(event) => setIncidentRationale(event.target.value)}
              placeholder="Describe the reviewed investigation or remediation outcome."
            />
            <label className="esgIncidentAcknowledge">
              <input type="checkbox" checked={incidentAcknowledged} disabled={Boolean(working)} onChange={(event) => setIncidentAcknowledged(event.target.checked)} />
              I reviewed the incident, current state and proposed lifecycle change.
            </label>
            <section className="esgIncidentHistory" aria-live="polite">
              <h3>Lifecycle history</h3>
              {incidentHistoryState === 'loading' ? <p>Loading recorded transitions...</p> : null}
              {incidentHistoryState === 'error' ? <p>Lifecycle history is temporarily unavailable. No transition history is inferred.</p> : null}
              {incidentHistoryState === 'ready' && incidentHistory.length === 0 ? <p>No lifecycle transition has been recorded yet.</p> : null}
              {incidentHistory.map((event) => (
                <article key={event.id}>
                  <strong>{event.previousStatus} to {event.newStatus}</strong>
                  <span>{formatDate(event.createdAt)}</span>
                  <p>{event.rationale}</p>
                </article>
              ))}
            </section>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default EsgManagement;
