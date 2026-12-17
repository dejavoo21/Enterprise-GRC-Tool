import type { ActivityLedgerEntry } from '../types/activityLedger';

export interface ActivityTarget {
  label: string;
  path: string;
  routeKey: string;
  search?: string;
}

const aiLabels: Record<string, string> = {
  ai_system: 'Open AI System',
  ai_model: 'Open AI Model',
  ai_assessment: 'Open AI Assessment',
  ai_control: 'Open AI Control',
  ai_incident: 'Open AI Incident',
  ai_vendor: 'Open AI Provider',
  ai_training_program: 'Open AI Training Program',
  ai_framework_program: 'Open AI Compliance Program',
  ai_report: 'Open AI Report',
};

const privacyLabels: Record<string, string> = {
  privacy_framework: 'Open Privacy Framework',
  privacy_data_inventory: 'Open Data Inventory Record',
  privacy_ropa: 'Open Processing Activity',
  privacy_dpia: 'Open DPIA',
  privacy_risk: 'Open Privacy Risk',
  privacy_consent: 'Open Consent Record',
  privacy_dsar: 'Open DSAR',
  privacy_breach: 'Open Privacy Breach',
  privacy_retention: 'Open Retention Record',
  privacy_transfer: 'Open Data Transfer',
  privacy_third_party: 'Open Privacy Processor',
  privacy_data_governance: 'Open Data Governance Record',
  privacy_lineage: 'Open Data Lineage',
  privacy_quality: 'Open Data Quality Record',
  privacy_discovery: 'Open Discovery Record',
  privacy_audit: 'Open Privacy Audit',
  privacy_compliance_program: 'Open Privacy Compliance Assessment',
  privacy_report: 'Open Privacy Report',
};

const businessContinuityLabels: Record<string, string> = {
  bia_process: 'Open BIA Process',
  critical_service: 'Open Critical Service',
  recovery_plan: 'Open Recovery Plan',
  recovery_exercise: 'Open Recovery Exercise',
  bcm_corrective_action: 'Open BCM Corrective Action',
  crisis_event: 'Open Crisis Event',
  dependency: 'Open Continuity Dependency',
  resilience_scenario: 'Open Resilience Scenario',
  bcm_report: 'Open BCM Report',
};

const esgLabels: Record<string, string> = {
  esg_environmental_metric: 'Open Environmental Metric',
  esg_carbon_record: 'Open Carbon Record',
  esg_social_metric: 'Open Social Metric',
  esg_governance_metric: 'Open Governance Metric',
  esg_risk: 'Open ESG Risk',
  esg_kpi: 'Open ESG KPI',
  esg_target: 'Open ESG Target',
  esg_supplier: 'Open Supplier ESG Review',
  esg_incident: 'Open ESG Incident',
  esg_report: 'Open ESG Report',
  esg_maturity_assessment: 'Open ESG Maturity Assessment',
};

const target = (routeKey: string, label: string, search?: string): ActivityTarget => ({
  routeKey,
  label,
  search,
  path: `/${routeKey}${search ? `?${search}` : ''}`,
});

export function resolveActivityTarget(entry: Pick<ActivityLedgerEntry, 'targetId' | 'targetType'>): ActivityTarget | null {
  const id = entry.targetId ? encodeURIComponent(entry.targetId) : null;
  if (entry.targetType === 'security_incident' || entry.targetType === 'security_vulnerability') {
    return target('incidents', entry.targetType === 'security_incident' ? 'Open Security Incident' : 'Open Security Vulnerability', id ? `recordType=${encodeURIComponent(entry.targetType)}&record=${id}` : undefined);
  }
  if (entry.targetType === 'soa_document') return target('soa', 'Open Statement of Applicability', id ? `record=${id}` : undefined);
  if (entry.targetType === 'control') return target('controls', 'Open Control', id ? `record=${id}` : undefined);
  if (entry.targetType === 'asset') return target('assets', 'Open Asset', id ? `record=${id}` : undefined);
  if (entry.targetType === 'evidence') return target('evidence', 'Open Evidence', id ? `record=${id}` : undefined);
  if (entry.targetType === 'risk') return target('risks', 'Open Risk', id ? `record=${id}` : undefined);
  if (entry.targetType === 'risk_library_template') return target('risk-library', 'Open Risk Library Template', id ? `record=${id}` : undefined);
  if (entry.targetType === 'risk_action') return target('issues', 'Open Risk Action', id ? `tab=tracker&record=${id}` : 'tab=tracker');
  if (entry.targetType === 'risk_treatment_plan') return target('risks', 'Open Treatment Plan', id ? `tab=treatment-plans&plan=${id}` : 'tab=treatment-plans');
  if (entry.targetType === 'risk_treatment') return target('risks', 'Open Treatment Effectiveness', id ? `tab=intelligence&signalType=risk_treatment&signal=${id}` : 'tab=intelligence');
  if (entry.targetType === 'kri') return target('risks', 'Open KRI', id ? `tab=intelligence&signalType=kri&signal=${id}` : 'tab=intelligence');
  if (entry.targetType === 'loss_event') return target('risks', 'Open Loss Event', id ? `tab=intelligence&signalType=loss_event&signal=${id}` : 'tab=intelligence');
  if (entry.targetType === 'near_miss') return target('risks', 'Open Near Miss', id ? `tab=intelligence&signalType=near_miss&signal=${id}` : 'tab=intelligence');
  if (entry.targetType === 'emerging_risk') return target('risks', 'Open Emerging Risk', id ? `tab=intelligence&signalType=emerging_risk&signal=${id}` : 'tab=intelligence');
  if (entry.targetType === 'risk_tolerance_profile') return target('risks', 'Open Risk Tolerance Profile', id ? `tab=intelligence&configType=risk_tolerance_profile&config=${id}` : 'tab=intelligence');
  if (entry.targetType === 'risk_capacity_profile') return target('risks', 'Open Risk Capacity Profile', id ? `tab=intelligence&configType=risk_capacity_profile&config=${id}` : 'tab=intelligence');
  if (entry.targetType === 'risk_quantification_weights') return target('risks', 'Open Risk Weight Model', id ? `tab=intelligence&configType=risk_quantification_weights&config=${id}` : 'tab=intelligence');
  if (entry.targetType === 'workspace') return target('workspace-management', 'Open Workspace', id ? `record=${id}` : undefined);
  if (entry.targetType === 'workspace_membership') return target('workspace-management', 'Open Workspace Access', id ? `record=${id}` : undefined);
  if (entry.targetType === 'delegation') return target('group-governance', 'Open Delegated Access', id ? `delegation=${id}` : undefined);
  if (entry.targetType === 'passkey') return target('admin-authentication', 'Open Passkey', id ? `passkey=${id}` : undefined);
  if (entry.targetType === 'session') return target('admin-security-settings', 'Open Active Sessions', 'section=sessions');
  if (entry.targetType === 'enterprise_relationship') return target('relationships', 'Open Relationship', id ? `record=${id}` : undefined);
  if (aiLabels[entry.targetType]) return target('ai-governance', aiLabels[entry.targetType], id ? `recordType=${encodeURIComponent(entry.targetType)}&record=${id}` : undefined);
  if (privacyLabels[entry.targetType]) return target('privacy-data-governance', privacyLabels[entry.targetType], id ? `recordType=${encodeURIComponent(entry.targetType)}&record=${id}` : undefined);
  if (businessContinuityLabels[entry.targetType]) return target('business-continuity', businessContinuityLabels[entry.targetType], id ? `recordType=${encodeURIComponent(entry.targetType)}&record=${id}` : undefined);
  if (esgLabels[entry.targetType]) return target('esg-management', esgLabels[entry.targetType], id ? `recordType=${encodeURIComponent(entry.targetType)}&record=${id}` : undefined);
  if (entry.targetType === 'audit_action') return target('audit-readiness', 'Open Audit Corrective Action', id ? `action=${id}` : undefined);
  if (entry.targetType === 'audit_evidence_request') return target('audit-readiness', 'Open Audit Evidence Request', id ? `request=${id}` : undefined);
  if (entry.targetType === 'audit_plan_item') return target('audit-readiness', 'Open Audit Plan Item', id ? `recordType=audit_plan_item&record=${id}` : undefined);
  if (entry.targetType === 'audit_engagement') return target('audit-readiness', 'Open Audit Engagement', id ? `recordType=audit_engagement&record=${id}` : undefined);
  if (entry.targetType === 'audit_workpaper') return target('audit-readiness', 'Open Audit Workpaper', id ? `recordType=audit_workpaper&record=${id}` : undefined);
  if (entry.targetType === 'audit_test') return target('audit-readiness', 'Open Audit Test', id ? `recordType=audit_test&record=${id}` : undefined);
  if (entry.targetType === 'audit_finding') return target('audit-readiness', 'Open Audit Finding', id ? `recordType=audit_finding&record=${id}` : undefined);
  if (entry.targetType === 'audit_recommendation') return target('audit-readiness', 'Open Audit Recommendation', id ? `recordType=audit_recommendation&record=${id}` : undefined);
  if (entry.targetType === 'governance_document') return target('governance-documents', 'Open Governance Document', id ? `source=${id}` : undefined);
  if (entry.targetType === 'vendor') return target('vendors', 'Open Supplier', id ? `record=${id}` : undefined);
  if (entry.targetType === 'vendor_subprocessor') return target('tprm-subprocessors', 'Open Subprocessor', id ? `record=${id}` : undefined);
  if (entry.targetType === 'vendor_assessment') return target('tprm-assessments', 'Open Supplier Assessment', id ? `record=${id}` : undefined);
  if (entry.targetType === 'vendor_contract') return target('tprm-contracts', 'Open Supplier Contract', id ? `record=${id}` : undefined);
  if (entry.targetType === 'vendor_questionnaire') return target('tprm-questionnaires', 'Open Supplier Questionnaire', id ? `record=${id}` : undefined);
  if (entry.targetType === 'vendor_incident') return target('tprm-incidents', 'Open Supplier Incident', id ? `incident=${id}` : undefined);
  if (entry.targetType === 'training_engagement') return target('training-engagements', 'Open Training Engagement', id ? `record=${id}` : undefined);
  if (entry.targetType === 'training_assignment') return target('training-assignments', 'Open Training Assignment', id ? `record=${id}` : undefined);
  if (entry.targetType === 'awareness_campaign') return target('training', 'Open Awareness Campaign', id ? `tab=awareness&record=${id}` : 'tab=awareness');
  if (entry.targetType === 'awareness_content') return target('awareness-library', 'Open Awareness Library Item', id ? `record=${id}` : undefined);
  if (entry.targetType === 'review_task') return target('review-tasks', 'Open Review Task', id ? `record=${id}` : undefined);
  if (entry.targetType === 'data_quality_issue') return target('data-quality', 'Open Data Quality Issue', id ? `record=${id}` : undefined);
  if (entry.targetType === 'data_quality_workspace') return target('data-quality', 'Open Data Quality Workspace', id ? `workspace=${id}` : undefined);
  if (entry.targetType === 'records_governance') return target('records-governance', 'Open Records Governance', id ? `workspace=${id}` : undefined);
  if (entry.targetType === 'regulation_requirement') return target('regulatory-change', 'Open Regulatory Requirement', id ? `recordType=regulation_requirement&record=${id}` : undefined);
  if (entry.targetType === 'obligation') return target('regulatory-change', 'Open Regulatory Obligation', id ? `recordType=obligation&record=${id}` : undefined);
  if (entry.targetType === 'regulatory_change') return target('regulatory-change', 'Open Regulatory Change', id ? `recordType=regulatory_change&record=${id}` : undefined);
  if (entry.targetType === 'regulatory_task') return target('regulatory-change', 'Open Regulatory Task', id ? `task=${id}` : undefined);
  if (entry.targetType === 'executive_report') return target('reports', 'Open Executive Report', id ? `recordType=executive_report&record=${id}` : undefined);
  if (entry.targetType === 'report_schedule') return target('reports', 'Open Report Schedule', id ? `recordType=report_schedule&record=${id}` : undefined);
  if (entry.targetType === 'risk_report' && id) return target('risks', 'Open Risk Report', `tab=reports&report=${id}`);
  if (entry.targetType === 'access_review') return target('access-review', 'Open Access Review', id ? `record=${id}` : undefined);
  if (entry.targetType === 'access_request') return target('admin-users', 'Open Access Request', id ? `request=${id}` : undefined);
  if (entry.targetType === 'invitation') return target('admin-users', 'Open Workspace Invitation', id ? `invitation=${id}` : undefined);
  if (entry.targetType === 'user') return target('admin-users', 'Open User Access', id ? `user=${id}` : undefined);
  if (entry.targetType === 'role') return target('admin-roles', 'Open Role', id ? `record=${id}` : undefined);
  if (entry.targetType === 'permission_matrix') return target('admin-permissions', 'Open Permission Matrix', id ? `workspace=${id}` : undefined);
  if (entry.targetType === 'permission') return target('admin-permissions', 'Open Permission', id ? `permission=${id}` : undefined);
  if (entry.targetType === 'sod_rule') return target('admin-permissions', 'Open SoD Rule', id ? `rule=${id}` : undefined);
  if (entry.targetType === 'workflow') return target('workflow-management', 'Open Workflow', id ? `workflow=${id}` : undefined);
  if (entry.targetType === 'workflow_assignment') return target('workflow-management', 'Open Workflow Assignment', id ? `assignment=${id}` : undefined);
  if (entry.targetType === 'workflow_notification') return target('workflow-management', 'Open Workflow Notification', id ? `notification=${id}` : undefined);
  if (entry.targetType === 'workflow_template') return target('workflow-management', 'Open Workflow Template', id ? `template=${id}` : undefined);
  return null;
}
