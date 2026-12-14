import type { PermissionModule } from '../types/accessGovernance.js';
import type { EnterpriseWorkflowState, WorkflowInstance, WorkflowSourceModule } from '../types/enterpriseWorkflow.js';

const workflowSourceModules: WorkflowSourceModule[] = ['Risks', 'Controls', 'Evidence', 'Policies', 'Vendors', 'Assets', 'Audits'];

export function workflowPermissionModuleForSource(sourceModule: WorkflowSourceModule): PermissionModule {
  return sourceModule === 'Assets' ? 'Controls' : sourceModule;
}

export function visibleWorkflowSourceModules(permissionKeys: string[]): WorkflowSourceModule[] {
  const permissionSet = new Set(permissionKeys);
  return workflowSourceModules.filter((sourceModule) => permissionSet.has(`${workflowPermissionModuleForSource(sourceModule)}.view`));
}

function summarize(workflows: WorkflowInstance[]): EnterpriseWorkflowState['summary'] {
  return {
    active: workflows.filter((workflow) => !['completed', 'cancelled', 'rejected'].includes(workflow.status)).length,
    awaitingApproval: workflows.filter((workflow) => workflow.status === 'awaiting_review').length,
    overdue: workflows.filter((workflow) => workflow.status === 'overdue').length,
    escalated: workflows.filter((workflow) => workflow.status === 'escalated').length,
    completed: workflows.filter((workflow) => ['approved', 'completed'].includes(workflow.status)).length,
    rejected: workflows.filter((workflow) => workflow.status === 'rejected').length,
  };
}

export function filterWorkflowStateByPermissions(
  state: EnterpriseWorkflowState,
  permissionKeys: string[],
): EnterpriseWorkflowState {
  const visibleModules = new Set(visibleWorkflowSourceModules(permissionKeys));
  const templates = state.templates.filter((template) => visibleModules.has(template.sourceModule));
  const workflows = state.workflows.filter((workflow) => visibleModules.has(workflow.sourceModule));
  const visibleWorkflowIds = new Set(workflows.map((workflow) => workflow.id));
  const belongsToVisibleWorkflow = (record: Record<string, unknown>) => {
    const workflowId = record.workflowId ?? record.workflow_id;
    return typeof workflowId === 'string' && visibleWorkflowIds.has(workflowId);
  };

  return {
    templates,
    workflows,
    assignments: state.assignments.filter((assignment) => visibleWorkflowIds.has(assignment.workflowId)),
    escalations: state.escalations.filter(belongsToVisibleWorkflow),
    notifications: state.notifications.filter((notification) => visibleWorkflowIds.has(notification.workflow_id)),
    history: state.history.filter(belongsToVisibleWorkflow),
    summary: summarize(workflows),
  };
}
