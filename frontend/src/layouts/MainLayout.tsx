import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AuditIcon, Badge, Button, Card, EvidenceIcon, RiskIcon, Sidebar, TopBar, ControlIcon, ReportsIcon } from '../components';
import { useAuth } from '../context/AuthContext';
import { useShell } from '../context/ShellContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { fetchActivityLedger } from '../lib/api';
import {
  formatActivityAction,
  formatActivityTimestamp,
} from '../lib/activityLedgerUtils';
import { getWorkspaceOrganizationName } from '../lib/workspaceDisplay';
import {
  getWorkspaceDefinitionForKey,
  shellQuickActions,
  shellSearchIndex,
} from '../lib/platformShell';
import {
  getContinuousAssuranceSearchIndex,
  getContinuousAssuranceState,
  updateAssuranceNotification,
  updateNotificationPreference,
} from '../services/continuousAssurance/continuousAssurance';
import {
  DASHBOARD_UPCOMING_REVIEWS_EMPTY_STATE,
  fetchDashboardShellSummary,
  type DashboardShellItem,
  type DashboardShellReviewSignal,
} from '../services/dashboard/shellSummary';
import { theme } from '../theme';
import './MainLayout.css';
import type { ActivityLedgerEntry } from '../types/activityLedger';
import type { AssuranceNotification, NotificationPreference } from '../types/continuousAssurance';

interface MainLayoutProps {
  children: React.ReactNode;
  activeKey: string;
  onNavigate: (key: string, search?: string) => void;
}

interface LiveNotificationItem {
  id: string;
  title: string;
  detail: string;
  routeKey: string;
  priority: 'low' | 'medium' | 'high';
  unread?: boolean;
}

interface LiveFocusItem {
  id: string;
  label: string;
  detail: string;
  routeKey: string;
  tone: 'default' | 'primary' | 'success' | 'warning' | 'danger';
  count?: number;
  owner?: string;
  dueLabel?: string;
  actionLabel?: string;
}

interface RightRailState {
  focusItems: LiveFocusItem[];
  notifications: LiveNotificationItem[];
  attentionItems: DashboardShellItem[];
  decisionQueue: DashboardShellItem[];
  upcomingReviews: DashboardShellReviewSignal[];
}

type NotificationView = 'inbox' | 'history' | 'preferences';

function toneForOutcome(outcome: ActivityLedgerEntry['outcome']) {
  switch (outcome) {
    case 'failed':
    case 'blocked':
      return 'danger';
    case 'pending':
      return 'warning';
    default:
      return 'success';
  }
}

function compactCountLabel(count: number, singular: string, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function getActivityTime(entry: ActivityLedgerEntry) {
  const parsed = new Date(entry.timestamp).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function isNoisyActivity(entry: ActivityLedgerEntry) {
  const haystack = `${entry.action} ${entry.targetName || ''} ${entry.notes || ''}`.toLowerCase();
  const blockedTerms = [
    'invalid token',
    'auth.invalid',
    'permission denied',
    'unauthorized',
    'forbidden',
    'session',
    'token refresh',
    'internal error',
    'system error',
    'api failure',
  ];
  return entry.category === 'auth' || entry.category === 'system' || blockedTerms.some((term) => haystack.includes(term));
}

function isBusinessActivity(entry: ActivityLedgerEntry) {
  return ['risk', 'control', 'evidence', 'issue', 'vendor', 'asset', 'policy', 'training', 'report', 'user', 'rbac', 'workspace', 'framework'].includes(entry.category);
}

function getActivityRouteKey(entry: ActivityLedgerEntry) {
  if (entry.targetType === 'security_incident' || entry.targetType === 'security_vulnerability') return 'incidents';
  if (entry.targetType === 'soa_document') return 'soa';
  if (entry.targetType === 'risk_library_template') return 'risk-library';
  if (entry.targetType === 'risk_action') return 'issues';
  if (entry.targetType === 'risk_treatment_plan') return 'risks';
  if (entry.targetType === 'asset') return 'assets';
  if (['ai_system', 'ai_model', 'ai_assessment', 'ai_control', 'ai_incident', 'ai_vendor', 'ai_training_program', 'ai_framework_program', 'ai_report'].includes(entry.targetType)) return 'ai-governance';
  if (['privacy_data_inventory', 'privacy_ropa', 'privacy_dpia', 'privacy_risk', 'privacy_consent', 'privacy_dsar', 'privacy_breach', 'privacy_retention', 'privacy_transfer', 'privacy_third_party', 'privacy_data_governance', 'privacy_lineage', 'privacy_quality', 'privacy_discovery', 'privacy_audit', 'privacy_report'].includes(entry.targetType)) return 'privacy-data-governance';
  if (entry.targetType === 'vendor') return 'vendors';
  if (entry.targetType === 'vendor_subprocessor') return 'tprm-subprocessors';
  if (entry.targetType === 'vendor_assessment') return 'tprm-assessments';
  if (entry.targetType === 'vendor_contract') return 'tprm-contracts';
  if (entry.targetType === 'vendor_questionnaire') return 'tprm-questionnaires';
  if (entry.targetType === 'vendor_incident') return 'tprm-incidents';
  switch (entry.category) {
    case 'risk':
      return 'risks';
    case 'control':
      return 'controls';
    case 'evidence':
      return 'evidence';
    case 'issue':
      return 'issues';
    case 'vendor':
      return 'tprm-dashboard';
    case 'asset':
      return 'assets';
    case 'policy':
      return 'governance-documents';
    case 'training':
      return 'training';
    case 'report':
      return 'reports';
    case 'user':
    case 'rbac':
      return 'workspace-members';
    case 'workspace':
      return 'workspace-management';
    case 'framework':
      return 'reports';
    default:
      return 'activity-ledger';
  }
}

function getActivitySearch(entry: ActivityLedgerEntry) {
  if (!entry.targetId) return undefined;
  if (entry.targetType === 'security_incident' || entry.targetType === 'security_vulnerability') return `recordType=${encodeURIComponent(entry.targetType)}&record=${encodeURIComponent(entry.targetId)}`;
  if (entry.targetType === 'risk_treatment_plan') return `tab=treatment-plans&plan=${encodeURIComponent(entry.targetId)}`;
  if (entry.targetType === 'soa_document' || entry.targetType === 'control' || entry.targetType === 'asset' || entry.targetType === 'evidence' || entry.targetType === 'risk' || entry.targetType === 'risk_library_template' || entry.targetType === 'risk_action') return `record=${encodeURIComponent(entry.targetId)}`;
  if (['ai_system', 'ai_model', 'ai_assessment', 'ai_control', 'ai_incident', 'ai_vendor', 'ai_training_program', 'ai_framework_program', 'ai_report'].includes(entry.targetType)) return `recordType=${encodeURIComponent(entry.targetType)}&record=${encodeURIComponent(entry.targetId)}`;
  if (['privacy_data_inventory', 'privacy_ropa', 'privacy_dpia', 'privacy_risk', 'privacy_consent', 'privacy_dsar', 'privacy_breach', 'privacy_retention', 'privacy_transfer', 'privacy_third_party', 'privacy_data_governance', 'privacy_lineage', 'privacy_quality', 'privacy_discovery', 'privacy_audit', 'privacy_report'].includes(entry.targetType)) return `recordType=${encodeURIComponent(entry.targetType)}&record=${encodeURIComponent(entry.targetId)}`;
  if (entry.targetType === 'governance_document') return `source=${encodeURIComponent(entry.targetId)}`;
  if (['vendor', 'vendor_subprocessor', 'vendor_assessment', 'vendor_contract', 'vendor_questionnaire'].includes(entry.targetType)) return `record=${encodeURIComponent(entry.targetId)}`;
  if (entry.targetType === 'vendor_incident') return `incident=${encodeURIComponent(entry.targetId)}`;
  return undefined;
}

function getActivityFeedIcon(entry: ActivityLedgerEntry) {
  switch (entry.category) {
    case 'risk':
      return <RiskIcon size={14} color={theme.colors.primary} />;
    case 'control':
      return <ControlIcon size={14} color={theme.colors.primary} />;
    case 'evidence':
      return <EvidenceIcon size={14} color={theme.colors.primary} />;
    case 'audit':
    case 'report':
      return <AuditIcon size={14} color={theme.colors.primary} />;
    default:
      return <ReportsIcon size={14} color={theme.colors.primary} />;
  }
}

function Drawer({
  title,
  subtitle,
  open,
  onClose,
  children,
  width = 360,
}: {
  title: string;
  subtitle: string;
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  width?: number;
}) {
  return (
    <>
      {open ? (
        <div
          onClick={onClose}
          style={{
            position: 'fixed',
            inset: 0,
            background: theme.colors.overlay,
            zIndex: 50,
          }}
        />
      ) : null}
      <aside
        aria-hidden={!open}
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          height: '100vh',
          width,
          maxWidth: '100vw',
          transform: open ? 'translateX(0)' : 'translateX(110%)',
          transition: 'transform 0.24s ease',
          background: theme.colors.surface,
          borderLeft: `1px solid ${theme.colors.border}`,
          boxShadow: theme.shadows.xl,
          zIndex: 60,
          display: 'grid',
          gridTemplateRows: 'auto 1fr',
        }}
      >
        <div style={{ padding: theme.spacing[4], borderBottom: `1px solid ${theme.colors.borderLight}` }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: theme.spacing[3] }}>
            <div>
              <div style={{ fontSize: theme.typography.sizes.lg, fontWeight: theme.typography.weights.bold, color: theme.colors.text.main }}>{title}</div>
              <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{subtitle}</div>
            </div>
            <Button variant="ghost" onClick={onClose}>Close</Button>
          </div>
        </div>
        <div style={{ overflowY: 'auto', padding: theme.spacing[4] }}>{children}</div>
      </aside>
    </>
  );
}

export function MainLayout({ children, activeKey, onNavigate }: MainLayoutProps) {
  const { user, role } = useAuth();
  const { currentWorkspace } = useWorkspace();
  const {
    activePanel,
    closePanel,
    searchQuery,
    setSearchQuery,
    registerSearch,
  } = useShell();
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440,
  );
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 960 : false,
  );
  const [recentActivity, setRecentActivity] = useState<ActivityLedgerEntry[]>([]);
  const [rightRail, setRightRail] = useState<RightRailState>({
    focusItems: [],
    notifications: [],
    attentionItems: [],
    decisionQueue: [],
    upcomingReviews: [],
  });
  const [assuranceNotifications, setAssuranceNotifications] = useState<AssuranceNotification[]>([]);
  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreference[]>([]);
  const [notificationView, setNotificationView] = useState<NotificationView>('inbox');
  const [notificationOperation,setNotificationOperation]=useState<string|null>(null);
  const [notificationError,setNotificationError]=useState<string|null>(null);
  const notificationOperationLock=useRef(false),notificationOperationSequence=useRef(0);
  const currentWorkspaceIdRef=useRef(currentWorkspace.id);currentWorkspaceIdRef.current=currentWorkspace.id;

  const subtitle = 'Enterprise governance operating system for risk, compliance, resilience, and board oversight';
  const activeWorkspace = useMemo(() => getWorkspaceDefinitionForKey(activeKey), [activeKey]);
  const isMobile = viewportWidth < 960;
  // Preserve usable workspace width on laptops; the rail remains available inline below the page.
  const showRightRailDesktop = viewportWidth >= 1480;
  const suppressWorkspaceHero =
    activeWorkspace.id === 'risk' ||
    ['administration-workspace', 'workspace-new', 'workspace-management', 'workspace-members', 'activity-ledger'].includes(activeKey) ||
    (activeWorkspace.id === 'executive' &&
      (activeKey === 'executive-workspace' || activeKey === 'dashboard' || activeKey === 'executive-overview'));

  const searchIndex = useMemo(() => {
    const assuranceIndex = currentWorkspace.id ? getContinuousAssuranceSearchIndex(currentWorkspace.id) : [];
    return [...shellSearchIndex, ...assuranceIndex];
  }, [currentWorkspace.id]);

  const filteredSearchResults = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return searchIndex.slice(0, 8);
    return searchIndex.filter((item) => item.keywords.includes(query)).slice(0, 10);
  }, [searchIndex, searchQuery]);

  const workspaceLabel = getWorkspaceOrganizationName(currentWorkspace);

  useEffect(() => {
    const handleResize = () => {
      setViewportWidth(window.innerWidth);
      setSidebarOpen(window.innerWidth >= 960);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    let mounted = true;

    Promise.allSettled([
      fetchActivityLedger({ limit: 20 }),
      fetchDashboardShellSummary(),
      getContinuousAssuranceState(currentWorkspace.id),
    ])
      .then((results) => {
        if (!mounted) return;

        const activityEntries = results[0].status === 'fulfilled'
          ? (results[0].value.entries || [])
              .filter((entry) => !isNoisyActivity(entry) && isBusinessActivity(entry))
              .sort((left, right) => getActivityTime(right) - getActivityTime(left))
          : [];
        const shellSummary = results[1].status === 'fulfilled' ? results[1].value : null;
        const assuranceState = results[2].status === 'fulfilled' ? results[2].value : null;

        setRecentActivity(activityEntries);
        setAssuranceNotifications(assuranceState?.notifications || []);
        setNotificationPreferences(assuranceState?.notificationPreferences || []);

        const openTasks = shellSummary?.counts.openWorkflowActions || 0;
        const overdueTasks = shellSummary?.counts.overdueActions || 0;
        const pendingApprovals = shellSummary?.counts.pendingApprovals || 0;
        const activeReviews = shellSummary?.counts.activeReviews || 0;
        const auditBlockers = shellSummary?.counts.auditBlockers || 0;
        const priorityRisks = shellSummary?.counts.risksOutsideAppetite || 0;

        const focusItems: LiveFocusItem[] = [
          {
            id: 'my-tasks',
            label: 'My Tasks',
            detail: openTasks > 0 ? `${compactCountLabel(openTasks, 'open task')} across governance workflows.` : 'No open workflow tasks in this workspace.',
            routeKey: 'review-tasks',
            tone: overdueTasks > 0 ? 'warning' : openTasks > 0 ? 'primary' : 'success',
            count: openTasks,
            owner: 'Workflow',
            dueLabel: overdueTasks > 0 ? 'Overdue now' : openTasks > 0 ? 'In progress' : 'Clear',
            actionLabel: 'Open tasks',
          },
          {
            id: 'my-approvals',
            label: 'My Approvals',
            detail: pendingApprovals > 0 ? `${compactCountLabel(pendingApprovals, 'approval')} waiting for access review.` : 'No pending access approvals.',
            routeKey: 'workspace-members',
            tone: pendingApprovals > 0 ? 'danger' : 'success',
            count: pendingApprovals,
            owner: 'Access Governance',
            dueLabel: pendingApprovals > 0 ? 'Pending review' : 'Clear',
            actionLabel: 'Open approvals',
          },
          {
            id: 'my-reviews',
            label: 'My Reviews',
            detail: activeReviews > 0 ? `${compactCountLabel(activeReviews, 'active review')} still in certification.` : 'No active access reviews.',
            routeKey: 'admin-access-reviews',
            tone: activeReviews > 0 ? 'primary' : 'success',
            count: activeReviews,
            owner: 'Certification',
            dueLabel: activeReviews > 0 ? 'Active' : 'Clear',
            actionLabel: 'Open reviews',
          },
          {
            id: 'my-audits',
            label: 'My Audits',
            detail: auditBlockers > 0 ? `${compactCountLabel(auditBlockers, 'open blocker item')} across audit readiness.` : 'Audit readiness has no open blocker items.',
            routeKey: 'audit-readiness',
            tone: auditBlockers > 0 ? 'warning' : 'success',
            count: auditBlockers,
            owner: 'Assurance',
            dueLabel: auditBlockers > 0 ? 'Needs attention' : 'Healthy',
            actionLabel: 'Open audits',
          },
          {
            id: 'my-risks',
            label: 'My Risks',
            detail: priorityRisks > 0 ? `${compactCountLabel(priorityRisks, 'priority risk')} still need response.` : 'No high-priority risks above threshold.',
            routeKey: 'risks',
            tone: priorityRisks > 0 ? 'danger' : 'success',
            count: priorityRisks,
            owner: 'Risk Office',
            dueLabel: priorityRisks > 0 ? 'High exposure' : 'Stable',
            actionLabel: 'Open risks',
          },
        ];

        const notifications: LiveNotificationItem[] = [
          ...(pendingApprovals > 0 ? [{
            id: 'notif-approvals',
            title: 'Approval required',
            detail: `${compactCountLabel(pendingApprovals, 'access request')} waiting for review before activation.`,
            routeKey: 'workspace-members',
            priority: 'high' as const,
            unread: true,
          }] : []),
          ...(auditBlockers > 0 ? [{
            id: 'notif-audits',
            title: 'Audit blockers open',
            detail: `${compactCountLabel(auditBlockers, 'audit blocker item')} needs attention across readiness.`,
            routeKey: 'audit-readiness',
            priority: auditBlockers > 3 ? 'high' as const : 'medium' as const,
            unread: true,
          }] : []),
          ...(priorityRisks > 0 ? [{
            id: 'notif-risks',
            title: 'Priority risks elevated',
            detail: `${compactCountLabel(priorityRisks, 'priority risk')} requires exposure review.`,
            routeKey: 'risks',
            priority: priorityRisks > 2 ? 'high' as const : 'medium' as const,
            unread: true,
          }] : []),
          ...(openTasks > 0 ? [{
            id: 'notif-tasks',
            title: 'Workflow tasks active',
            detail: `${compactCountLabel(openTasks, 'open task')} currently assigned in this workspace.`,
            routeKey: 'review-tasks',
            priority: overdueTasks > 0 ? 'medium' as const : 'low' as const,
          }] : []),
          ...(activityEntries.length === 0 ? [{
            id: 'notif-activity',
            title: 'Activity ledger is quiet',
            detail: 'No recent enterprise activity has been recorded for this workspace yet.',
            routeKey: 'activity-ledger',
            priority: 'low' as const,
          }] : []),
        ];

        const attentionItems = shellSummary?.attentionItems || [];
        const upcomingReviews = shellSummary?.upcomingReviews || [];
        const decisionQueue = shellSummary?.decisionQueue || [];

        setRightRail({
          focusItems,
          notifications,
          attentionItems,
          decisionQueue,
          upcomingReviews,
        });
      })
      .catch(() => {
        if (!mounted) return;
        setRecentActivity([]);
        setRightRail({
          focusItems: [],
          notifications: [],
          attentionItems: [],
          decisionQueue: [],
          upcomingReviews: [],
        });
      });

    return () => {
      mounted = false;
    };
  }, [currentWorkspace.id]);

  useEffect(()=>{notificationOperationSequence.current++;notificationOperationLock.current=false;setNotificationOperation(null);setNotificationError(null);},[currentWorkspace.id]);

  const handleToggleSidebar = () => {
    setSidebarOpen((current) => !current);
  };

  const handleNavigate = (key: string, search?: string) => {
    onNavigate(key, search);
    if (searchQuery.trim()) registerSearch(searchQuery.trim());
    closePanel();
    if (isMobile) setSidebarOpen(false);
  };

  const handleNotificationAction = async (
    notification: AssuranceNotification,
    patch: Partial<AssuranceNotification>,
    navigateAfter = false,
  ) => {
    if(notificationOperationLock.current)return;
    const sequence=++notificationOperationSequence.current,workspaceId=currentWorkspace.id,notificationId=notification.id,reviewedPatch={...patch},routeKey=notification.routeKey;
    notificationOperationLock.current=true;setNotificationOperation(`notification:${notificationId}`);setNotificationError(null);
    try{
      await updateAssuranceNotification(workspaceId, role, notificationId, reviewedPatch);
      const refreshed = await getContinuousAssuranceState(workspaceId);
      if(sequence!==notificationOperationSequence.current||workspaceId!==currentWorkspaceIdRef.current)return;
      setAssuranceNotifications(refreshed.notifications);setNotificationPreferences(refreshed.notificationPreferences);
      if (navigateAfter) handleNavigate(routeKey);
    }catch(cause){if(sequence===notificationOperationSequence.current&&workspaceId===currentWorkspaceIdRef.current)setNotificationError(cause instanceof Error?cause.message:'Notification action could not be completed.');}
    finally{if(sequence===notificationOperationSequence.current){notificationOperationLock.current=false;setNotificationOperation(null);}}
  };

  const handlePreferenceToggle = async (preference: NotificationPreference) => {
    if(notificationOperationLock.current)return;
    const sequence=++notificationOperationSequence.current,workspaceId=currentWorkspace.id,channel=preference.channel,type=preference.type,enabled=!preference.enabled;
    notificationOperationLock.current=true;setNotificationOperation(`preference:${channel}:${type}`);setNotificationError(null);
    try{
      await updateNotificationPreference(workspaceId, role, channel, type, enabled);
      const refreshed = await getContinuousAssuranceState(workspaceId);
      if(sequence!==notificationOperationSequence.current||workspaceId!==currentWorkspaceIdRef.current)return;
      setNotificationPreferences(refreshed.notificationPreferences);
    }catch(cause){if(sequence===notificationOperationSequence.current&&workspaceId===currentWorkspaceIdRef.current)setNotificationError(cause instanceof Error?cause.message:'Notification preference could not be updated.');}
    finally{if(sequence===notificationOperationSequence.current){notificationOperationLock.current=false;setNotificationOperation(null);}}
  };

  const greeting = user?.fullName?.split(' ')[0] || workspaceLabel || 'Team';
  const unreadNotifications = assuranceNotifications.filter((item) => item.status === 'unread');

  const isExecutiveOverview = activeKey === 'executive-overview';
  const compactRailBadgeStyle = {
    fontSize: '10px',
    lineHeight: 1,
    padding: '3px 8px',
    borderRadius: 999,
  } as const;

  const rightRailContent = (
    <div style={{ display: 'grid', gap: 6, position: showRightRailDesktop ? 'sticky' : 'static', top: theme.spacing[2] }}>
      <Card style={{ padding: '8px 8px 6px' }}>
        <div style={{ fontSize: theme.typography.sizes.base, fontWeight: theme.typography.weights.bold, color: theme.colors.text.main }}>
          Personalized Home
        </div>
        <div style={{ marginTop: 4, fontSize: '11px', color: theme.colors.text.secondary, lineHeight: 1.35 }}>
          Live actions and posture signals for {workspaceLabel || 'the active workspace'}.
        </div>
        <div style={{ marginTop: 5, display: 'grid', gap: 4 }}>
          {rightRail.focusItems.length > 0 ? rightRail.focusItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.routeKey)}
              style={{
                border: `1px solid ${theme.colors.border}`,
                borderRadius: theme.borderRadius.xl,
                background: theme.colors.surfaceHover,
                padding: '6px 8px',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                <span style={{ fontSize: '13px', fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main, lineHeight: 1.2 }}>{item.label}</span>
                <span style={compactRailBadgeStyle}>
                  <Badge variant={item.tone} size="sm">{item.tone === 'success' ? 'clear' : item.tone}</Badge>
                </span>
              </div>
              <div
                style={{
                  marginTop: 3,
                  fontSize: '10px',
                  color: theme.colors.text.secondary,
                  lineHeight: 1.2,
                  display: '-webkit-box',
                  WebkitLineClamp: 1,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {item.detail}
              </div>
              <div style={{ marginTop: 3, display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center', fontSize: '10px', color: theme.colors.text.muted }}>
                <span>{item.owner || 'Workspace'}</span>
                <span>{item.dueLabel || 'Open'}</span>
              </div>
              <div style={{ marginTop: 3, display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                <span style={compactRailBadgeStyle}>
                  <Badge variant="default" size="sm">{item.count || 0}</Badge>
                </span>
                <span style={{ fontSize: '10px', color: theme.colors.primary, fontWeight: theme.typography.weights.semibold }}>
                  {item.actionLabel || 'Open'}
                </span>
              </div>
            </button>
          )) : (
            <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
              No personal workload signals are available for this workspace yet.
            </div>
          )}
        </div>
      </Card>

      <Card style={{ padding: '8px 8px 6px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: theme.typography.sizes.base, fontWeight: theme.typography.weights.bold, color: theme.colors.text.main }}>
              Recent Activity
            </div>
            <div style={{ marginTop: 4, fontSize: '11px', color: theme.colors.text.secondary, lineHeight: 1.35 }}>
              Significant events from the enterprise activity ledger.
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleNavigate('activity-ledger')}
            style={{
              border: 'none',
              background: 'transparent',
              color: theme.colors.primary,
              fontSize: '12px',
              fontWeight: theme.typography.weights.semibold,
              cursor: 'pointer',
              padding: 0,
            }}
          >
            View All
          </button>
        </div>
        <div style={{ marginTop: 5, display: 'grid' }}>
          {recentActivity.length > 0 ? recentActivity.slice(0, 7).map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => handleNavigate(getActivityRouteKey(entry), getActivitySearch(entry))}
              style={{
                border: 'none',
                borderBottom: `1px solid ${theme.colors.border}`,
                borderRadius: 0,
                padding: '8px 2px',
                background: 'transparent',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: '30px minmax(0, 1fr) auto', gap: 10, alignItems: 'start' }}>
                <div
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    background: theme.colors.surfaceHover,
                    display: 'grid',
                    placeItems: 'center',
                    border: `1px solid ${theme.colors.border}`,
                    marginTop: 1,
                  }}
                >
                  {getActivityFeedIcon(entry)}
                </div>
                <div style={{ minWidth: 0, display: 'grid', gap: 3 }}>
                  <div style={{ fontSize: '13px', fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main, lineHeight: 1.2 }}>
                    {formatActivityAction(entry.action)}
                  </div>
                  <div style={{ fontSize: '11px', color: theme.colors.text.secondary, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.2 }}>
                    {entry.targetName || entry.targetType || 'Record'} updated
                  </div>
                </div>
                <div style={{ fontSize: '11px', color: theme.colors.text.muted, whiteSpace: 'nowrap', paddingTop: 2 }}>
                  {formatActivityTimestamp(entry.timestamp)}
                </div>
              </div>
            </button>
          )) : (
            <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
              No recent business activity yet.
            </div>
          )}
        </div>
      </Card>

      <Card style={{ padding: '8px 8px 6px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: theme.typography.sizes.base, fontWeight: theme.typography.weights.bold, color: theme.colors.text.main }}>
              Executive Attention
            </div>
            <div style={{ marginTop: 4, fontSize: '11px', color: theme.colors.text.secondary, lineHeight: 1.35 }}>
              Live concentration areas derived from current risk, audit, issue, vendor, and training signals.
            </div>
          </div>
          <span style={{ fontSize: '11px', color: theme.colors.text.muted }}>
            {rightRail.attentionItems.filter((item) => item.count > 0).length} active
          </span>
        </div>
        <div style={{ marginTop: 6, display: 'grid', gap: 4 }}>
          {rightRail.attentionItems.length > 0 ? rightRail.attentionItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.routeKey)}
              style={{
                border: `1px solid ${theme.colors.border}`,
                borderRadius: theme.borderRadius.xl,
                background: theme.colors.surfaceHover,
                padding: '7px 8px',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 10, alignItems: 'center' }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '12px', fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main, lineHeight: 1.2 }}>
                    {item.label}
                  </div>
                  <div style={{ marginTop: 2, fontSize: '10px', color: theme.colors.text.secondary, lineHeight: 1.2 }}>
                    {item.detail}
                  </div>
                </div>
                <Badge variant={item.tone} size="sm">{item.count}</Badge>
              </div>
            </button>
          )) : (
            <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
              No active executive attention items are currently available for this workspace.
            </div>
          )}
        </div>
      </Card>

      <Card style={{ padding: '8px 8px 6px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: theme.typography.sizes.base, fontWeight: theme.typography.weights.bold, color: theme.colors.text.main }}>
              Upcoming Reviews
            </div>
            <div style={{ marginTop: 4, fontSize: '11px', color: theme.colors.text.secondary, lineHeight: 1.35 }}>
              Review signals derived from live evidence, risk, policy, vendor, and audit schedules.
            </div>
          </div>
          <span style={{ fontSize: '11px', color: theme.colors.text.muted }}>
            {rightRail.upcomingReviews.length > 0 ? `${rightRail.upcomingReviews.length} due soon` : 'Awaiting live dates'}
          </span>
        </div>
        {rightRail.upcomingReviews.length > 0 ? (
          <div style={{ marginTop: 6, display: 'grid', gap: 4 }}>
            {rightRail.upcomingReviews.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.routeKey)}
                style={{
                  border: `1px solid ${theme.colors.border}`,
                  borderRadius: theme.borderRadius.xl,
                  background: theme.colors.surfaceHover,
                  padding: '7px 8px',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 10, alignItems: 'center' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '12px', fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main, lineHeight: 1.2 }}>
                      {item.label}
                    </div>
                    <div style={{ marginTop: 2, fontSize: '10px', color: theme.colors.text.secondary, lineHeight: 1.2 }}>
                      {item.detail}
                    </div>
                  </div>
                  <Badge variant={item.tone} size="sm">
                    {new Date(item.dueDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                  </Badge>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div style={{ marginTop: 8, fontSize: '12px', color: theme.colors.text.secondary, lineHeight: 1.5 }}>
            {DASHBOARD_UPCOMING_REVIEWS_EMPTY_STATE}
          </div>
        )}
      </Card>

      <Card style={{ padding: '8px 8px 6px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: theme.typography.sizes.base, fontWeight: theme.typography.weights.bold, color: theme.colors.text.main }}>
              Decision Queue
            </div>
            <div style={{ marginTop: 4, fontSize: '11px', color: theme.colors.text.secondary, lineHeight: 1.35 }}>
              Current governance decisions derived from live platform signals.
            </div>
          </div>
          <span style={{ fontSize: '11px', color: theme.colors.text.muted }}>
            {rightRail.decisionQueue.length} active
          </span>
        </div>
        {rightRail.decisionQueue.length > 0 ? (
          <div style={{ marginTop: 6, display: 'grid', gap: 4 }}>
            {rightRail.decisionQueue.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.routeKey)}
                style={{
                  border: `1px solid ${theme.colors.border}`,
                  borderRadius: theme.borderRadius.xl,
                  background: theme.colors.surfaceHover,
                  padding: '7px 8px',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 10, alignItems: 'center' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '12px', fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main, lineHeight: 1.2 }}>
                      {item.label}
                    </div>
                    <div style={{ marginTop: 2, fontSize: '10px', color: theme.colors.text.secondary, lineHeight: 1.2 }}>
                      {item.detail}
                    </div>
                  </div>
                  <Badge variant={item.tone} size="sm">{item.count}</Badge>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <div style={{ marginTop: 8, fontSize: '12px', color: theme.colors.text.secondary, lineHeight: 1.5 }}>
            No governance decisions currently require executive review.
          </div>
        )}
      </Card>
    </div>
  );

  return (
    <div
      style={{
        height: '100dvh',
        minHeight: 0,
        display: 'grid',
        gridTemplateRows: 'auto minmax(0, 1fr)',
        gridTemplateColumns: ['risk-workspace', 'risks', 'risk-matrix', 'issues', 'administration-workspace', 'workspace-new', 'workspace-management', 'workspace-members', 'activity-ledger'].includes(activeKey) ? 'minmax(0, 1fr)' : undefined,
        overflow: 'hidden',
        background: theme.colors.background,
        color: theme.colors.text.main,
        fontFamily: theme.typography.fontFamily,
      }}
    >
      <TopBar
        appName="Enterprise GRC Tool"
        subtitle={subtitle}
        onToggleSidebar={handleToggleSidebar}
        onNavigate={handleNavigate}
        compact={isMobile}
        notificationCount={unreadNotifications.length}
      />

      <div style={{ display: 'flex', minHeight: 0, overflow: 'hidden' }}>
        <Sidebar
          activeKey={activeKey}
          onSelect={handleNavigate}
          isOpen={sidebarOpen}
          isMobile={isMobile}
          showWorkspacePanelOnDesktop
          onClose={() => setSidebarOpen(false)}
          onOpen={() => setSidebarOpen(true)}
        />

        <div style={{ flex: 1, minWidth: 0, display: 'grid', gridTemplateColumns: showRightRailDesktop ? `minmax(0, 1fr) ${isExecutiveOverview ? '392px' : '272px'}` : 'minmax(0, 1fr)' }}>
          <main
            style={{
              minWidth: 0,
              overflowY: 'auto',
              padding: isMobile ? theme.spacing[4] : '8px 12px 12px 8px',
            }}
          >
            <div
              className="appMainContent"
              style={{
                maxWidth: 'none',
                width: '100%',
                margin: '0 auto',
                display: 'grid',
                gap: 6,
              }}
            >
              {!suppressWorkspaceHero ? (
                <Card
                  style={{
                    padding: theme.spacing[4],
                    background: theme.colors.gradients.card,
                    borderRadius: theme.borderRadius['2xl'],
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[3], alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div style={{ display: 'grid', gap: theme.spacing[1], minWidth: 0 }}>
                      <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                        {activeWorkspace.title}
                      </div>
                      <div style={{ fontSize: theme.typography.sizes.xl, fontWeight: theme.typography.weights.bold, color: theme.colors.text.main }}>
                        {greeting}, your enterprise workbench is ready.
                      </div>
                      <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary, maxWidth: 780 }}>
                        {activeWorkspace.subtitle} Use search, quick actions, and the activity rail to move between operating workflows without leaving the workspace context.
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                      <Badge variant="primary" size="sm">{workspaceLabel}</Badge>
                      <Badge variant="default" size="sm">{unreadNotifications.length} priority alerts</Badge>
                      <Badge variant="success" size="sm">{recentActivity.length} recent events</Badge>
                    </div>
                  </div>
                </Card>
              ) : null}

              {!showRightRailDesktop && activeWorkspace.id === 'risk' ? (
                <details style={{ border: `1px solid ${theme.colors.border}`, borderRadius: 8, padding: 10 }}>
                  <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Personalized Home - tasks, reviews and attention</summary>
                  <div style={{ maxHeight: '60vh', overflowY: 'auto', overscrollBehavior: 'contain', marginTop: 8 }}>
                    {rightRailContent}
                  </div>
                </details>
              ) : null}
              {children}

              {!showRightRailDesktop && activeWorkspace.id !== 'risk' ? rightRailContent : null}
            </div>
          </main>

          {showRightRailDesktop ? (
          <aside
              style={{
                borderLeft: `1px solid ${theme.colors.border}`,
                background: theme.colors.surface,
                padding: '4px 4px',
                overflowY: 'auto',
                minHeight: 0,
                height: '100%',
                overscrollBehavior: 'contain',
              }}
            >
              {rightRailContent}
            </aside>
          ) : null}
        </div>
      </div>

      <Drawer
        title="Enterprise Search"
        subtitle="Search risks, controls, evidence, vendors, assets, audits, users, and reports."
        open={activePanel === 'search'}
        onClose={closePanel}
        width={420}
      >
        <div style={{ display: 'grid', gap: theme.spacing[3] }}>
          <input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search across workspaces"
            autoFocus
            style={{
              width: '100%',
              padding: `${theme.spacing[3]} ${theme.spacing[3]}`,
              borderRadius: theme.borderRadius.xl,
              border: `1px solid ${theme.colors.border}`,
              background: theme.colors.surfaceHover,
              color: theme.colors.text.main,
            }}
          />
          {filteredSearchResults.map((result) => (
            <button
              key={`${result.workspaceId}-${result.key}`}
              type="button"
              onClick={() => handleNavigate(result.key)}
              style={{
                border: `1px solid ${theme.colors.border}`,
                borderRadius: theme.borderRadius.xl,
                background: theme.colors.surface,
                padding: theme.spacing[3],
                textAlign: 'left',
                display: 'grid',
                gap: theme.spacing[1],
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                <span style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{result.label}</span>
                <Badge variant="default" size="sm">{result.workspaceTitle}</Badge>
              </div>
              <div style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>{result.description}</div>
            </button>
          ))}
        </div>
      </Drawer>

      <Drawer
        title="Notifications"
        subtitle="Inbox, history, and preferences for failed tests, drift, connector failures, evidence gaps, and review assignments."
        open={activePanel === 'notifications'}
        onClose={closePanel}
      >
        <div style={{ display: 'grid', gap: theme.spacing[3] }}>
          {notificationError?<div role="alert" style={{color:theme.colors.semantic.danger,fontSize:theme.typography.sizes.sm}}>{notificationError}</div>:null}
          <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
            {(['inbox', 'history', 'preferences'] as NotificationView[]).map((view) => (
              <Button key={view} variant={notificationView === view ? 'primary' : 'secondary'} onClick={() => setNotificationView(view)}>
                {view === 'inbox' ? `Inbox (${unreadNotifications.length})` : view === 'history' ? 'History' : 'Preferences'}
              </Button>
            ))}
          </div>

          {notificationView === 'preferences' ? (
            <div style={{ display: 'grid', gap: theme.spacing[2] }}>
              {notificationPreferences.map((preference) => (
                <Card key={`${preference.channel}-${preference.type}`} style={{ padding: theme.spacing[3] }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>
                        {preference.type.replace(/_/g, ' ')}
                      </div>
                      <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
                        Channel: {preference.channel}
                      </div>
                    </div>
                    <Button variant="secondary" disabled={Boolean(notificationOperation)} onClick={() => void handlePreferenceToggle(preference)}>
                      {notificationOperation===`preference:${preference.channel}:${preference.type}`?'Saving...':preference.enabled ? 'Disable' : 'Enable'}
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <div style={{ display: 'grid', gap: theme.spacing[3] }}>
              {assuranceNotifications
                .filter((item) => notificationView === 'inbox' ? item.status !== 'archived' : item.status === 'archived')
                .map((item) => (
                  <Card
                    key={item.id}
                    style={{
                      padding: theme.spacing[3],
                      background: item.status === 'unread' ? theme.colors.primaryLight : theme.colors.surface,
                    }}
                  >
                    <div style={{ display: 'grid', gap: theme.spacing[2] }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                        <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap', alignItems: 'center' }}>
                          <span style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>{item.title}</span>
                          <Badge variant={toneForOutcome(item.status === 'archived' ? 'success' : item.severity === 'high' || item.severity === 'critical' ? 'blocked' : item.severity === 'medium' ? 'pending' : 'success')} size="sm">
                            {item.severity}
                          </Badge>
                          <Badge variant="default" size="sm">{item.status}</Badge>
                        </div>
                          <span style={{ fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>{formatActivityTimestamp(item.createdAt)}</span>
                      </div>
                      <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{item.detail}</div>
                      <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                         <Button variant="secondary" disabled={Boolean(notificationOperation)} onClick={() => void handleNotificationAction(item, { status: 'read' }, true)}>{notificationOperation===`notification:${item.id}`?'Saving...':'Open'}</Button>
                         <Button variant="secondary" disabled={Boolean(notificationOperation)} onClick={() => void handleNotificationAction(item, { assignedTo: greeting, status: 'read' })}>Assign</Button>
                         <Button variant="secondary" disabled={Boolean(notificationOperation)} onClick={() => void handleNotificationAction(item, { status: 'snoozed', snoozedUntil: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString() })}>Snooze</Button>
                         <Button variant="secondary" disabled={Boolean(notificationOperation)} onClick={() => void handleNotificationAction(item, { status: 'archived' })}>Dismiss</Button>
                      </div>
                    </div>
                  </Card>
                ))}
              {assuranceNotifications.filter((item) => notificationView === 'inbox' ? item.status !== 'archived' : item.status === 'archived').length === 0 ? (
                <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
                  {notificationView === 'inbox' ? 'No active notifications are available for this workspace yet.' : 'No archived notification history is available yet.'}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </Drawer>

      <Drawer
        title="Quick Actions"
        subtitle="Launch frequent workflows without hunting across modules."
        open={activePanel === 'quickActions'}
        onClose={closePanel}
      >
        <div style={{ display: 'grid', gap: theme.spacing[3] }}>
          {shellQuickActions.map((action) => (
            <button
              key={action.id}
              type="button"
              onClick={() => handleNavigate(action.routeKey)}
              style={{
                border: `1px solid ${theme.colors.border}`,
                borderRadius: theme.borderRadius.xl,
                background: theme.colors.surface,
                padding: theme.spacing[3],
                textAlign: 'left',
                display: 'grid',
                gap: theme.spacing[1],
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: theme.spacing[2], fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold, color: theme.colors.text.main }}>
                  <span style={{ color: theme.colors.primary, display: 'inline-flex' }}>{action.icon}</span>
                  {action.label}
                </span>
                <Badge variant="primary" size="sm">{action.group}</Badge>
              </div>
              <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>{action.description}</div>
            </button>
          ))}
        </div>
      </Drawer>

      <Drawer
        title="Activity Hub"
        subtitle="Unified platform activity across access, audit, reporting, and operational changes."
        open={activePanel === 'activity'}
        onClose={closePanel}
      >
        <div style={{ display: 'grid', gap: theme.spacing[3] }}>
          {recentActivity.length > 0 ? recentActivity.map((entry) => (
            <div
              key={entry.id}
              style={{
                border: `1px solid ${theme.colors.border}`,
                borderRadius: theme.borderRadius.xl,
                background: theme.colors.surface,
                padding: theme.spacing[3],
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: theme.spacing[2], alignItems: 'center' }}>
                <span style={{ fontSize: theme.typography.sizes.sm, fontWeight: theme.typography.weights.semibold }}>{formatActivityAction(entry.action)}</span>
                <div style={{ display: 'flex', gap: theme.spacing[2], flexWrap: 'wrap' }}>
                  <Badge variant="default" size="sm">{entry.category}</Badge>
                  <Badge variant={toneForOutcome(entry.outcome)} size="sm">{entry.outcome}</Badge>
                </div>
              </div>
              <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
                {(entry.actorName || 'System')} changed {entry.targetName || entry.targetType || 'record'}
              </div>
              <div style={{ marginTop: theme.spacing[1], fontSize: theme.typography.sizes.xs, color: theme.colors.text.muted }}>
                {formatActivityTimestamp(entry.timestamp)}
              </div>
              {entry.notes ? (
                <div style={{ marginTop: theme.spacing[2], fontSize: theme.typography.sizes.xs, color: theme.colors.text.secondary }}>
                  {entry.notes}
                </div>
              ) : null}
            </div>
          )) : (
            <div style={{ fontSize: theme.typography.sizes.sm, color: theme.colors.text.secondary }}>
              No recent activity entries are available.
            </div>
          )}
          <Button variant="primary" onClick={() => handleNavigate('activity-ledger')}>Open Full Activity Ledger</Button>
        </div>
      </Drawer>
    </div>
  );
}
