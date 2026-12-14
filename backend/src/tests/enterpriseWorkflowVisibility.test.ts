import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { filterWorkflowStateByPermissions, visibleWorkflowSourceModules, workflowPermissionModuleForSource } from '../services/enterpriseWorkflowVisibility.js';
import type { EnterpriseWorkflowState, WorkflowInstance, WorkflowTemplate } from '../types/enterpriseWorkflow.js';

const workflow = (id: string, sourceModule: 'Risks' | 'Policies', status: WorkflowInstance['status']): WorkflowInstance => ({
  id,
  workspaceId: 'workspace-1',
  templateId: `template-${id}`,
  templateVersion: 1,
  name: id,
  sourceModule,
  sourceRecordType: sourceModule === 'Risks' ? 'risk' : 'policy',
  sourceRecordId: `source-${id}`,
  ownerUserId: 'owner-1',
  requestedByUserId: 'requester-1',
  currentStageOrder: 1,
  status,
  createdAt: '2026-12-14T00:00:00.000Z',
  updatedAt: '2026-12-14T00:00:00.000Z',
});

const template = (id: string, sourceModule: 'Risks' | 'Policies'): WorkflowTemplate => ({
  id,
  workspaceId: 'workspace-1',
  name: id,
  sourceModule,
  sourceRecordType: sourceModule === 'Risks' ? 'risk' : 'policy',
  version: 1,
  stages: [],
  escalationRules: [],
  notificationEvents: [],
  status: 'active',
  createdBy: 'user-1',
  createdAt: '2026-12-14T00:00:00.000Z',
  updatedAt: '2026-12-14T00:00:00.000Z',
});

const state: EnterpriseWorkflowState = {
  templates: [template('risk-template', 'Risks'), template('policy-template', 'Policies')],
  workflows: [workflow('risk-workflow', 'Risks', 'awaiting_review'), workflow('policy-workflow', 'Policies', 'approved')],
  assignments: [
    { id: 'risk-assignment', workspaceId: 'workspace-1', workflowId: 'risk-workflow', stageId: 'stage-1', stageOrder: 1, sequenceIndex: 1, requestedByUserId: 'user-1', assignedAt: '2026-12-14T00:00:00.000Z', status: 'pending', supportingEvidenceIds: [] },
    { id: 'policy-assignment', workspaceId: 'workspace-1', workflowId: 'policy-workflow', stageId: 'stage-1', stageOrder: 1, sequenceIndex: 1, requestedByUserId: 'user-1', assignedAt: '2026-12-14T00:00:00.000Z', status: 'approved', supportingEvidenceIds: [] },
  ],
  escalations: [{ id: 'risk-escalation', workflow_id: 'risk-workflow' }, { id: 'policy-escalation', workflow_id: 'policy-workflow' }],
  notifications: [
    { id: 'risk-notification', workflow_id: 'risk-workflow', event_type: 'approval_requested', channel: 'in_app', delivery_status: 'recorded', attempt_count: 1, inbox_status: 'active', created_at: '2026-12-14T00:00:00.000Z', updated_at: '2026-12-14T00:00:00.000Z' },
    { id: 'policy-notification', workflow_id: 'policy-workflow', event_type: 'workflow_completion', channel: 'in_app', delivery_status: 'recorded', attempt_count: 1, inbox_status: 'read', created_at: '2026-12-14T00:00:00.000Z', updated_at: '2026-12-14T00:00:00.000Z' },
  ],
  history: [{ id: 'risk-history', workflow_id: 'risk-workflow' }, { id: 'policy-history', workflow_id: 'policy-workflow' }],
  summary: { active: 1, awaitingApproval: 1, overdue: 0, escalated: 0, completed: 1, rejected: 0 },
};

test('workflow state exposes only source modules with effective view permission', () => {
  const filtered = filterWorkflowStateByPermissions(state, ['Dashboard.view', 'Risks.view', 'Policies.edit']);

  assert.deepEqual(filtered.templates.map((item) => item.id), ['risk-template']);
  assert.deepEqual(filtered.workflows.map((item) => item.id), ['risk-workflow']);
  assert.deepEqual(filtered.assignments.map((item) => item.id), ['risk-assignment']);
  assert.deepEqual(filtered.escalations.map((item) => item.id), ['risk-escalation']);
  assert.deepEqual(filtered.notifications.map((item) => item.id), ['risk-notification']);
  assert.deepEqual(filtered.history.map((item) => item.id), ['risk-history']);
  assert.deepEqual(filtered.summary, { active: 1, awaitingApproval: 1, overdue: 0, escalated: 0, completed: 0, rejected: 0 });
});

test('workflow state fails closed when no source module is visible', () => {
  const filtered = filterWorkflowStateByPermissions(state, ['Dashboard.view']);

  assert.equal(filtered.templates.length, 0);
  assert.equal(filtered.workflows.length, 0);
  assert.equal(filtered.assignments.length, 0);
  assert.equal(filtered.escalations.length, 0);
  assert.equal(filtered.notifications.length, 0);
  assert.equal(filtered.history.length, 0);
  assert.deepEqual(filtered.summary, { active: 0, awaitingApproval: 0, overdue: 0, escalated: 0, completed: 0, rejected: 0 });
});

test('visible workflow source modules are derived only from effective view permissions', () => {
  assert.deepEqual(
    visibleWorkflowSourceModules(['Dashboard.view', 'Risks.view', 'Policies.edit', 'Risks.view']),
    ['Risks'],
  );
  assert.deepEqual(visibleWorkflowSourceModules(['Controls.view']), ['Controls', 'Assets']);
  assert.equal(workflowPermissionModuleForSource('Assets'), 'Controls');
});

test('source workflow mutations require visibility as well as the requested action', () => {
  const routes = readFileSync(resolve(process.cwd(), 'src/routes/enterpriseWorkflows.ts'), 'utf8');
  const repository = readFileSync(resolve(process.cwd(), 'src/repositories/enterpriseWorkflowRepo.ts'), 'utf8');
  const page = readFileSync(resolve(process.cwd(), '../frontend/src/pages/WorkflowManagement.tsx'), 'utf8');

  assert.match(routes, /const requireView = requirePermission\(moduleName, 'view'\)/);
  assert.match(routes, /if \(action === 'view'\) return requireView\(req, res, next\)/);
  assert.match(routes, /requireView\(req, res, \(\) => requirePermission\(moduleName, action\)\(req, res, next\)\)/);
  assert.match(routes, /template\.sourceModule, 'create'/);
  assert.match(routes, /workflow\.sourceModule, 'edit'/);
  assert.match(routes, /workflow\.sourceModule, 'approve'/);
  assert.match(repository, /getWorkflowForAssignment[\s\S]*a\.workspace_id=\$1 AND a\.id=\$2/);
  assert.match(repository, /getWorkflowForNotification[\s\S]*n\.workspace_id=\$1 AND n\.id=\$2[\s\S]*recipient_user_id=\$3/);
  assert.match(routes, /notifications\/:notificationId'[\s\S]*getWorkflowForNotification[\s\S]*workflow\.sourceModule, 'view'/);
  assert.match(routes, /assignments\/:assignmentId\/acknowledge'[\s\S]*getWorkflowForAssignment[\s\S]*workflow\.sourceModule, 'view'/);
  assert.match(routes, /assignments\/:assignmentId\/:operation\(delegate\|reassign\)'[\s\S]*getWorkflowForAssignment[\s\S]*workflow\.sourceModule, 'view'/);
  assert.match(routes, /:workflowId\/cancel'[\s\S]*getWorkflow\(req\.authUser!\.workspaceId[\s\S]*workflow\.sourceModule, 'view'/);
  assert.match(routes, /:workflowId\/publish-source'[\s\S]*getWorkflow\(req\.authUser!\.workspaceId[\s\S]*workflow\.sourceModule, 'view'/);
  assert.match(routes, /router\.post\('\/templates'[\s\S]*validateTemplateSource\(sourceModule[\s\S]*sourceModule, 'view'/);
  assert.match(routes, /templates\/:templateId\/status'[\s\S]*getTemplate\(req\.authUser!\.workspaceId[\s\S]*template\.sourceModule, 'view'/);
  assert.match(routes, /escalations\/evaluate'[\s\S]*visibleWorkflowSourceModules\(await listRequestPermissionKeys\(req\)\)[\s\S]*escalateOverdue[\s\S]*sourceModules/);
  assert.match(repository, /escalateOverdue\(workspaceId: string, actorUserId: string, sourceModules: WorkflowSourceModule\[\]\)/);
  assert.equal((repository.match(/w\.source_module=ANY\(\$[23]::text\[\]\)/g) || []).length, 4);
  assert.match(page, /workflowPermissionModule = \(sourceModule:string\) => sourceModule === 'Assets' \? 'Controls' : sourceModule/);
  assert.match(page, /visibleTemplateSourceModules = Object\.keys\(templateSources\)\.filter\(moduleName => hasSourcePermission\(moduleName, 'view'\)\)/);
  assert.match(page, /TemplateBuilder[^>]*sourceModules=\{visibleTemplateSourceModules\}/);
  assert.match(page, /\{sourceModules\.map\(value=><option key=\{value\}>\{value\}<\/option>\)\}/);
  assert.match(page, /if\(!hasSourcePermission\(input\.sourceModule,'view'\)\)/);
  assert.match(page, /if \(!visibleTemplateSourceModules\.length\)/);
});
