import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(__dirname, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

test('workflow assignment activity resolves to the canonical exact-record route', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');

  assert.match(resolver, /targetType === 'workflow_assignment'/);
  assert.match(resolver, /target\('workflow-management', 'Open Workflow Assignment', id \? `assignment=\$\{id\}`/);
});

test('workflow activity resolves to the canonical exact-record route', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');

  assert.match(resolver, /targetType === 'workflow'/);
  assert.match(resolver, /target\('workflow-management', 'Open Workflow', id \? `workflow=\$\{id\}`/);
});

test('workflow notification activity resolves to the canonical exact-record inbox route', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');

  assert.match(resolver, /targetType === 'workflow_notification'/);
  assert.match(resolver, /target\('workflow-management', 'Open Workflow Notification', id \? `notification=\$\{id\}`/);
});

test('workflow template activity resolves to the canonical exact-record register route', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');

  assert.match(resolver, /targetType === 'workflow_template'/);
  assert.match(resolver, /target\('workflow-management', 'Open Workflow Template', id \? `template=\$\{id\}`/);
});

test('workflow assignment deep links open only records returned by guarded workspace state', () => {
  const page = read('frontend/src/pages/WorkflowManagement.tsx');

  assert.match(page, /const assignmentFilter = searchParams\.get\('assignment'\)/);
  assert.match(page, /if\(!assignmentFilter\|\|loading\)return/);
  assert.match(page, /state\.assignments\.some\(item=>item\.id===assignmentFilter\)\?assignmentFilter:null/);
  assert.match(page, /Workflow assignment unavailable in this workspace or outside your permitted scope/);
});

test('manual workflow selection and detail close consume stale assignment intent', () => {
  const page = read('frontend/src/pages/WorkflowManagement.tsx');

  assert.match(page, /const clearWorkflowIntent = \(\) =>/);
  assert.match(page, /next\.delete\('assignment'\)/);
  assert.match(page, /next\.delete\('workflow'\)/);
  assert.match(page, /next\.delete\('notification'\)/);
  assert.match(page, /next\.delete\('template'\)/);
  assert.match(page, /AssignmentTable rows=\{assignments\} onSelect=\{selectWorkflow\}/);
  assert.match(page, /onClick=\{closeSelectedWorkflow\} aria-label="Close details"/);
});

test('workflow template deep links focus only guarded workspace register rows', () => {
  const page = read('frontend/src/pages/WorkflowManagement.tsx');

  assert.match(page, /const templateFilter = searchParams\.get\('template'\)/);
  assert.match(page, /state\.templates\.some\(item=>item\.id===templateFilter\)/);
  assert.match(page, /Workflow template unavailable in this workspace or outside your permitted scope/);
  assert.match(page, /TemplateLibrary rows=\{state\.templates\} selectedId=\{templateFilter\}/);
  assert.match(page, /template\.id===selectedId\?'targeted'/);
});

test('workflow notification deep links focus only guarded workspace inbox rows', () => {
  const page = read('frontend/src/pages/WorkflowManagement.tsx');

  assert.match(page, /const notificationFilter = searchParams\.get\('notification'\)/);
  assert.match(page, /setNotificationStatus\('all'\)/);
  assert.match(page, /state\.notifications\.some\(item=>item\.id===notificationFilter\)/);
  assert.match(page, /Workflow notification unavailable in this workspace or outside your permitted scope/);
  assert.match(page, /item\.id===selectedId\?'targeted'/);
  assert.match(page, /targetRef\.current\.scrollIntoView/);
});

test('workflow deep links open only records returned by guarded workspace state', () => {
  const page = read('frontend/src/pages/WorkflowManagement.tsx');

  assert.match(page, /const workflowFilter = searchParams\.get\('workflow'\)/);
  assert.match(page, /if\(!workflowFilter\|\|loading\)return/);
  assert.match(page, /state\.workflows\.some\(item=>item\.id===workflowFilter\)\?workflowFilter:null/);
  assert.match(page, /Workflow unavailable in this workspace or outside your permitted scope/);
});
