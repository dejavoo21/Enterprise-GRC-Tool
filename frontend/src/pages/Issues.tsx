import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useWorkspace } from '../context/WorkspaceContext';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, ControlGovernanceSummary, EmptyStatePanel, PageHeader, PageSectionCard, PageToolbar } from '../components';
import { AppliedQueryFilter } from '../components/AppliedQueryFilter';
import { apiCall } from '../lib/api';
import { sortIssues } from '../lib/issueSort';
import { readAllowedFilter, updateQueryFilters } from '../lib/queryFilters';
import type { ApiResponse, IssuePriority, IssueRecord, IssueSourceType, IssueStatus } from '../types/issues';
import type { ActivityLedgerEntry } from '../types/activityLedger';
import './RiskWorkspaceShared.css';
import './RiskOperations.css';
import './RiskVisualSystem.css';
import { ActivityIcon, RefreshIcon } from '../components/icons';
import { RiskOperationsOverview, type OverviewNavigationIntent } from './RiskOperationsOverview';
import { deriveRiskOperationsMetrics } from '../lib/riskOperationsMetrics';
import { RISK_OPERATIONS_TABS, resolveRiskOperationsTab, type RiskOperationsTab } from '../lib/riskOperationsNavigation';
import { RiskOperationalQueue } from './RiskOperationalQueue';

const API_BASE = '/api/v1';

const OPERATIONS_TABS = RISK_OPERATIONS_TABS;
type OperationsTab = RiskOperationsTab;

const TAB_LABELS: Record<OperationsTab, string> = {
  overview: 'Overview', tracker: 'Action Tracker', treatments: 'Treatment Actions', controls: 'Control Actions', evidence: 'Evidence Requests', overdue: 'Overdue Items', reports: 'Reports',
};
const priorityVariant: Record<IssuePriority, 'danger' | 'warning' | 'info' | 'success'> = {
  Critical: 'danger', High: 'warning', Medium: 'info', Low: 'success',
};
const statusVariant: Record<IssueStatus, 'danger' | 'info' | 'warning' | 'success'> = {
  Open:'danger','In Progress':'info',Blocked:'danger','Awaiting Evidence':'warning','Awaiting Review':'warning',Completed:'success',Deferred:'warning',Cancelled:'success',Pending:'warning',Resolved:'success',
};
const SOURCE_OPTIONS: ('ALL' | IssueSourceType)[] = ['ALL', 'Risk', 'Treatment', 'Control', 'Evidence', 'Audit Readiness', 'Regulatory', 'Workflow', 'Incident', 'Vulnerability', 'Access Review', 'Asset Review', 'Vendor', 'Review Task', 'Training', 'Manual'];
const ISSUE_STATUSES: IssueStatus[] = ['Open', 'In Progress', 'Blocked', 'Awaiting Evidence', 'Awaiting Review', 'Completed', 'Deferred', 'Cancelled', 'Pending', 'Resolved'];
const ISSUE_QUERY_VIEWS = {
  treatment: { tab: 'treatments', source: 'Treatment', label: 'Treatment actions' },
  control: { tab: 'controls', source: 'Control', label: 'Control actions' },
  evidence: { tab: 'evidence', source: 'Evidence', label: 'Evidence requests' },
  'audit-blocker': { tab: 'tracker', source: 'Audit Readiness', label: 'Audit blockers' },
} as const satisfies Record<string, { tab: OperationsTab; source: IssueSourceType; label: string }>;
type IssueQueryType = keyof typeof ISSUE_QUERY_VIEWS;
const readIssueQueryType = (value: string | null): IssueQueryType | null => value && value in ISSUE_QUERY_VIEWS ? value as IssueQueryType : null;

function formatDate(value?: string) {
  if (!value) return 'No due date';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return <div className="riskOperationsDetailRow"><span>{label}</span><strong>{value}</strong></div>;
}

type SummaryItem = { label: string; value: number; tone?: 'danger' | 'warning' | 'info' | 'success' | 'default' };

function SummaryRows({ items }: { items: SummaryItem[] }) {
  const max = Math.max(1, ...items.map(item => item.value));
  return <div className="riskOperationsSummaryRows">{items.map((item) => <div key={item.label} className="riskOperationsSummaryRow"><span>{item.label}</span><strong>{item.value.toLocaleString()}</strong><small>{Math.round(item.value / max * 100)}%</small><i aria-hidden="true"><b style={{width:`${item.value / max * 100}%`}} /></i></div>)}</div>;
}

function IntegrationReadyState({ kind }: { kind: 'control' | 'evidence' }) {
  const isControl = kind === 'control';
  return <section className="riskOperationsIntegration" aria-labelledby={`${kind}-integration-title`}>
    <div className="riskOperationsIntegrationIntro"><span className="roHeroIcon" aria-hidden="true"><ActivityIcon size={24}/></span><div><Badge variant="info">Integration ready</Badge><h2 id={`${kind}-integration-title`}>{isControl ? 'Connect a control action source' : 'No evidence requests are currently available'}</h2><p>{isControl ? 'No control actions are fabricated. This view is ready for a tenant-scoped control action source when one is connected.' : 'Evidence requests will appear here only when a persisted evidence action source is available.'}</p></div></div>
    <div className="riskOperationsIntegrationGrid"><article><h3>Source readiness</h3><ul><li>Tenant-scoped authentication</li><li>Stable source identifiers</li><li>Owner and due-date mapping</li><li>Status synchronization</li></ul></article><article><h3>Potential sources</h3><div className="riskOperationsSourceChips">{(isControl ? ['ServiceNow','Jira','Microsoft Defender','SAP','Microsoft Excel','GRC Platform'] : ['Evidence Workspace','Audit Readiness','Control Testing']).map(source=><span key={source}>{source}</span>)}</div></article><article><h3>Data preview</h3><p>{isControl ? 'Action ID · Control ID · Risk Ref ID · Owner · Status · Priority · Due date' : 'Evidence ID · Control ID · Risk Ref ID · Owner · Review state · Expiry date'}</p></article></div>
  </section>;
}

function EvidenceRequestsView({ issues, selected, onSelect, onOpenSource }: { issues: IssueRecord[]; selected: IssueRecord | null; onSelect: (id: string) => void; onOpenSource: (sourceReference: string) => void }) {
  const [query, setQuery] = useState('');
  const matching = issues.filter((issue) => {
    const term = query.trim().toLowerCase();
    return !term || [issue.actionRef, issue.title, issue.linkedRiskRef, issue.owner, issue.sourceReference].some(value => value?.toLowerCase().includes(term));
  });

  return <section className="riskEvidenceWorkspace" aria-labelledby="evidence-requests-title">
    <div className="riskEvidenceHeader">
      <div><span className="riEyebrow">Assurance workflow</span><h2 id="evidence-requests-title">Evidence Requests</h2><p>Track evidence requested for risks, controls, and operational assurance activities.</p></div>
      <Badge variant={issues.length ? 'info' : 'default'}>{issues.length} persisted requests</Badge>
    </div>
    <div className="riskEvidenceToolbar">
      <input type="search" aria-label="Search evidence requests" placeholder="Search evidence ID, title, risk or owner..." value={query} onChange={event => setQuery(event.target.value)} />
      <Button variant="outline" onClick={() => setQuery('')} disabled={!query}>Clear search</Button>
    </div>
    {!matching.length ? <div className="riskEvidenceEmpty">
      <span className="roHeroIcon" aria-hidden="true"><ActivityIcon size={24}/></span>
      <div><Badge variant="info">Integration ready</Badge><h3>{issues.length ? 'No evidence requests match this search' : 'No evidence requests are currently available'}</h3><p>{issues.length ? 'Clear or change the search to review other persisted requests.' : 'This workspace does not currently expose persisted Evidence-source actions. Requests will appear here only when a real evidence workflow is connected.'}</p></div>
    </div> : <div className="riskEvidenceSplit">
      <section className="riskEvidenceTableCard">
        <div className="riskEvidenceTableScroll" role="region" aria-label="Evidence requests" tabIndex={0}><table><thead><tr>{['Evidence ID','Evidence title','Risk Ref ID','Owner','Linked control','Review state','Priority','Due date'].map(label => <th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{matching.map(issue => <tr key={issue.id} className={selected?.id === issue.id ? 'riskOperationsSelectedRow' : ''} tabIndex={0} onClick={() => onSelect(issue.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(issue.id); } }}><th scope="row">{issue.actionRef || issue.sourceReference || issue.id}</th><td><strong>{issue.title}</strong><small>{issue.domain}</small></td><td>{issue.linkedRiskRef || 'Not linked'}</td><td>{issue.owner || 'Not assigned'}</td><td>{issue.linkedControlIds.join(', ') || 'Not linked'}</td><td><Badge variant={statusVariant[issue.status]}>{issue.status}</Badge></td><td><Badge variant={priorityVariant[issue.priority]}>{issue.priority}</Badge></td><td className={issue.isOverdue ? 'riskOperationsOverdueText' : ''}>{formatDate(issue.dueDate)}</td></tr>)}</tbody></table></div>
      </section>
      <aside className="riskEvidenceDetail">
        {selected ? <><div className="riskEvidenceDetailTitle"><div><span className="riskOperationsReference">{selected.actionRef || selected.sourceReference || selected.id}</span><h3>{selected.title}</h3><p>{selected.description || 'No evidence request description has been recorded.'}</p></div><Badge variant={priorityVariant[selected.priority]}>{selected.priority}</Badge></div>{selected.domain === 'Audit Evidence Request' && selected.sourceReference ? <Button variant="outline" onClick={() => onOpenSource(selected.sourceReference!)}>Open Audit request</Button> : null}<div className="riskOperationsDetailRows"><DetailRow label="Linked Risk Ref ID" value={selected.linkedRiskRef || 'Not linked'} /><DetailRow label="Linked controls" value={selected.linkedControlIds.join(', ') || 'Not linked'} /><DetailRow label="Evidence owner" value={selected.owner || 'Not assigned'} /><DetailRow label="Review state" value={selected.status} /><DetailRow label="Due date" value={formatDate(selected.dueDate)} /><DetailRow label="Last updated" value={formatDate(selected.updatedAt)} /></div><div className="riskOperationsCiaNote"><strong>Evidence required</strong><span>{selected.evidenceRequired || 'No evidence requirement has been recorded.'}</span></div><div className="riskOperationsCiaNote"><strong>Linked evidence</strong><span>{selected.linkedEvidenceIds.join(', ') || 'No evidence has been linked.'}</span></div><div className="riskOperationsCiaNote"><strong>Control governance</strong><ControlGovernanceSummary controlIds={selected.linkedControlIds} /></div></> : <div className="riskOperationsEmptyDetail"><h3>Select an evidence request</h3><p>Choose a persisted request to review its risk, control, owner, due date, and review state.</p></div>}
      </aside>
    </div>}
  </section>;
}

export function Issues() {
  const { currentWorkspace } = useWorkspace();
  return <WorkspaceIssues key={currentWorkspace.id} />;
}

function WorkspaceIssues() {
  const navigate = useNavigate();
  const { currentWorkspace } = useWorkspace();
  const { hasPermission } = useAuth();
  const canEditActions = hasPermission('Risks', 'edit');
  const [searchParams, setSearchParams] = useSearchParams();
  const [issues, setIssues] = useState<IssueRecord[]>([]);
  const [issuesWorkspaceId, setIssuesWorkspaceId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<OperationsTab>(() => resolveRiskOperationsTab(searchParams));
  const [search, setSearch] = useState('');
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [ownerFilter, setOwnerFilter] = useState('');
  const [dueFilter, setDueFilter] = useState<'ALL'|'OVERDUE'|'WEEK'|'NO_DATE'>('ALL');
  const [sort, setSort] = useState('source');
  const [savingAction, setSavingAction] = useState(false);
  const actionUpdateLock = useRef(false);
  const issueRequestSequence = useRef(0);
  const historyRequestSequence = useRef(0);
  const actionMutationSequence = useRef(0);
  const selectedIssueIdRef = useRef<string | null>(null);
  selectedIssueIdRef.current = selectedIssueId;
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [actionFeedbackIsError, setActionFeedbackIsError] = useState(false);
  const [actionHistory, setActionHistory] = useState<ActivityLedgerEntry[]>([]);
  const tabListRef = useRef<HTMLDivElement>(null);
  const issuePriorities: IssuePriority[] = ['Critical', 'High', 'Medium', 'Low'];
  const queryType = readIssueQueryType(searchParams.get('type'));
  const requestedActionId = searchParams.get('record') || '';
  const statusFilter: 'ALL' | IssueStatus = readAllowedFilter(searchParams, 'status', ISSUE_STATUSES) ?? 'ALL';
  const statusGroup = searchParams.get('statusGroup') === 'active' ? 'active' : null;
  const priorityFilter: 'ALL' | IssuePriority = readAllowedFilter(searchParams, 'priority', issuePriorities) ?? 'ALL';
  const priorityGroup = searchParams.get('priorityGroup') === 'critical-high' ? 'critical-high' : null;
  const setQueryFilter = (key: string, value: string | null) => setSearchParams(updateQueryFilters(searchParams, { [key]: value }));
  const setStatusFilter = (value: 'ALL' | IssueStatus) => setSearchParams(updateQueryFilters(searchParams, {
    status: value === 'ALL' ? null : value,
    statusGroup: null,
  }));
  const setPriorityFilter = (value: 'ALL' | IssuePriority) => setSearchParams(updateQueryFilters(searchParams, {
    priority: value === 'ALL' ? null : value,
    priorityGroup: null,
  }));

  const fetchIssues = useCallback(async () => {
    const sequence = ++issueRequestSequence.current;
    try {
      setLoading(true); setError(null);
      const result = await apiCall<ApiResponse<IssueRecord[]>>(`${API_BASE}/issues`);
      const data = result.data;
      if (!Array.isArray(data)) throw new Error(result.error?.message || 'Unexpected issue response');
      if (sequence !== issueRequestSequence.current) return;
      setIssues(data);
      setIssuesWorkspaceId(currentWorkspace.id);
      setSelectedIssueId((current) => current && data.some((item) => item.id === current) ? current : null);
    } catch (err) {
      if (sequence === issueRequestSequence.current) setError(err instanceof Error ? err.message : 'Failed to load issue register');
    } finally {
      if (sequence === issueRequestSequence.current) setLoading(false);
    }
  }, [currentWorkspace.id]);

  useEffect(() => {
    const issueSequenceRef = issueRequestSequence;
    const historySequenceRef = historyRequestSequence;
    const mutationSequenceRef = actionMutationSequence;
    void fetchIssues();
    return () => {
      issueSequenceRef.current++;
      historySequenceRef.current++;
      mutationSequenceRef.current++;
      actionUpdateLock.current = false;
    };
  }, [fetchIssues]);

  useEffect(() => {
    const requestedTab = resolveRiskOperationsTab(searchParams);
    if (requestedTab !== activeTab) setActiveTab(requestedTab);
  }, [activeTab, searchParams]);

  const sourceOptions = SOURCE_OPTIONS;
  const tabSource: 'ALL' | IssueSourceType = activeTab === 'treatments' ? 'Treatment' : activeTab === 'controls' ? 'Control' : activeTab === 'evidence' ? 'Evidence' : 'ALL';
  const explicitSourceFilter = readAllowedFilter(searchParams, 'source', sourceOptions.filter((value): value is IssueSourceType => value !== 'ALL'));
  const sourceFilter: 'ALL' | IssueSourceType = queryType ? ISSUE_QUERY_VIEWS[queryType].source : explicitSourceFilter ?? tabSource;
  const setSourceFilter = (value: 'ALL' | IssueSourceType) => setQueryFilter('source', value === 'ALL' ? null : value);

  const filteredIssues = useMemo(() => {
    const searchTerm = search.trim().toLowerCase();
    return sortIssues(issues.filter((issue) => {
      if (ownerFilter && issue.owner !== ownerFilter) return false;
      if (statusGroup === 'active' && ['Completed', 'Cancelled', 'Resolved'].includes(issue.status)) return false;
      if (!statusGroup && statusFilter !== 'ALL' && issue.status !== statusFilter) return false;
      if (priorityGroup === 'critical-high' && issue.priority !== 'Critical' && issue.priority !== 'High') return false;
      if (!priorityGroup && priorityFilter !== 'ALL' && issue.priority !== priorityFilter) return false;
      if (sourceFilter !== 'ALL' && issue.sourceType !== sourceFilter) return false;
      if (dueFilter === 'OVERDUE' && !issue.isOverdue) return false;
      if (dueFilter === 'NO_DATE' && issue.dueDate) return false;
      if (dueFilter === 'WEEK') { const due = issue.dueDate ? new Date(issue.dueDate).getTime() : 0; const now = Date.now(); if (!due || due < now || due > now + 7 * 86400000) return false; }
      if (!searchTerm) return true;
      return [issue.id, issue.actionRef ?? '', issue.linkedRiskRef ?? '', issue.linkedTreatmentPlanId ?? '', issue.title, issue.owner, issue.domain, issue.sourceType, issue.description ?? ''].some((value) => value.toLowerCase().includes(searchTerm));
    }), sort);
  }, [issues, priorityFilter, priorityGroup, search, sourceFilter, statusFilter, statusGroup, ownerFilter, dueFilter, sort]);

  useEffect(() => { setPage(1); }, [search, statusFilter, statusGroup, priorityFilter, priorityGroup, sourceFilter, ownerFilter, dueFilter, pageSize, sort]);

  const totalPages = Math.max(1, Math.ceil(filteredIssues.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedIssues = filteredIssues.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const selectedIssue = issues.find((item) => item.id === selectedIssueId) ?? null;
  const requestedAction = requestedActionId && issuesWorkspaceId === currentWorkspace.id ? issues.find((item) => item.id === requestedActionId) ?? null : null;
  useEffect(() => {
    if (!requestedAction || selectedIssueId === requestedAction.id) return;
    setOwnerFilter(''); setDueFilter('ALL'); setSearch(''); setPage(1); setSort('source');
    setActiveTab('tracker'); setSelectedIssueId(requestedAction.id);
    setSearchParams(current => updateQueryFilters(current, { tab:'tracker', status:null, statusGroup:null, priority:null, priorityGroup:null, source:null, type:null }));
  }, [requestedAction, selectedIssueId, setSearchParams]);
  const operationalMetrics = useMemo(() => deriveRiskOperationsMetrics(issues), [issues]);
  const openIssues = operationalMetrics.liveIssues;
  const escalations = useMemo(() => openIssues.filter((item) => item.priority === 'Critical' || item.priority === 'High').sort((a, b) => Number(b.priority === 'Critical') - Number(a.priority === 'Critical') || Number(b.isOverdue) - Number(a.isOverdue)), [openIssues]);
  const overdueIssues = useMemo(() => openIssues.filter((item) => item.isOverdue).sort((a, b) => new Date(a.dueDate || 0).getTime() - new Date(b.dueDate || 0).getTime()), [openIssues]);
  const dueThisWeek = useMemo(() => { const now = new Date(); const limit = new Date(now); limit.setDate(now.getDate() + 7); return issues.filter((item) => item.dueDate && !item.isOverdue && new Date(item.dueDate).getTime() <= limit.getTime()).length; }, [issues]);

  const summaryMetrics = useMemo(() => [
    { label: 'Open actions', value: openIssues.length, detail: 'Active action signals across linked sources', tone: openIssues.length > 0 ? 'danger' as const : 'success' as const },
    { label: 'Due this week', value: dueThisWeek, detail: 'Actions due within seven days', tone: dueThisWeek > 0 ? 'warning' as const : 'default' as const },
    { label: 'Overdue Items', value: overdueIssues.length, detail: 'Past due follow-up', tone: overdueIssues.length > 0 ? 'danger' as const : 'default' as const },
    { label: 'Critical actions', value: operationalMetrics.criticalCount, detail: 'Immediate escalation items', tone: 'warning' as const },
    { label: 'Blocked actions', value: openIssues.filter((item) => item.status === 'Blocked').length, detail: 'Actions unable to progress', tone: 'danger' as const },
    { label: 'Outside appetite', value: openIssues.filter((item) => item.outsideAppetite).length, detail: 'Actions linked to methodology breaches', tone: 'danger' as const },
    { label: 'Source Systems', value: operationalMetrics.sourceCount, detail: 'Current operational sources', tone: 'primary' as const },
  ], [dueThisWeek, openIssues, operationalMetrics, overdueIssues.length]);
  const overviewMetrics = useMemo(() => [summaryMetrics[0], summaryMetrics[3], summaryMetrics[2], summaryMetrics[6]], [summaryMetrics]);
  const domainSummary = operationalMetrics.domains;
  const sourceSummary = useMemo<SummaryItem[]>(() => sourceOptions.filter((item) => item !== 'ALL').map((source) => ({ label: source, value: issues.filter((item) => item.sourceType === source).length })), [issues, sourceOptions]);
  const ownerSummary = useMemo<SummaryItem[]>(() => Array.from(new Set(issues.map((item) => item.owner).filter(Boolean))).map((owner) => ({ label: owner, value: issues.filter((item) => item.owner === owner).length })).sort((a, b) => b.value - a.value), [issues]);
  const prioritySummary = useMemo<SummaryItem[]>(() => (['Critical', 'High', 'Medium', 'Low'] as IssuePriority[]).map((priority) => ({ label: priority, value: issues.filter((item) => item.priority === priority).length, tone: priorityVariant[priority] })), [issues]);
  const statusSummary = useMemo<SummaryItem[]>(() => ISSUE_STATUSES.map((status) => ({ label: status, value: issues.filter((item) => item.status === status).length, tone: statusVariant[status] })), [issues]);
  const overviewStatuses = operationalMetrics.statuses;
  const overdueOwnerSummary = useMemo<SummaryItem[]>(() => Array.from(new Set(overdueIssues.map(item => item.owner))).map(owner => ({ label: owner, value: overdueIssues.filter(item => item.owner === owner).length })).sort((a,b)=>b.value-a.value), [overdueIssues]);
  const assuranceSummary = useMemo<SummaryItem[]>(() => [
    { label:'Awaiting evidence', value:issues.filter(item=>item.status==='Awaiting Evidence').length, tone:'warning' },
    { label:'Evidence linked', value:issues.filter(item=>item.linkedEvidenceIds.length>0).length, tone:'success' },
    { label:'Controls linked', value:issues.filter(item=>item.linkedControlIds.length>0).length, tone:'info' },
    { label:'Blocked', value:issues.filter(item=>item.status==='Blocked').length, tone:'danger' },
  ] as SummaryItem[], [issues]);

  useEffect(() => {
    const sequence = ++historyRequestSequence.current;
    const requestedIssueId = selectedIssueId;
    setActionFeedback(null);
    setActionFeedbackIsError(false);
    setActionHistory([]);
    if (!requestedIssueId) return;
    void apiCall<ApiResponse<IssueRecord>>(`${API_BASE}/issues/${encodeURIComponent(requestedIssueId)}`)
      .then(result => {
        if (sequence === historyRequestSequence.current && selectedIssueIdRef.current === requestedIssueId) setActionHistory(result.data?.activityHistory || []);
      })
      .catch(historyError => {
        if (sequence !== historyRequestSequence.current || selectedIssueIdRef.current !== requestedIssueId) return;
        setActionFeedback(historyError instanceof Error ? `Audit history unavailable: ${historyError.message}` : 'Audit history unavailable.');
      });
  }, [selectedIssueId]);

  const readActionHistory = async (id: string) => {
    const result = await apiCall<ApiResponse<IssueRecord>>(`${API_BASE}/issues/${encodeURIComponent(id)}`);
    return result.data?.activityHistory || [];
  };

  const resetFilters = () => { setOwnerFilter(''); setDueFilter('ALL'); setSearch(''); setSearchParams(updateQueryFilters(searchParams, { status: null, statusGroup: null, priority: null, priorityGroup: null, source: null, type: null })); };
  const selectIssue = (id: string) => { setSearchParams(current => updateQueryFilters(current, { record:null })); setSelectedIssueId(id); };
  const updateSelectedAction = async (updates: Partial<IssueRecord>) => {
    if (actionUpdateLock.current || !canEditActions) return;
    if (!selectedIssue) return;
    actionUpdateLock.current = true;
    const sequence = ++actionMutationSequence.current;
    const requestedIssueId = selectedIssue.id;
    const payload = { ...updates };
    try {
      setSavingAction(true); setActionFeedback(null); setActionFeedbackIsError(false);
      const result = await apiCall<ApiResponse<IssueRecord>>(`${API_BASE}/issues/${encodeURIComponent(requestedIssueId)}`, { method:'PATCH', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload) });
      if (!result.data) throw new Error(result.error?.message || 'Action update failed');
      setIssues(current => current.map(item => item.id === result.data!.id ? result.data! : item));
      const history = await readActionHistory(requestedIssueId);
      if (sequence !== actionMutationSequence.current || selectedIssueIdRef.current !== requestedIssueId) return;
      historyRequestSequence.current++;
      setActionHistory(history);
      setActionFeedback('Action updated and recorded in the activity ledger.');
    } catch (updateError) {
      if (sequence === actionMutationSequence.current && selectedIssueIdRef.current === requestedIssueId) {
        setActionFeedbackIsError(true);
        setActionFeedback(updateError instanceof Error ? updateError.message : 'Action update failed');
      }
    } finally {
      if (sequence === actionMutationSequence.current) {
        actionUpdateLock.current = false;
        setSavingAction(false);
      }
    }
  };
  const selectTab = (tab: OperationsTab) => {
    const source = tab === 'treatments' ? 'Treatment' : tab === 'controls' ? 'Control' : tab === 'evidence' ? 'Evidence' : null;
    setActiveTab(tab);
    setSearchParams(current => updateQueryFilters(current, { tab: tab === 'overview' ? null : tab, source, type: null, record:null }));
  };
  const openOverviewTab = (tab: OperationsTab, intent: OverviewNavigationIntent = {}) => {
    const source = tab === 'treatments' ? 'Treatment' : tab === 'controls' ? 'Control' : tab === 'evidence' ? 'Evidence' : null;
    setOwnerFilter('');
    setDueFilter('ALL');
    setSearch('');
    setSelectedIssueId(null);
    setPage(1);
    setSort(intent.sort ?? 'source');
    setActiveTab(tab);
    setSearchParams(current => updateQueryFilters(current, {
      tab: tab === 'overview' ? null : tab,
      source,
      status: null,
      statusGroup: intent.statusGroup ?? null,
      priority: intent.priority ?? null,
      priorityGroup: intent.priorityGroup ?? null,
      type: null,
      record: null,
    }));
    requestAnimationFrame(() => tabListRef.current?.querySelector<HTMLButtonElement>(`#risk-operations-tab-${tab}`)?.focus());
  };
  const changePage = (nextPage: number) => {
    const boundedPage = Math.min(totalPages, Math.max(1, nextPage));
    setPage(boundedPage);
    setSelectedIssueId(null);
    setSearchParams(current => updateQueryFilters(current, { record:null }));
  };
  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = index;
    if (event.key === 'ArrowRight') next = (index + 1) % OPERATIONS_TABS.length;
    else if (event.key === 'ArrowLeft') next = (index - 1 + OPERATIONS_TABS.length) % OPERATIONS_TABS.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = OPERATIONS_TABS.length - 1;
    else return;
    event.preventDefault(); selectTab(OPERATIONS_TABS[next]);
    tabListRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  if (loading || error) return <div className="riskWorkspacePage riskOperationsPage"><PageHeader breadcrumb="Risk Management / Risk Operations" title="Risk Operations" description="Derived operational issue register linked to active platform records." /><EmptyStatePanel eyebrow="Incident & Issue Management" title={loading ? 'Loading issue register' : 'Unable to load issue register'} description={loading ? 'The platform is compiling current issue records from existing operational sources.' : error || 'Unable to load issues.'} actions={error ? <Button variant="primary" onClick={() => void fetchIssues()}>Retry</Button> : undefined} /></div>;

  return <section className="riskWorkspacePage riskOperationsPage" aria-label="Risk Operations">
    <header className="roHero">
      <div className="roHeroIntro"><span className="roHeroIcon" aria-hidden="true"><ActivityIcon size={27} /></span><div><p className="roEyebrow">Risk Management / Risk Operations</p><h1>Risk Operations</h1><p>Enterprise action tracker for risk treatment, evidence, review, and operational follow-up.</p></div></div>
      <div className="roHeroRight"><div className="roHeroActions"><Button variant="outline" onClick={() => void fetchIssues()}><RefreshIcon size={16} /> Refresh</Button><span>Detect. Escalate. Resolve. Evidence.</span></div></div>
    </header>

    {queryType || statusFilter !== 'ALL' || statusGroup || priorityFilter !== 'ALL' || priorityGroup || sourceFilter !== 'ALL' ? <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} aria-label="Applied Risk Operations filters">
      {queryType ? <AppliedQueryFilter label={ISSUE_QUERY_VIEWS[queryType].label} description={`Showing persisted ${ISSUE_QUERY_VIEWS[queryType].source} actions in this workspace.`} onRemove={() => setQueryFilter('type', null)} /> : null}
      {statusFilter !== 'ALL' ? <AppliedQueryFilter label={`Status: ${statusFilter}`} onRemove={() => setStatusFilter('ALL')} /> : null}
      {statusGroup === 'active' ? <AppliedQueryFilter label="Status: Active actions" onRemove={() => setSearchParams(updateQueryFilters(searchParams, { statusGroup: null }))} /> : null}
      {priorityFilter !== 'ALL' ? <AppliedQueryFilter label={`Priority: ${priorityFilter}`} onRemove={() => setPriorityFilter('ALL')} /> : null}
      {priorityGroup === 'critical-high' ? <AppliedQueryFilter label="Priority: Critical and High" onRemove={() => setSearchParams(updateQueryFilters(searchParams, { priorityGroup: null }))} /> : null}
      {explicitSourceFilter && !queryType ? <AppliedQueryFilter label={`Source: ${explicitSourceFilter}`} onRemove={() => setSourceFilter('ALL')} /> : null}
    </div> : null}
    {requestedActionId && !loading && issuesWorkspaceId === currentWorkspace.id && !requestedAction ? <div className="riskActionFeedback riskActionFeedback-error" role="alert">The requested Risk Action is not available in this workspace. <Button variant="ghost" size="sm" onClick={() => setSearchParams(current => updateQueryFilters(current, { record:null }))}>Return to the action tracker</Button></div> : null}

    <div className="riskOperationsTabs" role="tablist" aria-label="Risk Operations views" ref={tabListRef}>
      {OPERATIONS_TABS.map((tab, index) => <button key={tab} type="button" role="tab" aria-selected={activeTab === tab} aria-controls={`risk-operations-panel-${tab}`} id={`risk-operations-tab-${tab}`} tabIndex={activeTab === tab ? 0 : -1} className={activeTab === tab ? 'riskOperationsTab riskOperationsTabActive' : 'riskOperationsTab'} onClick={() => selectTab(tab)} onKeyDown={(event) => handleTabKeyDown(event, index)}>{TAB_LABELS[tab]}</button>)}
    </div>

    <section id={`risk-operations-panel-${activeTab}`} role="tabpanel" aria-labelledby={`risk-operations-tab-${activeTab}`} className="riskOperationsPanel">
      {activeTab === 'overview' ? <RiskOperationsOverview metrics={overviewMetrics} domains={domainSummary} statuses={overviewStatuses} total={openIssues.length} escalations={escalations} overdueCount={overdueIssues.length} openCount={openIssues.length} onTab={openOverviewTab} formatDate={formatDate} onIssue={(issue) => { resetFilters(); openOverviewTab('tracker'); setSearch(issue.linkedRiskRef || issue.id); setSelectedIssueId(issue.id); setPage(1); }} /> : null}
      {(['tracker','treatments','controls'] as OperationsTab[]).includes(activeTab) ? <><PageToolbar actions={<div className="riskOperationsToolbarActions"><Badge variant="default" size="sm">{filteredIssues.length} records</Badge><Button variant="ghost" onClick={resetFilters}>Reset filters</Button></div>}><div className="riskOperationsFilters">
        <input aria-label="Search actions" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search Action ID, Risk Ref ID, title, owner, or source" />
        <select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as 'ALL' | IssueStatus)}><option value="ALL">All statuses</option>{ISSUE_STATUSES.map((value) => <option key={value}>{value}</option>)}</select>
        <select aria-label="Filter by priority" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value as 'ALL' | IssuePriority)}><option value="ALL">All priorities</option>{(['Critical', 'High', 'Medium', 'Low'] as IssuePriority[]).map((value) => <option key={value}>{value}</option>)}</select>
        <select aria-label="Filter by source" value={sourceFilter} onChange={(event) => setSourceFilter(event.target.value as 'ALL' | IssueSourceType)}>{sourceOptions.map((value) => <option key={value} value={value}>{value === 'ALL' ? 'All sources' : value}</option>)}</select>
      <select aria-label="Filter by owner" value={ownerFilter} onChange={event => setOwnerFilter(event.target.value)}><option value="">All owners</option>{[...new Set(issues.map(issue => issue.owner).filter(Boolean))].sort().map(owner => <option key={owner} value={owner}>{owner}</option>)}</select>
      <select aria-label="Filter by due state" value={dueFilter} onChange={event=>setDueFilter(event.target.value as typeof dueFilter)}><option value="ALL">All due states</option><option value="OVERDUE">Overdue</option><option value="WEEK">Due this week</option><option value="NO_DATE">No due date</option></select></div></PageToolbar>
      {activeTab === 'treatments' && filteredIssues.length ? <section className="riskOperationsFocusMetrics" aria-label="Treatment action summary">{[['Total treatment actions',filteredIssues.length],['In progress',filteredIssues.filter(i=>i.status==='In Progress').length],['Awaiting review',filteredIssues.filter(i=>i.status==='Awaiting Review').length],['Overdue',filteredIssues.filter(i=>i.isOverdue).length],['Completed',filteredIssues.filter(i=>i.status==='Completed').length]].map(([metric,value])=><article key={metric}><span>{metric}</span><strong>{value}</strong></article>)}</section> : null}
      {filteredIssues.length === 0 ? activeTab === 'controls' ? <IntegrationReadyState kind="control"/> : activeTab === 'evidence' ? <IntegrationReadyState kind="evidence"/> : <EmptyStatePanel eyebrow="Risk Management / Risk Operations" title={`No ${TAB_LABELS[activeTab].toLowerCase()} match the current filters`} description="Change or reset the filters to review other operational actions." actions={<Button variant="secondary" onClick={resetFilters}>Reset Filters</Button>} /> : <div className="riskOperationsGrid">
        <PageSectionCard title="Enterprise Action Tracker" subtitle={`Showing ${(currentPage - 1) * pageSize + 1}-${Math.min(currentPage * pageSize, filteredIssues.length)} of ${filteredIssues.length} records.`} action={<label className="riskOperationsSort">Sort by <select aria-label="Sort action tracker" value={sort} onChange={event => setSort(event.target.value)}><option value="source">Source order</option><option value="due">Due date (earliest)</option><option value="priority">Highest priority</option><option value="title">Issue title</option></select></label>}>
          <div className="riskWorkspaceTableScroll riskOperationsTableViewport" tabIndex={0} aria-label="Enterprise action tracker, scroll for more records"><table className="riskWorkspaceTable"><thead><tr><th><span className="srOnly">Select</span></th>{['Action ID', 'Action', 'Risk Ref ID', 'Owner', 'Source', 'Status', 'Priority', 'Due Date'].map((header) => <th key={header}>{header}</th>)}</tr></thead><tbody>{pagedIssues.map((issue) => { const isSelected = selectedIssue?.id === issue.id; return <tr key={issue.id} className={isSelected ? 'riskOperationsSelectedRow' : ''} onClick={() => selectIssue(issue.id)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();selectIssue(issue.id);}}} tabIndex={0}><td><input type="checkbox" aria-label={`Select ${issue.actionRef || issue.title}`} checked={isSelected} readOnly /></td><td><span className="riskOperationsReference" title={issue.actionRef || issue.id}>{issue.actionRef || 'Pending reference'}</span></td><td><button type="button" className="riskOperationsIssueTitle" aria-pressed={isSelected} onClick={() => selectIssue(issue.id)}>{issue.title}</button><span>{issue.domain}</span></td><td>{issue.linkedRiskRef || 'Not linked'}</td><td>{issue.owner}</td><td>{issue.sourceType}</td><td><Badge variant={statusVariant[issue.status]}>{issue.status}</Badge></td><td><Badge variant={priorityVariant[issue.priority]}>{issue.priority}</Badge></td><td className={issue.isOverdue ? 'riskOperationsOverdueText' : ''}>{formatDate(issue.dueDate)}</td></tr>; })}</tbody></table></div>
          <div className="riskOperationsPagination" aria-label="Action tracker pagination"><Button variant="outline" disabled={currentPage === 1} onClick={() => changePage(currentPage - 1)}>Previous</Button><label>Rows per page <select aria-label="Action rows per page" value={pageSize} onChange={event => setPageSize(Number(event.target.value))}>{[10,25,50].map(size => <option key={size} value={size}>{size}</option>)}</select></label><span>{filteredIssues.length} records · Page {currentPage} of {totalPages}</span><Button variant="outline" disabled={currentPage === totalPages} onClick={() => changePage(currentPage + 1)}>Next</Button></div>
        </PageSectionCard>
        {selectedIssue ? <PageSectionCard title="Selected Action" subtitle="Selected action and linked enterprise context." action={<Badge variant={priorityVariant[selectedIssue.priority]}>{selectedIssue.priority}</Badge>}><div className="riskOperationsDetail"><div><h3>{selectedIssue.title}</h3><p>{selectedIssue.description || 'No additional action description has been recorded.'}</p></div><div className="riskOperationsBadgeRow"><Badge variant={statusVariant[selectedIssue.status]}>{selectedIssue.status}</Badge><Badge variant="default">{selectedIssue.sourceType}</Badge>{selectedIssue.isOverdue ? <Badge variant="danger">Overdue</Badge> : null}{selectedIssue.sourceType === 'Incident' || selectedIssue.sourceType === 'Vulnerability' ? <Button variant="outline" onClick={() => navigate(`/incidents?tab=${selectedIssue.sourceType === 'Vulnerability' ? 'vulnerabilities' : 'incidents'}&search=${encodeURIComponent(selectedIssue.sourceReference || '')}`)}>Open source record</Button> : null}{selectedIssue.sourceType === 'Vendor' && selectedIssue.domain === 'Supplier Incident' && selectedIssue.sourceReference ? <Button variant="outline" onClick={() => navigate(`/tprm-incidents?incident=${encodeURIComponent(selectedIssue.sourceReference!)}`)}>Open supplier incident</Button> : null}{selectedIssue.sourceType === 'Control' && selectedIssue.domain === 'Continuous Control Assurance' && selectedIssue.sourceReference ? <Button variant="outline" onClick={() => navigate(`/continuous-assurance?task=${encodeURIComponent(selectedIssue.sourceReference!)}`)}>Open assurance task</Button> : null}{selectedIssue.sourceType === 'Treatment' && selectedIssue.linkedTreatmentPlanId ? <Button variant="outline" onClick={() => navigate(`/risks?tab=treatment-plans&plan=${encodeURIComponent(selectedIssue.linkedTreatmentPlanId!)}`)}>Open treatment plan</Button> : null}{selectedIssue.sourceType === 'Audit Readiness' && selectedIssue.sourceReference ? <Button variant="outline" onClick={() => navigate(`/audit-readiness?action=${encodeURIComponent(selectedIssue.sourceReference!)}`)}>Open corrective action</Button> : null}{selectedIssue.sourceType === 'Regulatory' && selectedIssue.sourceReference ? <Button variant="outline" onClick={() => navigate(`/regulatory-change-management?task=${encodeURIComponent(selectedIssue.sourceReference!)}`)}>Open regulatory task</Button> : null}{selectedIssue.sourceType === 'Workflow' && selectedIssue.sourceReference ? <Button variant="outline" onClick={() => navigate(`/workflows?assignment=${encodeURIComponent(selectedIssue.sourceReference!)}`)}>Open workflow assignment</Button> : null}</div><div className="riskOperationsDetailRows"><DetailRow label="Action ID" value={selectedIssue.actionRef || 'Pending reference'} /><DetailRow label="Source reference" value={selectedIssue.sourceReference || 'Not available'} /><DetailRow label="Risk Ref ID" value={selectedIssue.linkedRiskRef || 'Not linked'} /><DetailRow label="Library Risk ID" value={selectedIssue.linkedLibraryRiskId || 'Not linked'} /><DetailRow label="Treatment Plan ID" value={selectedIssue.linkedTreatmentPlanId || 'Not linked'} /><DetailRow label="Owner" value={selectedIssue.owner} /><DetailRow label="Domain" value={selectedIssue.domain} /><DetailRow label="Due date" value={formatDate(selectedIssue.dueDate)} /><DetailRow label="Source status" value={selectedIssue.sourceStatus || 'N/A'} /><DetailRow label="Last updated" value={formatDate(selectedIssue.updatedAt)} /><DetailRow label="Completion date" value={selectedIssue.completedAt ? formatDate(selectedIssue.completedAt) : 'Not completed'} /><DetailRow label="Linked controls" value={selectedIssue.linkedControlIds.join(', ') || 'None linked'} /><DetailRow label="Linked evidence" value={selectedIssue.linkedEvidenceIds.join(', ') || 'None linked'} />{selectedIssue.sourceType === 'Treatment' ? <><DetailRow label="Treatment progress" value={`${selectedIssue.treatmentProgress ?? 0}%`} /><DetailRow label="Target risk" value={selectedIssue.targetRiskScore == null ? 'Not set' : `${selectedIssue.targetRiskScore} · ${selectedIssue.targetRiskRating || 'Rating not set'}`} /><DetailRow label="Expected residual after treatment" value={selectedIssue.expectedResidualScore == null ? 'Not set' : `${selectedIssue.expectedResidualScore} · ${selectedIssue.expectedResidualRating || 'Rating not set'}`} /></> : null}</div><div className="riskOperationsCiaNote"><strong>Control governance</strong><ControlGovernanceSummary controlIds={selectedIssue.linkedControlIds} /></div><div className="riskOperationsCiaNote"><strong>Blocker reason</strong><span>{selectedIssue.blockerReason || 'No blocker recorded.'}</span></div><div className="riskOperationsCiaNote"><strong>Evidence required</strong><span>{selectedIssue.evidenceRequired || 'No evidence requirement recorded.'}</span></div><form key={selectedIssue.id} className="riskOperationsActionEditor" onSubmit={(event)=>{event.preventDefault();const form=new FormData(event.currentTarget);const updates:Partial<IssueRecord>={blockerReason:String(form.get('blockerReason')||''),evidenceRequired:String(form.get('evidenceRequired')||''),notes:String(form.get('notes')||'')};if(!selectedIssue.sourceManaged)updates.status=String(form.get('status')) as IssueStatus;void updateSelectedAction(updates);}}><label>Status<select name="status" defaultValue={selectedIssue.status} key={`${selectedIssue.id}-status`} disabled={selectedIssue.sourceManaged || savingAction || !canEditActions}>{ISSUE_STATUSES.filter(value=>!['Pending','Resolved'].includes(value)).map(value=><option key={value}>{value}</option>)}</select>{selectedIssue.sourceManaged?<small>Status and completion are managed in the authoritative source workflow. Operational annotations remain editable here.</small>:null}</label><label>Blocker reason<input name="blockerReason" defaultValue={selectedIssue.blockerReason||''} disabled={savingAction||!canEditActions} /></label><label>Evidence required<input name="evidenceRequired" defaultValue={selectedIssue.evidenceRequired||''} disabled={savingAction||!canEditActions} /></label><label>Notes<textarea name="notes" defaultValue={selectedIssue.notes||''} rows={3} disabled={savingAction||!canEditActions}/></label><Button type="submit" variant="primary" disabled={savingAction||!canEditActions} title={!canEditActions?'Updating Risk Operations actions requires Risks.edit permission.':undefined}>{savingAction?'Saving...':'Update action'}</Button>{actionFeedback?<span role={actionFeedbackIsError?'alert':'status'}>{actionFeedback}</span>:null}</form><div className="riskOperationsCiaNote"><strong>Audit history</strong>{actionHistory.length ? <ul>{actionHistory.slice(0, 5).map(entry => <li key={entry.id}>{entry.action.replaceAll('_',' ')} · {entry.actorName} · {formatDate(entry.timestamp)}</li>)}</ul> : <span>No action changes have been recorded yet.</span>}</div><div className="riskOperationsCiaNote"><strong>CIA impact linkage</strong><span>{selectedIssue.ciaImpacts.length > 0 ? selectedIssue.ciaImpacts.join(', ') : 'CIA Impact values will appear when linked risk source data is available.'}</span></div></div></PageSectionCard> : <PageSectionCard title="Select an action" subtitle="Choose a row to review its source, ownership, links, notes, and audit context."><p className="riskOperationsEmptyDetail">No action is selected.</p></PageSectionCard>}
      </div>}</> : null}

      {activeTab === 'evidence' ? <EvidenceRequestsView issues={filteredIssues} selected={selectedIssue?.sourceType === 'Evidence' ? selectedIssue : null} onSelect={selectIssue} onOpenSource={(sourceReference) => navigate(`/audit-readiness?request=${encodeURIComponent(sourceReference)}`)} /> : null}

      {activeTab === 'overdue' ? <RiskOperationalQueue key={activeTab} kind="overdue" issues={overdueIssues} onIssue={issue => {resetFilters();openOverviewTab('tracker');setSearch(issue.linkedRiskRef || issue.id);setSelectedIssueId(issue.id);setPage(1);}}/> : null}
      {activeTab === 'reports' ? <><section className="riskOperationsReportHeader"><div><span className="roEyebrow">Operational reporting</span><h2>Reports</h2><p>Current recorded action volume, accountability, priority, and assurance readiness.</p></div><label>Report period<select aria-label="Report period" disabled aria-describedby="risk-operations-period-note" title="Historical report periods are not connected"><option>Current snapshot</option></select><span id="risk-operations-period-note">Historical periods are not connected.</span></label><Button variant="outline" disabled title="Export workflow is not connected">Export · Route ready</Button></section><div className="riskOperationsReportsGrid"><PageSectionCard title="Actions by Source" subtitle="Current action distribution by originating system."><SummaryRows items={sourceSummary} /></PageSectionCard><PageSectionCard title="Actions by Owner" subtitle="Current accountable owner distribution."><SummaryRows items={ownerSummary} /></PageSectionCard><PageSectionCard title="Actions by Priority" subtitle="Current operational priority profile."><SummaryRows items={prioritySummary} /></PageSectionCard><PageSectionCard title="Actions by Status" subtitle="Current workflow state across all action records."><SummaryRows items={statusSummary} /></PageSectionCard><PageSectionCard title="Overdue by Owner" subtitle="Accountability for actions already past due.">{overdueOwnerSummary.length ? <SummaryRows items={overdueOwnerSummary} /> : <p>No overdue actions.</p>}</PageSectionCard><PageSectionCard title="Blocked vs Awaiting Evidence" subtitle="Current assurance constraints."><SummaryRows items={assuranceSummary.filter(item=>item.label==='Blocked'||item.label==='Awaiting evidence')} /></PageSectionCard><PageSectionCard title="Completion Position" subtitle="Completed and cancelled actions retained for reporting."><SummaryRows items={[{label:'Completed',value:issues.filter(item=>item.status==='Completed').length},{label:'Cancelled',value:issues.filter(item=>item.status==='Cancelled').length}]} /></PageSectionCard><PageSectionCard title="Operational Commentary" subtitle="Data-backed focus for management review."><div className="riskOperationsReportReady"><Badge variant="info">Current commentary</Badge><p>{overdueIssues.length.toLocaleString()} actions are overdue. {escalations.length.toLocaleString()} critical or high-priority actions require focused follow-up.</p><p>Review the highest-volume owners and evidence constraints before agreeing revised delivery dates.</p></div></PageSectionCard></div></> : null}
    </section>
  </section>;
}
