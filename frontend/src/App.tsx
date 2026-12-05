import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { MainLayout } from './layouts/MainLayout';
import { WorkspaceProvider } from './context/WorkspaceContext';
import { FrameworkProvider } from './context/FrameworkContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ShellProvider } from './context/ShellContext';
import { ErrorBoundary } from './components';
import Login from './pages/Login';
import AcceptInvite from './pages/AcceptInvite';

const Dashboard = lazy(() => import('./pages/Dashboard').then((module) => ({ default: module.Dashboard })));
const RiskMatrix = lazy(() => import('./pages/RiskMatrix').then((module) => ({ default: module.RiskMatrix })));
const RiskMethodology = lazy(() => import('./pages/RiskMethodology').then((module) => ({ default: module.RiskMethodology })));
const RiskLibrary = lazy(() => import('./pages/RiskLibrary').then((module) => ({ default: module.RiskLibrary })));
const Reports = lazy(() => import('./pages/Reports').then((module) => ({ default: module.Reports })));
const Risks = lazy(() => import('./pages/Risks').then((module) => ({ default: module.Risks })));
const Controls = lazy(() => import('./pages/Controls').then((module) => ({ default: module.Controls })));
const Issues = lazy(() => import('./pages/Issues').then((module) => ({ default: module.Issues })));
const IncidentManagement = lazy(() => import('./pages/IncidentManagement').then((module) => ({ default: module.IncidentManagement })));
const Evidence = lazy(() => import('./pages/Evidence').then((module) => ({ default: module.Evidence })));
const AppReviewRegister = lazy(() => import('./pages/AppReviewRegister').then((module) => ({ default: module.AppReviewRegister })));
const AccessReviewRegister = lazy(() => import('./pages/AccessReviewRegister').then((module) => ({ default: module.AccessReviewRegister })));
const AuditReadiness = lazy(() => import('./pages/AuditReadiness').then((module) => ({ default: module.AuditReadiness })));
const Training = lazy(() => import('./pages/Training').then((module) => ({ default: module.Training })));
const TrainingAssignmentsPage = lazy(() => import('./pages/TrainingOperationsPages').then((module) => ({ default: module.TrainingAssignmentsPage })));
const TrainingRecordsPage = lazy(() => import('./pages/TrainingOperationsPages').then((module) => ({ default: module.TrainingRecordsPage })));
const TrainingPhishingSimulationsPage = lazy(() => import('./pages/TrainingOperationsPages').then((module) => ({ default: module.TrainingPhishingSimulationsPage })));
const Assets = lazy(() => import('./pages/Assets').then((module) => ({ default: module.Assets })));
const ComplianceEvidenceTracker = lazy(() => import('./pages/ComplianceEvidenceTracker').then((module) => ({ default: module.ComplianceEvidenceTracker })));
const TrainingEngagements = lazy(() => import('./pages/TrainingEngagements').then((module) => ({ default: module.TrainingEngagements })));
const AwarenessLibrary = lazy(() => import('./pages/AwarenessLibrary').then((module) => ({ default: module.AwarenessLibrary })));
const TrainingKpis = lazy(() => import('./pages/TrainingKpis').then((module) => ({ default: module.TrainingKpis })));
const GovernanceDocuments = lazy(() => import('./pages/GovernanceDocuments').then((module) => ({ default: module.GovernanceDocuments })));
const ReviewTasks = lazy(() => import('./pages/ReviewTasks').then((module) => ({ default: module.ReviewTasks })));
const DataProtection = lazy(() => import('./pages/DataProtection').then((module) => ({ default: module.DataProtection })));
const ActivityLog = lazy(() => import('./pages/ActivityLog').then((module) => ({ default: module.ActivityLog })));
const ActivityLedger = lazy(() => import('./pages/ActivityLedger').then((module) => ({ default: module.ActivityLedger })));
const EnterpriseOperatingSystem = lazy(() => import('./pages/EnterpriseOperatingSystem').then((module) => ({ default: module.EnterpriseOperatingSystem })));
const WorkspaceWizard = lazy(() => import('./pages/WorkspaceWizard').then((module) => ({ default: module.WorkspaceWizard })));
const WorkspaceManagement = lazy(() => import('./pages/WorkspaceManagement').then((module) => ({ default: module.WorkspaceManagement })));
const WorkspaceMembers = lazy(() => import('./pages/WorkspaceMembers').then((module) => ({ default: module.WorkspaceMembers })));
const TPRMDashboard = lazy(() => import('./pages/TPRMDashboard').then((module) => ({ default: module.TPRMDashboard })));
const SupplierContractManagement = lazy(() => import('./pages/SupplierContractManagement').then((module) => ({ default: module.SupplierContractManagement })));
const SupplierQuestionnaires = lazy(() => import('./pages/SupplierQuestionnaires').then((module) => ({ default: module.SupplierQuestionnaires })));
const SupplierIncidents = lazy(() => import('./pages/SupplierIncidents').then((module) => ({ default: module.SupplierIncidents })));
const SupplierSubprocessors = lazy(() => import('./pages/SupplierSubprocessors').then((module) => ({ default: module.SupplierSubprocessors })));
const AdminUsers = lazy(() => import('./pages/AdminUsers').then((module) => ({ default: module.AdminUsers })));
const AdminRoles = lazy(() => import('./pages/AdminRoles').then((module) => ({ default: module.AdminRoles })));
const AdminPermissions = lazy(() => import('./pages/AdminPermissions').then((module) => ({ default: module.AdminPermissions })));
const AdminAuthentication = lazy(() => import('./pages/AdminAuthentication').then((module) => ({ default: module.AdminAuthentication })));
const AdminAccessReviews = lazy(() => import('./pages/AdminAccessReviews').then((module) => ({ default: module.AdminAccessReviews })));
const AdminLoginActivity = lazy(() => import('./pages/AdminLoginActivity').then((module) => ({ default: module.AdminLoginActivity })));
const AdminSecuritySettings = lazy(() => import('./pages/AdminSecuritySettings').then((module) => ({ default: module.AdminSecuritySettings })));
const DataQuality = lazy(() => import('./pages/DataQuality').then((module) => ({ default: module.DataQuality })));
const RecordsGovernance = lazy(() => import('./pages/RecordsGovernance').then((module) => ({ default: module.RecordsGovernance })));
const GroupGovernance = lazy(() => import('./pages/GroupGovernance').then((module) => ({ default: module.GroupGovernance })));
const RegulatoryChangeManagement = lazy(() => import('./pages/RegulatoryChangeManagement').then((module) => ({ default: module.RegulatoryChangeManagement })));
const BusinessContinuity = lazy(() => import('./pages/BusinessContinuity').then((module) => ({ default: module.BusinessContinuity })));
const AiGovernance = lazy(() => import('./pages/AiGovernance').then((module) => ({ default: module.AiGovernance })));
const EsgManagement = lazy(() => import('./pages/EsgManagement').then((module) => ({ default: module.EsgManagement })));
const PrivacyDataGovernance = lazy(() => import('./pages/PrivacyDataGovernance').then((module) => ({ default: module.PrivacyDataGovernance })));
const WorkflowManagement = lazy(() => import('./pages/WorkflowManagement').then((module) => ({ default: module.WorkflowManagement })));
const GovernanceApplicability = lazy(() => import('./pages/GovernanceApplicability').then((module) => ({ default: module.GovernanceApplicability })));
const EnterpriseRelationshipDetail = lazy(() => import('./pages/EnterpriseRelationshipDetail').then((module) => ({ default: module.EnterpriseRelationshipDetail })));

const RiskWorkspace = lazy(() => import('./pages/WorkspacePages').then((module) => ({ default: module.RiskWorkspace })));
const ExecutiveWorkspace = lazy(() => import('./pages/WorkspacePages').then((module) => ({ default: module.ExecutiveWorkspace })));
const ComplianceWorkspace = lazy(() => import('./pages/WorkspacePages').then((module) => ({ default: module.ComplianceWorkspace })));
const ControlsWorkspace = lazy(() => import('./pages/WorkspacePages').then((module) => ({ default: module.ControlsWorkspace })));
const EvidenceWorkspace = lazy(() => import('./pages/WorkspacePages').then((module) => ({ default: module.EvidenceWorkspace })));
const AuditWorkspace = lazy(() => import('./pages/WorkspacePages').then((module) => ({ default: module.AuditWorkspace })));
const TrainingWorkspace = lazy(() => import('./pages/WorkspacePages').then((module) => ({ default: module.TrainingWorkspace })));
const AssetWorkspace = lazy(() => import('./pages/WorkspacePages').then((module) => ({ default: module.AssetWorkspace })));
const VendorWorkspace = lazy(() => import('./pages/WorkspacePages').then((module) => ({ default: module.VendorWorkspace })));
const PrivacyWorkspace = lazy(() => import('./pages/WorkspacePages').then((module) => ({ default: module.PrivacyWorkspace })));
const AIGovernanceWorkspace = lazy(() => import('./pages/WorkspacePages').then((module) => ({ default: module.AIGovernanceWorkspace })));
const ESGWorkspace = lazy(() => import('./pages/WorkspacePages').then((module) => ({ default: module.ESGWorkspace })));
const AdministrationWorkspace = lazy(() => import('./pages/WorkspacePages').then((module) => ({ default: module.AdministrationWorkspace })));

const ContinuousAssuranceWorkspace = lazy(() => import('./pages/ContinuousAssurancePages').then((module) => ({ default: module.ContinuousAssuranceWorkspace })));
const ContinuousAssuranceOverview = lazy(() => import('./pages/ContinuousAssurancePages').then((module) => ({ default: module.ContinuousAssuranceOverview })));
const ContinuousAssuranceMonitors = lazy(() => import('./pages/ContinuousAssurancePages').then((module) => ({ default: module.ContinuousAssuranceMonitors })));
const ContinuousAssuranceTests = lazy(() => import('./pages/ContinuousAssurancePages').then((module) => ({ default: module.ContinuousAssuranceTests })));
const ContinuousAssuranceEvidenceCollection = lazy(() => import('./pages/ContinuousAssurancePages').then((module) => ({ default: module.ContinuousAssuranceEvidenceCollection })));
const ContinuousAssuranceExceptions = lazy(() => import('./pages/ContinuousAssurancePages').then((module) => ({ default: module.ContinuousAssuranceExceptions })));
const ContinuousAssuranceDrift = lazy(() => import('./pages/ContinuousAssurancePages').then((module) => ({ default: module.ContinuousAssuranceDrift })));
const ContinuousAssuranceConnectors = lazy(() => import('./pages/ContinuousAssurancePages').then((module) => ({ default: module.ContinuousAssuranceConnectors })));
const ContinuousAssuranceAnalytics = lazy(() => import('./pages/ContinuousAssurancePages').then((module) => ({ default: module.ContinuousAssuranceAnalytics })));
const ContinuousAssuranceReports = lazy(() => import('./pages/ContinuousAssurancePages').then((module) => ({ default: module.ContinuousAssuranceReports })));
const ContinuousAssuranceNotifications = lazy(() => import('./pages/ContinuousAssurancePages').then((module) => ({ default: module.ContinuousAssuranceNotifications })));
const ContinuousAssuranceSettings = lazy(() => import('./pages/ContinuousAssurancePages').then((module) => ({ default: module.ContinuousAssuranceSettings })));

const DEFAULT_PAGE_KEY = 'executive-workspace';

const pageKeyToPath: Record<string, string> = {
  dashboard: '/executive-command',
  'executive-workspace': '/workspaces/executive',
  'risk-workspace': '/workspaces/risk',
  'compliance-workspace': '/workspaces/compliance',
  'controls-workspace': '/workspaces/controls',
  'evidence-workspace': '/workspaces/evidence',
  'audit-workspace': '/workspaces/audit',
  'training-workspace': '/workspaces/training',
  'continuous-assurance-workspace': '/workspaces/continuous-assurance',
  'asset-workspace': '/workspaces/assets',
  'vendor-workspace': '/workspaces/vendors',
  'privacy-workspace': '/workspaces/privacy',
  'ai-governance-workspace': '/workspaces/ai-governance',
  'esg-workspace': '/workspaces/esg',
  'administration-workspace': '/workspaces/administration',
  'my-grc-workspace': '/workspaces/my-grc',
  'workflow-management': '/workflows',
  'raci-matrix': '/raci-matrix',
  reports: '/reports',
  'risk-matrix': '/risk-matrix',
  'risk-methodology': '/risk-methodology',
  'risk-library': '/risk-library',
  risks: '/risks',
  controls: '/controls',
  issues: '/issues',
  evidence: '/evidence',
  'app-review': '/app-review',
  'access-review': '/access-review',
  frameworks: '/frameworks',
  'control-library': '/control-library',
  assets: '/assets',
  vendors: '/vendors',
  applications: '/applications',
  policies: '/policies',
  'governance-documents': '/governance-documents',
  'review-tasks': '/review-tasks',
  treatments: '/treatments',
  incidents: '/incidents',
  tasks: '/tasks',
  soa: '/soa',
  traceability: '/traceability',
  'audit-readiness': '/audit-readiness',
  'continuous-assurance-overview': '/continuous-assurance',
  'ccm-monitors': '/continuous-assurance/monitors',
  'ccm-tests': '/continuous-assurance/tests',
  'ccm-evidence-jobs': '/continuous-assurance/evidence-collection',
  'ccm-exceptions': '/continuous-assurance/exceptions',
  'ccm-drift': '/continuous-assurance/drift',
  'ccm-connectors': '/continuous-assurance/connectors',
  'ccm-analytics': '/continuous-assurance/analytics',
  'ccm-reports': '/continuous-assurance/reports',
  'ccm-notifications': '/continuous-assurance/notifications',
  'ccm-settings': '/continuous-assurance/settings',
  training: '/training',
  'training-assignments': '/training/assignments',
  'training-records': '/training/records',
  'training-phishing': '/training/phishing-simulations',
  'training-engagements': '/training-engagements',
  'awareness-library': '/awareness-library',
  'training-kpis': '/training-kpis',
  'compliance-tracker': '/compliance-tracker',
  'data-protection': '/data-protection',
  'executive-overview': '/executive-overview',
  'activity-log': '/activity-log',
  'activity-ledger': '/activity-ledger',
  'enterprise-operating-system': '/enterprise-operating-system',
  relationships: '/relationships',
  'regulatory-change': '/regulatory-change-management',
  'business-continuity': '/business-continuity',
  'ai-governance': '/ai-governance',
  'esg-management': '/esg-management',
  'privacy-data-governance': '/privacy-data-governance',
  'workspace-new': '/workspace-new',
  'workspace-management': '/workspace-management',
  'workspace-members': '/workspace-members',
  settings: '/settings',
  'tprm-dashboard': '/tprm-dashboard',
  'tprm-assessments': '/tprm-assessments',
  'tprm-questionnaires': '/tprm-questionnaires',
  'tprm-contracts': '/tprm-contracts',
  'tprm-incidents': '/tprm-incidents',
  'tprm-subprocessors': '/tprm-subprocessors',
  'admin-users': '/admin/users',
  'admin-roles': '/admin/roles',
  'admin-permissions': '/admin/permissions',
  'admin-authentication': '/admin/authentication',
  'admin-access-reviews': '/admin/access-reviews',
  'admin-login-activity': '/admin/login-activity',
  'admin-security-settings': '/admin/security-settings',
  'data-quality': '/administration/data-quality',
  'records-governance': '/administration/records-governance',
  'group-governance': '/workspaces/group-governance',
  'managed-clients': '/workspaces/managed-clients',
};

const pagePathToKey = Object.entries(pageKeyToPath).reduce<Record<string, string>>((acc, [key, path]) => {
  acc[path] = key;
  return acc;
}, {});

pagePathToKey['/'] = 'executive-overview';
pagePathToKey['/dashboard'] = 'executive-overview';
pagePathToKey['/executive-command'] = 'dashboard';
pagePathToKey['/executive-dashboard'] = 'dashboard';
pagePathToKey['/workspaces/executive/overview'] = 'executive-overview';
pagePathToKey['/regulatory-change'] = 'regulatory-change';

function getActiveKeyFromPath(pathname: string): string {
  return pagePathToKey[pathname] || DEFAULT_PAGE_KEY;
}

function getDocumentTitle(activeKey: string): string {
  const labels: Record<string, string> = {
    dashboard: 'Dashboard',
    'executive-workspace': 'Executive Workspace',
    'risk-workspace': 'Risk Management',
    'compliance-workspace': 'Compliance Workspace',
    'controls-workspace': 'Controls Workspace',
    'evidence-workspace': 'Evidence Workspace',
    'audit-workspace': 'Audit Workspace',
    'training-workspace': 'Training & Awareness Workspace',
    'continuous-assurance-workspace': 'Continuous Assurance Workspace',
    'asset-workspace': 'Asset Workspace',
    'vendor-workspace': 'Vendor Workspace',
    'privacy-workspace': 'Privacy Workspace',
    'ai-governance-workspace': 'AI Governance Workspace',
    'esg-workspace': 'ESG Workspace',
    'administration-workspace': 'Administration Workspace',
    'my-grc-workspace': 'My GRC Workspace',
    'workflow-management': 'Workflow Management',
    reports: 'Board Reporting Center',
    'risk-matrix': 'Risk Matrix',
    'risk-library': 'Risk Library',
    risks: 'Enterprise Risk Intelligence',
    controls: 'Controls',
    issues: 'Risk Operations',
    incidents: 'Incident & Vulnerability Management',
    evidence: 'Evidence',
    'app-review': 'Application Review Register',
    'access-review': 'Access Review Register',
    frameworks: 'Frameworks',
    'control-library': 'Control Library',
    assets: 'Assets',
    vendors: 'Vendors',
    'audit-readiness': 'Audit Command Center',
    'continuous-assurance-overview': 'Continuous Assurance Overview',
    'ccm-monitors': 'Control Monitors',
    'ccm-tests': 'Automated Tests',
    'ccm-evidence-jobs': 'Automated Evidence Collection',
    'ccm-exceptions': 'Assurance Exceptions',
    'ccm-drift': 'Compliance Drift Detection',
    'ccm-connectors': 'Connector Management',
    'ccm-analytics': 'Assurance Analytics',
    'ccm-reports': 'Continuous Assurance Reports',
    'ccm-notifications': 'Assurance Notifications',
    'ccm-settings': 'Continuous Assurance Settings',
    training: 'Training & Awareness',
    'training-assignments': 'Training Assignments',
    'training-records': 'Training Records',
    'training-phishing': 'Phishing Simulations',
    'training-engagements': 'Training Engagements',
    'awareness-library': 'Awareness Library',
    'training-kpis': 'Training KPIs',
    'compliance-tracker': 'Evidence Operations',
    'data-protection': 'Data Protection',
    'executive-overview': 'Executive Center',
    'activity-log': 'Activity Log',
    'activity-ledger': 'Enterprise Activity Ledger',
    'enterprise-operating-system': 'Enterprise Governance Operating System',
    relationships: 'Enterprise Relationship',
    'regulatory-change': 'Regulatory Change Management',
    'business-continuity': 'Business Continuity Dashboard',
    'ai-governance': 'AI Governance Dashboard',
    'esg-management': 'ESG Management Platform',
    'privacy-data-governance': 'Privacy & Data Governance Platform',
    'workspace-new': 'Organization Setup',
    'workspace-management': 'Workspace Management',
    'workspace-members': 'Team Access',
    'tprm-dashboard': 'TPRM Dashboard',
    'tprm-subprocessors': 'Subprocessor Register',
    'admin-users': 'User Management',
    'admin-roles': 'Role Management',
    'admin-permissions': 'Permission Matrix',
    'admin-authentication': 'Authentication Settings',
    'admin-access-reviews': 'Access Reviews',
    'admin-login-activity': 'Login Activity',
    'admin-security-settings': 'Security Settings',
    'data-quality': 'Data Quality & Reconciliation',
    'records-governance': 'Records Governance',
    'group-governance': 'Group Governance',
    'managed-clients': 'Managed Clients',
  };

  return `${labels[activeKey] || 'Enterprise GRC Tool'} | Enterprise GRC Tool`;
}

function navigateToPage(key: string, navigate: ReturnType<typeof useNavigate>, search = '') {
  navigate({ pathname: pageKeyToPath[key] || pageKeyToPath[DEFAULT_PAGE_KEY], search });
}

function ProtectedRoute({ children }: { children: React.ReactElement }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return children;
}

function AppContent() {
  const location = useLocation();
  const navigate = useNavigate();
  const activeKey = getActiveKeyFromPath(location.pathname);
  const handleNavigate = (key: string, search?: string) => navigateToPage(key, navigate, search);

  useEffect(() => {
    document.title = getDocumentTitle(activeKey);
  }, [activeKey]);

  const renderPage = () => {
    switch (activeKey) {
      case 'dashboard':
        return <Dashboard onNavigate={handleNavigate} variant="dashboard" />;
      case 'executive-workspace':
        return <ExecutiveWorkspace onNavigate={handleNavigate} />;
      case 'risk-workspace':
        return <RiskWorkspace onNavigate={handleNavigate} />;
      case 'compliance-workspace':
        return <ComplianceWorkspace onNavigate={handleNavigate} />;
      case 'controls-workspace':
        return <ControlsWorkspace onNavigate={handleNavigate} />;
      case 'evidence-workspace':
        return <EvidenceWorkspace onNavigate={handleNavigate} />;
      case 'audit-workspace':
        return <AuditWorkspace onNavigate={handleNavigate} />;
      case 'training-workspace':
        return <TrainingWorkspace onNavigate={handleNavigate} />;
      case 'continuous-assurance-workspace':
        return <ContinuousAssuranceWorkspace onNavigate={handleNavigate} />;
      case 'asset-workspace':
        return <AssetWorkspace onNavigate={handleNavigate} />;
      case 'vendor-workspace':
        return <VendorWorkspace onNavigate={handleNavigate} />;
      case 'privacy-workspace':
        return <PrivacyWorkspace onNavigate={handleNavigate} />;
      case 'ai-governance-workspace':
        return <AIGovernanceWorkspace onNavigate={handleNavigate} />;
      case 'esg-workspace':
        return <ESGWorkspace onNavigate={handleNavigate} />;
      case 'administration-workspace':
        return <AdministrationWorkspace onNavigate={handleNavigate} />;
      case 'my-grc-workspace':
        return <WorkflowManagement personal />;
      case 'workflow-management':
        return <WorkflowManagement />;
      case 'reports':
        return <Reports />;
      case 'risk-matrix':
        return <RiskMatrix />;
      case 'risk-methodology':
        return <RiskMethodology />;
      case 'risk-library':
        return <RiskLibrary />;
      case 'risks':
        return <Risks onNavigate={handleNavigate} />;
      case 'controls':
        return <Controls />;
      case 'issues':
        return <Issues />;
      case 'evidence':
        return <Evidence />;
      case 'app-review':
        return <AppReviewRegister />;
      case 'access-review':
        return <AccessReviewRegister />;
      case 'frameworks':
        return <ComplianceWorkspace onNavigate={handleNavigate} />;
      case 'control-library':
        return <ControlsWorkspace onNavigate={handleNavigate} />;
      case 'assets':
        return <Assets onNavigate={handleNavigate} />;
      case 'vendors':
        return <SupplierContractManagement initialMode="suppliers" onNavigate={handleNavigate} />;
      case 'applications':
        return <AssetWorkspace onNavigate={handleNavigate} />;
      case 'policies':
      case 'governance-documents':
        return <GovernanceDocuments />;
      case 'review-tasks':
        return <ReviewTasks />;
      case 'treatments':
        return <RiskWorkspace onNavigate={handleNavigate} />;
      case 'incidents':
        return <IncidentManagement />;
      case 'tasks':
        return <ReviewTasks />;
      case 'soa':
        return <GovernanceApplicability initialTab="soa" />;
      case 'raci-matrix':
        return <GovernanceApplicability initialTab="raci" />;
      case 'traceability':
        return <ControlsWorkspace onNavigate={handleNavigate} />;
      case 'audit-readiness':
        return <AuditReadiness />;
      case 'continuous-assurance-overview':
        return <ContinuousAssuranceOverview />;
      case 'ccm-monitors':
        return <ContinuousAssuranceMonitors />;
      case 'ccm-tests':
        return <ContinuousAssuranceTests />;
      case 'ccm-evidence-jobs':
        return <ContinuousAssuranceEvidenceCollection />;
      case 'ccm-exceptions':
        return <ContinuousAssuranceExceptions />;
      case 'ccm-drift':
        return <ContinuousAssuranceDrift />;
      case 'ccm-connectors':
        return <ContinuousAssuranceConnectors />;
      case 'ccm-analytics':
        return <ContinuousAssuranceAnalytics />;
      case 'ccm-reports':
        return <ContinuousAssuranceReports />;
      case 'ccm-notifications':
        return <ContinuousAssuranceNotifications />;
      case 'ccm-settings':
        return <ContinuousAssuranceSettings />;
      case 'training':
        return <Training />;
      case 'training-assignments':
        return <TrainingAssignmentsPage />;
      case 'training-records':
        return <TrainingRecordsPage />;
      case 'training-phishing':
        return <TrainingPhishingSimulationsPage />;
      case 'training-engagements':
        return <TrainingEngagements />;
      case 'awareness-library':
        return <AwarenessLibrary />;
      case 'training-kpis':
        return <TrainingKpis />;
      case 'compliance-tracker':
        return <ComplianceEvidenceTracker />;
      case 'data-protection':
        return <DataProtection />;
      case 'executive-overview':
        return <Dashboard onNavigate={handleNavigate} variant="overview" />;
      case 'activity-log':
        return <ActivityLog />;
      case 'activity-ledger':
        return <ActivityLedger />;
      case 'enterprise-operating-system':
        return <EnterpriseOperatingSystem />;
      case 'relationships':
        return <EnterpriseRelationshipDetail onNavigate={handleNavigate} />;
      case 'regulatory-change':
        return <RegulatoryChangeManagement />;
      case 'business-continuity':
        return <BusinessContinuity />;
      case 'ai-governance':
        return <AiGovernance />;
      case 'esg-management':
        return <EsgManagement />;
      case 'privacy-data-governance':
        return <PrivacyDataGovernance />;
      case 'workspace-new':
        return <WorkspaceWizard />;
      case 'workspace-management':
        return <WorkspaceManagement />;
      case 'workspace-members':
        return <WorkspaceMembers />;
      case 'settings':
        return <AdministrationWorkspace onNavigate={handleNavigate} />;
      case 'admin-users':
        return <AdminUsers />;
      case 'admin-roles':
        return <AdminRoles />;
      case 'admin-permissions':
        return <AdminPermissions />;
      case 'admin-authentication':
        return <AdminAuthentication />;
      case 'admin-access-reviews':
        return <AdminAccessReviews />;
      case 'admin-login-activity':
        return <AdminLoginActivity />;
      case 'admin-security-settings':
        return <AdminSecuritySettings />;
      case 'data-quality':
        return <DataQuality />;
      case 'records-governance':
        return <RecordsGovernance />;
      case 'group-governance':
        return <GroupGovernance mode="group" />;
      case 'managed-clients':
        return <GroupGovernance mode="msp" />;
      case 'tprm-dashboard':
        return <TPRMDashboard onNavigate={handleNavigate} />;
      case 'tprm-assessments':
        return <SupplierContractManagement initialMode="assessments" onNavigate={handleNavigate} />;
      case 'tprm-questionnaires':
        return <SupplierQuestionnaires />;
      case 'tprm-contracts':
        return <SupplierContractManagement initialMode="contracts" onNavigate={handleNavigate} />;
      case 'tprm-incidents':
        return <SupplierIncidents />;
      case 'tprm-subprocessors':
        return <SupplierSubprocessors />;
      default:
        return <Dashboard onNavigate={handleNavigate} variant="dashboard" />;
    }
  };

  return (
    <ShellProvider>
      <WorkspaceProvider>
        <FrameworkProvider>
          <MainLayout activeKey={activeKey} onNavigate={handleNavigate}>
            <Suspense
              fallback={(
                <div
                  role="status"
                  aria-live="polite"
                  style={{
                    minHeight: 240,
                    display: 'grid',
                    placeItems: 'center',
                    color: '#475569',
                    fontWeight: 600,
                  }}
                >
                  Loading workspace...
                </div>
              )}
            >
              {renderPage()}
            </Suspense>
          </MainLayout>
        </FrameworkProvider>
      </WorkspaceProvider>
    </ShellProvider>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/accept-invite" element={<AcceptInvite />} />
            <Route
              path="*"
              element={
                <ProtectedRoute>
                  <AppContent />
                </ProtectedRoute>
              }
            />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

export default App;
