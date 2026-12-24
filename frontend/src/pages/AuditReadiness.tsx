import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  DataTableShell,
  EmptyStatePanel,
  Modal,
  PageHeader,
  PageSectionCard,
  PageToolbar,
  SummaryMetricStrip,
  AuditEntryModal,
} from '../components';
import {
  apiCall,
  createAuditCorrectiveAction,
  createAuditEngagement,
  createAuditEvidenceRequest,
  createAuditFinding,
  createAuditPlanItem,
  createAuditRecommendation,
  createAuditTest,
  decideAuditTest,
  createAuditWorkpaper,
  decideAuditWorkpaper,
  decideAuditActionVerification,
  decideAuditEvidenceRequest,
  fetchAuditEvidenceRequestHistory,
  fetchAuditManagementState,
  fetchAuditTestHistory,
  fetchAuditWorkpaperHistory,
  submitAuditWorkpaper,
  submitAuditTest,
  submitAuditActionForVerification,
  submitAuditEvidenceRequest,
} from '../lib/api';
import type { AuditEntryKind } from '../components/AuditEntryModal';
import { useWorkspace } from '../context/WorkspaceContext';
import { useAuth } from '../context/AuthContext';
import { getAuditAssuranceReadiness } from '../services/continuousAssurance/continuousAssurance';
import { theme } from '../theme';
import type {
  AnnualAuditPlanItem,
  AuditEngagementRecord,
  AuditEvidenceRequestReviewEvent,
  AuditFindingRecord,
  AuditManagementState,
  AuditPriority,
  AuditRecommendationRecord,
  AuditStatus,
  AuditTestRecord,
  AuditTestReviewEvent,
  AuditWorkpaperRecord,
  AuditWorkpaperReviewEvent,
} from '../types/auditManagement';
import type { ApiResponse, EvidenceItem } from '../types/evidence';
import { FrameworkAssessmentScopePanel } from '../components/FrameworkAssessmentScopePanel';
import { AppliedQueryFilter } from '../components/AppliedQueryFilter';
import { updateQueryFilters } from '../lib/queryFilters';

const pageStyle = {
  maxWidth: 1400,
  margin: '0 auto',
  display: 'grid',
  gap: theme.spacing[5],
  overflowX: 'hidden' as const,
};

const cellClampStyle = {
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap' as const,
};

const statusBadge: Record<AuditStatus, 'default' | 'warning' | 'danger' | 'success'> = {
  planned: 'default',
  scoping: 'warning',
  fieldwork: 'warning',
  reporting: 'default',
  follow_up: 'warning',
  completed: 'success',
  cancelled: 'danger',
};

const priorityBadge: Record<AuditPriority, 'default' | 'warning' | 'danger' | 'success'> = {
  low: 'success',
  medium: 'default',
  high: 'warning',
  critical: 'danger',
};

type DirectAuditRecordType = 'audit_plan_item' | 'audit_engagement' | 'audit_workpaper' | 'audit_test' | 'audit_finding' | 'audit_recommendation';
const directAuditRecordTypes: DirectAuditRecordType[] = ['audit_plan_item','audit_engagement','audit_workpaper','audit_test','audit_finding','audit_recommendation'];

interface DirectAuditRecord {
  id: string;
  type: DirectAuditRecordType;
  title: string;
  details: Array<{ label: string; value: string | number }>;
}

function formatDate(value?: string | null) {
  return value ? new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Not scheduled';
}

function MiniBarList({ items, percentage = false }: { items: Array<{ label: string; value: number | null }>; percentage?: boolean }) {
  const numericValues = items.flatMap((item) => item.value == null ? [] : [item.value]);
  const maxValue = percentage ? 100 : Math.max(...numericValues, 1);
  return (
    <div style={{ display: 'grid', gap: theme.spacing[2] }}>
      {items.map((item) => (
        <div key={item.label} style={{ display: 'grid', gap: theme.spacing[1] }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], fontSize: theme.typography.sizes.sm }}>
            <span style={{ color: theme.colors.text.main }}>{item.label}</span>
            <span style={{ color: theme.colors.text.secondary }}>{item.value == null ? 'Not available' : `${item.value}${percentage ? '%' : ''}`}</span>
          </div>
          <div style={{ width: '100%', height: 8, borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.surfaceHover, overflow: 'hidden' }}>
            <div style={{ width: `${item.value == null ? 0 : (item.value / maxValue) * 100}%`, height: '100%', backgroundColor: theme.colors.primary }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function AuditEvidenceSelector({ value, onChange, disabled }: { value: string[]; onChange: (value: string[]) => void; disabled: boolean }) {
  const { currentWorkspace } = useWorkspace();
  const [items, setItems] = useState<EvidenceItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestSequence = useRef(0);
  useEffect(() => {
    const sequence = ++requestSequence.current;
    const workspaceId = currentWorkspace.id;
    void apiCall<ApiResponse<EvidenceItem[]>>('/api/v1/evidence').then(result => {
      if (sequence !== requestSequence.current || workspaceId !== currentWorkspace.id) return;
      if (result.error) throw new Error(result.error.message);
      setItems(result.data || []);
    }).catch(cause => {
      if (sequence === requestSequence.current && workspaceId === currentWorkspace.id) setError(cause instanceof Error ? cause.message : 'Evidence metadata could not be loaded.');
    }).finally(() => {
      if (sequence === requestSequence.current && workspaceId === currentWorkspace.id) setLoading(false);
    });
    return () => { requestSequence.current += 1; };
  }, [currentWorkspace.id]);
  const query = search.trim().toLowerCase();
  const visible = items.filter(item => !query || `${item.name} ${item.type} ${item.collectedBy} ${item.reviewStatus || ''}`.toLowerCase().includes(query));
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter(item => item !== id) : [...value, id]);
  return <div style={{display:'grid',gap:theme.spacing[2]}}><strong>Supporting evidence metadata</strong><span style={{fontSize:theme.typography.sizes.xs,color:theme.colors.text.secondary}}>Select existing workspace evidence. Metadata does not prove that a binary attachment is stored.</span><input aria-label="Search supporting evidence" value={search} onChange={event=>setSearch(event.target.value)} disabled={disabled||loading||Boolean(error)} placeholder="Search name, type, collector or review status"/>{loading?<span role="status">Loading evidence metadata...</span>:error?<div role="alert" style={{color:theme.colors.semantic.danger}}>{error}</div>:visible.length?<div style={{display:'grid',gap:theme.spacing[2],maxHeight:220,overflowY:'auto',padding:theme.spacing[2],border:`1px solid ${theme.colors.border}`,borderRadius:theme.borderRadius.md}}>{visible.map(item=><label key={item.id} style={{display:'flex',gap:theme.spacing[2],alignItems:'flex-start'}}><input type="checkbox" checked={value.includes(item.id)} onChange={()=>toggle(item.id)} /><span><strong>{item.name}</strong><br/><small>{item.type} · {item.reviewStatus||'not reviewed'} · {item.attachmentStatus==='stored'?'stored attachment':'metadata/reference only'}</small></span></label>)}</div>:<span>No matching evidence metadata is available.</span>}</div>;
}

export function AuditReadiness() {
  const [searchParams, setSearchParams] = useSearchParams();
  const typeFilter = searchParams.get('type') === 'audit-blocker' ? 'audit-blocker' : null;
  const requestFilter = searchParams.get('request');
  const actionFilter = searchParams.get('action');
  const requestedRecordType = searchParams.get('recordType');
  const directRecordType = directAuditRecordTypes.includes(requestedRecordType as DirectAuditRecordType) ? requestedRecordType as DirectAuditRecordType : null;
  const directRecordId = searchParams.get('record');
  const blockerMode = Boolean(typeFilter);
  const { workspaceId } = useWorkspace();
  const { hasPermission, user } = useAuth();
  const canCreateAudit = hasPermission('Audits', 'create');
  const canEditAudit = hasPermission('Audits', 'edit');
  const canApproveAudit = hasPermission('Audits', 'approve');
  const activeWorkspaceId=workspaceId||'';
  const [state, setState] = useState<AuditManagementState | null>(null);
  const [stateWorkspaceId, setStateWorkspaceId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const stateRequestSequence=useRef(0);
  const currentWorkspaceIdRef=useRef(activeWorkspaceId);
  currentWorkspaceIdRef.current=activeWorkspaceId;
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedActionId,setSelectedActionId]=useState<string|null>(actionFilter);
  const [verificationEvidence,setVerificationEvidence]=useState<string[]>([]);
  const [verificationComments,setVerificationComments]=useState('');
  const [entryKind,setEntryKind]=useState<AuditEntryKind|null>(null);
  const [workpaperReviewAction,setWorkpaperReviewAction]=useState<'submit'|'approved'|'rejected'|null>(null);
  const [workpaperReviewRationale,setWorkpaperReviewRationale]=useState('');
  const [workpaperReviewAcknowledged,setWorkpaperReviewAcknowledged]=useState(false);
  const [workpaperReviewHistory,setWorkpaperReviewHistory]=useState<AuditWorkpaperReviewEvent[]>([]);
  const [workpaperHistoryLoading,setWorkpaperHistoryLoading]=useState(false);
  const workpaperReviewSequence=useRef(0);
  const [testReviewAction,setTestReviewAction]=useState<'submit'|'approved'|'rejected'|null>(null);
  const [testResult,setTestResult]=useState<'pass'|'fail'|'exception'|'observation'>('pass');
  const [testConclusion,setTestConclusion]=useState('');
  const [testReviewRationale,setTestReviewRationale]=useState('');
  const [testReviewAcknowledged,setTestReviewAcknowledged]=useState(false);
  const [testReviewHistory,setTestReviewHistory]=useState<AuditTestReviewEvent[]>([]);
  const [testHistoryLoading,setTestHistoryLoading]=useState(false);
  const testReviewSequence=useRef(0);
  const [evidenceRequestAction,setEvidenceRequestAction]=useState<'submit'|'approved'|'rejected'|null>(null);
  const [evidenceRequestSelection,setEvidenceRequestSelection]=useState<string[]>([]);
  const [evidenceRequestRationale,setEvidenceRequestRationale]=useState('');
  const [evidenceRequestAcknowledged,setEvidenceRequestAcknowledged]=useState(false);
  const [evidenceRequestHistory,setEvidenceRequestHistory]=useState<AuditEvidenceRequestReviewEvent[]>([]);
  const [evidenceRequestHistoryLoading,setEvidenceRequestHistoryLoading]=useState(false);
  const evidenceRequestSequence=useRef(0);
  const actionTriggerRef=useRef<HTMLElement|null>(null);
  const actionDetailRef=useRef<HTMLDivElement|null>(null);
  const pageRef=useRef<HTMLDivElement|null>(null);
  const directDetailRef=useRef<HTMLDivElement|null>(null);
  const verificationLock=useRef(false);
  const verificationSequence=useRef(0);
  const entrySequence=useRef(0);
  const selectedAction=state?.correctiveActions.find(item=>item.id===selectedActionId);
  const selectedEvidenceRequest=state?.evidenceRequests.find(item=>item.id===requestFilter) || null;
  const selectedWorkpaper=directRecordType==='audit_workpaper'?state?.workpapers.find(item=>item.id===directRecordId)||null:null;
  const selectedTest=directRecordType==='audit_test'?state?.tests.find(item=>item.id===directRecordId)||null:null;
  const evidenceIds=verificationEvidence;
  const runVerificationAction=async(permission:'edit'|'approve',action:()=>Promise<unknown>)=>{const allowed=permission==='edit'?canEditAudit:canApproveAudit;if(!allowed){setError(`You do not have permission to ${permission==='edit'?'submit audit corrective actions':'approve audit corrective-action closure'}.`);return;}if(verificationLock.current)return;verificationLock.current=true;const sequence=++verificationSequence.current;const requestedWorkspaceId=currentWorkspaceIdRef.current;try{setBusyAction('verification');setError(null);await action();if(sequence===verificationSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)await loadState();}catch(err){if(sequence===verificationSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setError(err instanceof Error?err.message:'Verification action failed');}finally{if(sequence===verificationSequence.current){verificationLock.current=false;if(requestedWorkspaceId===currentWorkspaceIdRef.current)setBusyAction(null);}}};
  const selectAction=(id:string,target:HTMLElement)=>{if(verificationLock.current)return;actionTriggerRef.current=target;setVerificationEvidence([]);setVerificationComments('');setSelectedActionId(id);setSearchParams(updateQueryFilters(searchParams,{action:id,recordType:null,record:null,request:null}));};
  const closeAction=()=>{if(busyAction||verificationLock.current)return;setSelectedActionId(null);setVerificationEvidence([]);setVerificationComments('');setSearchParams(updateQueryFilters(searchParams,{action:null}));requestAnimationFrame(()=>actionTriggerRef.current?.focus());};
  const selectDirectRecord=(type:DirectAuditRecordType,id:string)=>setSearchParams(updateQueryFilters(searchParams,{recordType:type,record:id,action:null,request:null}));
  const closeDirectRecord=()=>setSearchParams(updateQueryFilters(searchParams,{recordType:null,record:null}));
  const closeWorkpaperReview=()=>{if(busyAction==='workpaper-review')return;setWorkpaperReviewAction(null);setWorkpaperReviewRationale('');setWorkpaperReviewAcknowledged(false);};
  const runWorkpaperReview=async()=>{if(!selectedWorkpaper||!workpaperReviewAction||busyAction==='workpaper-review')return;const allowed=workpaperReviewAction==='submit'?canEditAudit:canApproveAudit;if(!allowed){setError(`Requires Audits.${workpaperReviewAction==='submit'?'edit':'approve'} permission.`);return;}const sequence=++workpaperReviewSequence.current;const requestedWorkspaceId=currentWorkspaceIdRef.current;try{setBusyAction('workpaper-review');setError(null);if(workpaperReviewAction==='submit')await submitAuditWorkpaper(selectedWorkpaper.id,workpaperReviewRationale);else await decideAuditWorkpaper(selectedWorkpaper.id,workpaperReviewAction,workpaperReviewRationale);if(sequence===workpaperReviewSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current){await loadState();setWorkpaperReviewHistory(await fetchAuditWorkpaperHistory(selectedWorkpaper.id));setWorkpaperReviewAction(null);setWorkpaperReviewRationale('');setWorkpaperReviewAcknowledged(false);}}catch(err){if(sequence===workpaperReviewSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setError(err instanceof Error?err.message:'Workpaper review action failed.');}finally{if(sequence===workpaperReviewSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setBusyAction(null);}};
  const closeTestReview=()=>{if(busyAction==='test-review')return;setTestReviewAction(null);setTestConclusion('');setTestReviewRationale('');setTestReviewAcknowledged(false);};
  const runTestReview=async()=>{if(!selectedTest||!testReviewAction||busyAction==='test-review')return;const allowed=testReviewAction==='submit'?canEditAudit:canApproveAudit;if(!allowed){setError(`Requires Audits.${testReviewAction==='submit'?'edit':'approve'} permission.`);return;}const sequence=++testReviewSequence.current,requestedWorkspaceId=currentWorkspaceIdRef.current;try{setBusyAction('test-review');setError(null);if(testReviewAction==='submit')await submitAuditTest(selectedTest.id,{testingResult:testResult,conclusion:testConclusion,rationale:testReviewRationale});else await decideAuditTest(selectedTest.id,testReviewAction,testReviewRationale);if(sequence===testReviewSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current){await loadState();setTestReviewHistory(await fetchAuditTestHistory(selectedTest.id));setTestReviewAction(null);setTestConclusion('');setTestReviewRationale('');setTestReviewAcknowledged(false);}}catch(err){if(sequence===testReviewSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setError(err instanceof Error?err.message:'Fieldwork review action failed.');}finally{if(sequence===testReviewSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setBusyAction(null);}};
  const closeEvidenceRequestReview=()=>{if(busyAction==='evidence-request-review')return;setEvidenceRequestAction(null);setEvidenceRequestSelection([]);setEvidenceRequestRationale('');setEvidenceRequestAcknowledged(false);};
  const openEvidenceRequestReview=(action:'submit'|'approved'|'rejected')=>{setEvidenceRequestSelection(selectedEvidenceRequest?.linkedEvidence||[]);setEvidenceRequestRationale('');setEvidenceRequestAcknowledged(false);setEvidenceRequestAction(action);};
  const runEvidenceRequestReview=async()=>{if(!selectedEvidenceRequest||!evidenceRequestAction||busyAction==='evidence-request-review')return;const allowed=evidenceRequestAction==='submit'?canEditAudit:canApproveAudit;if(!allowed){setError(`Requires Audits.${evidenceRequestAction==='submit'?'edit':'approve'} permission.`);return;}const sequence=++evidenceRequestSequence.current,requestedWorkspaceId=currentWorkspaceIdRef.current;try{setBusyAction('evidence-request-review');setError(null);if(evidenceRequestAction==='submit')await submitAuditEvidenceRequest(selectedEvidenceRequest.id,evidenceRequestSelection,evidenceRequestRationale);else await decideAuditEvidenceRequest(selectedEvidenceRequest.id,evidenceRequestAction,evidenceRequestRationale);if(sequence===evidenceRequestSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current){await loadState();setEvidenceRequestHistory(await fetchAuditEvidenceRequestHistory(selectedEvidenceRequest.id));setEvidenceRequestAction(null);setEvidenceRequestSelection([]);setEvidenceRequestRationale('');setEvidenceRequestAcknowledged(false);}}catch(err){if(sequence===evidenceRequestSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setError(err instanceof Error?err.message:'Evidence request review action failed.');}finally{if(sequence===evidenceRequestSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setBusyAction(null);}};

  const saveEntry=async(payload:Record<string,unknown>)=>{const reviewedEntryKind=entryKind;const requiresEdit=reviewedEntryKind==='workpaper'||reviewedEntryKind==='test';const allowed=requiresEdit?canEditAudit:canCreateAudit;if(!allowed)throw new Error(`You do not have permission to ${requiresEdit?'record audit fieldwork':'create audit records'}.`);const sequence=++entrySequence.current;const requestedWorkspaceId=currentWorkspaceIdRef.current;if(reviewedEntryKind==='plan')await createAuditPlanItem(payload);if(reviewedEntryKind==='engagement')await createAuditEngagement(payload);if(reviewedEntryKind==='workpaper')await createAuditWorkpaper(payload);if(reviewedEntryKind==='test')await createAuditTest(payload);if(reviewedEntryKind==='finding')await createAuditFinding(payload);if(reviewedEntryKind==='recommendation')await createAuditRecommendation(payload);if(reviewedEntryKind==='action')await createAuditCorrectiveAction(payload);if(reviewedEntryKind==='evidence')await createAuditEvidenceRequest(payload);if(sequence===entrySequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)await loadState();};

  const loadState = useCallback(async () => {
    const sequence=++stateRequestSequence.current;
    const requestedWorkspaceId=currentWorkspaceIdRef.current;
    try {
      setLoading(true);
      setError(null);
      const data = await fetchAuditManagementState();
      if(sequence!==stateRequestSequence.current||requestedWorkspaceId!==currentWorkspaceIdRef.current)return;
      setState(data);
      setStateWorkspaceId(requestedWorkspaceId);
    } catch (err) {
      if(sequence===stateRequestSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current){
        setStateWorkspaceId(requestedWorkspaceId);
        setError(err instanceof Error ? err.message : 'Failed to load audit command center');
      }
    } finally {
      if(sequence===stateRequestSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setLoading(false);
    }
  }, []);

  useEffect(() => {
    const sequenceRef=stateRequestSequence;
    verificationSequence.current+=1;verificationLock.current=false;entrySequence.current+=1;workpaperReviewSequence.current+=1;testReviewSequence.current+=1;evidenceRequestSequence.current+=1;
    setState(null);setStateWorkspaceId('');setSearch('');setSelectedActionId(null);
    setVerificationEvidence([]);setVerificationComments('');setEntryKind(null);setBusyAction(null);setWorkpaperReviewAction(null);setWorkpaperReviewHistory([]);setTestReviewAction(null);setTestReviewHistory([]);setEvidenceRequestAction(null);setEvidenceRequestHistory([]);
    void loadState();
    return()=>{sequenceRef.current++;};
  }, [activeWorkspaceId, loadState]);
  useEffect(()=>{if(!verificationLock.current){setSelectedActionId(actionFilter);setVerificationEvidence([]);setVerificationComments('');}},[actionFilter]);
  useEffect(()=>{if(selectedAction)actionDetailRef.current?.focus();},[selectedAction]);
  useEffect(()=>{const id=selectedWorkpaper?.id;if(!id){setWorkpaperReviewHistory([]);return;}const sequence=++workpaperReviewSequence.current;const requestedWorkspaceId=currentWorkspaceIdRef.current;setWorkpaperHistoryLoading(true);void fetchAuditWorkpaperHistory(id).then(history=>{if(sequence===workpaperReviewSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setWorkpaperReviewHistory(history);}).catch(err=>{if(sequence===workpaperReviewSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setError(err instanceof Error?err.message:'Workpaper review history could not be loaded.');}).finally(()=>{if(sequence===workpaperReviewSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setWorkpaperHistoryLoading(false);});return()=>{workpaperReviewSequence.current+=1;};},[selectedWorkpaper?.id,activeWorkspaceId]);
  useEffect(()=>{const id=selectedTest?.id;if(!id){setTestReviewHistory([]);return;}const sequence=++testReviewSequence.current,requestedWorkspaceId=currentWorkspaceIdRef.current;setTestHistoryLoading(true);void fetchAuditTestHistory(id).then(history=>{if(sequence===testReviewSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setTestReviewHistory(history);}).catch(err=>{if(sequence===testReviewSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setError(err instanceof Error?err.message:'Fieldwork review history could not be loaded.');}).finally(()=>{if(sequence===testReviewSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setTestHistoryLoading(false);});return()=>{testReviewSequence.current+=1;};},[selectedTest?.id,activeWorkspaceId]);
  useEffect(()=>{const id=selectedEvidenceRequest?.id;if(!id){setEvidenceRequestHistory([]);return;}const sequence=++evidenceRequestSequence.current,requestedWorkspaceId=currentWorkspaceIdRef.current;setEvidenceRequestHistoryLoading(true);void fetchAuditEvidenceRequestHistory(id).then(history=>{if(sequence===evidenceRequestSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setEvidenceRequestHistory(history);}).catch(err=>{if(sequence===evidenceRequestSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setError(err instanceof Error?err.message:'Evidence request history could not be loaded.');}).finally(()=>{if(sequence===evidenceRequestSequence.current&&requestedWorkspaceId===currentWorkspaceIdRef.current)setEvidenceRequestHistoryLoading(false);});return()=>{evidenceRequestSequence.current+=1;};},[selectedEvidenceRequest?.id,activeWorkspaceId]);

  const metrics = useMemo(() => {
    if (!state) return [];
    return [
      { label: 'Annual Audit Plan', value: state.summary.annualAuditPlan, detail: 'Audits in the current portfolio', tone: 'default' as const },
      { label: 'Audits In Progress', value: state.summary.auditsInProgress, detail: 'Scoping, fieldwork, reporting, follow-up', tone: 'warning' as const },
      { label: 'Upcoming Audits', value: state.summary.upcomingAudits, detail: 'Next audits on the calendar', tone: 'default' as const },
      { label: 'Completed Audits', value: state.summary.completedAudits, detail: 'Closed audit engagements', tone: 'success' as const },
      { label: 'Open Findings', value: state.summary.openFindings, detail: 'Findings still requiring action', tone: 'danger' as const },
      { label: 'Overdue Findings', value: state.summary.overdueFindings, detail: 'Past target date or overdue status', tone: 'danger' as const },
      { label: 'Audit Readiness', value: state.summary.approvedTests ? `${state.summary.auditReadiness}%` : 'Not assessed', detail: `${state.summary.approvedTests} approved · ${state.summary.awaitingReviewTests} awaiting review · ${state.summary.legacyTests} legacy/unadopted`, tone: 'warning' as const },
      { label: 'Evidence Readiness', value: `${state.summary.evidenceReadiness}%`, detail: 'Submitted or approved evidence', tone: 'success' as const },
    ];
  }, [state]);

  const filteredPlan = useMemo(() => {
    if (!state) return [];
    const term = search.trim().toLowerCase();
    if (!term) return state.annualPlan;
    return state.annualPlan.filter((item) =>
      [item.auditId, item.auditName, item.department, item.framework, item.auditor, item.owner].some((value) =>
        value.toLowerCase().includes(term),
      ),
    );
  }, [search, state]);

  const blockerFindings = useMemo(
    () => state?.findings.filter((item) => item.status !== 'closed') ?? [],
    [state],
  );
  const visibleFindings = blockerMode ? blockerFindings : state?.findings ?? [];
  const blockerFindingIds = useMemo(
    () => new Set(blockerFindings.map((item) => item.id)),
    [blockerFindings],
  );
  const visibleCorrectiveActions = blockerMode
    ? state?.correctiveActions.filter((item) => blockerFindingIds.has(item.findingRecordId)) ?? []
    : state?.correctiveActions ?? [];

  const directRecord = useMemo<DirectAuditRecord | null>(() => {
    if (!state || stateWorkspaceId !== activeWorkspaceId || !directRecordType || !directRecordId) return null;
    if (directRecordType === 'audit_plan_item') {
      const item = state.annualPlan.find(record => record.id === directRecordId);
      return item ? { id:item.id,type:directRecordType,title:item.auditName,details:[{label:'Audit ID',value:item.auditId},{label:'Type',value:item.auditType.replaceAll('_',' ')},{label:'Framework',value:item.framework},{label:'Owner',value:item.owner},{label:'Status',value:item.status.replaceAll('_',' ')},{label:'Window',value:`${formatDate(item.startDate)} - ${formatDate(item.endDate)}`}] } : null;
    }
    if (directRecordType === 'audit_engagement') {
      const item = state.engagements.find(record => record.id === directRecordId);
      return item ? { id:item.id,type:directRecordType,title:item.auditName,details:[{label:'Type',value:item.auditType.replaceAll('_',' ')},{label:'Framework',value:item.auditFramework},{label:'Lead auditor',value:item.leadAuditor},{label:'Status',value:item.status.replaceAll('_',' ')},{label:'Objectives',value:item.objectives.join(', ')||'Not recorded'},{label:'Scope',value:item.scope.join(', ')||'Not recorded'}] } : null;
    }
    if (directRecordType === 'audit_workpaper') {
      const item = state.workpapers.find(record => record.id === directRecordId);
      return item ? { id:item.id,type:directRecordType,title:item.title,details:[{label:'Engagement',value:item.engagementId},{label:'Version',value:item.versionTag},{label:'Review status',value:item.reviewStatus.replaceAll('_',' ')},{label:'Submitted',value:item.submittedAt?formatDate(item.submittedAt):'Not submitted'},{label:'Reviewed',value:item.reviewedAt?formatDate(item.reviewedAt):'Not reviewed'},{label:'Reviewer',value:item.reviewedByUserId||'Not recorded'},{label:'Testing procedures',value:item.testingProcedures.join(', ')||'Not recorded'},{label:'Evidence references',value:item.evidenceCollection.length},{label:'Observations',value:item.observations.length}] } : null;
    }
    if (directRecordType === 'audit_test') {
      const item = state.tests.find(record => record.id === directRecordId);
      return item ? { id:item.id,type:directRecordType,title:item.controlTitle||item.controlTested,details:[{label:'Engagement',value:item.engagementId},{label:'Control',value:item.controlId||item.controlTested},{label:'Owner',value:item.controlOwner},{label:'Result',value:item.testingResult.replaceAll('_',' ')},{label:'Review status',value:item.reviewStatus.replaceAll('_',' ')},{label:'Method',value:item.testMethod?.replaceAll('_',' ')||'Legacy record'},{label:'Objective',value:item.testObjective||'Not recorded'},{label:'Procedure',value:item.testProcedure||'Not recorded'},{label:'Evidence references',value:item.evidence.length}] } : null;
    }
    if (directRecordType === 'audit_finding') {
      const item = state.findings.find(record => record.id === directRecordId);
      return item ? { id:item.id,type:directRecordType,title:item.title,details:[{label:'Finding ID',value:item.findingId},{label:'Risk',value:item.riskLevel},{label:'Owner',value:item.owner},{label:'Status',value:item.status.replaceAll('_',' ')},{label:'Root cause',value:item.rootCause},{label:'Target date',value:formatDate(item.targetDate)}] } : null;
    }
    const item = state.recommendations.find(record => record.id === directRecordId);
    return item ? { id:item.id,type:'audit_recommendation',title:item.recommendation,details:[{label:'Finding',value:item.findingRecordId},{label:'Owner',value:item.owner},{label:'Priority',value:item.priority},{label:'Status',value:item.status.replaceAll('_',' ')},{label:'Completion',value:`${item.completionPercent}%`},{label:'Due date',value:formatDate(item.dueDate)}] } : null;
  }, [activeWorkspaceId, directRecordId, directRecordType, state, stateWorkspaceId]);
  const directRecordUnavailable=Boolean(directRecordType&&directRecordId&&state&&stateWorkspaceId===activeWorkspaceId&&!directRecord);
  const isDirectRecord=(type:DirectAuditRecordType,id:string)=>directRecord?.type===type&&directRecord.id===id;
  const includeDirect=<T extends {id:string},>(records:T[],type:DirectAuditRecordType,limit:number)=>{
    const visible=records.slice(0,limit);
    if(directRecordType!==type||!directRecordId||visible.some(item=>item.id===directRecordId))return visible;
    const requested=records.find(item=>item.id===directRecordId);
    return requested?[...visible,requested]:visible;
  };

  useEffect(()=>{
    if(!directRecord||stateWorkspaceId!==activeWorkspaceId)return;
    const target=Array.from(pageRef.current?.querySelectorAll<HTMLElement>('[data-audit-record-id]')||[]).find(element=>element.dataset.auditRecordType===directRecord.type&&element.dataset.auditRecordId===directRecord.id);
    target?.scrollIntoView({block:'center'});
    target?.focus({preventScroll:true});
    requestAnimationFrame(()=>directDetailRef.current?.focus({preventScroll:true}));
  },[activeWorkspaceId,directRecord,stateWorkspaceId]);
  useEffect(()=>{if(directRecordType&&directRecordId)setSearch('');},[directRecordId,directRecordType]);

  if (loading || stateWorkspaceId !== activeWorkspaceId) {
    return (
      <div style={pageStyle}>
        <PageHeader title="Audit Command Center" description="Integrated enterprise audit management across planning, fieldwork, findings, remediation, and reporting." />
        <Card style={{ padding: theme.spacing[8], textAlign: 'center', color: theme.colors.text.secondary }}>
          Loading audit command center...
        </Card>
      </div>
    );
  }

  if (error || !state) {
    return (
      <div style={pageStyle}>
        <PageHeader title="Audit Command Center" description="Integrated enterprise audit management across planning, fieldwork, findings, remediation, and reporting." />
        <EmptyStatePanel
          eyebrow="Audit Command Center"
          title="The audit workspace is unavailable"
          description={error || 'No audit management data is available yet.'}
          actions={<Button variant="primary" onClick={loadState}>Retry</Button>}
        />
      </div>
    );
  }

  return (
    <div ref={pageRef} style={pageStyle}>
      <PageHeader
        title="Audit Command Center"
        description="Run internal, external, certification, regulatory, supplier, operational, and AI audits from one enterprise audit management platform."
        action={
          <>
            <Button variant="outline" onClick={loadState}>Refresh</Button>
            <Button variant="secondary" onClick={()=>setEntryKind('evidence')} disabled={!canCreateAudit||!state.engagements.length} title={!canCreateAudit?'Requires Audits.create permission':undefined}>Request Evidence</Button>
            <Button variant="primary" onClick={()=>setEntryKind('plan')} disabled={!canCreateAudit} title={!canCreateAudit?'Requires Audits.create permission':undefined}>Add Audit</Button>
          </>
        }
      />

      {typeFilter ? <AppliedQueryFilter label="Audit blockers" description={`Showing ${visibleFindings.length} open audit finding${visibleFindings.length === 1 ? '' : 's'} and their linked corrective actions.`} onRemove={() => setSearchParams(updateQueryFilters(searchParams, { type: null }))} /> : null}

      {directRecordUnavailable ? <EmptyStatePanel eyebrow="Audit record unavailable" title="The requested audit record is not available" description="The record may have been removed, may belong to another workspace, or may not be available under your current permissions." actions={<Button variant="outline" onClick={closeDirectRecord}>Return to Audit Command Center</Button>} /> : null}

      <SummaryMetricStrip metrics={metrics} />

      <FrameworkAssessmentScopePanel />

      {workspaceId ? (
        <PageSectionCard title="Continuous Assurance Readiness" subtitle="Audit readiness informed by active control monitors, approved evidence jobs, failed tests, and assurance exceptions.">
          {(() => {
            const readiness = getAuditAssuranceReadiness(workspaceId);
            if (!readiness) {
              return <div style={{ color: theme.colors.text.secondary }}>Continuous assurance readiness is unavailable until the workspace assurance state loads.</div>;
            }
            return (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: theme.spacing[3] }}>
                <Card style={{ padding: theme.spacing[3] }}><div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>Active Control Monitors</div><div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold }}>{readiness.continuouslyMonitoredControls}</div></Card>
                <Card style={{ padding: theme.spacing[3] }}><div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>Failed Tests</div><div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold, color: readiness.failedTests > 0 ? theme.colors.semantic.danger : theme.colors.text.main }}>{readiness.failedTests}</div></Card>
                <Card style={{ padding: theme.spacing[3] }}><div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>Approved Evidence Jobs</div><div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold }}>{readiness.availableAutomatedEvidence}</div></Card>
                <Card style={{ padding: theme.spacing[3] }}><div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>Exceptions Affecting Readiness</div><div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold, color: readiness.auditReadinessExceptions > 0 ? theme.colors.semantic.warning : theme.colors.text.main }}>{readiness.auditReadinessExceptions}</div></Card>
              </div>
            );
          })()}
        </PageSectionCard>
      ) : null}

      <PageToolbar
        actions={
          <>
            <Button variant="secondary" onClick={()=>setEntryKind('engagement')} disabled={!canCreateAudit||!state.annualPlan.length} title={!canCreateAudit?'Requires Audits.create permission':undefined}>Add Engagement</Button>
            <Button variant="secondary" onClick={()=>setEntryKind('workpaper')} disabled={!canEditAudit||!state.engagements.length} title={!canEditAudit?'Requires Audits.edit permission':undefined}>Add Workpaper</Button>
            <Button variant="secondary" onClick={()=>setEntryKind('test')} disabled={!canEditAudit||!state.engagements.length} title={!canEditAudit?'Requires Audits.edit permission':undefined}>Record Fieldwork Test</Button>
            <Button variant="secondary" onClick={()=>setEntryKind('finding')} disabled={!canCreateAudit||!state.engagements.length} title={!canCreateAudit?'Requires Audits.create permission':undefined}>Raise Finding</Button>
            <Button variant="secondary" onClick={()=>setEntryKind('recommendation')} disabled={!canCreateAudit||!state.findings.length} title={!canCreateAudit?'Requires Audits.create permission':undefined}>Add Recommendation</Button>
            <Button variant="secondary" onClick={()=>setEntryKind('action')} disabled={!canCreateAudit||!state.findings.length} title={!canCreateAudit?'Requires Audits.create permission':undefined}>Add Corrective Action</Button>
          </>
        }
      >
        <input
          type="search"
          aria-label="Search audits"
          placeholder="Search audits, frameworks, departments, auditors"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          style={{ padding: theme.spacing[3], border: `1px solid ${theme.colors.border}`, borderRadius: theme.borderRadius.md, minWidth: 280 }}
        />
      </PageToolbar>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: theme.spacing[4] }}>
        <PageSectionCard title="Audit Pipeline" subtitle="Planned, in-progress, completed, and follow-up workload across the annual plan.">
          <MiniBarList
            items={[
              { label: 'Planned', value: state.annualPlan.filter((item) => item.status === 'planned').length },
              { label: 'In Progress', value: state.summary.auditsInProgress },
              { label: 'Completed', value: state.summary.completedAudits },
              { label: 'Follow-up', value: state.annualPlan.filter((item) => item.status === 'follow_up').length },
            ]}
          />
        </PageSectionCard>
        <PageSectionCard title="Findings Trend" subtitle="Open, overdue, ready-for-validation, and closed finding posture.">
          <MiniBarList
            items={[
              { label: 'Open', value: state.findings.filter((item) => item.status === 'open').length },
              { label: 'In Progress', value: state.findings.filter((item) => item.status === 'in_progress').length },
              { label: 'Overdue', value: state.findings.filter((item) => item.status === 'overdue').length },
              { label: 'Closed', value: state.findings.filter((item) => item.status === 'closed').length },
            ]}
          />
        </PageSectionCard>
        <PageSectionCard title="Approved-test effectiveness" subtitle="Pass rate among independently approved tests, with the approved and eligible populations shown separately.">
          <div style={{ display: 'grid', gap: theme.spacing[3] }}>
            {state.frameworkReadiness.map((item) => (
              <div key={item.framework} style={{ display: 'grid', gap: theme.spacing[1] }}>
                <strong>{item.framework}</strong>
                <div
                  role="progressbar"
                  aria-label={`${item.framework} approved-test effectiveness`}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={item.readinessPercent ?? undefined}
                  aria-valuetext={item.readinessPercent == null ? 'Not available because no eligible tests are approved' : `${item.readinessPercent}% passed among approved tests`}
                  style={{ width: '100%', height: 8, borderRadius: theme.borderRadius.full, backgroundColor: theme.colors.surfaceHover, overflow: 'hidden' }}
                >
                  <div style={{ width: `${item.readinessPercent ?? 0}%`, height: '100%', backgroundColor: theme.colors.primary }} />
                </div>
                <span style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.sm }}>
                  {item.readinessPercent == null ? 'Not available' : `${item.readinessPercent}% passed among approved tests`} · {item.approvedTests} of {item.eligibleTests} eligible {item.eligibleTests === 1 ? 'test' : 'tests'} approved
                </span>
              </div>
            ))}
          </div>
        </PageSectionCard>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: theme.spacing[4] }}>
        <DataTableShell
          title="Annual Audit Plan"
          subtitle="Internal, external, certification, regulatory, supplier, operational, and AI audit portfolio."
          action={<Badge variant="default" size="sm">{filteredPlan.length} audits</Badge>}
        >
          {filteredPlan.length === 0 ? (
            <EmptyStatePanel title="No audits planned yet" description="No reviewed annual audit plan items have been recorded for this workspace." />
          ) : (
            <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
              <colgroup>
                <col style={{ width: '13%' }} />
                <col style={{ width: '21%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '11%' }} />
                <col style={{ width: '11%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '10%' }} />
                <col style={{ width: '12%' }} />
              </colgroup>
              <thead>
                <tr style={{ textAlign: 'left', fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>
                  <th style={{ padding: `${theme.spacing[2]} 0` }}>Audit ID</th>
                  <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[2]} ${theme.spacing[2]} 0` }}>Audit</th>
                  <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[2]} ${theme.spacing[2]} 0` }}>Type</th>
                  <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[2]} ${theme.spacing[2]} 0` }}>Framework</th>
                  <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[2]} ${theme.spacing[2]} 0` }}>Auditor</th>
                  <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[2]} ${theme.spacing[2]} 0` }}>Window</th>
                  <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[2]} ${theme.spacing[2]} 0` }}>Status</th>
                  <th style={{ padding: `${theme.spacing[2]} 0` }}>Priority</th>
                </tr>
              </thead>
              <tbody>
                {filteredPlan.map((item: AnnualAuditPlanItem) => (
                  <tr key={item.id} data-audit-record-type="audit_plan_item" data-audit-record-id={item.id} tabIndex={0} onClick={()=>selectDirectRecord('audit_plan_item',item.id)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectDirectRecord('audit_plan_item',item.id);}}} style={{ borderTop: `1px solid ${theme.colors.border}`, cursor:'pointer', backgroundColor:isDirectRecord('audit_plan_item',item.id)?theme.colors.primaryLight:undefined }}>
                    <td style={{ padding: `${theme.spacing[3]} 0`, fontSize: theme.typography.sizes.sm }}>{item.auditId}</td>
                    <td style={{ padding: `${theme.spacing[3]} ${theme.spacing[2]} ${theme.spacing[3]} 0` }}>
                      <div style={{ display: 'grid', gap: theme.spacing[1] }}>
                        <strong style={cellClampStyle}>{item.auditName}</strong>
                        <span style={{ ...cellClampStyle, fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.department} · {item.owner}</span>
                      </div>
                    </td>
                    <td style={{ padding: `${theme.spacing[3]} ${theme.spacing[2]} ${theme.spacing[3]} 0` }}><Badge variant="default" size="sm">{item.auditType.replace(/_/g, ' ')}</Badge></td>
                    <td style={{ padding: `${theme.spacing[3]} ${theme.spacing[2]} ${theme.spacing[3]} 0`, fontSize: theme.typography.sizes.sm }}>{item.framework}</td>
                    <td style={{ padding: `${theme.spacing[3]} ${theme.spacing[2]} ${theme.spacing[3]} 0`, fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{item.auditor}</td>
                    <td style={{ padding: `${theme.spacing[3]} ${theme.spacing[2]} ${theme.spacing[3]} 0`, fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{formatDate(item.startDate)} - {formatDate(item.endDate)}</td>
                    <td style={{ padding: `${theme.spacing[3]} ${theme.spacing[2]} ${theme.spacing[3]} 0` }}><Badge variant={statusBadge[item.status]} size="sm">{item.status.replace(/_/g, ' ')}</Badge></td>
                    <td style={{ padding: `${theme.spacing[3]} 0` }}><Badge variant={priorityBadge[item.priority]} size="sm">{item.priority}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </DataTableShell>

        <PageSectionCard title="Audit Calendar" subtitle="Annual, monthly, weekly, milestone, and deadline events across audit execution.">
          <div style={{ display: 'grid', gap: theme.spacing[2] }}>
            {state.calendar.slice(0, 8).map((item) => (
              <Card key={item.id} style={{ padding: theme.spacing[3], minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                  <strong style={{ fontSize: theme.typography.sizes.sm }}>{item.title}</strong>
                  <Badge variant="default" size="sm">{item.eventType}</Badge>
                </div>
                <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
                  {formatDate(item.eventDate)} · {item.owner}
                </div>
              </Card>
            ))}
          </div>
        </PageSectionCard>
      </div>

      {directRecord ? <div ref={directDetailRef} tabIndex={-1}><PageSectionCard title={directRecord.title} subtitle={`Selected ${directRecord.type.replaceAll('_',' ')} · ${directRecord.id}`} action={<Button variant="outline" onClick={closeDirectRecord}>Close</Button>}><dl style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,180px),1fr))',gap:theme.spacing[3],margin:0}}>{directRecord.details.map(detail=><div key={detail.label}><dt style={{fontSize:theme.typography.sizes.xs,color:theme.colors.text.muted}}>{detail.label}</dt><dd style={{margin:0,overflowWrap:'anywhere'}}>{detail.value}</dd></div>)}</dl>{selectedWorkpaper?<div style={{display:'grid',gap:theme.spacing[3],marginTop:theme.spacing[4]}}><div style={{display:'flex',gap:theme.spacing[2],flexWrap:'wrap'}}>{(selectedWorkpaper.reviewStatus==='draft'||selectedWorkpaper.reviewStatus==='rejected')?<Button disabled={!canEditAudit} title={!canEditAudit?'Requires Audits.edit permission':undefined} onClick={()=>setWorkpaperReviewAction('submit')}>Submit for review</Button>:null}{selectedWorkpaper.reviewStatus==='in_review'?<><Button disabled={!canApproveAudit||selectedWorkpaper.submittedByUserId===user?.id} title={selectedWorkpaper.submittedByUserId===user?.id?'Independent review requires a different user':!canApproveAudit?'Requires Audits.approve permission':undefined} onClick={()=>setWorkpaperReviewAction('approved')}>Approve</Button><Button variant="danger" disabled={!canApproveAudit||selectedWorkpaper.submittedByUserId===user?.id} title={selectedWorkpaper.submittedByUserId===user?.id?'Independent review requires a different user':!canApproveAudit?'Requires Audits.approve permission':undefined} onClick={()=>setWorkpaperReviewAction('rejected')}>Reject</Button></>:null}</div><p style={{margin:0,fontSize:theme.typography.sizes.xs,color:theme.colors.text.secondary}}>Evidence references and attachment metadata do not prove that a binary workpaper file is stored. Approval requires a different authorised reviewer.</p><div><strong>Review history</strong>{workpaperHistoryLoading?<p role="status">Loading review history...</p>:workpaperReviewHistory.length?<ol style={{display:'grid',gap:theme.spacing[2],paddingLeft:theme.spacing[5]}}>{workpaperReviewHistory.map(event=><li key={event.id}><strong>{event.action.replaceAll('_',' ')}</strong> · {formatDate(event.createdAt)}<br/><small>{event.rationale} · Actor {event.actorUserId}</small></li>)}</ol>:<p>No review events are recorded.</p>}</div></div>:null}{selectedTest?<div style={{display:'grid',gap:theme.spacing[3],marginTop:theme.spacing[4]}}>{!selectedTest.controlId||!selectedTest.auditorUserId?<p role="note" style={{margin:0,color:theme.colors.text.secondary}}>Legacy fieldwork requires governed adoption before execution.</p>:<><div style={{display:'flex',gap:theme.spacing[2],flexWrap:'wrap'}}>{(selectedTest.reviewStatus==='draft'||selectedTest.reviewStatus==='rejected')?<Button disabled={!canEditAudit} title={!canEditAudit?'Requires Audits.edit permission':undefined} onClick={()=>setTestReviewAction('submit')}>Submit test result</Button>:null}{selectedTest.reviewStatus==='in_review'?<><Button disabled={!canApproveAudit||selectedTest.executedByUserId===user?.id} title={selectedTest.executedByUserId===user?.id?'Independent review requires a different user':!canApproveAudit?'Requires Audits.approve permission':undefined} onClick={()=>setTestReviewAction('approved')}>Approve</Button><Button variant="danger" disabled={!canApproveAudit||selectedTest.executedByUserId===user?.id} title={selectedTest.executedByUserId===user?.id?'Independent review requires a different user':!canApproveAudit?'Requires Audits.approve permission':undefined} onClick={()=>setTestReviewAction('rejected')}>Reject</Button></>:null}</div><p style={{margin:0,fontSize:theme.typography.sizes.xs,color:theme.colors.text.secondary}}>Linked Evidence metadata supports review traceability but does not prove that a binary attachment was stored or accepted. Approval requires a different authorised reviewer.</p><div><strong>Fieldwork history</strong>{testHistoryLoading?<p role="status">Loading fieldwork history...</p>:testReviewHistory.length?<ol style={{display:'grid',gap:theme.spacing[2],paddingLeft:theme.spacing[5]}}>{testReviewHistory.map(event=><li key={event.id}><strong>{event.action.replaceAll('_',' ')}</strong> · {formatDate(event.createdAt)}<br/><small>{event.rationale} · Actor {event.actorUserId}</small></li>)}</ol>:<p>No fieldwork review events are recorded.</p>}</div></>}</div>:null}</PageSectionCard></div>:null}

      <PageSectionCard title="Audit Execution Records" subtitle="Persisted engagements, workpapers, and recommendations. Select a record to review its exact audit context.">
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,280px),1fr))',gap:theme.spacing[3]}}>
          <div style={{display:'grid',gap:theme.spacing[2],alignContent:'start'}}><strong>Engagements</strong>{includeDirect(state.engagements,'audit_engagement',5).map((item:AuditEngagementRecord)=><Card key={item.id} data-audit-record-type="audit_engagement" data-audit-record-id={item.id} tabIndex={0} role="button" onClick={()=>selectDirectRecord('audit_engagement',item.id)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectDirectRecord('audit_engagement',item.id);}}} style={{padding:theme.spacing[3],cursor:'pointer',borderColor:isDirectRecord('audit_engagement',item.id)?theme.colors.primary:undefined}}><strong>{item.auditName}</strong><div style={{fontSize:theme.typography.sizes.xs,color:theme.colors.text.secondary}}>{item.leadAuditor} · {item.status.replaceAll('_',' ')}</div></Card>)}{!state.engagements.length?<span>No engagements recorded.</span>:null}</div>
          <div style={{display:'grid',gap:theme.spacing[2],alignContent:'start'}}><strong>Workpapers</strong>{includeDirect(state.workpapers,'audit_workpaper',5).map((item:AuditWorkpaperRecord)=><Card key={item.id} data-audit-record-type="audit_workpaper" data-audit-record-id={item.id} tabIndex={0} role="button" onClick={()=>selectDirectRecord('audit_workpaper',item.id)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectDirectRecord('audit_workpaper',item.id);}}} style={{padding:theme.spacing[3],cursor:'pointer',borderColor:isDirectRecord('audit_workpaper',item.id)?theme.colors.primary:undefined}}><strong>{item.title}</strong><div style={{fontSize:theme.typography.sizes.xs,color:theme.colors.text.secondary}}>Version {item.versionTag} · {item.reviewStatus.replaceAll('_',' ')}</div></Card>)}{!state.workpapers.length?<span>No workpapers recorded.</span>:null}</div>
          <div style={{display:'grid',gap:theme.spacing[2],alignContent:'start'}}><strong>Fieldwork tests</strong>{includeDirect(state.tests,'audit_test',5).map((item:AuditTestRecord)=><Card key={item.id} data-audit-record-type="audit_test" data-audit-record-id={item.id} tabIndex={0} role="button" onClick={()=>selectDirectRecord('audit_test',item.id)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectDirectRecord('audit_test',item.id);}}} style={{padding:theme.spacing[3],cursor:'pointer',borderColor:isDirectRecord('audit_test',item.id)?theme.colors.primary:undefined}}><strong>{item.controlTitle||item.controlTested}</strong><div style={{fontSize:theme.typography.sizes.xs,color:theme.colors.text.secondary}}>{item.testingResult.replaceAll('_',' ')} · {item.reviewStatus.replaceAll('_',' ')}</div></Card>)}{!state.tests.length?<span>No fieldwork tests recorded.</span>:null}</div>
          <div style={{display:'grid',gap:theme.spacing[2],alignContent:'start'}}><strong>Recommendations</strong>{includeDirect(state.recommendations,'audit_recommendation',5).map((item:AuditRecommendationRecord)=><Card key={item.id} data-audit-record-type="audit_recommendation" data-audit-record-id={item.id} tabIndex={0} role="button" onClick={()=>selectDirectRecord('audit_recommendation',item.id)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectDirectRecord('audit_recommendation',item.id);}}} style={{padding:theme.spacing[3],cursor:'pointer',borderColor:isDirectRecord('audit_recommendation',item.id)?theme.colors.primary:undefined}}><strong>{item.recommendation}</strong><div style={{fontSize:theme.typography.sizes.xs,color:theme.colors.text.secondary}}>{item.owner} · {item.completionPercent}% complete</div></Card>)}{!state.recommendations.length?<span>No recommendations recorded.</span>:null}</div>
        </div>
      </PageSectionCard>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: theme.spacing[4] }}>
        <DataTableShell
          title="Audit Findings Management"
          subtitle="Root cause, risk, owner, target dates, validation, closure, and remediation readiness."
          action={<Badge variant="danger" size="sm">{visibleFindings.length} {blockerMode ? 'open findings' : 'findings'}</Badge>}
        >
          <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse' }}>
            <colgroup>
              <col style={{ width: '14%' }} />
              <col style={{ width: '22%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '12%' }} />
            </colgroup>
            <thead>
              <tr style={{ textAlign: 'left', fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>
                <th style={{ padding: `${theme.spacing[2]} 0` }}>Finding ID</th>
                <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[2]} ${theme.spacing[2]} 0` }}>Finding</th>
                <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[2]} ${theme.spacing[2]} 0` }}>Root Cause</th>
                <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[2]} ${theme.spacing[2]} 0` }}>Risk</th>
                <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[2]} ${theme.spacing[2]} 0` }}>Owner</th>
                <th style={{ padding: `${theme.spacing[2]} ${theme.spacing[2]} ${theme.spacing[2]} 0` }}>Target</th>
                <th style={{ padding: `${theme.spacing[2]} 0` }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {includeDirect(visibleFindings,'audit_finding',10).map((item: AuditFindingRecord) => (
                <tr key={item.id} data-audit-record-type="audit_finding" data-audit-record-id={item.id} tabIndex={0} onClick={()=>selectDirectRecord('audit_finding',item.id)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectDirectRecord('audit_finding',item.id);}}} style={{ borderTop: `1px solid ${theme.colors.border}`, cursor:'pointer', backgroundColor:isDirectRecord('audit_finding',item.id)?theme.colors.primaryLight:undefined }}>
                  <td style={{ padding: `${theme.spacing[3]} 0`, fontSize: theme.typography.sizes.sm }}>{item.findingId}</td>
                  <td style={{ padding: `${theme.spacing[3]} ${theme.spacing[2]} ${theme.spacing[3]} 0` }}>
                    <div style={{ display: 'grid', gap: theme.spacing[1] }}>
                      <strong style={cellClampStyle}>{item.title}</strong>
                      <span style={{ ...cellClampStyle, fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{item.businessImpact}</span>
                    </div>
                  </td>
                  <td style={{ padding: `${theme.spacing[3]} ${theme.spacing[2]} ${theme.spacing[3]} 0`, fontSize: theme.typography.sizes.sm }}>{item.rootCause}</td>
                  <td style={{ padding: `${theme.spacing[3]} ${theme.spacing[2]} ${theme.spacing[3]} 0` }}><Badge variant={item.riskLevel === 'critical' || item.riskLevel === 'high' ? 'danger' : item.riskLevel === 'medium' ? 'warning' : 'success'} size="sm">{item.riskLevel}</Badge></td>
                  <td style={{ padding: `${theme.spacing[3]} ${theme.spacing[2]} ${theme.spacing[3]} 0`, fontSize: theme.typography.sizes.sm }}>{item.owner}</td>
                  <td style={{ padding: `${theme.spacing[3]} ${theme.spacing[2]} ${theme.spacing[3]} 0`, fontSize: theme.typography.sizes.sm }}>{formatDate(item.targetDate)}</td>
                  <td style={{ padding: `${theme.spacing[3]} 0` }}><Badge variant={item.status === 'closed' ? 'success' : item.status === 'overdue' ? 'danger' : 'warning'} size="sm">{item.status.replace(/_/g, ' ')}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
          {visibleFindings.length === 0 ? <EmptyStatePanel eyebrow="Audit findings" title={blockerMode ? 'No open audit blockers' : 'No audit findings recorded'} description={blockerMode ? 'No persisted findings currently require remediation in this workspace.' : 'Create a finding from an existing audit engagement when an issue is identified.'} /> : null}
        </DataTableShell>

        <PageSectionCard title="Auditor Workbench" subtitle="Assigned audits, workpapers, testing, findings, evidence requests, and review queue.">
          <div style={{ display: 'grid', gap: theme.spacing[3] }}>
            <Card style={{ padding: theme.spacing[4] }}>
              <div style={{ display: 'grid', gap: theme.spacing[2], fontSize: theme.typography.sizes.sm }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Assigned audits</span><strong>{state.workbench.assignedAudits}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Open workpapers</span><strong>{state.workbench.openWorkpapers}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Pending reviews</span><strong>{state.workbench.pendingReviews}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Evidence requests</span><strong>{state.workbench.evidenceRequests}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Findings in draft</span><strong>{state.workbench.findingsInDraft}</strong></div>
              </div>
            </Card>
            <Card style={{ padding: theme.spacing[4] }}>
              <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Three Lines Model</div>
              <div style={{ marginTop: theme.spacing[3], display: 'grid', gap: theme.spacing[2], fontSize: theme.typography.sizes.sm }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>1st Line Open Actions</span><strong>{state.threeLines.firstLineOpenActions}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>2nd Line Oversight Reviews</span><strong>{state.threeLines.secondLineOversightReviews}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>3rd Line Audits</span><strong>{state.threeLines.thirdLineAudits}</strong></div>
              </div>
            </Card>
            <Card style={{ padding: theme.spacing[4] }}>
              <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Audit Reporting</div>
              <div style={{ marginTop: theme.spacing[3], display: 'grid', gap: theme.spacing[2], fontSize: theme.typography.sizes.sm }}>
                <div>Available views: {state.reporting.availableReports.join(' · ')}</div>
                <div>Board pack: {state.reporting.boardPackStatus}</div>
                <div>Certification: {state.reporting.certificationStatus}</div>
                <div style={{ color: theme.colors.text.secondary, fontSize: theme.typography.sizes.xs }}>These views do not prove board approval, certification, distribution, or a saved report snapshot.</div>
              </div>
            </Card>
          </div>
        </PageSectionCard>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: theme.spacing[4] }}>
        <PageSectionCard title="Management Action Tracker" subtitle="Recommendations, corrective actions, dependencies, progress, verification, and closure.">
          <div style={{ display: 'grid', gap: theme.spacing[2] }}>
            {visibleCorrectiveActions.slice(0, 8).map((item) => (
              <div key={item.id} role="button" tabIndex={0} onClick={event=>selectAction(item.id,event.currentTarget)} onKeyDown={(event)=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectAction(item.id,event.currentTarget);}}} style={{ minWidth: 0, cursor:'pointer', outline:selectedActionId===item.id?`2px solid ${theme.colors.primary}`:'none', borderRadius:theme.borderRadius.lg }}>
              <Card style={{ padding: theme.spacing[3], minWidth: 0 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                  <strong style={{ fontSize: theme.typography.sizes.sm }}>{item.actionTitle}</strong>
                  <Badge variant={item.progressPercent >= 100 ? 'success' : item.progressPercent >= 50 ? 'warning' : 'default'} size="sm">{item.progressPercent}%</Badge>
                </div>
                <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
                  {item.owner} · Due {formatDate(item.deadline)} · {item.closureStatus} · {item.verification}
                </div>
              </Card>
              </div>
            ))}
            {visibleCorrectiveActions.length === 0 ? <EmptyStatePanel eyebrow="Management actions" title={blockerMode ? 'No corrective actions linked to open findings' : 'No corrective actions recorded'} description={blockerMode ? 'Open findings remain visible above; add a corrective action only when accountable remediation has been agreed.' : 'Create a corrective action from a persisted audit finding.'} /> : null}
            {selectedAction&&<div ref={actionDetailRef} role="dialog" aria-modal="false" aria-labelledby="audit-action-detail-title" aria-busy={busyAction==='verification'} tabIndex={-1} onKeyDown={event=>{if(event.key==='Escape'&&!busyAction&&!verificationLock.current){event.stopPropagation();closeAction();}}}><Card style={{padding:theme.spacing[4],display:'grid',gap:theme.spacing[3]}}><div style={{display:'flex',justifyContent:'space-between',gap:theme.spacing[3],flexWrap:'wrap'}}><div><strong id="audit-action-detail-title">{selectedAction.actionTitle}</strong><div style={{fontSize:theme.typography.sizes.xs,color:theme.colors.text.secondary}}>CAP {selectedAction.id} · Finding {selectedAction.findingRecordId}</div></div><Button variant="outline" disabled={busyAction==='verification'} onClick={event=>{event.stopPropagation();closeAction();}}>Close</Button></div><dl style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,140px),1fr))',gap:theme.spacing[2],margin:0}}><div><dt>Owner</dt><dd>{selectedAction.owner}</dd></div><div><dt>Due</dt><dd>{formatDate(selectedAction.deadline)}</dd></div><div><dt>Closure</dt><dd>{selectedAction.closureStatus}</dd></div></dl><fieldset disabled={busyAction==='verification'} style={{display:'contents'}}><AuditEvidenceSelector key={`${activeWorkspaceId}-${selectedAction.id}`} value={verificationEvidence} onChange={setVerificationEvidence} disabled={busyAction==='verification'||(!canEditAudit&&!canApproveAudit)} /><label htmlFor="audit-verification-comments">Reviewer comments<textarea id="audit-verification-comments" value={verificationComments} onChange={event=>setVerificationComments(event.target.value)} disabled={busyAction==='verification'||!canApproveAudit} placeholder="Record review rationale"/></label><div style={{display:'flex',flexWrap:'wrap',gap:theme.spacing[2]}}>{selectedAction.closureStatus!=='Awaiting Verification'&&selectedAction.closureStatus!=='Verified Closed'&&<Button disabled={!canEditAudit||!evidenceIds.length||busyAction==='verification'} title={!canEditAudit?'Requires Audits.edit permission':undefined} onClick={()=>void runVerificationAction('edit',()=>submitAuditActionForVerification(selectedAction.id,evidenceIds))}>{busyAction==='verification'?'Submitting...':'Submit completion evidence'}</Button>}{selectedAction.closureStatus==='Awaiting Verification'&&<><Button disabled={!canApproveAudit||!evidenceIds.length||verificationComments.trim().length<3||busyAction==='verification'} title={!canApproveAudit?'Requires Audits.approve permission':undefined} onClick={()=>void runVerificationAction('approve',()=>decideAuditActionVerification(selectedAction.id,{outcome:'verified_closed',method:'Evidence review',comments:verificationComments,evidenceIds}))}>{busyAction==='verification'?'Saving decision...':'Verify and close'}</Button><Button variant="outline" disabled={!canApproveAudit||verificationComments.trim().length<3||busyAction==='verification'} title={!canApproveAudit?'Requires Audits.approve permission':undefined} onClick={()=>void runVerificationAction('approve',()=>decideAuditActionVerification(selectedAction.id,{outcome:'changes_required',method:'Evidence review',comments:verificationComments,evidenceIds}))}>Request changes</Button><Button variant="danger" disabled={!canApproveAudit||verificationComments.trim().length<3||busyAction==='verification'} title={!canApproveAudit?'Requires Audits.approve permission':undefined} onClick={()=>void runVerificationAction('approve',()=>decideAuditActionVerification(selectedAction.id,{outcome:'reopened',method:'Evidence review',comments:verificationComments,evidenceIds}))}>Reopen</Button></>}</div></fieldset><p style={{margin:0,fontSize:theme.typography.sizes.xs,color:theme.colors.text.secondary}}>Action completion does not close the finding. A different authorised reviewer with Audits.approve permission must verify the evidence.</p></Card></div>}{actionFilter && !selectedAction ? <EmptyStatePanel title="Corrective action unavailable" description="The requested corrective action is not available in this workspace or no longer exists." /> : null}
          </div>
        </PageSectionCard>

        <PageSectionCard title="Evidence Center & Analytics" subtitle="Evidence requests, reuse, expired items, and audit analytics by department and framework.">
          <div style={{ display: 'grid', gap: theme.spacing[3] }}>
            <Card style={{ padding: theme.spacing[4] }}>
              <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Evidence Center</div>
              <div style={{ marginTop: theme.spacing[3], display: 'grid', gap: theme.spacing[2], fontSize: theme.typography.sizes.sm }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Requested</span><strong>{state.evidenceRequests.filter((item) => item.status === 'requested').length}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Submitted</span><strong>{state.evidenceRequests.filter((item) => item.status === 'submitted').length}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Approved</span><strong>{state.evidenceRequests.filter((item) => item.status === 'approved').length}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Expired</span><strong>{state.evidenceRequests.filter((item) => item.status === 'expired').length}</strong></div>
              </div>
            </Card>
            <DataTableShell title="Evidence requests" subtitle={`${state.evidenceRequests.length} persisted audit requests`}>
              <table>
                <thead><tr><th scope="col">Request</th><th scope="col">Owner</th><th scope="col">Due date</th><th scope="col">Status</th></tr></thead>
                <tbody>{state.evidenceRequests.map((item) => <tr key={item.id}><th scope="row"><button type="button" onClick={() => setSearchParams(updateQueryFilters(searchParams, { request: item.id, action: null, recordType: null, record: null }))}>{item.requestTitle}</button><small style={{ display: 'block' }}>{item.id}</small></th><td>{item.owner}</td><td>{formatDate(item.dueDate)}</td><td><Badge variant={item.status === 'approved' ? 'success' : item.status === 'expired' ? 'danger' : 'warning'}>{item.status}</Badge></td></tr>)}</tbody>
              </table>
            </DataTableShell>
            {selectedEvidenceRequest ? <Card style={{ padding: theme.spacing[4], display: 'grid', gap: theme.spacing[3] }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: theme.spacing[3] }}><div><div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>Selected evidence request</div><h3 style={{ margin: `${theme.spacing[1]} 0` }}>{selectedEvidenceRequest.requestTitle}</h3><span>{selectedEvidenceRequest.id}</span></div><Button variant="outline" onClick={() => setSearchParams(updateQueryFilters(searchParams, { request: null }))}>Close</Button></div>
              <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: theme.spacing[3], margin: 0 }}><div><dt>Owner</dt><dd>{selectedEvidenceRequest.owner}</dd></div><div><dt>Due date</dt><dd>{formatDate(selectedEvidenceRequest.dueDate)}</dd></div><div><dt>Status</dt><dd>{selectedEvidenceRequest.status}</dd></div><div><dt>Engagement</dt><dd>{selectedEvidenceRequest.engagementId}</dd></div><div><dt>Linked evidence</dt><dd>{selectedEvidenceRequest.linkedEvidence.join(', ') || 'None linked'}</dd></div><div><dt>Reuse count</dt><dd>{selectedEvidenceRequest.evidenceReuseCount}</dd></div></dl>
              <div style={{display:'flex',gap:theme.spacing[2],flexWrap:'wrap'}}>{selectedEvidenceRequest.status==='requested'?<Button disabled={!canEditAudit} title={!canEditAudit?'Requires Audits.edit permission':undefined} onClick={()=>openEvidenceRequestReview('submit')}>Submit Evidence for review</Button>:null}{selectedEvidenceRequest.status==='submitted'?<><Button disabled={!canApproveAudit||selectedEvidenceRequest.submittedByUserId===user?.id} title={selectedEvidenceRequest.submittedByUserId===user?.id?'Independent review requires a different user':!canApproveAudit?'Requires Audits.approve permission':undefined} onClick={()=>openEvidenceRequestReview('approved')}>Approve Evidence</Button><Button variant="danger" disabled={!canApproveAudit||selectedEvidenceRequest.submittedByUserId===user?.id} title={selectedEvidenceRequest.submittedByUserId===user?.id?'Independent review requires a different user':!canApproveAudit?'Requires Audits.approve permission':undefined} onClick={()=>openEvidenceRequestReview('rejected')}>Request changes</Button></>:null}</div>
              <p style={{margin:0,fontSize:theme.typography.sizes.xs,color:theme.colors.text.secondary}}>Linked Evidence is metadata/reference only. Approval records an independent review decision; it does not prove a binary attachment is stored or certify control effectiveness.</p>
              <div><strong>Review history</strong>{evidenceRequestHistoryLoading?<p role="status">Loading Evidence request history...</p>:evidenceRequestHistory.length?<ol style={{display:'grid',gap:theme.spacing[2],paddingLeft:theme.spacing[5]}}>{evidenceRequestHistory.map(event=><li key={event.id}><strong>{event.action.replaceAll('_',' ')}</strong> · {formatDate(event.createdAt)}<br/><small>{event.rationale} · Actor {event.actorUserId}</small></li>)}</ol>:<p>No governed review history is recorded. Legacy requests require submission to begin governed review.</p>}</div>
            </Card> : requestFilter ? <EmptyStatePanel title="Evidence request unavailable" description="The requested record is not available in this workspace or no longer exists." /> : null}
            <Card style={{ padding: theme.spacing[4] }}>
              <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Audit Analytics</div>
              <div style={{ marginTop: theme.spacing[3], display: 'grid', gap: theme.spacing[2], fontSize: theme.typography.sizes.sm }}>
                <div>Repeat findings: {state.analytics.repeatFindings ?? 'Not assessed'}</div>
                <div>Audit effectiveness: {state.analytics.auditEffectiveness == null ? 'Not assessed' : `${state.analytics.auditEffectiveness}%`} ({state.analytics.approvedTests} independently approved denominator)</div>
                <div>Awaiting/rejected review: {state.analytics.awaitingReviewTests}</div>
                <div>Legacy or unadopted tests: {state.analytics.legacyTests}</div>
                <div>Auditor productivity: {state.analytics.auditorProductivity == null ? 'Not assessed' : `${state.analytics.auditorProductivity} hrs average`}</div>
                <div>Top risk areas: {state.analytics.topRiskAreas.join(', ') || 'No linked findings'}</div>
              </div>
            </Card>
          </div>
        </PageSectionCard>
      </div>

      <AuditEntryModal
        kind={entryKind}
        open={entryKind !== null}
        state={state}
        allowed={entryKind==='workpaper'||entryKind==='test'?canEditAudit:canCreateAudit}
        permissionMessage={entryKind==='workpaper'||entryKind==='test'?'Requires Audits.edit permission.':'Requires Audits.create permission.'}
        onClose={() => setEntryKind(null)}
        onSubmit={saveEntry}
      />
      <Modal isOpen={workpaperReviewAction!==null} onClose={closeWorkpaperReview} title={workpaperReviewAction==='submit'?'Submit workpaper for review':workpaperReviewAction==='approved'?'Approve workpaper':'Reject workpaper'} footer={<><Button variant="outline" disabled={busyAction==='workpaper-review'} onClick={closeWorkpaperReview}>Cancel</Button><Button variant={workpaperReviewAction==='rejected'?'danger':'primary'} disabled={busyAction==='workpaper-review'||workpaperReviewRationale.trim().length<10||!workpaperReviewAcknowledged} onClick={()=>void runWorkpaperReview()}>{busyAction==='workpaper-review'?'Saving...':'Confirm decision'}</Button></>}><div style={{display:'grid',gap:theme.spacing[3]}}><p style={{margin:0}}>This action records your identity, rationale and timestamp in immutable workpaper review history.</p><label htmlFor="workpaper-review-rationale">Rationale<textarea id="workpaper-review-rationale" value={workpaperReviewRationale} maxLength={2000} onChange={event=>setWorkpaperReviewRationale(event.target.value)} placeholder="Enter at least 10 characters" /></label><small>{workpaperReviewRationale.length}/2000 characters</small><label style={{display:'flex',gap:theme.spacing[2],alignItems:'flex-start'}}><input type="checkbox" checked={workpaperReviewAcknowledged} onChange={event=>setWorkpaperReviewAcknowledged(event.target.checked)} /><span>I confirm this decision is based on the recorded workpaper metadata and evidence references.</span></label></div></Modal>
      <Modal isOpen={testReviewAction!==null} onClose={closeTestReview} title={testReviewAction==='submit'?'Submit fieldwork result':testReviewAction==='approved'?'Approve fieldwork result':'Reject fieldwork result'} footer={<><Button variant="outline" disabled={busyAction==='test-review'} onClick={closeTestReview}>Cancel</Button><Button variant={testReviewAction==='rejected'?'danger':'primary'} disabled={busyAction==='test-review'||testReviewRationale.trim().length<10||!testReviewAcknowledged||(testReviewAction==='submit'&&testConclusion.trim().length<10)} onClick={()=>void runTestReview()}>{busyAction==='test-review'?'Saving...':'Confirm decision'}</Button></>}><div style={{display:'grid',gap:theme.spacing[3]}}><p style={{margin:0}}>This action records your identity, rationale and timestamp in immutable fieldwork history. It does not certify attachment storage or evidence acceptance.</p>{testReviewAction==='submit'?<><label htmlFor="audit-test-result">Test result<select id="audit-test-result" value={testResult} onChange={event=>setTestResult(event.target.value as typeof testResult)}><option value="pass">Pass</option><option value="fail">Fail</option><option value="exception">Exception</option><option value="observation">Observation</option></select></label><label htmlFor="audit-test-conclusion">Conclusion<textarea id="audit-test-conclusion" value={testConclusion} maxLength={4000} onChange={event=>setTestConclusion(event.target.value)} placeholder="Record the conclusion in at least 10 characters" /></label><small>{testConclusion.length}/4000 characters</small></>:null}<label htmlFor="audit-test-review-rationale">Rationale<textarea id="audit-test-review-rationale" value={testReviewRationale} maxLength={2000} onChange={event=>setTestReviewRationale(event.target.value)} placeholder="Enter at least 10 characters" /></label><small>{testReviewRationale.length}/2000 characters</small><label style={{display:'flex',gap:theme.spacing[2],alignItems:'flex-start'}}><input type="checkbox" checked={testReviewAcknowledged} onChange={event=>setTestReviewAcknowledged(event.target.checked)} /><span>I confirm this action is based on the canonical Control, linked Evidence references and recorded test procedure.</span></label></div></Modal>
      <Modal isOpen={evidenceRequestAction!==null} onClose={closeEvidenceRequestReview} title={evidenceRequestAction==='submit'?'Submit Evidence for review':evidenceRequestAction==='approved'?'Approve Evidence request':'Request Evidence changes'} footer={<><Button variant="outline" disabled={busyAction==='evidence-request-review'} onClick={closeEvidenceRequestReview}>Cancel</Button><Button variant={evidenceRequestAction==='rejected'?'danger':'primary'} disabled={busyAction==='evidence-request-review'||evidenceRequestRationale.trim().length<10||!evidenceRequestAcknowledged||(evidenceRequestAction==='submit'&&!evidenceRequestSelection.length)} onClick={()=>void runEvidenceRequestReview()}>{busyAction==='evidence-request-review'?'Saving...':'Confirm decision'}</Button></>}><div style={{display:'grid',gap:theme.spacing[3]}}><p style={{margin:0}}>This action records your identity, rationale and timestamp in immutable Evidence request history.</p>{evidenceRequestAction==='submit'?<AuditEvidenceSelector value={evidenceRequestSelection} onChange={setEvidenceRequestSelection} disabled={busyAction==='evidence-request-review'} />:null}<label htmlFor="audit-evidence-review-rationale">Rationale<textarea id="audit-evidence-review-rationale" value={evidenceRequestRationale} maxLength={2000} onChange={event=>setEvidenceRequestRationale(event.target.value)} placeholder="Enter at least 10 characters" /></label><small>{evidenceRequestRationale.length}/2000 characters</small><label style={{display:'flex',gap:theme.spacing[2],alignItems:'flex-start'}}><input type="checkbox" checked={evidenceRequestAcknowledged} onChange={event=>setEvidenceRequestAcknowledged(event.target.checked)} /><span>I confirm this decision is based on the recorded request and canonical Evidence metadata, not an inferred file upload or control-effectiveness result.</span></label></div></Modal>
    </div>
  );
}
