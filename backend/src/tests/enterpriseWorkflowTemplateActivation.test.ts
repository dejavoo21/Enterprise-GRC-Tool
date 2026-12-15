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
      createTemplate('workspace-a', 'actor-a', input('Risks'), ['Risks']),
      /outside your authorised source scope/,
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
    const created = await createTemplate('workspace-a', 'actor-a', input('Risks'), ['Risks']);
    assert.equal(created.version, 2);
    assert.equal(created.sourceModule, 'Risks');
    assert.equal(mock.calls.filter((call) => call.text.includes('pg_advisory_xact_lock')).length, 1);
    assert.ok(mock.calls.some((call) => call.text.startsWith('UPDATE enterprise_workflow_definitions')));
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
      setTemplateStatus('workspace-a', 'risk-draft', 'active', ['Risks']),
      /outside your authorised source scope/,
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
    const result: WorkflowTemplate = await setTemplateStatus('workspace-a', 'risk-draft', 'active', ['Risks']);
    assert.equal(result.status, 'active');
    assert.equal(mock.calls.filter((call) => call.text.includes('pg_advisory_xact_lock')).length, 1);
    assert.equal(mock.calls.filter((call) => call.text.startsWith('UPDATE enterprise_workflow_definitions')).length, 2);
    assert.equal(mock.calls.at(-1)?.text, 'COMMIT');
  } finally { mock.restore(); }
});

test('concurrent activation is serialized by the shared workspace and name advisory lock', () => {
  // Real PostgreSQL lock scheduling is intentionally left to controlled integration acceptance.
  const source = readFileSync(resolve(process.cwd(), 'src/repositories/enterpriseWorkflowRepo.ts'), 'utf8');
  assert.match(source, /lockTemplateActivationScope[\s\S]*pg_advisory_xact_lock/);
  assert.equal((source.match(/await lockTemplateActivationScope\(/g) || []).length, 2);
});
