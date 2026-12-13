import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { pool } from '../db.js';
import { cancelReviewTask, completeReviewTask } from '../repositories/reviewTasksRepo.js';

const root = path.resolve(__dirname, '../../..');

test('review task start failures remain in the accessible workflow context', async () => {
  const page = await readFile(path.join(root, 'frontend/src/pages/ReviewTasks.tsx'), 'utf8');
  assert.doesNotMatch(page, /window\.(prompt|alert|confirm)/);
  assert.match(page, /setMutationError\(`Unable to start \$\{task\.title\}/);
  assert.match(page, /role="alert"/);
  assert.match(page, /theme\.colors\.semantic\.dangerLight/);
  assert.equal((page.match(/<Modal\s+accessibleDialog/g) || []).length, 3);
  assert.match(page, /title="Create Review Task"/);
  assert.match(page, /title="Complete Review Task"/);
  assert.match(page, /title="Cancel review task"/);
  assert.match(page, /htmlFor="review-task-document"/);
  assert.match(page, /htmlFor="review-task-decision"/);
  assert.match(page, /const canSubmit = Boolean\(/);
  assert.match(page, /disabled=\{isSubmitting \|\| !canSubmit\}/);
  assert.match(page, /Complete all required fields before creating the review task\./);
  assert.match(page, /disabled=\{isSubmitting\}/);
  assert.equal((page.match(/const submitLock = useRef\(false\);/g) || []).length, 2);
  assert.equal((page.match(/if \(submitLock\.current\) return;/g) || []).length, 2);
  assert.equal((page.match(/submitLock\.current = true;/g) || []).length, 2);
  assert.equal((page.match(/submitLock\.current = false;/g) || []).length, 2);
  assert.equal((page.match(/const requestClose = \(\) => \{ if \(!isSubmitting && !submitLock\.current\) onClose\(\); \};/g) || []).length, 2);
  assert.equal((page.match(/onClick=\{requestClose\}/g) || []).length, 2);
  assert.equal((page.match(/aria-busy=\{isSubmitting\}/g) || []).length, 2);
  assert.equal((page.match(/<fieldset disabled=\{isSubmitting\}/g) || []).length, 2);
  assert.doesNotMatch(page, /position: 'fixed'/);
  assert.match(page, /Unable to create the review task/);
  assert.match(page, /Unable to complete the review task/);
});

test('review task and document requests are independently generation controlled', async () => {
  const page = await readFile(path.join(root, 'frontend/src/pages/ReviewTasks.tsx'), 'utf8');
  assert.match(page, /const taskRequestSequence = useRef\(0\)/);
  assert.match(page, /const documentRequestSequence = useRef\(0\)/);
  assert.match(page, /const sequence = \+\+taskRequestSequence\.current/);
  assert.match(page, /if \(sequence !== taskRequestSequence\.current\) return;/);
  assert.match(page, /setTasks\(result\.data \|\| \[\]\)/);
  assert.match(page, /sequence === documentRequestSequence\.current && !result\.error/);
  assert.match(page, /const sequenceRef = taskRequestSequence;\s*void fetchTasks\(\);\s*return \(\) => \{ sequenceRef\.current\+\+; \};\s*\}, \[fetchTasks\]\);/);
  assert.match(page, /const sequenceRef = documentRequestSequence;\s*void fetchDocuments\(\);\s*return \(\) => \{ sequenceRef\.current\+\+; \};\s*\}, \[fetchDocuments\]\);/);
});

test('review task lifecycle uses exact policy permissions', async () => {
  const page = await readFile(path.join(root, 'frontend/src/pages/ReviewTasks.tsx'), 'utf8');
  const index = await readFile(path.join(root, 'backend/src/index.ts'), 'utf8');
  const tasks = await readFile(path.join(root, 'backend/src/routes/review-tasks.ts'), 'utf8');
  const logs = await readFile(path.join(root, 'backend/src/routes/document-review-logs.ts'), 'utf8');

  assert.match(index, /review-tasks', requireAuth, requireAuthenticatedWorkspace, reviewTasksRouter/);
  assert.match(index, /document-review-logs', requireAuth, requireAuthenticatedWorkspace, documentReviewLogsRouter/);
  assert.match(tasks, /router\.post\('\/', requirePermission\('Policies', 'create'\)/);
  assert.match(tasks, /router\.patch\('\/:id', requirePermission\('Policies', 'edit'\)/);
  assert.match(tasks, /router\.patch\('\/:id\/complete', requirePermission\('Policies', 'approve'\)/);
  assert.match(tasks, /router\.delete\('\/:id', requirePermission\('Policies', 'delete'\)/);
  assert.match(tasks, /router\.post\('\/:id\/cancel', requirePermission\('Policies', 'delete'\)/);
  assert.match(tasks, /CONTROLLED_CANCELLATION_REQUIRED/);
  assert.match(tasks, /CONTROLLED_TRANSITION_REQUIRED/);
  assert.match(tasks, /review_task_created/);
  assert.match(tasks, /review_task_updated/);
  assert.match(tasks, /review_task_completed/);
  assert.match(tasks, /review_task_cancelled/);
  assert.match(logs, /router\.post\('\/', requirePermission\('Policies', 'approve'\)/);
  assert.match(logs, /completeReviewTask\(workspaceId, input\.reviewTaskId/);
  assert.match(logs, /reviewedBy: req\.authUser!\.email/);
  assert.match(logs, /expectedDocumentId: input\.documentId/);
  assert.doesNotMatch(logs, /createReviewLog\(/);
  assert.match(page, /hasPermission\('Policies', 'create'\)/);
  assert.match(page, /hasPermission\('Policies', 'edit'\)/);
  assert.match(page, /hasPermission\('Policies', 'approve'\)/);
  assert.match(page, /hasPermission\('Policies', 'delete'\)/);
  assert.match(page, /if \(!canCreateTask\) return;/);
  assert.match(page, /if \(!selectedTask \|\| !canApproveTask\) return;/);
  assert.match(page, /if \(!canEditTask\) return;/);
  assert.doesNotMatch(page, /document-review-logs/);
  assert.match(page, /JSON\.stringify\(\{ decision, comments, newVersion \}\)/);
  assert.match(page, /review-tasks\/\$\{taskId\}\/cancel/);
  assert.match(page, /Cancellation rationale/);
  const repository = await readFile(path.join(root, 'backend/src/repositories/reviewTasksRepo.ts'), 'utf8');
  assert.match(repository, /status NOT IN \('completed', 'cancelled'\)/);
  assert.match(repository, /status IN \('open', 'overdue'\)/);
  assert.match(repository, /Use the governed completion or cancellation workflow/);
});

test('review cancellation retains the row and serializes the terminal transition', async () => {
  const calls: Array<{ text: string; values?: unknown[] }> = [];
  const originalConnect = pool.connect.bind(pool);
  const taskRow = {
    id: 'RT-1', workspace_id: 'workspace-a', document_id: 'DOC-1', title: 'Annual review',
    description: null, assignee: 'Reviewer', assignee_email: 'reviewer@example.invalid', status: 'open',
    due_at: '2026-12-10', reminder_days_before: [7], last_reminder_sent_at: null,
    created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z', completed_at: null,
  };
  const client = {
    query: async (text: string, values?: unknown[]) => {
      calls.push({ text, values });
      if (text.includes('SELECT * FROM review_tasks')) return { rows: [taskRow], rowCount: 1 };
      if (text.includes('UPDATE review_tasks')) return { rows: [{ ...taskRow, status: 'cancelled' }], rowCount: 1 };
      return { rows: [], rowCount: null };
    },
    release: () => undefined,
  };
  pool.connect = (async () => client) as unknown as typeof pool.connect;
  try {
    const result = await cancelReviewTask('workspace-a', 'RT-1');
    assert.equal(result?.status, 'cancelled');
    assert.equal(calls[0].text, 'BEGIN');
    assert.match(calls[1].text, /workspace_id = \$2[\s\S]*FOR UPDATE/);
    assert.match(calls[2].text, /SET status = 'cancelled'/);
    assert.deepEqual(calls[2].values, ['RT-1', 'workspace-a', 'open']);
    assert.equal(calls.at(-1)?.text, 'COMMIT');
    assert.doesNotMatch(calls.map((call) => call.text).join('\n'), /DELETE FROM review_tasks/);
  } finally {
    pool.connect = originalConnect;
  }
});

test('review completion commits task, authenticated decision log and document update atomically', async () => {
  const calls: Array<{ text: string; values?: unknown[] }> = [];
  const originalConnect = pool.connect.bind(pool);
  const taskRow = {
    id: 'RT-1', workspace_id: 'workspace-a', document_id: 'DOC-1', title: 'Annual review',
    description: null, assignee: 'Reviewer', assignee_email: 'reviewer@example.invalid', status: 'in_progress',
    due_at: '2026-12-10', reminder_days_before: [7], last_reminder_sent_at: null,
    created_at: '2026-12-01T00:00:00.000Z', updated_at: '2026-12-01T00:00:00.000Z', completed_at: null,
  };
  const client = {
    query: async (text: string, values?: unknown[]) => {
      calls.push({ text, values });
      if (text.includes('FROM review_tasks rt')) return { rows: [{ ...taskRow, review_frequency_months: 12 }], rowCount: 1 };
      if (text.includes('SELECT id FROM document_review_logs')) return { rows: [], rowCount: 0 };
      if (text.includes('UPDATE review_tasks')) return { rows: [{ ...taskRow, status: 'completed', completed_at: '2026-12-11T00:00:00.000Z' }], rowCount: 1 };
      if (text.includes('INSERT INTO document_review_logs')) return { rows: [{ id: 'DRL-1', workspace_id: 'workspace-a', document_id: 'DOC-1', review_task_id: 'RT-1', reviewed_by: 'approver@example.invalid', reviewed_at: '2026-12-11T00:00:00.000Z', decision: 'no_change', comments: 'Reviewed', new_version: null }], rowCount: 1 };
      if (text.includes('UPDATE governance_documents')) return { rows: [{ id: 'DOC-1' }], rowCount: 1 };
      return { rows: [], rowCount: null };
    },
    release: () => undefined,
  };
  pool.connect = (async () => client) as unknown as typeof pool.connect;
  try {
    const result = await completeReviewTask('workspace-a', 'RT-1', { decision: 'no_change', reviewedBy: 'approver@example.invalid', comments: 'Reviewed' });
    assert.equal(result?.task.status, 'completed');
    assert.equal(result?.reviewLog.reviewedBy, 'approver@example.invalid');
    assert.equal(calls[0].text, 'BEGIN');
    assert.match(calls[1].text, /rt\.id = \$1 AND rt\.workspace_id = \$2[\s\S]*FOR UPDATE OF rt, gd/);
    assert.deepEqual(calls[1].values, ['RT-1', 'workspace-a']);
    assert.match(calls[4].text, /INSERT INTO document_review_logs/);
    assert.equal(calls[4].values?.[4], 'approver@example.invalid');
    assert.match(calls[5].text, /UPDATE governance_documents[\s\S]*workspace_id = \$2/);
    assert.equal(calls.at(-1)?.text, 'COMMIT');
  } finally {
    pool.connect = originalConnect;
  }
});

test('review completion rolls back when the task is not in progress', async () => {
  const calls: string[] = [];
  const originalConnect = pool.connect.bind(pool);
  const client = {
    query: async (text: string) => {
      calls.push(text);
      if (text.includes('FROM review_tasks rt')) return { rows: [{ status: 'open' }], rowCount: 1 };
      return { rows: [], rowCount: null };
    },
    release: () => undefined,
  };
  pool.connect = (async () => client) as unknown as typeof pool.connect;
  try {
    await assert.rejects(
      completeReviewTask('workspace-a', 'RT-1', { decision: 'no_change', reviewedBy: 'approver@example.invalid' }),
      /Only an in-progress review task can be completed/,
    );
    assert.equal(calls.at(-1), 'ROLLBACK');
    assert.doesNotMatch(calls.join('\n'), /INSERT INTO document_review_logs|UPDATE governance_documents/);
  } finally {
    pool.connect = originalConnect;
  }
});

test('review completion rolls back a mismatched task and document pair', async () => {
  const calls: string[] = [];
  const originalConnect = pool.connect.bind(pool);
  const client = {
    query: async (text: string) => {
      calls.push(text);
      if (text.includes('FROM review_tasks rt')) return { rows: [{ status: 'in_progress', document_id: 'DOC-1' }], rowCount: 1 };
      return { rows: [], rowCount: null };
    },
    release: () => undefined,
  };
  pool.connect = (async () => client) as unknown as typeof pool.connect;
  try {
    await assert.rejects(
      completeReviewTask('workspace-a', 'RT-1', { decision: 'no_change', reviewedBy: 'approver@example.invalid', expectedDocumentId: 'DOC-2' }),
      /does not belong to the selected document/,
    );
    assert.equal(calls.at(-1), 'ROLLBACK');
    assert.doesNotMatch(calls.join('\n'), /INSERT INTO document_review_logs|UPDATE governance_documents/);
  } finally {
    pool.connect = originalConnect;
  }
});
