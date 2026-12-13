import { ReviewTask, CreateReviewTaskInput, ReviewTaskStatus, DocumentReviewDecision, DocumentReviewLog } from '../types/models';
import { generateId, pool, query } from '../db';

export interface ReviewTaskFilter {
  status?: ReviewTaskStatus;
  assignee?: string;
  documentId?: string;
}

// Map database row to ReviewTask object
function rowToReviewTask(row: any): ReviewTask {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    documentId: row.document_id,
    title: row.title,
    description: row.description || undefined,
    assignee: row.assignee,
    assigneeEmail: row.assignee_email || undefined,
    status: row.status,
    dueAt: new Date(row.due_at).toISOString().split('T')[0],
    reminderDaysBefore: row.reminder_days_before || [30, 7, 1],
    lastReminderSentAt: row.last_reminder_sent_at ? new Date(row.last_reminder_sent_at).toISOString() : undefined,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
    completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : undefined,
  };
}

function rowToDocumentReviewLog(row: any): DocumentReviewLog {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    documentId: row.document_id,
    reviewTaskId: row.review_task_id,
    reviewedBy: row.reviewed_by,
    reviewedAt: new Date(row.reviewed_at).toISOString(),
    decision: row.decision,
    comments: row.comments || undefined,
    newVersion: row.new_version || undefined,
  };
}

export interface CompleteReviewTaskInput {
  decision: DocumentReviewDecision;
  reviewedBy: string;
  expectedDocumentId?: string;
  comments?: string;
  newVersion?: string;
}

export async function completeReviewTask(
  workspaceId: string,
  id: string,
  input: CompleteReviewTaskInput,
): Promise<{ task: ReviewTask; reviewLog: DocumentReviewLog } | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query<any>(
      `SELECT rt.*, gd.review_frequency_months
       FROM review_tasks rt
       JOIN governance_documents gd
         ON gd.id = rt.document_id AND gd.workspace_id = rt.workspace_id
       WHERE rt.id = $1 AND rt.workspace_id = $2
       FOR UPDATE OF rt, gd`,
      [id, workspaceId],
    );
    const task = current.rows[0];
    if (!task) {
      await client.query('ROLLBACK');
      return null;
    }
    if (task.status !== 'in_progress') {
      throw new Error('Only an in-progress review task can be completed.');
    }
    if (input.expectedDocumentId && task.document_id !== input.expectedDocumentId) {
      throw new Error('The review task does not belong to the selected document.');
    }

    const existingLog = await client.query(
      `SELECT id FROM document_review_logs
       WHERE workspace_id = $1 AND review_task_id = $2
       LIMIT 1 FOR UPDATE`,
      [workspaceId, id],
    );
    if (existingLog.rowCount) {
      throw new Error('This review task already has a recorded decision.');
    }

    const completedAt = new Date().toISOString();
    const updatedTask = await client.query<any>(
      `UPDATE review_tasks
       SET status = 'completed', completed_at = $3::timestamptz, updated_at = NOW()
       WHERE id = $1 AND workspace_id = $2 AND status = 'in_progress'
       RETURNING *`,
      [id, workspaceId, completedAt],
    );
    if (!updatedTask.rows[0]) throw new Error('The review task changed before completion.');

    const logId = generateId('DRL');
    const reviewLog = await client.query<any>(
      `INSERT INTO document_review_logs (
         id, workspace_id, document_id, review_task_id, reviewed_by, reviewed_at, decision, comments, new_version
       ) VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7, $8, $9)
       RETURNING *`,
      [logId, workspaceId, task.document_id, id, input.reviewedBy, completedAt, input.decision, input.comments || null, input.newVersion || null],
    );

    const updatedDocument = await client.query(
      `UPDATE governance_documents
       SET last_reviewed_at = $3::timestamptz,
           next_review_date = CASE
             WHEN review_frequency_months IS NOT NULL
               THEN ($3::timestamptz + make_interval(months => review_frequency_months))::date
             ELSE next_review_date
           END,
           status = CASE WHEN $4 = 'retire' THEN 'retired' ELSE status END,
           current_version = COALESCE($5, current_version),
           updated_at = NOW()
       WHERE id = $1 AND workspace_id = $2
       RETURNING id`,
      [task.document_id, workspaceId, completedAt, input.decision, input.newVersion || null],
    );
    if (!updatedDocument.rows[0]) throw new Error('The reviewed document is no longer available in this workspace.');

    await client.query('COMMIT');
    return {
      task: rowToReviewTask(updatedTask.rows[0]),
      reviewLog: rowToDocumentReviewLog(reviewLog.rows[0]),
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getReviewTasks(
  workspaceId: string,
  filters?: ReviewTaskFilter
): Promise<ReviewTask[]> {
  try {
    let whereClause = 'workspace_id = $1';
    const params: any[] = [workspaceId];

    if (filters?.status) {
      whereClause += ' AND status = $' + (params.length + 1);
      params.push(filters.status);
    }
    if (filters?.assignee) {
      whereClause += ' AND assignee ILIKE $' + (params.length + 1);
      params.push(`%${filters.assignee}%`);
    }
    if (filters?.documentId) {
      whereClause += ' AND document_id = $' + (params.length + 1);
      params.push(filters.documentId);
    }

    const result = await query<any>(
      `SELECT * FROM review_tasks WHERE ${whereClause} ORDER BY due_at ASC, created_at DESC`,
      params
    );

    return result.rows.map(rowToReviewTask);
  } catch (error) {
    console.error('Error fetching review tasks:', error);
    throw error;
  }
}

export async function getReviewTaskById(
  workspaceId: string,
  id: string
): Promise<ReviewTask | null> {
  try {
    const result = await query<any>(
      'SELECT * FROM review_tasks WHERE id = $1 AND workspace_id = $2',
      [id, workspaceId]
    );
    return result.rows.length > 0 ? rowToReviewTask(result.rows[0]) : null;
  } catch (error) {
    console.error('Error fetching review task by ID:', error);
    throw error;
  }
}

export async function createReviewTask(
  workspaceId: string,
  input: CreateReviewTaskInput
): Promise<ReviewTask> {
  try {
    const id = `RT-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
    const reminderDaysBefore = input.reminderDaysBefore || [30, 7, 1];

    const result = await query<any>(
      `INSERT INTO review_tasks (
        id, workspace_id, document_id, title, description, assignee, assignee_email, status, due_at, reminder_days_before
      ) SELECT $1, $2, $3, $4, $5, $6, $7, $8, $9, $10
        WHERE EXISTS (
          SELECT 1 FROM governance_documents WHERE workspace_id = $2 AND id = $3
        )
      RETURNING *`,
      [
        id,
        workspaceId,
        input.documentId,
        input.title,
        input.description || null,
        input.assignee,
        input.assigneeEmail || null,
        'open',
        input.dueAt,
        reminderDaysBefore,
      ]
    );

    if (!result.rows[0]) {
      throw new Error('Document is unavailable in this workspace');
    }
    return rowToReviewTask(result.rows[0]);
  } catch (error) {
    console.error('Error creating review task:', error);
    throw error;
  }
}

export async function updateReviewTaskStatus(
  workspaceId: string,
  id: string,
  status: ReviewTaskStatus,
  completedAt?: string
): Promise<ReviewTask | null> {
  try {
    let sql = 'UPDATE review_tasks SET status = $3, updated_at = NOW()';
    const params: any[] = [id, workspaceId, status];

    if (completedAt) {
      sql += ', completed_at = $4';
      params.push(completedAt);
    }

    sql += ' WHERE id = $1 AND workspace_id = $2 RETURNING *';

    const result = await query<any>(sql, params);
    return result.rows.length > 0 ? rowToReviewTask(result.rows[0]) : null;
  } catch (error) {
    console.error('Error updating review task status:', error);
    throw error;
  }
}

export async function updateReviewTask(
  workspaceId: string,
  id: string,
  updates: Partial<CreateReviewTaskInput & { status?: ReviewTaskStatus }>
): Promise<ReviewTask | null> {
  try {
    const updateFields: string[] = [];
    const params: any[] = [id, workspaceId];
    let paramIndex = 3;
    let lifecyclePredicate = " AND status NOT IN ('completed', 'cancelled')";

    if (updates.title !== undefined) {
      updateFields.push(`title = $${paramIndex}`);
      params.push(updates.title);
      paramIndex++;
    }
    if (updates.description !== undefined) {
      updateFields.push(`description = $${paramIndex}`);
      params.push(updates.description || null);
      paramIndex++;
    }
    if (updates.assignee !== undefined) {
      updateFields.push(`assignee = $${paramIndex}`);
      params.push(updates.assignee);
      paramIndex++;
    }
    if (updates.assigneeEmail !== undefined) {
      updateFields.push(`assignee_email = $${paramIndex}`);
      params.push(updates.assigneeEmail || null);
      paramIndex++;
    }
    if (updates.status !== undefined) {
      if (updates.status !== 'in_progress') {
        throw new Error('Use the governed completion or cancellation workflow for terminal review-task decisions.');
      }
      updateFields.push(`status = $${paramIndex}`);
      params.push(updates.status);
      paramIndex++;
      lifecyclePredicate = " AND status IN ('open', 'overdue')";
    }
    if (updates.dueAt !== undefined) {
      updateFields.push(`due_at = $${paramIndex}`);
      params.push(updates.dueAt);
      paramIndex++;
    }
    if (updates.reminderDaysBefore !== undefined) {
      updateFields.push(`reminder_days_before = $${paramIndex}`);
      params.push(updates.reminderDaysBefore);
      paramIndex++;
    }

    if (updateFields.length === 0) {
      return getReviewTaskById(workspaceId, id);
    }

    updateFields.push(`updated_at = NOW()`);

    const result = await query<any>(
      `UPDATE review_tasks SET ${updateFields.join(', ')} WHERE id = $1 AND workspace_id = $2${lifecyclePredicate} RETURNING *`,
      params
    );

    return result.rows.length > 0 ? rowToReviewTask(result.rows[0]) : null;
  } catch (error) {
    console.error('Error updating review task:', error);
    throw error;
  }
}

export async function markReminderSent(
  workspaceId: string,
  id: string,
  sentAt: string
): Promise<void> {
  try {
    await query(
      'UPDATE review_tasks SET last_reminder_sent_at = $3, updated_at = NOW() WHERE id = $1 AND workspace_id = $2',
      [id, workspaceId, sentAt]
    );
  } catch (error) {
    console.error('Error marking reminder sent:', error);
    throw error;
  }
}

export async function getTasksDueForReminder(
  workspaceId: string
): Promise<ReviewTask[]> {
  try {
    // Get open or in_progress tasks that have a due date
    const result = await query<any>(
      `SELECT * FROM review_tasks
       WHERE workspace_id = $1
       AND status IN ('open', 'in_progress')
       AND due_at IS NOT NULL
       ORDER BY due_at ASC`,
      [workspaceId]
    );

    return result.rows.map(rowToReviewTask);
  } catch (error) {
    console.error('Error fetching tasks due for reminder:', error);
    throw error;
  }
}

export async function getAllTasksDueForReminder(): Promise<ReviewTask[]> {
  try {
    // Get all open or in_progress tasks across all workspaces
    const result = await query<any>(
      `SELECT * FROM review_tasks
       WHERE status IN ('open', 'in_progress')
       AND due_at IS NOT NULL
       ORDER BY due_at ASC`
    );

    return result.rows.map(rowToReviewTask);
  } catch (error) {
    console.error('Error fetching all tasks due for reminder:', error);
    throw error;
  }
}

export async function cancelReviewTask(
  workspaceId: string,
  id: string,
): Promise<ReviewTask | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query<any>(
      `SELECT * FROM review_tasks
       WHERE id = $1 AND workspace_id = $2
       FOR UPDATE`,
      [id, workspaceId],
    );
    if (!current.rows[0]) {
      await client.query('ROLLBACK');
      return null;
    }
    if (!['open', 'in_progress', 'overdue'].includes(current.rows[0].status)) {
      throw new Error('Only an open, in-progress or overdue review task can be cancelled.');
    }
    const updated = await client.query<any>(
      `UPDATE review_tasks
       SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1 AND workspace_id = $2 AND status = $3
       RETURNING *`,
      [id, workspaceId, current.rows[0].status],
    );
    if (!updated.rows[0]) throw new Error('The review task changed before cancellation.');
    await client.query('COMMIT');
    return rowToReviewTask(updated.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
