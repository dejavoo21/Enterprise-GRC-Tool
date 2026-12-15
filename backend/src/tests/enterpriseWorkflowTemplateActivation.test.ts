import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import { pool } from '../db.js';
import { createTemplate, setTemplateStatus } from '../repositories/enterpriseWorkflowRepo.js';
import type { WorkflowStageDefinition, WorkflowTemplate } from '../types/enterpriseWorkflow.js';

type Call = { text: string; values?: unknown[] };

const stage: WorkflowStageDefinition = {
  id: 'review',
  name: 'Independent review',
  order: 1,
  mode: 'single',
  kind: 'approval',
  assignedRole: 'grc',
  assignedUserIds: [],
  quorum: 1,
  dueDays: 5,
  independentReview: true,
  evidenceRequired: false,
};

const input = (sourceModule: 'Risks' | 'Policies', status: 'draft' | 'active' = 'active') => ({
  name: 'Quarterly governance review',
  sourceModule,
  sourceRecordType: sourceModule === 'Risks' ? 'risk' : 'policy',
  stages: [stage],
  escalationRules: [],
  notificationEvents: [],
  status,
});

const activity = (action: string) => ({
  workspaceId: 'workspace-a', actorUserId: 'actor-a', actorName: 'actor@example.com', actorRole: 'Owner',
  action, category: 'system' as const, targetType: 'workflow_template', outcome: 'success' as const,
  severity: 'medium' as const, source: 'backend' as const,
});

function templateRow(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'template-new', workspace_id: 'workspace-a', name: 'Quarterly governance review', source_module: 'Risks',
    source_record_type: 'risk', version: 2, stages: [stage], escalation_rules: [], notification_events: [],
    status: 'active', created_by: 'actor-a', created_at: '2026-12-15T00:00:00.000Z', updated_at: '2026-12-15T00:00:00.000Z',
    ...overrides,
  };
}

function installClient(handler: (text: string, values?: unknown[]) => Promise<{ rows: any[] }>) {
  const calls: Call[] = [];
  const originalConnect = pool.connect.bind(pool);
  const client = {
    query: async (text: string, values?: unknown[]) => {
      calls.push({ text, values });
      return handler(text, values);
    },
    release: () => undefined,
  };
  pool.connect = (async () => client) as typeof pool.connect;
  return { calls, restore: () => { pool.connect = originalConnect; } };
}

test('active template creation rejects an inaccessible same-name source before mutation', async () => {
  const mock = installClient(async (text) => {
    if (text.includes('SELECT id,source_module')) return { rows: [{ id: 'policy-active', source_module: 'Policies' }] };
    if (text.includes('MAX(version)')) return { rows: [{ version: 2 }] };
    return { rows: [] };
  });
  try {
    await assert.rejects(
      createTemplate('workspace-a', 'actor-a', input('Risks'), ['Risks'], activity('workflow_template_created')),
      /another active same-name version conflicts/,
    );
    assert.ok(mock.calls.some((call) => call.text.includes('pg_advisory_xact_lock')));
    assert.ok(mock.calls.some((call) => call.text.includes("status='active' FOR UPDATE")));
    assert.ok(mock.calls.some((call) => call.text === 'ROLLBACK'));
    assert.equal(mock.calls.some((call) => call.text.startsWith('UPDATE enterprise_workflow_definitions')), false);
    assert.equal(mock.calls.some((call) => call.text.startsWith('INSERT INTO enterprise_workflow_definitions')), false);
  } finally { mock.restore(); }
});

test('active template creation can supersede a visible same-domain version under one lock', async () => {
  const mock = installClient(async (text) => {
    if (text.includes('SELECT id,source_module')) return { rows: [{ id: 'risk-active', source_module: 'Risks' }] };
    if (text.includes('MAX(version)')) return { rows: [{ version: 2 }] };
    if (text.startsWith('INSERT INTO enterprise_workflow_definitions')) return { rows: [templateRow()] };
    return { rows: [] };
  });
  try {
    const created = await createTemplate('workspace-a', 'actor-a', input('Risks'), ['Risks'], { ...activity('workflow_template_created'), workspaceId: 'forged-workspace', actorUserId: 'forged-actor' });
    assert.equal(created.version, 2);
    assert.equal(created.sourceModule, 'Risks');
    assert.equal(mock.calls.filter((call) => call.text.includes('pg_advisory_xact_lock')).length, 1);
    assert.ok(mock.calls.some((call) => call.text.startsWith('UPDATE enterprise_workflow_definitions')));
    const ledgerCall = mock.calls.find((call) => call.text.startsWith('INSERT INTO enterprise_activity_ledger'));
    assert.equal(ledgerCall?.values?.[1], 'workspace-a');
    assert.equal(ledgerCall?.values?.[2], 'actor-a');
    assert.deepEqual(JSON.parse(String(ledgerCall?.values?.[10])), { supersededTemplates: [{ id: 'risk-active', status: 'active' }] });
    assert.deepEqual(JSON.parse(String(ledgerCall?.values?.[11])).supersededTemplates, [{ id: 'risk-active', status: 'inactive' }]);
    assert.equal(mock.calls.at(-1)?.text, 'COMMIT');
  } finally { mock.restore(); }
});

test('status activation rejects an inaccessible same-name source before indirect update', async () => {
  const current = templateRow({ id: 'risk-draft', status: 'draft' });
  const mock = installClient(async (text) => {
    if (text.startsWith('SELECT name FROM')) return { rows: [{ name: current.name }] };
    if (text.startsWith('SELECT * FROM')) return { rows: [current] };
    if (text.includes('SELECT id,source_module')) return { rows: [{ id: 'policy-active', source_module: 'Policies' }] };
    return { rows: [] };
  });
  try {
    await assert.rejects(
      setTemplateStatus('workspace-a', 'risk-draft', 'actor-a', 'active', ['Risks'], activity('workflow_template_active')),
      /another active same-name version conflicts/,
    );
    assert.ok(mock.calls.some((call) => call.text.includes('pg_advisory_xact_lock')));
    assert.ok(mock.calls.some((call) => call.text.includes("status='active' FOR UPDATE")));
    assert.equal(mock.calls.some((call) => call.text.startsWith('UPDATE enterprise_workflow_definitions')), false);
    assert.equal(mock.calls.at(-1)?.text, 'ROLLBACK');
  } finally { mock.restore(); }
});

test('status activation supersedes a visible same-domain version and updates the target', async () => {
  const current = templateRow({ id: 'risk-draft', status: 'draft' });
  const updated = templateRow({ id: 'risk-draft', status: 'active' });
  const mock = installClient(async (text) => {
    if (text.startsWith('SELECT name FROM')) return { rows: [{ name: current.name }] };
    if (text.startsWith('SELECT * FROM')) return { rows: [current] };
    if (text.includes('SELECT id,source_module')) return { rows: [{ id: 'risk-active', source_module: 'Risks' }] };
    if (text.includes('SET status=$3')) return { rows: [updated] };
    return { rows: [] };
  });
  try {
    const result: WorkflowTemplate = await setTemplateStatus('workspace-a', 'risk-draft', 'actor-a', 'active', ['Risks'], { ...activity('workflow_template_active'), workspaceId: 'forged-workspace', actorUserId: 'forged-actor' });
    assert.equal(result.status, 'active');
    assert.equal(mock.calls.filter((call) => call.text.includes('pg_advisory_xact_lock')).length, 1);
    assert.equal(mock.calls.filter((call) => call.text.startsWith('UPDATE enterprise_workflow_definitions')).length, 2);
    const ledgerCall = mock.calls.find((call) => call.text.startsWith('INSERT INTO enterprise_activity_ledger'));
    assert.equal(ledgerCall?.values?.[1], 'workspace-a');
    assert.equal(ledgerCall?.values?.[2], 'actor-a');
    assert.deepEqual(JSON.parse(String(ledgerCall?.values?.[10])).supersededTemplates, [{ id: 'risk-active', status: 'active' }]);
    assert.deepEqual(JSON.parse(String(ledgerCall?.values?.[11])).supersededTemplates, [{ id: 'risk-active', status: 'inactive' }]);
    assert.equal(mock.calls.at(-1)?.text, 'COMMIT');
  } finally { mock.restore(); }
});

test('template creation rolls back when its mandatory activity entry cannot be written', async () => {
  const mock = installClient(async (text) => {
    if (text.includes('SELECT id,source_module')) return { rows: [] };
    if (text.includes('MAX(version)')) return { rows: [{ version: 1 }] };
    if (text.startsWith('INSERT INTO enterprise_workflow_definitions')) return { rows: [templateRow({ version: 1 })] };
    if (text.startsWith('INSERT INTO enterprise_activity_ledger')) throw new Error('ledger unavailable');
    return { rows: [] };
  });
  try {
    await assert.rejects(
      createTemplate('workspace-a', 'actor-a', input('Risks'), ['Risks'], activity('workflow_template_created')),
      /ledger unavailable/,
    );
    assert.equal(mock.calls.some((call) => call.text === 'COMMIT'), false);
    assert.equal(mock.calls.at(-1)?.text, 'ROLLBACK');
  } finally { mock.restore(); }
});

test('template status change rolls back when its mandatory activity entry cannot be written', async () => {
  const current = templateRow({ id: 'risk-draft', status: 'draft' });
  const updated = templateRow({ id: 'risk-draft', status: 'active' });
  const mock = installClient(async (text) => {
    if (text.startsWith('SELECT name FROM')) return { rows: [{ name: current.name }] };
    if (text.startsWith('SELECT * FROM')) return { rows: [current] };
    if (text.includes('SELECT id,source_module')) return { rows: [] };
    if (text.includes('SET status=$3')) return { rows: [updated] };
    if (text.startsWith('INSERT INTO enterprise_activity_ledger')) throw new Error('ledger unavailable');
    return { rows: [] };
  });
  try {
    await assert.rejects(
      setTemplateStatus('workspace-a', 'risk-draft', 'actor-a', 'active', ['Risks'], activity('workflow_template_active')),
      /ledger unavailable/,
    );
    assert.equal(mock.calls.some((call) => call.text === 'COMMIT'), false);
    assert.equal(mock.calls.at(-1)?.text, 'ROLLBACK');
  } finally { mock.restore(); }
});

test('concurrent activation is serialized by the shared workspace and name advisory lock', () => {
  // Real PostgreSQL lock scheduling is intentionally left to controlled integration acceptance.
  const source = readFileSync(resolve(process.cwd(), 'src/repositories/enterpriseWorkflowRepo.ts'), 'utf8');
  assert.match(source, /lockTemplateActivationScope[\s\S]*pg_advisory_xact_lock/);
  assert.equal((source.match(/await lockTemplateActivationScope\(/g) || []).length, 2);
});
