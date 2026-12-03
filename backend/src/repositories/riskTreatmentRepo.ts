import { replaceTreatmentControls, CONTROL_LINKS_SELECT } from './treatmentControlRepo.js';
import { generateId, query, pool } from '../db.js';
import type { RiskTreatmentPlan, RiskTreatmentPlanInput, RiskTreatmentSummary } from '../types/riskTreatment.js';
import type { PoolClient } from 'pg';

type Row = Record<string, unknown>;
const CLOSED = new Set(['completed', 'accepted', 'cancelled']);

async function requireTreatmentScoringGuard(client: PoolClient): Promise<void> {
  const guard = await client.query("SELECT 1 FROM pg_trigger WHERE tgrelid='risk_treatment_plans'::regclass AND tgname='treatment_methodology_guard' AND tgenabled='O'");
  if (!guard.rowCount) throw Object.assign(new Error('Risk methodology migration is required before writing treatment plans'), { code: 'P0001' });
}

function iso(value: unknown): string | undefined { return value ? new Date(String(value)).toISOString() : undefined; }
function effectiveStatus(status: string, dueDate: string): RiskTreatmentPlan['status'] {
  return !CLOSED.has(status) && new Date(dueDate).getTime() < Date.now() ? 'overdue' : status as RiskTreatmentPlan['status'];
}
function map(row: Row): RiskTreatmentPlan {
  const dueDate = iso(row.due_date)!;
  return {
    id: String(row.id), workspaceId: String(row.workspace_id), riskId: String(row.risk_id), riskRef: row.risk_ref ? String(row.risk_ref) : undefined, libraryRiskId: row.library_risk_id ? String(row.library_risk_id) : undefined, riskOutsideAppetite: row.methodology_outside_appetite == null ? undefined : Boolean(row.methodology_outside_appetite), riskTargetScore: row.target_score == null ? null : Number(row.target_score), riskTargetRating: row.target_rating == null ? null : String(row.target_rating), riskTitle: row.risk_title ? String(row.risk_title) : undefined,
    title: String(row.title), description: String(row.description || ''), strategy: row.strategy as RiskTreatmentPlan['strategy'], owner: String(row.owner), dueDate,
    status: effectiveStatus(String(row.status), dueDate), progressPercent: Number(row.progress_percent), priority: row.priority as RiskTreatmentPlan['priority'],
    expectedResidualRating: row.expected_residual_rating == null ? null : String(row.expected_residual_rating),
    expectedResidualScore: row.expected_residual_score == null ? undefined : Number(row.expected_residual_score), effectivenessRating: row.effectiveness_rating == null ? undefined : Number(row.effectiveness_rating),
    expectedResidualFactors: row.expected_residual_factors as Record<string, number> | null | undefined,
    targetFactors: row.target_factors as Record<string, number> | null | undefined,
    evidenceSummary: row.evidence_summary ? String(row.evidence_summary) : undefined, approvalStatus: row.approval_status as RiskTreatmentPlan['approvalStatus'],
    createdBy: row.created_by ? String(row.created_by) : undefined, completedAt: iso(row.completed_at), reviewDate: iso(row.review_date), notes: row.notes ? String(row.notes) : undefined,
    linkedControls: (row.linked_controls || []) as RiskTreatmentPlan['linkedControls'],
    createdAt: iso(row.created_at)!, updatedAt: iso(row.updated_at)!,
  };
}

export async function list(workspaceId: string, riskId?: string): Promise<RiskTreatmentPlan[]> {
  const result = await query(`SELECT p.*, r.title AS risk_title, r.risk_ref, r.library_risk_id, r.methodology_outside_appetite, r.target_score, r.target_rating, ${CONTROL_LINKS_SELECT} FROM risk_treatment_plans p JOIN risks r ON r.id = p.risk_id AND r.workspace_id = p.workspace_id WHERE p.workspace_id = $1 ${riskId ? 'AND p.risk_id = $2' : ''} ORDER BY p.updated_at DESC`, riskId ? [workspaceId, riskId] : [workspaceId]);
  return result.rows.map((row) => map(row as Row));
}
export async function get(workspaceId: string, id: string): Promise<RiskTreatmentPlan | null> {
  const result = await query(`SELECT p.*, r.title AS risk_title, r.risk_ref, r.library_risk_id, r.methodology_outside_appetite, r.target_score, r.target_rating, ${CONTROL_LINKS_SELECT} FROM risk_treatment_plans p JOIN risks r ON r.id = p.risk_id AND r.workspace_id = p.workspace_id WHERE p.workspace_id = $1 AND p.id = $2`, [workspaceId, id]);
  return result.rows[0] ? map(result.rows[0] as Row) : null;
}
export async function create(workspaceId: string, input: RiskTreatmentPlanInput): Promise<RiskTreatmentPlan> {
  const client = await pool.connect();
  try {
  await client.query('BEGIN');
  await requireTreatmentScoringGuard(client);
  const completedAt = input.status === 'completed' ? new Date().toISOString() : null;
  const result = await client.query(`INSERT INTO risk_treatment_plans (id, workspace_id, risk_id, title, description, strategy, owner, due_date, status, progress_percent, priority, expected_residual_score, expected_residual_factors, target_factors, effectiveness_rating, evidence_summary, approval_status, created_by, completed_at, review_date, notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14::jsonb,$15,$16,$17,$18,$19,$20,$21) RETURNING *`, [generateId('rtp'), workspaceId, input.riskId, input.title.trim(), input.description?.trim() || '', input.strategy, input.owner.trim(), input.dueDate, input.status, input.progressPercent, input.priority, input.expectedResidualScore ?? null, input.expectedResidualFactors == null ? null : JSON.stringify(input.expectedResidualFactors), input.targetFactors == null ? null : JSON.stringify(input.targetFactors), input.effectivenessRating ?? null, input.evidenceSummary?.trim() || null, input.approvalStatus, input.createdBy || null, completedAt, input.reviewDate || null, input.notes?.trim() || null]);
  if (input.linkedControls !== undefined) await replaceTreatmentControls(client, workspaceId, String(result.rows[0].id), input.linkedControls, input.createdBy);
  await client.query('COMMIT');
  return get(workspaceId, String(result.rows[0].id)) as Promise<RiskTreatmentPlan>;
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}
export async function update(workspaceId: string, id: string, input: Partial<RiskTreatmentPlanInput>): Promise<RiskTreatmentPlan | null> {
  const client = await pool.connect();
  try {
  await client.query('BEGIN');
  await requireTreatmentScoringGuard(client);
  const locked = await client.query('SELECT id FROM risk_treatment_plans WHERE id = $1 AND workspace_id = $2 FOR UPDATE', [id, workspaceId]);
  if (!locked.rows.length) { await client.query('ROLLBACK'); return null; }
  const fields: Record<string, string> = { title:'title', description:'description', strategy:'strategy', owner:'owner', dueDate:'due_date', status:'status', progressPercent:'progress_percent', priority:'priority', expectedResidualScore:'expected_residual_score', expectedResidualFactors:'expected_residual_factors', targetFactors:'target_factors', effectivenessRating:'effectiveness_rating', evidenceSummary:'evidence_summary', approvalStatus:'approval_status', reviewDate:'review_date', notes:'notes' };
  const sets: string[] = []; const values: unknown[] = [id, workspaceId];
  for (const [key, column] of Object.entries(fields)) if (input[key as keyof RiskTreatmentPlanInput] !== undefined) {
    const value = input[key as keyof RiskTreatmentPlanInput];
    values.push(column.endsWith('_factors') && value != null ? JSON.stringify(value) : value ?? null);
    sets.push(`${column} = $${values.length}${column.endsWith('_factors') ? '::jsonb' : ''}`);
  }
  if (input.status === 'completed') sets.push('completed_at = COALESCE(completed_at, NOW())');
  else if (input.status) sets.push('completed_at = NULL');
  if (input.linkedControls !== undefined) await replaceTreatmentControls(client, workspaceId, id, input.linkedControls, input.createdBy);
  if (!sets.length) { await client.query('COMMIT'); return get(workspaceId, id); }
  await client.query(`UPDATE risk_treatment_plans SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $1 AND workspace_id = $2`, values);
  await client.query('COMMIT');
  return get(workspaceId, id);
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}
export async function changeApproval(workspaceId: string, id: string, next: 'pending_approval' | 'approved' | 'rejected', actorId: string): Promise<{ previous: RiskTreatmentPlan; current: RiskTreatmentPlan }> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const locked = await client.query('SELECT * FROM risk_treatment_plans WHERE id=$1 AND workspace_id=$2 FOR UPDATE', [id, workspaceId]);
    if (!locked.rows[0]) throw Object.assign(new Error('Treatment plan not found'), { code:'NOT_FOUND' });
    const previous = map(locked.rows[0] as Row);
    if (next === 'pending_approval') {
      if (!['not_required','rejected'].includes(previous.approvalStatus)) throw Object.assign(new Error('Only an unsubmitted or rejected treatment can be submitted for approval.'), { code:'INVALID_TRANSITION' });
      if (previous.status !== 'under_review') throw Object.assign(new Error('Move the treatment to Under Review before submitting it for approval.'), { code:'INVALID_TRANSITION' });
    } else {
      if (previous.approvalStatus !== 'pending_approval') throw Object.assign(new Error('Only a pending treatment approval can be decided.'), { code:'INVALID_TRANSITION' });
      if (!previous.createdBy) throw Object.assign(new Error('Independent approval requires recorded treatment creator provenance.'), { code:'INDEPENDENT_REVIEW_REQUIRED' });
      if (previous.createdBy === actorId) throw Object.assign(new Error('The treatment creator cannot approve or reject their own plan.'), { code:'INDEPENDENT_REVIEW_REQUIRED' });
    }
    await client.query('UPDATE risk_treatment_plans SET approval_status=$3,updated_at=NOW() WHERE id=$1 AND workspace_id=$2', [id, workspaceId, next]);
    await client.query('COMMIT');
    const current = await get(workspaceId, id);
    if (!current) throw new Error('Treatment plan disappeared after approval transition');
    return { previous, current };
  } catch (error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}
export async function summary(workspaceId: string): Promise<RiskTreatmentSummary> {
  const plans = await list(workspaceId); const byStatus: Record<string, number> = {}; const byStrategy: Record<string, number> = {};
  plans.forEach((p) => { byStatus[p.status] = (byStatus[p.status] || 0) + 1; byStrategy[p.strategy] = (byStrategy[p.strategy] || 0) + 1; });
  return { total: plans.length, open: plans.filter((p) => !CLOSED.has(p.status)).length, overdue: plans.filter((p) => p.status === 'overdue').length, completed: plans.filter((p) => p.status === 'completed').length, averageProgress: plans.length ? Math.round(plans.reduce((sum,p) => sum + p.progressPercent, 0) / plans.length) : 0, byStatus, byStrategy };
}
