import assert from 'node:assert/strict';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import { pool } from '../db.js';
import { requirePermission } from '../middleware/permissionMiddleware.js';

function responseRecorder() {
  const state: { status?: number; body?: unknown } = {};
  const response = {
    status(code: number) { state.status = code; return this; },
    json(body: unknown) { state.body = body; return this; },
  } as unknown as Response;
  return { response, state };
}

function authenticatedRequest(overrides: Partial<NonNullable<Request['authUser']>> = {}) {
  return {
    authUser: {
      userId: 'user-a',
      email: 'user-a@example.invalid',
      workspaceId: 'workspace-a',
      role: 'member',
      ...overrides,
    },
    headers: {},
    body: {},
  } as unknown as Request;
}

function permissionQueryMock(input: {
  roleId?: string | null;
  allowed?: boolean;
  conflicts?: Array<Record<string, unknown>>;
  calls?: Array<{ text: string; values: unknown[] }>;
}) {
  return async (text: string, values: unknown[] = []) => {
    input.calls?.push({ text, values });
    if (text.includes('FROM governance_user_roles')) {
      return { rows: input.roleId === null ? [] : [{ role_id: input.roleId ?? 'member-role' }], rowCount: input.roleId === null ? 0 : 1 } as never;
    }
    if (text.includes('FROM governance_role_permissions')) {
      return { rows: [{ allowed: input.allowed ?? true }], rowCount: 1 } as never;
    }
    if (text.includes('FROM governance_sod_conflicts')) {
      return { rows: input.conflicts ?? [], rowCount: input.conflicts?.length ?? 0 } as never;
    }
    return { rows: [], rowCount: 0 } as never;
  };
}

test('permission middleware rejects missing authentication before repository access', async () => {
  const original = pool.query.bind(pool);
  let queries = 0;
  pool.query = (async () => { queries += 1; return { rows: [], rowCount: 0 } as never; }) as typeof pool.query;
  const { response, state } = responseRecorder();
  let nextCalled = false;
  try {
    await requirePermission('Reports', 'view')({} as Request, response, (() => { nextCalled = true; }) as NextFunction);
    assert.equal(state.status, 401);
    assert.equal(nextCalled, false);
    assert.equal(queries, 0);
  } finally {
    pool.query = original;
  }
});

test('permission middleware denies a member lacking the required workspace permission', async () => {
  const original = pool.query.bind(pool);
  const permissionQueries: unknown[][] = [];
  pool.query = (async (text: string, values: unknown[] = []) => {
    if (text.includes('FROM governance_user_roles')) return { rows: [{ role_id: 'member-role' }], rowCount: 1 } as never;
    if (text.includes('FROM governance_role_permissions')) {
      permissionQueries.push(values);
      return { rows: [{ allowed: false }], rowCount: 1 } as never;
    }
    return { rows: [], rowCount: 0 } as never;
  }) as typeof pool.query;
  const request = {
    authUser: { userId: 'member-a', email: 'member-a@example.invalid', workspaceId: 'workspace-a', role: 'member' },
    headers: {},
    body: {},
  } as unknown as Request;
  const { response, state } = responseRecorder();
  let nextCalled = false;
  try {
    await requirePermission('Reports', 'export')(request, response, (() => { nextCalled = true; }) as NextFunction);
    assert.equal(state.status, 403);
    assert.equal(nextCalled, false);
    assert.deepEqual(permissionQueries, [['workspace-a', 'member-role', 'Reports', 'export']]);
  } finally {
    pool.query = original;
  }
});

test('permission middleware allows only the authenticated workspace role grant', async () => {
  const original = pool.query.bind(pool);
  const calls: Array<{ text: string; values: unknown[] }> = [];
  pool.query = permissionQueryMock({ calls }) as typeof pool.query;
  const request = authenticatedRequest();
  request.headers['x-workspace-id'] = 'workspace-b';
  request.body = { workspaceId: 'workspace-b' };
  const { response, state } = responseRecorder();
  let nextCalled = false;
  try {
    await requirePermission('Risks', 'edit')(request, response, (() => { nextCalled = true; }) as NextFunction);

    assert.equal(nextCalled, true);
    assert.equal(state.status, undefined);
    const roleCall = calls.find((call) => call.text.includes('FROM governance_user_roles'));
    const permissionCall = calls.find((call) => call.text.includes('FROM governance_role_permissions'));
    assert.deepEqual(roleCall?.values, ['workspace-a', 'user-a']);
    assert.deepEqual(permissionCall?.values, ['workspace-a', 'member-role', 'Risks', 'edit']);
    assert.equal(calls.some((call) => call.values.includes('workspace-b')), false);
  } finally {
    pool.query = original;
  }
});

test('delegated permission requires the provider role and the explicit delegation grant', async () => {
  const original = pool.query.bind(pool);
  const calls: Array<{ text: string; values: unknown[] }> = [];
  pool.query = permissionQueryMock({ calls }) as typeof pool.query;
  const request = authenticatedRequest({
    delegationId: 'delegation-a',
    delegatedSourceWorkspaceId: 'provider-workspace',
    delegatedPermissions: ['workspace:switch', 'risks:view'],
  });
  const { response, state } = responseRecorder();
  let nextCalled = false;
  try {
    await requirePermission('Risks', 'view')(request, response, (() => { nextCalled = true; }) as NextFunction);

    assert.equal(nextCalled, true);
    assert.equal(state.status, undefined);
    const roleCall = calls.find((call) => call.text.includes('FROM governance_user_roles'));
    const permissionCall = calls.find((call) => call.text.includes('FROM governance_role_permissions'));
    assert.deepEqual(roleCall?.values, ['provider-workspace', 'user-a']);
    assert.deepEqual(permissionCall?.values, ['provider-workspace', 'member-role', 'Risks', 'view']);
    assert.equal(calls.some((call) => call.text.includes('INSERT INTO governance_audit_logs')), true);
  } finally {
    pool.query = original;
  }
});

test('delegation fails closed when the grant is absent even if the provider role allows it', async () => {
  const original = pool.query.bind(pool);
  const calls: Array<{ text: string; values: unknown[] }> = [];
  pool.query = permissionQueryMock({ calls }) as typeof pool.query;
  const request = authenticatedRequest({
    delegationId: 'delegation-a',
    delegatedSourceWorkspaceId: 'provider-workspace',
    delegatedPermissions: ['workspace:switch', 'risks:view'],
  });
  const { response, state } = responseRecorder();
  let nextCalled = false;
  try {
    await requirePermission('Risks', 'edit')(request, response, (() => { nextCalled = true; }) as NextFunction);

    assert.equal(nextCalled, false);
    assert.equal(state.status, 403);
    assert.match(JSON.stringify(state.body), /Delegation or provider role does not grant Risks\.edit/);
    assert.equal(calls.some((call) => call.values.includes('provider-workspace')), true);
    assert.equal(calls.some((call) => call.values.includes('workspace-a') && call.text.includes('governance_role_permissions')), false);
  } finally {
    pool.query = original;
  }
});

test('delegated sessions cannot acquire workspace administration permissions', async () => {
  const original = pool.query.bind(pool);
  pool.query = permissionQueryMock({}) as typeof pool.query;
  const request = authenticatedRequest({
    delegationId: 'delegation-a',
    delegatedSourceWorkspaceId: 'provider-workspace',
    delegatedPermissions: ['workspace:switch', 'users:edit'],
  });
  const { response, state } = responseRecorder();
  let nextCalled = false;
  try {
    await requirePermission('Users', 'edit')(request, response, (() => { nextCalled = true; }) as NextFunction);

    assert.equal(nextCalled, false);
    assert.equal(state.status, 403);
    assert.match(JSON.stringify(state.body), /Administrative permissions cannot be delegated/);
  } finally {
    pool.query = original;
  }
});

test('segregation-of-duties conflicts block approval after the role grant', async () => {
  const original = pool.query.bind(pool);
  const calls: Array<{ text: string; values: unknown[] }> = [];
  pool.query = permissionQueryMock({
    calls,
    conflicts: [{
      id: 'conflict-a',
      workspace_id: 'workspace-a',
      rule_id: 'rule-a',
      role_id: 'member-role',
      role_name: 'Reviewer',
      user_id: 'user-a',
      user_name: 'User A',
      severity: 'high',
      rule_title: 'Risks approval independence',
      description: 'The requester cannot approve this Risk.',
      created_at: '2026-12-15T00:00:00.000Z',
    }],
  }) as typeof pool.query;
  const request = authenticatedRequest();
  const { response, state } = responseRecorder();
  let nextCalled = false;
  try {
    await requirePermission('Risks', 'approve')(request, response, (() => { nextCalled = true; }) as NextFunction);

    assert.equal(nextCalled, false);
    assert.equal(state.status, 403);
    assert.match(JSON.stringify(state.body), /Segregation of duties conflict blocks Risks\.approve/);
    const conflictCall = calls.find((call) => call.text.includes('FROM governance_sod_conflicts'));
    assert.deepEqual(conflictCall?.values, ['workspace-a', 'user-a']);
  } finally {
    pool.query = original;
  }
});
