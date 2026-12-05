import type { ReactNode } from 'react';
import type { WorkspaceRole } from '../types/auth';
import {
  AccessIcon,
  ActivityIcon,
  AssetIcon,
  AuditIcon,
  ControlIcon,
  DashboardIcon,
  EvidenceIcon,
  IssueIcon,
  PolicyIcon,
  ReportsIcon,
  ReviewIcon,
  RiskIcon,
  TrainingIcon,
  UsersIcon,
  VendorIcon,
} from '../components/icons';

export type WorkspaceId =
  | 'executive'
  | 'risk'
  | 'compliance'
  | 'controls'
  | 'evidence'
  | 'audit'
  | 'training'
  | 'continuous-assurance'
  | 'asset'
  | 'vendor'
  | 'privacy'
  | 'ai-governance'
  | 'esg'
  | 'administration'
  | 'group-governance'
  | 'managed-clients';

export interface WorkspaceNavItem {
  key: string;
  label: string;
  description: string;
  icon: ReactNode;
}

export interface WorkspaceDefinition {
  id: WorkspaceId;
  title: string;
  subtitle: string;
  routeKey: string;
  routePath: string;
  railIcon: ReactNode;
  accent: string;
  allowedRoles: WorkspaceRole[];
  items: WorkspaceNavItem[];
}

export interface QuickActionDefinition {
  id: string;
  label: string;
  description: string;
  routeKey: string;
  group: string;
  icon: ReactNode;
}

export const workspaceDefinitions: WorkspaceDefinition[] = [
  {
    id: 'executive',
    title: 'Executive Center',
    subtitle: 'Board intelligence, posture, trends, and reporting.',
    routeKey: 'executive-overview',
    routePath: '/workspaces/executive',
    railIcon: <DashboardIcon size={18} />,
    accent: 'var(--color-primary)',
    allowedRoles: ['owner', 'admin', 'grc', 'auditor', 'viewer'],
    items: [
      { key: 'executive-overview', label: 'Overview', description: 'Current recorded enterprise posture and operational overview.', icon: <DashboardIcon size={18} /> },
      { key: 'dashboard', label: 'Executive Dashboard', description: 'Balanced executive command view.', icon: <DashboardIcon size={18} /> },
      { key: 'executive-workspace', label: 'Board Intelligence', description: 'Executive center and board signals.', icon: <ReportsIcon size={18} /> },
      { key: 'risks', label: 'Strategic Risks', description: 'Board-level risk concentration and treatment posture.', icon: <RiskIcon size={18} /> },
      { key: 'regulatory-change', label: 'Regulatory Exposure', description: 'Regulatory obligations, change pressure, and compliance exposure.', icon: <ActivityIcon size={18} /> },
      { key: 'esg-management', label: 'ESG Dashboard', description: 'Sustainability score, supplier ESG, and board-facing ESG posture.', icon: <TrainingIcon size={18} /> },
      { key: 'ai-governance', label: 'AI Governance', description: 'AI inventory, model oversight, incidents, and regulatory readiness.', icon: <ActivityIcon size={18} /> },
      { key: 'reports', label: 'Reports', description: 'Generate board, audit, and executive reporting packs.', icon: <ReportsIcon size={18} /> },
      { key: 'settings', label: 'Settings', description: 'Workspace settings, access governance, and executive administration.', icon: <AccessIcon size={18} /> },
    ],
  },
  {
    id: 'risk',
    title: 'Risk Management',
    subtitle: 'Risk register, assessments, treatment, analytics, and issue operations.',
    routeKey: 'risk-workspace',
    routePath: '/workspaces/risk',
    railIcon: <RiskIcon size={18} />,
    accent: 'var(--color-warning)',
    allowedRoles: ['owner', 'admin', 'grc', 'auditor', 'viewer'],
    items: [
      { key: 'risk-workspace', label: 'Overview', description: 'Risk management overview.', icon: <RiskIcon size={18} /> },
      { key: 'risks', label: 'Risk Register', description: 'Enterprise risk posture and analytics.', icon: <RiskIcon size={18} /> },
      { key: 'risk-library', label: 'Risk Library', description: 'Reusable enterprise risk templates.', icon: <PolicyIcon size={18} /> },
      { key: 'risk-matrix', label: 'Risk Assessments', description: 'Heatmaps and scoring views.', icon: <ReviewIcon size={18} /> },
      { key: 'risk-methodology', label: 'Risk Methodology', description: 'Versioned enterprise risk scoring configuration.', icon: <ReviewIcon size={18} /> },
      { key: 'issues', label: 'Risk Operations', description: 'Issues, remediation, and actions.', icon: <IssueIcon size={18} /> },
      { key: 'incidents', label: 'Incidents & Vulnerabilities', description: 'Security incident response and vulnerability remediation.', icon: <IssueIcon size={18} /> },
    ],
  },
  {
    id: 'compliance',
    title: 'Compliance Workspace',
    subtitle: 'Coverage, obligations, and compliance coordination.',
    routeKey: 'compliance-workspace',
    routePath: '/workspaces/compliance',
    railIcon: <ReportsIcon size={18} />,
    accent: 'var(--color-info)',
    allowedRoles: ['owner', 'admin', 'grc', 'auditor', 'viewer'],
    items: [
      { key: 'compliance-workspace', label: 'Compliance Workspace', description: 'Compliance landing and program coordination.', icon: <ReportsIcon size={18} /> },
      { key: 'compliance-tracker', label: 'Coverage & Operations', description: 'Gap analysis and evidence operations.', icon: <ReportsIcon size={18} /> },
      { key: 'governance-documents', label: 'Policies & Documents', description: 'Governance documents, policy lifecycle, and review readiness.', icon: <PolicyIcon size={18} /> },
      { key: 'raci-matrix', label: 'RACI Matrix', description: 'Control ownership and accountability assignments.', icon: <ControlIcon size={18} /> },
      { key: 'soa', label: 'Statement of Applicability', description: 'Framework applicability, implementation posture, and approval.', icon: <ReviewIcon size={18} /> },
      { key: 'regulatory-change', label: 'Regulatory Obligations', description: 'Change monitoring and obligation tracking.', icon: <ActivityIcon size={18} /> },
      { key: 'business-continuity', label: 'Business Continuity', description: 'Impact analysis, recovery planning, exercises, and resilience reporting.', icon: <ReviewIcon size={18} /> },
      { key: 'data-protection', label: 'Compliance Reports', description: 'Data protection and reporting views.', icon: <PolicyIcon size={18} /> },
    ],
  },
  {
    id: 'controls',
    title: 'Controls Workspace',
    subtitle: 'Control library, performance, and mapped control posture.',
    routeKey: 'controls-workspace',
    routePath: '/workspaces/controls',
    railIcon: <ControlIcon size={18} />,
    accent: 'var(--color-success)',
    allowedRoles: ['owner', 'admin', 'grc', 'auditor', 'viewer'],
    items: [
      { key: 'controls-workspace', label: 'Controls Workspace', description: 'Control landing workspace.', icon: <ControlIcon size={18} /> },
      { key: 'controls', label: 'Controls', description: 'Control library and control performance.', icon: <ControlIcon size={18} /> },
      { key: 'compliance-tracker', label: 'Coverage Operations', description: 'Mapped control coverage and gap operations.', icon: <ReportsIcon size={18} /> },
    ],
  },
  {
    id: 'evidence',
    title: 'Evidence Workspace',
    subtitle: 'Evidence inventory, requests, freshness, and assurance support.',
    routeKey: 'evidence-workspace',
    routePath: '/workspaces/evidence',
    railIcon: <EvidenceIcon size={18} />,
    accent: 'var(--color-primary-strong)',
    allowedRoles: ['owner', 'admin', 'grc', 'auditor', 'viewer'],
    items: [
      { key: 'evidence-workspace', label: 'Evidence Workspace', description: 'Evidence landing workspace.', icon: <EvidenceIcon size={18} /> },
      { key: 'evidence', label: 'Evidence', description: 'Evidence inventory and requests.', icon: <EvidenceIcon size={18} /> },
      { key: 'audit-readiness', label: 'Audit Support', description: 'Prepare evidence for audit readiness.', icon: <AuditIcon size={18} /> },
    ],
  },
  {
    id: 'audit',
    title: 'Audit Workspace',
    subtitle: 'Audit readiness, review registers, findings, and remediation.',
    routeKey: 'audit-workspace',
    routePath: '/workspaces/audit',
    railIcon: <AuditIcon size={18} />,
    accent: 'var(--color-danger)',
    allowedRoles: ['owner', 'admin', 'grc', 'auditor', 'viewer'],
    items: [
      { key: 'audit-workspace', label: 'Audit Workspace', description: 'Audit landing workspace.', icon: <AuditIcon size={18} /> },
      { key: 'audit-readiness', label: 'Audit Command Center', description: 'Readiness, requests, and evidence posture.', icon: <AuditIcon size={18} /> },
      { key: 'app-review', label: 'Application Reviews', description: 'Periodic reviews for persisted application assets.', icon: <ReviewIcon size={18} /> },
      { key: 'access-review', label: 'Access Reviews', description: 'Access certification and review register.', icon: <AccessIcon size={18} /> },
    ],
  },
  {
    id: 'training',
    title: 'Training & Awareness',
    subtitle: 'Campaigns, assignments, records, phishing simulations, and learning metrics.',
    routeKey: 'training-workspace',
    routePath: '/workspaces/training',
    railIcon: <TrainingIcon size={18} />,
    accent: 'var(--color-success-strong)',
    allowedRoles: ['owner', 'admin', 'grc', 'auditor', 'viewer'],
    items: [
      { key: 'training-workspace', label: 'Overview', description: 'Training and awareness landing workspace.', icon: <TrainingIcon size={18} /> },
      { key: 'training', label: 'Campaigns', description: 'Training campaigns, awareness operations, and course management.', icon: <TrainingIcon size={18} /> },
      { key: 'training-assignments', label: 'Assignments', description: 'Learner assignments, due dates, and completion records.', icon: <ReviewIcon size={18} /> },
      { key: 'training-records', label: 'Training Records', description: 'Assignment records, completion status, and mandatory coverage.', icon: <PolicyIcon size={18} /> },
      { key: 'training-phishing', label: 'Phishing Simulations', description: 'Phishing simulation campaigns and click-rate outcomes.', icon: <ActivityIcon size={18} /> },
      { key: 'training-kpis', label: 'Metrics', description: 'Training KPIs, completion, and measurable awareness outcomes.', icon: <ReportsIcon size={18} /> },
    ],
  },
  {
    id: 'continuous-assurance',
    title: 'Continuous Assurance Workspace',
    subtitle: 'Recorded control assurance, evidence workflows, drift, exceptions, and analytics.',
    routeKey: 'continuous-assurance-workspace',
    routePath: '/workspaces/continuous-assurance',
    railIcon: <ReviewIcon size={18} />,
    accent: 'var(--color-primary-strong)',
    allowedRoles: ['owner', 'admin', 'grc', 'auditor', 'viewer'],
    items: [
      { key: 'continuous-assurance-workspace', label: 'Continuous Assurance Workspace', description: 'Continuous assurance landing workspace.', icon: <ReviewIcon size={18} /> },
      { key: 'continuous-assurance-overview', label: 'Overview', description: 'Score, trends, drift, exceptions, and assurance posture.', icon: <DashboardIcon size={18} /> },
      { key: 'ccm-monitors', label: 'Control Monitors', description: 'Linked controls, frameworks, cadence, and results.', icon: <ControlIcon size={18} /> },
      { key: 'ccm-tests', label: 'Automated Tests', description: 'Run, retest, and review configured control tests.', icon: <ReviewIcon size={18} /> },
      { key: 'ccm-evidence-jobs', label: 'Evidence Collection', description: 'Configured evidence jobs and recorded freshness.', icon: <EvidenceIcon size={18} /> },
      { key: 'ccm-exceptions', label: 'Exceptions', description: 'Failed tests, stale evidence, and assurance blockers.', icon: <IssueIcon size={18} /> },
      { key: 'ccm-drift', label: 'Drift Detection', description: 'Compliance drift, control degradation, and regression alerts.', icon: <ActivityIcon size={18} /> },
      { key: 'ccm-connectors', label: 'Connectors', description: 'Connector health, sync operations, and configuration.', icon: <AccessIcon size={18} /> },
      { key: 'ccm-analytics', label: 'Assurance Analytics', description: 'Coverage, trends, recurrence, and reliability.', icon: <ReportsIcon size={18} /> },
      { key: 'ccm-reports', label: 'Reports', description: 'Continuous assurance and executive report output.', icon: <ReportsIcon size={18} /> },
      { key: 'ccm-notifications', label: 'Notifications', description: 'Internal assurance alerts and reviewed notification history.', icon: <IssueIcon size={18} /> },
      { key: 'ccm-settings', label: 'Settings', description: 'Thresholds, cadence, SLA, and automation rules.', icon: <PolicyIcon size={18} /> },
    ],
  },
  {
    id: 'asset',
    title: 'Asset Workspace',
    subtitle: 'Asset tracking, QR workflows, and operational inventory.',
    routeKey: 'asset-workspace',
    routePath: '/workspaces/assets',
    railIcon: <AssetIcon size={18} />,
    accent: 'var(--color-accent)',
    allowedRoles: ['owner', 'admin', 'grc', 'auditor', 'viewer'],
    items: [
      { key: 'asset-workspace', label: 'Asset Workspace', description: 'Asset landing workspace.', icon: <AssetIcon size={18} /> },
      { key: 'assets', label: 'Assets', description: 'Asset operations and lifecycle.', icon: <AssetIcon size={18} /> },
    ],
  },
  {
    id: 'vendor',
    title: 'Vendor Workspace',
    subtitle: 'Vendors, assessments, reviews, and third-party monitoring.',
    routeKey: 'vendor-workspace',
    routePath: '/workspaces/vendors',
    railIcon: <VendorIcon size={18} />,
    accent: 'var(--color-warning-strong)',
    allowedRoles: ['owner', 'admin', 'grc', 'auditor', 'viewer'],
    items: [
      { key: 'vendor-workspace', label: 'Vendor Workspace', description: 'Vendor landing workspace.', icon: <VendorIcon size={18} /> },
      { key: 'vendors', label: 'Vendors', description: 'Vendor register and lifecycle.', icon: <VendorIcon size={18} /> },
      { key: 'tprm-dashboard', label: 'Assessments & Monitoring', description: 'Third-party posture and reviews.', icon: <ReportsIcon size={18} /> },
      { key: 'tprm-assessments', label: 'Due Diligence', description: 'Supplier due-diligence assessments and review workflow.', icon: <ReviewIcon size={18} /> },
      { key: 'tprm-questionnaires', label: 'Questionnaires', description: 'Supplier questionnaire assignments and independent review.', icon: <PolicyIcon size={18} /> },
      { key: 'tprm-contracts', label: 'Contracts', description: 'Supplier contracts, obligations, renewals, and lifecycle.', icon: <ReportsIcon size={18} /> },
      { key: 'tprm-incidents', label: 'Supplier Incidents', description: 'Third-party incidents, evidence, and remediation.', icon: <IssueIcon size={18} /> },
    ],
  },
  {
    id: 'privacy',
    title: 'Privacy Workspace',
    subtitle: 'Privacy governance, DSARs, DPIAs, and data protection reporting.',
    routeKey: 'privacy-workspace',
    routePath: '/workspaces/privacy',
    railIcon: <PolicyIcon size={18} />,
    accent: 'var(--color-info-strong)',
    allowedRoles: ['owner', 'admin', 'grc', 'auditor', 'viewer'],
    items: [
      { key: 'privacy-workspace', label: 'Privacy Workspace', description: 'Privacy landing workspace.', icon: <PolicyIcon size={18} /> },
      { key: 'privacy-data-governance', label: 'Privacy Governance', description: 'Data inventory, DPIAs, DSARs, breaches, and privacy reporting.', icon: <PolicyIcon size={18} /> },
      { key: 'data-protection', label: 'Data Protection', description: 'Compliance reporting and privacy posture views.', icon: <ReportsIcon size={18} /> },
    ],
  },
  {
    id: 'ai-governance',
    title: 'AI Governance Workspace',
    subtitle: 'AI inventory, controls, incidents, and compliance readiness.',
    routeKey: 'ai-governance-workspace',
    routePath: '/workspaces/ai-governance',
    railIcon: <ActivityIcon size={18} />,
    accent: 'var(--color-danger-strong)',
    allowedRoles: ['owner', 'admin', 'grc', 'auditor', 'viewer'],
    items: [
      { key: 'ai-governance-workspace', label: 'AI Governance Workspace', description: 'AI governance landing workspace.', icon: <ActivityIcon size={18} /> },
      { key: 'ai-governance', label: 'AI Governance', description: 'Inventory, controls, and incidents.', icon: <PolicyIcon size={18} /> },
    ],
  },
  {
    id: 'esg',
    title: 'ESG Workspace',
    subtitle: 'Sustainability, carbon, supplier ESG, reporting, and board readiness.',
    routeKey: 'esg-workspace',
    routePath: '/workspaces/esg',
    railIcon: <TrainingIcon size={18} />,
    accent: 'var(--color-success-strong)',
    allowedRoles: ['owner', 'admin', 'grc', 'auditor', 'viewer'],
    items: [
      { key: 'esg-workspace', label: 'ESG Workspace', description: 'ESG landing workspace.', icon: <TrainingIcon size={18} /> },
      { key: 'esg-management', label: 'ESG Management', description: 'Environmental, social, governance, and carbon command center.', icon: <ReportsIcon size={18} /> },
    ],
  },
  {
    id: 'group-governance',
    title: 'Group Governance',
    subtitle: 'Authorised organisation portfolio, group risk, shared controls, and delegated oversight.',
    routeKey: 'group-governance',
    routePath: '/workspaces/group-governance',
    railIcon: <UsersIcon size={18} />,
    accent: 'var(--color-primary)',
    allowedRoles: ['owner', 'admin', 'grc', 'auditor'],
    items: [
      { key: 'group-governance', label: 'Group Governance', description: 'Organisation groups, portfolio and permission-aware oversight.', icon: <UsersIcon size={18} /> },
      { key: 'managed-clients', label: 'Managed Clients', description: 'Client engagements and delegated advisory access.', icon: <AccessIcon size={18} /> },
      { key: 'reports', label: 'Group Reporting', description: 'Authorised board and portfolio reporting.', icon: <ReportsIcon size={18} /> },
    ],
  },
  {
    id: 'managed-clients',
    title: 'Managed Clients',
    subtitle: 'Client engagements, assigned work, delegated access, and assurance delivery.',
    routeKey: 'managed-clients',
    routePath: '/workspaces/managed-clients',
    railIcon: <AccessIcon size={18} />,
    accent: 'var(--color-info)',
    allowedRoles: ['owner', 'admin', 'grc', 'auditor'],
    items: [
      { key: 'managed-clients', label: 'Client Portfolio', description: 'Approved managed-client engagements.', icon: <UsersIcon size={18} /> },
      { key: 'group-governance', label: 'Group Governance', description: 'Organisation relationships and shared governance.', icon: <ControlIcon size={18} /> },
      { key: 'workflow-management', label: 'Assigned Work', description: 'Client-linked tasks and approvals.', icon: <ReviewIcon size={18} /> },
      { key: 'reports', label: 'Client Reporting', description: 'Authorised client and service reports.', icon: <ReportsIcon size={18} /> },
    ],
  },
  {
    id: 'administration',
    title: 'Administration Workspace',
    subtitle: 'Users, roles, permissions, security, and workspace administration.',
    routeKey: 'administration-workspace',
    routePath: '/workspaces/administration',
    railIcon: <UsersIcon size={18} />,
    accent: 'var(--color-text-main)',
    allowedRoles: ['owner', 'admin'],
    items: [
      { key: 'administration-workspace', label: 'Administration Workspace', description: 'Administrative landing workspace.', icon: <UsersIcon size={18} /> },
      { key: 'workspace-new', label: 'Organization Setup', description: 'Workspace setup and tenant onboarding.', icon: <UsersIcon size={18} /> },
      { key: 'workspace-management', label: 'Workspace Management', description: 'Create, switch, archive, and configure workspaces.', icon: <UsersIcon size={18} /> },
      { key: 'workspace-members', label: 'Team Access', description: 'User access governance and reviews.', icon: <UsersIcon size={18} /> },
      { key: 'activity-ledger', label: 'Activity Ledger', description: 'Enterprise audit and activity hub.', icon: <ActivityIcon size={18} /> },
      { key: 'workflow-management', label: 'Workflow Management', description: 'Approvals, assignments, escalations, and workflow history.', icon: <ReviewIcon size={18} /> },
      { key: 'data-quality', label: 'Data Quality', description: 'Review completeness, duplicates, integrity, staleness, and reconciliation findings.', icon: <ReviewIcon size={18} /> },
      { key: 'records-governance', label: 'Records Governance', description: 'Retention, legal holds, archival, disposal review, and record lineage.', icon: <PolicyIcon size={18} /> },
      { key: 'admin-users', label: 'Users', description: 'User directory and access state.', icon: <UsersIcon size={18} /> },
      { key: 'admin-roles', label: 'Roles', description: 'Role catalog and inheritance.', icon: <AccessIcon size={18} /> },
      { key: 'admin-permissions', label: 'Permissions', description: 'Permission matrix and SoD controls.', icon: <ControlIcon size={18} /> },
      { key: 'admin-authentication', label: 'Authentication', description: 'MFA, passkeys, and step-up flows.', icon: <AccessIcon size={18} /> },
      { key: 'admin-access-reviews', label: 'Access Reviews', description: 'Certification campaigns and evidence.', icon: <ReviewIcon size={18} /> },
      { key: 'admin-login-activity', label: 'Login Activity', description: 'Authentication monitoring.', icon: <ActivityIcon size={18} /> },
      { key: 'admin-security-settings', label: 'Security Settings', description: 'Sessions, MFA, and passkeys.', icon: <AccessIcon size={18} /> },
    ],
  },
];

export function getWorkspaceDefinitionById(workspaceId: WorkspaceId) {
  return workspaceDefinitions.find((workspace) => workspace.id === workspaceId);
}

export function canAccessWorkspace(workspaceId: WorkspaceId, role: WorkspaceRole | null) {
  if (!role) return false;
  const workspace = getWorkspaceDefinitionById(workspaceId);
  return Boolean(workspace && workspace.allowedRoles.includes(role));
}

const canonicalActiveKeyToWorkspaceId: Record<string, WorkspaceId> = {
  risks: 'risk',
  'audit-readiness': 'audit',
  'compliance-tracker': 'compliance',
  'regulatory-change': 'compliance',
  'data-protection': 'privacy',
  'ai-governance': 'ai-governance',
  'esg-management': 'esg',
  'group-governance': 'group-governance',
  'managed-clients': 'managed-clients',
  'workflow-management': 'administration',
  reports: 'executive',
};

const discoveredActiveKeyToWorkspaceId = workspaceDefinitions.reduce<Record<string, WorkspaceId>>((acc, workspace) => {
  acc[workspace.routeKey] = workspace.id;
  workspace.items.forEach((item) => {
    acc[item.key] = workspace.id;
  });
  return acc;
}, {});

export const activeKeyToWorkspaceId = {
  ...discoveredActiveKeyToWorkspaceId,
  ...canonicalActiveKeyToWorkspaceId,
};

// The legacy /settings route renders the Administration landing page, even though
// Executive Center retains a shortcut to it.
activeKeyToWorkspaceId.settings = 'administration';

export function getWorkspaceDefinitionForKey(activeKey: string) {
  const workspaceId = activeKeyToWorkspaceId[activeKey] || 'executive';
  return getWorkspaceDefinitionById(workspaceId) || workspaceDefinitions[0];
}

export const shellQuickActions: QuickActionDefinition[] = [
  { id: 'create-risk', label: 'Create Risk', description: 'Open the risk register and launch a new enterprise risk entry.', routeKey: 'risks', group: 'Risk', icon: <RiskIcon size={16} /> },
  { id: 'create-audit', label: 'Create Audit', description: 'Open audit readiness to start a new audit workstream.', routeKey: 'audit-readiness', group: 'Audit', icon: <AuditIcon size={16} /> },
  { id: 'add-evidence-reference', label: 'Add Evidence Reference', description: 'Open the evidence workspace to record metadata and an optional external reference.', routeKey: 'evidence', group: 'Evidence', icon: <EvidenceIcon size={16} /> },
  { id: 'create-policy', label: 'Create Policy', description: 'Open governance documents to add a new policy record.', routeKey: 'governance-documents', group: 'Policy', icon: <PolicyIcon size={16} /> },
  { id: 'create-assessment', label: 'Create Assessment', description: 'Open the risk matrix for a new assessment cycle.', routeKey: 'risk-matrix', group: 'Assessment', icon: <ReviewIcon size={16} /> },
  { id: 'create-incident', label: 'Create Incident', description: 'Open issue operations to record a new incident.', routeKey: 'issues', group: 'Incident', icon: <IssueIcon size={16} /> },
  { id: 'generate-report', label: 'Generate Report', description: 'Open reporting to generate a board or committee pack.', routeKey: 'reports', group: 'Reporting', icon: <ReportsIcon size={16} /> },
];

export const workspaceCapabilityStrip = ['Workspace', 'Operations', 'Analytics', 'Reporting', 'Security'];

export const shellSearchIndex = workspaceDefinitions.flatMap((workspace) =>
  workspace.items.map((item) => ({
    ...item,
    workspaceId: workspace.id,
    workspaceTitle: workspace.title,
    keywords: `${workspace.title} ${item.label} ${item.description}`.toLowerCase(),
  })),
);

function getWorkspaceComponentName(workspaceId: WorkspaceId) {
  switch (workspaceId) {
    case 'executive':
      return 'ExecutiveWorkspace';
    case 'risk':
      return 'RiskWorkspace';
    case 'compliance':
      return 'ComplianceWorkspace';
    case 'controls':
      return 'ControlsWorkspace';
    case 'evidence':
      return 'EvidenceWorkspace';
    case 'audit':
      return 'AuditWorkspace';
    case 'training':
      return 'TrainingWorkspace';
    case 'continuous-assurance':
      return 'ContinuousAssuranceWorkspace';
    case 'asset':
      return 'AssetWorkspace';
    case 'vendor':
      return 'VendorWorkspace';
    case 'privacy':
      return 'PrivacyWorkspace';
    case 'ai-governance':
      return 'AIGovernanceWorkspace';
    case 'esg':
      return 'ESGWorkspace';
    case 'administration':
      return 'AdministrationWorkspace';
    default:
      return 'ExecutiveWorkspace';
  }
}

export const workspaceNavigationAudit = workspaceDefinitions.map((workspace) => ({
  workspace: workspace.title,
  route: workspace.routePath,
  routeKey: workspace.routeKey,
  component: getWorkspaceComponentName(workspace.id),
  status: 'configured',
}));
