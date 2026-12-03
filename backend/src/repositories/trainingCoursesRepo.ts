import { pool, generateId } from '../db.js';
import type { TrainingCourse, CreateTrainingCourseInput, TrainingDeliveryFormat } from '../types/models.js';
import { isCompletedTrainingStatus, isDerivedTrainingOverdue } from '../lib/trainingStatus.js';
import {
  canTransitionTrainingAssignment,
  isTrainingAssignmentStatus,
  isTrainingCompletionStatus,
  type TrainingAssignmentStatus,
  canTransitionAwarenessCampaign,
  type AwarenessCampaignStatus,
} from '../lib/trainingAssignmentLifecycle.js';
import type { PoolClient } from 'pg';

function isMissingRelationError(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === 'object' &&
    'code' in error &&
    (error as { code?: string }).code === '42P01'
  );
}

export interface TrainingCourseFilters {
  frameworkCode?: string;
  mandatory?: boolean;
  includeInactive?: boolean;
  customOnly?: boolean;
}

interface CourseRow {
  id: string;
  workspace_id: string | null;
  title: string;
  description: string | null;
  duration_minutes: number | null;
  mandatory: boolean;
  delivery_format: string | null;
  content_url: string | null;
  category: string | null;
  is_custom: boolean;
  is_active: boolean;
  created_at: Date;
  updated_at: Date;
}

function rowToCourse(row: CourseRow, frameworkCodes: string[] = []): TrainingCourse {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    title: row.title,
    description: row.description ?? undefined,
    durationMinutes: row.duration_minutes ?? undefined,
    mandatory: row.mandatory,
    deliveryFormat: (row.delivery_format as TrainingDeliveryFormat) || 'document',
    contentUrl: row.content_url ?? undefined,
    frameworkCodes,
    category: row.category ?? undefined,
    isCustom: row.is_custom,
    isActive: row.is_active,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

/**
 * Get framework codes for a course
 */
async function getCourseFrameworks(courseId: string, client: Pick<PoolClient, 'query'> = pool): Promise<string[]> {
  const result = await client.query(
    'SELECT framework_code FROM training_course_frameworks WHERE course_id = $1',
    [courseId]
  );
  return result.rows.map(r => r.framework_code);
}

function normalizeCourseFrameworkCodes(value: unknown): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new Error('Framework codes must be an array.');
  if (value.length > 50) throw new Error('No more than 50 frameworks may be linked.');
  const codes = value.map((item) => {
    if (typeof item !== 'string') throw new Error('Every framework code must be text.');
    const code = item.trim();
    if (!code || code.length > 100) throw new Error('Framework codes must contain 1 to 100 characters.');
    return code;
  });
  if (new Set(codes).size !== codes.length) throw new Error('Framework codes must be unique.');
  return codes;
}

async function replaceCourseFrameworks(client: PoolClient, courseId: string, frameworkCodes: string[]): Promise<void> {
  if (frameworkCodes.length) {
    const frameworks = await client.query<{ code: string }>(
      'SELECT code FROM frameworks WHERE code=ANY($1::text[])',
      [frameworkCodes],
    );
    if (frameworks.rows.length !== frameworkCodes.length) throw new Error('One or more frameworks are unavailable.');
  }
  await client.query('DELETE FROM training_course_frameworks WHERE course_id = $1', [courseId]);
  if (!frameworkCodes.length) return;
  await client.query(
    `INSERT INTO training_course_frameworks (course_id, framework_code)
     SELECT $1, framework_code FROM UNNEST($2::text[]) AS links(framework_code)`,
    [courseId, frameworkCodes],
  );
}

/**
 * Get all training courses visible to a workspace
 * Returns global courses (workspace_id IS NULL) + workspace-specific courses
 */
export async function getTrainingCourses(
  workspaceId: string,
  filters?: TrainingCourseFilters
): Promise<TrainingCourse[]> {
  let query = `
    SELECT c.*
    FROM training_courses c
    WHERE (c.workspace_id IS NULL OR c.workspace_id = $1)
  `;
  const params: (string | boolean)[] = [workspaceId];
  let paramIndex = 2;

  // Filter by active status
  if (!filters?.includeInactive) {
    query += ` AND c.is_active = true`;
  }

  // Filter by mandatory
  if (filters?.mandatory !== undefined) {
    query += ` AND c.mandatory = $${paramIndex}`;
    params.push(filters.mandatory);
    paramIndex++;
  }

  // Filter by custom only
  if (filters?.customOnly) {
    query += ` AND c.is_custom = true`;
  }

  // Filter by framework code - requires join
  if (filters?.frameworkCode) {
    query += ` AND EXISTS (
      SELECT 1 FROM training_course_frameworks cf
      WHERE cf.course_id = c.id AND cf.framework_code = $${paramIndex}
    )`;
    params.push(filters.frameworkCode);
    paramIndex++;
  }

  query += ` ORDER BY c.is_custom DESC, c.title ASC`;

  const result = await pool.query(query, params);

  // Get frameworks for each course
  const courses: TrainingCourse[] = [];
  for (const row of result.rows) {
    const frameworks = await getCourseFrameworks(row.id);
    courses.push(rowToCourse(row, frameworks));
  }

  return courses;
}

/**
 * Get a single training course by ID
 */
export async function getTrainingCourseById(
  workspaceId: string,
  id: string
): Promise<TrainingCourse | null> {
  const result = await pool.query(
    `SELECT * FROM training_courses
     WHERE id = $1 AND (workspace_id IS NULL OR workspace_id = $2)`,
    [id, workspaceId]
  );

  if (result.rows.length === 0) {
    return null;
  }

  const frameworks = await getCourseFrameworks(id);
  return rowToCourse(result.rows[0], frameworks);
}

/**
 * Create a custom training course for a workspace
 */
export async function createTrainingCourse(
  workspaceId: string,
  input: CreateTrainingCourseInput
): Promise<TrainingCourse> {
  const frameworkCodes = normalizeCourseFrameworkCodes(input.frameworkCodes);
  const client = await pool.connect();
  const id = generateId('TC');
  const now = new Date();
  try {
    await client.query('BEGIN');
    const result = await client.query(
      `INSERT INTO training_courses
       (id, workspace_id, title, description, duration_minutes, mandatory,
        delivery_format, content_url, category, is_custom, is_active, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, true, $10, $10)
       RETURNING *`,
      [id, workspaceId, input.title, input.description || null, input.durationMinutes || null,
        input.mandatory ?? false, input.deliveryFormat || 'document', input.contentUrl || null,
        input.category || null, now]
    );
    await replaceCourseFrameworks(client, id, frameworkCodes);
    await client.query('COMMIT');
    return rowToCourse(result.rows[0], frameworkCodes);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Update a custom training course
 * Only allows updating courses that belong to the workspace and are custom
 */
export async function updateTrainingCourse(
  workspaceId: string,
  id: string,
  updates: Partial<CreateTrainingCourseInput & { isActive?: boolean }>
): Promise<TrainingCourse | null> {
  const frameworkCodes = updates.frameworkCodes === undefined
    ? undefined
    : normalizeCourseFrameworkCodes(updates.frameworkCodes);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query(
      `SELECT * FROM training_courses
       WHERE id = $1 AND workspace_id = $2 AND is_custom = true FOR UPDATE`,
      [id, workspaceId]
    );
    if (existing.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    const setClauses: string[] = ['updated_at = NOW()'];
    const params: (string | number | boolean | null)[] = [];
    let paramIndex = 1;

    if (updates.title !== undefined) {
      setClauses.push(`title = $${paramIndex}`);
      params.push(updates.title);
      paramIndex++;
    }
    if (updates.description !== undefined) {
      setClauses.push(`description = $${paramIndex}`);
      params.push(updates.description || null);
      paramIndex++;
    }
    if (updates.durationMinutes !== undefined) {
      setClauses.push(`duration_minutes = $${paramIndex}`);
      params.push(updates.durationMinutes || null);
      paramIndex++;
    }
    if (updates.mandatory !== undefined) {
      setClauses.push(`mandatory = $${paramIndex}`);
      params.push(updates.mandatory);
      paramIndex++;
    }
    if (updates.deliveryFormat !== undefined) {
      setClauses.push(`delivery_format = $${paramIndex}`);
      params.push(updates.deliveryFormat);
      paramIndex++;
    }
    if (updates.contentUrl !== undefined) {
      setClauses.push(`content_url = $${paramIndex}`);
      params.push(updates.contentUrl || null);
      paramIndex++;
    }
    if (updates.category !== undefined) {
      setClauses.push(`category = $${paramIndex}`);
      params.push(updates.category || null);
      paramIndex++;
    }
    if (updates.isActive !== undefined) {
      setClauses.push(`is_active = $${paramIndex}`);
      params.push(updates.isActive);
      paramIndex++;
    }

    params.push(id, workspaceId);
    const result = await client.query(
      `UPDATE training_courses SET ${setClauses.join(', ')}
       WHERE id = $${paramIndex} AND workspace_id = $${paramIndex + 1} AND is_custom = true
       RETURNING *`,
      params
    );
    if (frameworkCodes !== undefined) await replaceCourseFrameworks(client, id, frameworkCodes);
    const persistedFrameworks = frameworkCodes ?? await getCourseFrameworks(id, client);
    await client.query('COMMIT');
    return rowToCourse(result.rows[0], persistedFrameworks);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Delete (archive) a custom training course
 * Sets is_active to false rather than actually deleting
 */
export async function archiveTrainingCourse(
  workspaceId: string,
  id: string
): Promise<boolean> {
  const result = await pool.query(
    `UPDATE training_courses
     SET is_active = false, updated_at = NOW()
     WHERE id = $1 AND workspace_id = $2 AND is_custom = true
     RETURNING id`,
    [id, workspaceId]
  );

  return result.rows.length > 0;
}

// ============================================
// Training Assignments
// ============================================

interface AssignmentRow {
  id: string;
  workspace_id: string;
  course_id: string;
  user_id: string;
  user_name: string;
  status: string;
  assigned_at: Date;
  due_at: Date | null;
  completed_at: Date | null;
}

export interface TrainingAssignment {
  id: string;
  workspaceId: string;
  courseId: string;
  userId: string;
  userName: string;
  status: string;
  assignedAt: string;
  dueAt?: string;
  completedAt?: string;
}

function rowToAssignment(row: AssignmentRow): TrainingAssignment {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    courseId: row.course_id,
    userId: row.user_id,
    userName: row.user_name,
    status: row.status,
    assignedAt: row.assigned_at.toISOString(),
    dueAt: row.due_at?.toISOString(),
    completedAt: row.completed_at?.toISOString(),
  };
}

export async function getTrainingAssignments(
  workspaceId: string,
  filters?: { courseId?: string; status?: string; userId?: string }
): Promise<TrainingAssignment[]> {
  let query = 'SELECT * FROM training_assignments WHERE workspace_id = $1';
  const params: string[] = [workspaceId];
  let paramIndex = 2;

  if (filters?.courseId) {
    query += ` AND course_id = $${paramIndex}`;
    params.push(filters.courseId);
    paramIndex++;
  }
  if (filters?.status) {
    query += ` AND status = $${paramIndex}`;
    params.push(filters.status);
    paramIndex++;
  }
  if (filters?.userId) {
    query += ` AND user_id = $${paramIndex}`;
    params.push(filters.userId);
    paramIndex++;
  }

  query += ' ORDER BY assigned_at DESC';
  try {
    const result = await pool.query(query, params);
    return result.rows.map(rowToAssignment);
  } catch (error) {
    if (isMissingRelationError(error)) {
      return [];
    }
    throw error;
  }
}

export async function getTrainingAssignmentById(workspaceId: string, id: string): Promise<TrainingAssignment | null> {
  const result = await pool.query(
    'SELECT * FROM training_assignments WHERE workspace_id = $1 AND id = $2',
    [workspaceId, id],
  );
  return result.rows[0] ? rowToAssignment(result.rows[0]) : null;
}

export async function createTrainingAssignment(
  workspaceId: string,
  input: { courseId: string; userId: string; userName: string; dueAt?: string | null },
): Promise<TrainingAssignment> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const course = await client.query(
      `SELECT id FROM training_courses
       WHERE id = $1 AND is_active = TRUE AND (workspace_id = $2 OR workspace_id IS NULL)`,
      [input.courseId, workspaceId],
    );
    if (!course.rows[0]) throw Object.assign(new Error('Training course is not available in this workspace.'), { code: 'INVALID_COURSE' });

    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `training-assignment:${workspaceId}:${input.courseId}:${input.userId}`,
    ]);
    const duplicate = await client.query(
      `SELECT id FROM training_assignments
       WHERE workspace_id = $1 AND course_id = $2 AND user_id = $3
         AND status NOT IN ('completed', 'passed', 'exempted', 'cancelled', 'expired')
       LIMIT 1`,
      [workspaceId, input.courseId, input.userId],
    );
    if (duplicate.rows[0]) throw Object.assign(new Error('This learner already has an active assignment for the course.'), { code: 'DUPLICATE_ASSIGNMENT' });

    const id = generateId('trn-asn');
    const inserted = await client.query(
      `INSERT INTO training_assignments
       (id, workspace_id, course_id, user_id, user_name, status, assigned_at, due_at, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 'assigned', NOW(), $6, NOW(), NOW())
       RETURNING *`,
      [id, workspaceId, input.courseId, input.userId, input.userName, input.dueAt || null],
    );
    await client.query('COMMIT');
    return rowToAssignment(inserted.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function transitionTrainingAssignment(
  workspaceId: string,
  id: string,
  nextStatus: TrainingAssignmentStatus,
): Promise<{ before: TrainingAssignment; after: TrainingAssignment } | null> {
  if (!isTrainingAssignmentStatus(nextStatus)) throw Object.assign(new Error('Unsupported training assignment status.'), { code: 'INVALID_STATUS' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query(
      'SELECT * FROM training_assignments WHERE workspace_id = $1 AND id = $2 FOR UPDATE',
      [workspaceId, id],
    );
    if (!current.rows[0]) { await client.query('ROLLBACK'); return null; }
    const before = rowToAssignment(current.rows[0]);
    const currentStatus = before.status as TrainingAssignmentStatus;
    if (!isTrainingAssignmentStatus(currentStatus) || !canTransitionTrainingAssignment(currentStatus, nextStatus)) {
      throw Object.assign(new Error(`Training assignment cannot move from ${before.status} to ${nextStatus}.`), { code: 'INVALID_TRANSITION' });
    }
    const updated = await client.query(
      `UPDATE training_assignments
       SET status = $3,
           completed_at = CASE WHEN $4 THEN COALESCE(completed_at, NOW()) ELSE NULL END,
           updated_at = NOW()
       WHERE workspace_id = $1 AND id = $2
       RETURNING *`,
      [workspaceId, id, nextStatus, isTrainingCompletionStatus(nextStatus)],
    );
    await client.query('COMMIT');
    return { before, after: rowToAssignment(updated.rows[0]) };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Get assignment statistics for courses
 */
export async function getCourseAssignmentStats(
  workspaceId: string,
  courseIds: string[]
): Promise<Map<string, { total: number; completed: number; overdue: number }>> {
  if (courseIds.length === 0) {
    return new Map();
  }

  const placeholders = courseIds.map((_, i) => `$${i + 2}`).join(', ');
  const stats = new Map<string, { total: number; completed: number; overdue: number }>();
  const result = await pool.query(
    `SELECT course_id, status, due_at, completed_at
     FROM training_assignments
     WHERE workspace_id = $1 AND course_id IN (${placeholders})`,
    [workspaceId, ...courseIds]
  );

  for (const row of result.rows) {
    const current = stats.get(row.course_id) || { total: 0, completed: 0, overdue: 0 };
    current.total += 1;
    if (isCompletedTrainingStatus(row.status)) {
      current.completed += 1;
    }
    if (
      isDerivedTrainingOverdue(
        row.due_at?.toISOString?.() ?? row.due_at,
        row.status,
        row.completed_at?.toISOString?.() ?? row.completed_at,
      )
    ) {
      current.overdue += 1;
    }
    stats.set(row.course_id, current);
  }

  return stats;
}

// ============================================
// Awareness Campaigns
// ============================================

interface CampaignRow {
  id: string;
  workspace_id: string;
  title: string;
  topic: string;
  channel: string;
  start_date: Date;
  end_date: Date | null;
  status: string;
  participants: number;
  completion_rate: string | null;
  click_rate: string | null;
}

export interface AwarenessCampaign {
  id: string;
  workspaceId: string;
  title: string;
  topic: string;
  channel: string;
  startDate: string;
  endDate?: string;
  status: string;
  participants: number;
  completionRate?: number;
  clickRate?: number;
}

function rowToCampaign(row: CampaignRow): AwarenessCampaign {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    title: row.title,
    topic: row.topic,
    channel: row.channel,
    startDate: row.start_date.toISOString().split('T')[0],
    endDate: row.end_date?.toISOString().split('T')[0],
    status: row.status,
    participants: row.participants,
    completionRate: row.completion_rate == null ? undefined : parseFloat(row.completion_rate),
    clickRate: row.click_rate == null ? undefined : parseFloat(row.click_rate),
  };
}

export async function getAwarenessCampaigns(
  workspaceId: string,
  filters?: { status?: string }
): Promise<AwarenessCampaign[]> {
  let query = 'SELECT * FROM awareness_campaigns WHERE workspace_id = $1';
  const params: string[] = [workspaceId];

  if (filters?.status) {
    query += ' AND status = $2';
    params.push(filters.status);
  }

  query += ' ORDER BY start_date DESC';
  try {
    const result = await pool.query(query, params);
    return result.rows.map(rowToCampaign);
  } catch (error) {
    if (isMissingRelationError(error)) {
      return [];
    }
    throw error;
  }
}

export async function createAwarenessCampaign(
  workspaceId: string,
  input: { title: string; topic: string; channel: string; startDate: string; endDate?: string | null },
): Promise<AwarenessCampaign> {
  const result = await pool.query(
    `INSERT INTO awareness_campaigns
     (id, workspace_id, title, topic, channel, start_date, end_date, status, participants, created_at, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'planned', 0, NOW(), NOW())
     RETURNING *`,
    [generateId('trn-cmp'), workspaceId, input.title, input.topic, input.channel, input.startDate, input.endDate || null],
  );
  return rowToCampaign(result.rows[0]);
}

export async function transitionAwarenessCampaign(
  workspaceId: string,
  id: string,
  nextStatus: AwarenessCampaignStatus,
): Promise<{ before: AwarenessCampaign; after: AwarenessCampaign } | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query(
      'SELECT * FROM awareness_campaigns WHERE workspace_id = $1 AND id = $2 FOR UPDATE',
      [workspaceId, id],
    );
    if (!current.rows[0]) { await client.query('ROLLBACK'); return null; }
    const before = rowToCampaign(current.rows[0]);
    if (!canTransitionAwarenessCampaign(before.status as AwarenessCampaignStatus, nextStatus)) {
      throw Object.assign(new Error(`Awareness campaign cannot move from ${before.status} to ${nextStatus}.`), { code: 'INVALID_TRANSITION' });
    }
    const updated = await client.query(
      `UPDATE awareness_campaigns SET status = $3, updated_at = NOW()
       WHERE workspace_id = $1 AND id = $2 RETURNING *`,
      [workspaceId, id, nextStatus],
    );
    await client.query('COMMIT');
    return { before, after: rowToCampaign(updated.rows[0]) };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
