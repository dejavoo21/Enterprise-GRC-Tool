import { TrainingEngagement, CreateTrainingEngagementInput, EngagementStatus } from '../types/models';
import { pool, query } from '../db';
import { canTransitionTrainingEngagement, type TrainingEngagementStatus } from '../lib/trainingAssignmentLifecycle';
import type { PoolClient } from 'pg';

export interface EngagementFilter {
  status?: EngagementStatus;
  engagementType?: string;
  frameworkCode?: string;
}

// Map database row to TrainingEngagement object
function rowToEngagement(row: any): TrainingEngagement {
  return {
    id: row.id,
    workspaceId: row.workspace_id,
    title: row.title,
    clientName: row.client_name || undefined,
    engagementType: row.engagement_type,
    status: row.status,
    pricingModelId: row.pricing_model_id || undefined,
    estimatedUsers: row.estimated_users || undefined,
    startDate: row.start_date ? new Date(row.start_date).toISOString().split('T')[0] : undefined,
    endDate: row.end_date ? new Date(row.end_date).toISOString().split('T')[0] : undefined,
    primaryContact: row.primary_contact || undefined,
    proposalUrl: row.proposal_url || undefined,
    sowUrl: row.sow_url || undefined,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function normalizePricingModelId(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') {
    throw Object.assign(new Error('Pricing model ID must be text.'), { code: 'INVALID_PRICING_MODEL' });
  }
  const id = value.trim();
  if (!id || id.length > 200) {
    throw Object.assign(new Error('Pricing model ID must contain 1 to 200 characters.'), { code: 'INVALID_PRICING_MODEL' });
  }
  return id;
}

async function assertPricingModelExists(client: PoolClient, pricingModelId: string | null): Promise<void> {
  if (!pricingModelId) return;
  const result = await client.query('SELECT id FROM pricing_models WHERE id=$1', [pricingModelId]);
  if (!result.rowCount) {
    throw Object.assign(new Error('Pricing model is unavailable.'), { code: 'INVALID_PRICING_MODEL' });
  }
}

export async function getTrainingEngagements(workspaceId: string, filters?: EngagementFilter): Promise<TrainingEngagement[]> {
  try {
    let whereClause = 'te.workspace_id = $1';
    const params: any[] = [workspaceId];
    let joinClause = '';

    if (filters?.status) {
      whereClause += ' AND te.status = $' + (params.length + 1);
      params.push(filters.status);
    }
    if (filters?.engagementType) {
      whereClause += ' AND te.engagement_type = $' + (params.length + 1);
      params.push(filters.engagementType);
    }
    if (filters?.frameworkCode) {
      joinClause = ' INNER JOIN training_engagement_frameworks tef ON te.id = tef.engagement_id';
      whereClause += ' AND tef.framework_code = $' + (params.length + 1);
      params.push(filters.frameworkCode);
    }

    const result = await query<any>(
      `SELECT DISTINCT te.* FROM training_engagements te${joinClause} WHERE ${whereClause} ORDER BY te.created_at DESC`,
      params
    );

    return result.rows.map(rowToEngagement);
  } catch (error) {
    console.error('Error fetching training engagements:', error);
    throw error;
  }
}

export async function getTrainingEngagementById(workspaceId: string, id: string): Promise<TrainingEngagement | null> {
  try {
    const result = await query<any>(
      'SELECT * FROM training_engagements WHERE id = $1 AND workspace_id = $2',
      [id, workspaceId]
    );
    return result.rows.length > 0 ? rowToEngagement(result.rows[0]) : null;
  } catch (error) {
    console.error('Error fetching training engagement by ID:', error);
    throw error;
  }
}

export async function createTrainingEngagement(workspaceId: string, input: CreateTrainingEngagementInput): Promise<TrainingEngagement> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const id = `ENG-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
    const pricingModelId = normalizePricingModelId(input.pricingModelId);
    await assertPricingModelExists(client, pricingModelId);

    const result = await client.query<any>(
      `INSERT INTO training_engagements (
        id, workspace_id, title, client_name, engagement_type, status,
        pricing_model_id, estimated_users, start_date, end_date, primary_contact, proposal_url, sow_url
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *`,
      [
        id,
        workspaceId,
        input.title,
        input.clientName || null,
        input.engagementType,
        input.status || 'draft',
        pricingModelId,
        input.estimatedUsers || null,
        input.startDate || null,
        input.endDate || null,
        input.primaryContact || null,
        input.proposalUrl || null,
        input.sowUrl || null,
      ]
    );

    const frameworkCodes = normalizeFrameworkCodes(input.frameworkCodes ?? []);
    await replaceEngagementFrameworks(client, workspaceId, id, frameworkCodes);
    await client.query('COMMIT');

    const engagement = rowToEngagement(result.rows[0]);
    engagement.frameworkCodes = frameworkCodes;
    return engagement;
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error creating training engagement:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function updateTrainingEngagement(
  workspaceId: string,
  id: string,
  input: Partial<CreateTrainingEngagementInput>
): Promise<TrainingEngagement | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query<any>(
      'SELECT * FROM training_engagements WHERE workspace_id=$1 AND id=$2 FOR UPDATE',
      [workspaceId, id],
    );
    if (!current.rowCount) {
      await client.query('ROLLBACK');
      return null;
    }

    const currentStartDate = current.rows[0].start_date
      ? new Date(current.rows[0].start_date).toISOString().split('T')[0]
      : undefined;
    const currentEndDate = current.rows[0].end_date
      ? new Date(current.rows[0].end_date).toISOString().split('T')[0]
      : undefined;
    const nextStartDate = input.startDate !== undefined ? input.startDate || undefined : currentStartDate;
    const nextEndDate = input.endDate !== undefined ? input.endDate || undefined : currentEndDate;
    if (nextStartDate && nextEndDate && nextEndDate < nextStartDate) {
      throw Object.assign(new Error('End date cannot be before start date.'), { code: 'INVALID_ENGAGEMENT_DATES' });
    }

    const updates: string[] = [];
    const params: any[] = [id, workspaceId];
    let paramIndex = 3;

    if (input.title !== undefined) {
      updates.push(`title = $${paramIndex}`);
      params.push(input.title);
      paramIndex++;
    }
    if (input.clientName !== undefined) {
      updates.push(`client_name = $${paramIndex}`);
      params.push(input.clientName || null);
      paramIndex++;
    }
    if (input.engagementType !== undefined) {
      updates.push(`engagement_type = $${paramIndex}`);
      params.push(input.engagementType);
      paramIndex++;
    }
    if (input.pricingModelId !== undefined) {
      const pricingModelId = normalizePricingModelId(input.pricingModelId);
      await assertPricingModelExists(client, pricingModelId);
      updates.push(`pricing_model_id = $${paramIndex}`);
      params.push(pricingModelId);
      paramIndex++;
    }
    if (input.estimatedUsers !== undefined) {
      updates.push(`estimated_users = $${paramIndex}`);
      params.push(input.estimatedUsers || null);
      paramIndex++;
    }
    if (input.startDate !== undefined) {
      updates.push(`start_date = $${paramIndex}`);
      params.push(input.startDate || null);
      paramIndex++;
    }
    if (input.endDate !== undefined) {
      updates.push(`end_date = $${paramIndex}`);
      params.push(input.endDate || null);
      paramIndex++;
    }
    if (input.primaryContact !== undefined) {
      updates.push(`primary_contact = $${paramIndex}`);
      params.push(input.primaryContact || null);
      paramIndex++;
    }
    if (input.proposalUrl !== undefined) {
      updates.push(`proposal_url = $${paramIndex}`);
      params.push(input.proposalUrl || null);
      paramIndex++;
    }
    if (input.sowUrl !== undefined) {
      updates.push(`sow_url = $${paramIndex}`);
      params.push(input.sowUrl || null);
      paramIndex++;
    }

    if (updates.length === 0) {
      await client.query('COMMIT');
      return rowToEngagement(current.rows[0]);
    }

    updates.push(`updated_at = NOW()`);

    const result = await client.query<any>(
      `UPDATE training_engagements SET ${updates.join(', ')} WHERE id = $1 AND workspace_id = $2 RETURNING *`,
      params
    );
    await client.query('COMMIT');
    return result.rows.length > 0 ? rowToEngagement(result.rows[0]) : null;
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error updating training engagement:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function transitionTrainingEngagement(
  workspaceId: string,
  id: string,
  nextStatus: TrainingEngagementStatus
): Promise<TrainingEngagement | null> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query<any>(
      'SELECT * FROM training_engagements WHERE workspace_id = $1 AND id = $2 FOR UPDATE',
      [workspaceId, id]
    );
    if (current.rows.length === 0) {
      await client.query('ROLLBACK');
      return null;
    }

    const before = rowToEngagement(current.rows[0]);
    if (!canTransitionTrainingEngagement(before.status, nextStatus)) {
      throw Object.assign(
        new Error(`Training engagement cannot move from ${before.status} to ${nextStatus}.`),
        { code: 'INVALID_TRANSITION' }
      );
    }

    const updated = await client.query<any>(
      `UPDATE training_engagements
       SET status = $3, updated_at = NOW()
       WHERE workspace_id = $1 AND id = $2
       RETURNING *`,
      [workspaceId, id, nextStatus]
    );
    await client.query('COMMIT');
    return rowToEngagement(updated.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

// ============================================
// Engagement-Framework Relationship Functions
// ============================================

function normalizeFrameworkCodes(value: unknown): string[] {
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

async function replaceEngagementFrameworks(
  client: PoolClient,
  workspaceId: string,
  engagementId: string,
  frameworkCodes: string[],
): Promise<void> {
  const engagement = await client.query(
    'SELECT id FROM training_engagements WHERE workspace_id=$1 AND id=$2 FOR UPDATE',
    [workspaceId, engagementId],
  );
  if (!engagement.rowCount) throw new Error('Training engagement is unavailable in this workspace.');

  if (frameworkCodes.length) {
    const frameworks = await client.query<{ code: string }>(
      'SELECT code FROM frameworks WHERE code=ANY($1::text[])',
      [frameworkCodes],
    );
    if (frameworks.rows.length !== frameworkCodes.length) {
      throw new Error('One or more frameworks are unavailable.');
    }
  }

  await client.query('DELETE FROM training_engagement_frameworks WHERE engagement_id=$1', [engagementId]);
  if (!frameworkCodes.length) return;
  const ids = frameworkCodes.map(() => `TEF-${Math.random().toString(36).slice(2, 11).toUpperCase()}`);
  await client.query(
    `INSERT INTO training_engagement_frameworks (id,engagement_id,framework_code)
     SELECT link_id,$2,framework_code FROM UNNEST($1::text[],$3::text[]) AS links(link_id,framework_code)`,
    [ids, engagementId, frameworkCodes],
  );
}

export async function getEngagementFrameworks(workspaceId: string, engagementId: string): Promise<string[]> {
  try {
    const result = await query<{ framework_code: string }>(
      `SELECT tef.framework_code FROM training_engagement_frameworks tef
       JOIN training_engagements te ON te.id=tef.engagement_id AND te.workspace_id=$1
       WHERE tef.engagement_id=$2 ORDER BY tef.framework_code`,
      [workspaceId, engagementId]
    );
    return result.rows.map(row => row.framework_code);
  } catch (error) {
    console.error('Error fetching engagement frameworks:', error);
    throw error;
  }
}

export async function setEngagementFrameworks(
  workspaceId: string,
  engagementId: string,
  frameworkCodes: unknown
): Promise<void> {
  const codes = normalizeFrameworkCodes(frameworkCodes);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await replaceEngagementFrameworks(client, workspaceId, engagementId, codes);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error setting engagement frameworks:', error);
    throw error;
  } finally {
    client.release();
  }
}

export async function addFrameworkToEngagement(
  workspaceId: string,
  engagementId: string,
  frameworkCode: string
): Promise<void> {
  const code = normalizeFrameworkCodes([frameworkCode])[0];
  await mutateEngagementFramework(workspaceId, engagementId, code, true);
}

export async function removeFrameworkFromEngagement(
  workspaceId: string,
  engagementId: string,
  frameworkCode: string
): Promise<void> {
  const code = normalizeFrameworkCodes([frameworkCode])[0];
  await mutateEngagementFramework(workspaceId, engagementId, code, false);
}

async function mutateEngagementFramework(
  workspaceId: string,
  engagementId: string,
  frameworkCode: string,
  add: boolean,
): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const parent = await client.query(
      'SELECT id FROM training_engagements WHERE workspace_id=$1 AND id=$2 FOR UPDATE',
      [workspaceId, engagementId],
    );
    if (!parent.rowCount) throw new Error('Training engagement is unavailable in this workspace.');
    const current = await client.query<{ framework_code: string }>(
      'SELECT framework_code FROM training_engagement_frameworks WHERE engagement_id=$1 ORDER BY framework_code',
      [engagementId],
    );
    const existing = current.rows.map((row) => row.framework_code);
    const next = add
      ? [...new Set([...existing, frameworkCode])]
      : existing.filter((item) => item !== frameworkCode);
    await replaceEngagementFrameworks(client, workspaceId, engagementId, next);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
