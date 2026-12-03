import { generateId, query } from '../db.js';
import type {
  CarbonRecord,
  EnvironmentalMetricRecord,
  EsgAuditRecord,
  EsgBoardView,
  EsgComplianceProgramRecord,
  EsgEvidenceRecord,
  EsgFrameworkRecord,
  EsgIncidentRecord,
  EsgIncidentTransitionEvent,
  EsgKpiRecord,
  EsgKpiMeasurementEvent,
  EsgMaturityModel,
  EsgMaturityAssessmentInput,
  EsgMaturityAssessmentRecord,
  EsgReportRecord,
  EsgReportType,
  EsgRiskRecord,
  EsgRiskTransitionEvent,
  EsgState,
  EsgStatus,
  EsgSummary,
  EsgTargetRecord,
  EsgTargetMeasurementEvent,
  EsgTargetTransitionEvent,
  GovernanceMetricRecord,
  SocialMetricRecord,
  SupplierEsgRecord,
  SupplierEsgTransitionEvent,
} from '../types/esg.js';
import { normalizeEnvironmentalMetricIntake } from '../services/esgEnvironmentalRules.js';
import { normalizeCarbonIntake } from '../services/esgCarbonRules.js';
import { normalizeGovernanceMetricIntake, normalizeSocialMetricIntake } from '../services/esgMetricRules.js';
import { normalizeEsgRiskIntake, normalizeEsgRiskTransition } from '../services/esgRiskRules.js';
import { WorkspaceLinkValidationError } from '../services/workspaceLinkValidation.js';
import { normalizeEsgKpiIntake, normalizeEsgKpiMeasurement, normalizeEsgTargetIntake, normalizeEsgTargetMeasurement, normalizeEsgTargetTransition } from '../services/esgPerformanceRules.js';
import { normalizeSupplierEsgIntake, normalizeSupplierEsgTransition } from '../services/esgSupplierRules.js';
import { normalizeEsgIncidentIntake, normalizeEsgIncidentTransition } from '../services/esgIncidentRules.js';
import { pool } from '../db.js';
import { normalizeEsgReportSnapshot } from '../services/esgReportRules.js';
import { normalizeEsgMaturityActor, normalizeEsgMaturityAssessment } from '../services/esgMaturityRules.js';

type Row = Record<string, unknown>;

function toIso(value: unknown) {
  return new Date(String(value)).toISOString();
}

function num(value: unknown) {
  return Number(value || 0);
}

function avg(values: number[]) {
  return values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
}

function clamp(value: number, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function asStringArray(value: unknown) {
  return Array.isArray(value) ? value.map((item) => String(item)) : [];
}

function mapFramework(row: Row): EsgFrameworkRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    code: String(row.code),
    name: String(row.name),
    category: row.category as EsgFrameworkRecord['category'],
    status: row.status as EsgFrameworkRecord['status'],
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapEnvironmentalMetric(row: Row): EnvironmentalMetricRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    metricName: String(row.metric_name),
    category: row.category as EnvironmentalMetricRecord['category'],
    unit: String(row.unit),
    currentValue: num(row.current_value),
    targetValue: num(row.target_value),
    trend: row.trend as EnvironmentalMetricRecord['trend'],
    owner: String(row.owner),
    reportingFrequency: row.reporting_frequency as EnvironmentalMetricRecord['reportingFrequency'],
    status: row.status as EnvironmentalMetricRecord['status'],
    recordedAt: toIso(row.recorded_at),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapCarbonRecord(row: Row): CarbonRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    scope: row.scope as CarbonRecord['scope'],
    sourceName: String(row.source_name),
    tonnesCo2e: num(row.tonnes_co2e),
    intensity: num(row.intensity),
    reportingYear: Number(row.reporting_year),
    targetTonnesCo2e: num(row.target_tonnes_co2e),
    reductionTargetPercent: num(row.reduction_target_percent),
    trend: row.trend as CarbonRecord['trend'],
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapSocialMetric(row: Row): SocialMetricRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    metricName: String(row.metric_name),
    category: row.category as SocialMetricRecord['category'],
    currentValue: num(row.current_value),
    targetValue: num(row.target_value),
    unit: String(row.unit),
    owner: String(row.owner),
    businessUnit: String(row.business_unit),
    status: row.status as SocialMetricRecord['status'],
    trend: row.trend as SocialMetricRecord['trend'],
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapGovernanceMetric(row: Row): GovernanceMetricRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    metricName: String(row.metric_name),
    category: row.category as GovernanceMetricRecord['category'],
    currentValue: num(row.current_value),
    targetValue: num(row.target_value),
    unit: String(row.unit),
    owner: String(row.owner),
    status: row.status as GovernanceMetricRecord['status'],
    trend: row.trend as GovernanceMetricRecord['trend'],
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapRisk(row: Row): EsgRiskRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    title: String(row.title),
    category: row.category as EsgRiskRecord['category'],
    severity: row.severity as EsgRiskRecord['severity'],
    status: row.status as EsgRiskRecord['status'],
    owner: String(row.owner),
    riskScore: num(row.risk_score),
    mitigation: String(row.mitigation),
    linkedEnterpriseRiskId: row.linked_enterprise_risk_id ? String(row.linked_enterprise_risk_id) : null,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapKpi(row: Row): EsgKpiRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    kpiName: String(row.kpi_name),
    category: row.category as EsgKpiRecord['category'],
    targetValue: num(row.target_value),
    actualValue: num(row.actual_value),
    variance: num(row.variance),
    trend: row.trend as EsgKpiRecord['trend'],
    owner: String(row.owner),
    businessUnit: String(row.business_unit),
    reportingFrequency: row.reporting_frequency as EsgKpiRecord['reportingFrequency'],
    status: row.status as EsgKpiRecord['status'],
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapTarget(row: Row): EsgTargetRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    targetName: String(row.target_name),
    category: row.category as EsgTargetRecord['category'],
    unit: String(row.unit),
    targetValue: num(row.target_value),
    currentValue: num(row.current_value),
    dueDate: toIso(row.due_date),
    owner: String(row.owner),
    status: row.status as EsgTargetRecord['status'],
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapSupplier(row: Row): SupplierEsgRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    vendorId: row.vendor_id ? String(row.vendor_id) : null,
    supplierName: String(row.supplier_name),
    supplierEsgRating: num(row.supplier_esg_rating),
    supplierCarbonScore: num(row.supplier_carbon_score),
    humanRightsCompliance: row.human_rights_compliance as SupplierEsgRecord['humanRightsCompliance'],
    sustainabilityPractices: row.sustainability_practices as SupplierEsgRecord['sustainabilityPractices'],
    environmentalPerformance: row.environmental_performance as SupplierEsgRecord['environmentalPerformance'],
    assessmentStatus: row.assessment_status as SupplierEsgRecord['assessmentStatus'],
    supplierRiskLevel: row.supplier_risk_level as SupplierEsgRecord['supplierRiskLevel'],
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapIncident(row: Row): EsgIncidentRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    title: String(row.title),
    incidentType: row.incident_type as EsgIncidentRecord['incidentType'],
    severity: row.severity as EsgIncidentRecord['severity'],
    status: row.status as EsgIncidentRecord['status'],
    owner: String(row.owner),
    linkedDomain: row.linked_domain as EsgIncidentRecord['linkedDomain'],
    summary: String(row.summary),
    occurredAt: toIso(row.occurred_at),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapAudit(row: Row): EsgAuditRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    auditName: String(row.audit_name),
    auditType: row.audit_type as EsgAuditRecord['auditType'],
    status: row.status as EsgAuditRecord['status'],
    findingsCount: Number(row.findings_count || 0),
    openActions: Number(row.open_actions || 0),
    owner: String(row.owner),
    dueDate: toIso(row.due_date),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapEvidence(row: Row): EsgEvidenceRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    evidenceName: String(row.evidence_name),
    evidenceType: row.evidence_type as EsgEvidenceRecord['evidenceType'],
    owner: String(row.owner),
    status: row.status as EsgEvidenceRecord['status'],
    source: String(row.source),
    linkedFramework: String(row.linked_framework),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapCompliance(row: Row): EsgComplianceProgramRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    frameworkCode: String(row.framework_code),
    frameworkName: String(row.framework_name),
    score: num(row.score),
    targetScore: num(row.target_score),
    gapCount: Number(row.gap_count || 0),
    controlCoveragePercent: num(row.control_coverage_percent),
    evidenceCoveragePercent: num(row.evidence_coverage_percent),
    assessmentCoveragePercent: num(row.assessment_coverage_percent),
    supplierCoveragePercent: num(row.supplier_coverage_percent),
    policyCoveragePercent: num(row.policy_coverage_percent),
    status: row.status as EsgComplianceProgramRecord['status'],
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapReport(row: Row): EsgReportRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    reportType: row.report_type as EsgReportType,
    title: String(row.title),
    status: row.status as EsgReportRecord['status'],
    generatedBy: String(row.generated_by),
    summary: asStringArray(row.summary),
    generatedAt: toIso(row.generated_at),
  };
}

function mapMaturityAssessment(row: Row): EsgMaturityAssessmentRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspace_id),
    level: row.level as EsgMaturityAssessmentRecord['level'],
    score: Number(row.score),
    strengths: asStringArray(row.strengths),
    priorities: asStringArray(row.priorities),
    rationale: String(row.rationale),
    assessedByUserId: String(row.assessed_by_user_id),
    assessedByEmail: String(row.assessed_by_email),
    assessedAt: toIso(row.assessed_at),
  };
}

export async function listEsgFrameworks(workspaceId: string) {
  const result = await query(`SELECT * FROM esg_frameworks WHERE workspace_id = $1 ORDER BY name`, [workspaceId]);
  return result.rows.map((row) => mapFramework(row as Row));
}

export async function listEnvironmentalMetrics(workspaceId: string) {
  const result = await query(`SELECT * FROM esg_environmental_metrics WHERE workspace_id = $1 ORDER BY recorded_at DESC, metric_name`, [workspaceId]);
  return result.rows.map((row) => mapEnvironmentalMetric(row as Row));
}

export async function createEnvironmentalMetric(workspaceId: string, input: Partial<EnvironmentalMetricRecord>) {
  const reviewed = normalizeEnvironmentalMetricIntake(input);
  const result = await query(
    `INSERT INTO esg_environmental_metrics
     (id, workspace_id, metric_name, category, unit, current_value, target_value, trend, owner, reporting_frequency, status, recorded_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     RETURNING *`,
    [
      generateId('esgenv'),
      workspaceId,
      reviewed.metricName,
      reviewed.category,
      reviewed.unit,
      reviewed.currentValue,
      reviewed.targetValue,
      reviewed.trend,
      reviewed.owner,
      reviewed.reportingFrequency,
      reviewed.status,
      reviewed.recordedAt,
    ],
  );
  return mapEnvironmentalMetric(result.rows[0] as Row);
}

export async function listCarbonRecords(workspaceId: string) {
  const result = await query(`SELECT * FROM esg_carbon_records WHERE workspace_id = $1 ORDER BY reporting_year DESC, scope, source_name`, [workspaceId]);
  return result.rows.map((row) => mapCarbonRecord(row as Row));
}

export async function createCarbonRecord(workspaceId: string, input: Partial<CarbonRecord>) {
  const reviewed = normalizeCarbonIntake(input);
  const result = await query(
    `INSERT INTO esg_carbon_records
     (id, workspace_id, scope, source_name, tonnes_co2e, intensity, reporting_year, target_tonnes_co2e, reduction_target_percent, trend)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING *`,
    [
      generateId('esgcarb'),
      workspaceId,
      reviewed.scope,
      reviewed.sourceName,
      reviewed.tonnesCo2e,
      reviewed.intensity,
      reviewed.reportingYear,
      reviewed.targetTonnesCo2e,
      reviewed.reductionTargetPercent,
      reviewed.trend,
    ],
  );
  return mapCarbonRecord(result.rows[0] as Row);
}

export async function listSocialMetrics(workspaceId: string) {
  const result = await query(`SELECT * FROM esg_social_metrics WHERE workspace_id = $1 ORDER BY metric_name`, [workspaceId]);
  return result.rows.map((row) => mapSocialMetric(row as Row));
}

export async function createSocialMetric(workspaceId: string, input: Partial<SocialMetricRecord>) {
  const reviewed = normalizeSocialMetricIntake(input);
  const result = await query(
    `INSERT INTO esg_social_metrics
     (id, workspace_id, metric_name, category, current_value, target_value, unit, owner, business_unit, status, trend)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
     RETURNING *`,
    [
      generateId('esgsoc'),
      workspaceId,
      reviewed.metricName,
      reviewed.category,
      reviewed.currentValue,
      reviewed.targetValue,
      reviewed.unit,
      reviewed.owner,
      reviewed.businessUnit,
      reviewed.status,
      reviewed.trend,
    ],
  );
  return mapSocialMetric(result.rows[0] as Row);
}

export async function listGovernanceMetrics(workspaceId: string) {
  const result = await query(`SELECT * FROM esg_governance_metrics WHERE workspace_id = $1 ORDER BY metric_name`, [workspaceId]);
  return result.rows.map((row) => mapGovernanceMetric(row as Row));
}

export async function createGovernanceMetric(workspaceId: string, input: Partial<GovernanceMetricRecord>) {
  const reviewed = normalizeGovernanceMetricIntake(input);
  const result = await query(
    `INSERT INTO esg_governance_metrics
     (id, workspace_id, metric_name, category, current_value, target_value, unit, owner, status, trend)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING *`,
    [
      generateId('esggov'),
      workspaceId,
      reviewed.metricName,
      reviewed.category,
      reviewed.currentValue,
      reviewed.targetValue,
      reviewed.unit,
      reviewed.owner,
      reviewed.status,
      reviewed.trend,
    ],
  );
  return mapGovernanceMetric(result.rows[0] as Row);
}

export async function listEsgRisks(workspaceId: string) {
  const result = await query(`SELECT * FROM esg_risks WHERE workspace_id = $1 ORDER BY risk_score DESC, title`, [workspaceId]);
  return result.rows.map((row) => mapRisk(row as Row));
}

export async function createEsgRisk(workspaceId: string, input: Partial<EsgRiskRecord>) {
  const reviewed = normalizeEsgRiskIntake(input);
  const result = await query(
    `INSERT INTO esg_risks
     (id, workspace_id, title, category, severity, status, owner, risk_score, mitigation, linked_enterprise_risk_id)
     SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10
     WHERE $10::text IS NULL OR EXISTS (
       SELECT 1 FROM risks WHERE workspace_id=$2 AND id=$10
     )
     RETURNING *`,
    [
      generateId('esgrisk'),
      workspaceId,
      reviewed.title,
      reviewed.category,
      reviewed.severity,
      reviewed.status,
      reviewed.owner,
      reviewed.riskScore,
      reviewed.mitigation,
      reviewed.linkedEnterpriseRiskId,
    ],
  );
  if (!result.rows[0]) throw new WorkspaceLinkValidationError();
  return mapRisk(result.rows[0] as Row);
}

export async function listEsgRiskHistory(workspaceId: string, riskId: string): Promise<EsgRiskTransitionEvent[]> {
  const result = await query(
    `SELECT id,risk_id,previous_status,new_status,rationale,actor_user_id,created_at
     FROM esg_risk_events WHERE workspace_id=$1 AND risk_id=$2 ORDER BY created_at DESC,id DESC`,
    [workspaceId, riskId],
  );
  return result.rows.map((row) => ({
    id: String(row.id),
    riskId: String(row.risk_id),
    previousStatus: row.previous_status as EsgRiskRecord['status'],
    newStatus: row.new_status as EsgRiskRecord['status'],
    rationale: String(row.rationale),
    actorUserId: String(row.actor_user_id),
    createdAt: toIso(row.created_at),
  }));
}

export async function transitionEsgRisk(workspaceId: string, riskId: string, input: {status?: unknown;rationale?: unknown}, actorUserId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query(
      'SELECT * FROM esg_risks WHERE workspace_id=$1 AND id=$2 FOR UPDATE',
      [workspaceId, riskId],
    );
    const current = currentResult.rows[0] as Row | undefined;
    if (!current) {
      await client.query('ROLLBACK');
      return null;
    }
    const reviewed = normalizeEsgRiskTransition(current.status as EsgRiskRecord['status'], input.status, input.rationale);
    const updated = await client.query(
      'UPDATE esg_risks SET status=$3,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *',
      [workspaceId, riskId, reviewed.status],
    );
    await client.query(
      `INSERT INTO esg_risk_events
       (id,workspace_id,risk_id,previous_status,new_status,rationale,actor_user_id)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [generateId('esgre'), workspaceId, riskId, current.status, reviewed.status, reviewed.rationale, actorUserId],
    );
    await client.query('COMMIT');
    return mapRisk(updated.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listEsgKpis(workspaceId: string) {
  const result = await query(`SELECT * FROM esg_kpis WHERE workspace_id = $1 ORDER BY category, kpi_name`, [workspaceId]);
  return result.rows.map((row) => mapKpi(row as Row));
}

export async function createEsgKpi(workspaceId: string, input: Partial<EsgKpiRecord>) {
  const reviewed = normalizeEsgKpiIntake(input);
  const result = await query(
    `INSERT INTO esg_kpis
     (id, workspace_id, kpi_name, category, target_value, actual_value, variance, trend, owner, business_unit, reporting_frequency, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
     RETURNING *`,
    [
      generateId('esgkpi'),
      workspaceId,
      reviewed.kpiName,
      reviewed.category,
      reviewed.targetValue,
      reviewed.actualValue,
      reviewed.variance,
      reviewed.trend,
      reviewed.owner,
      reviewed.businessUnit,
      reviewed.reportingFrequency,
      reviewed.status,
    ],
  );
  return mapKpi(result.rows[0] as Row);
}

export async function listEsgKpiHistory(workspaceId: string, kpiId: string): Promise<EsgKpiMeasurementEvent[]> {
  const result = await query(
    `SELECT id,kpi_id,previous_actual_value,actual_value,previous_variance,variance,
            previous_trend,trend,previous_status,status,rationale,actor_user_id,created_at
     FROM esg_kpi_measurements WHERE workspace_id=$1 AND kpi_id=$2 ORDER BY created_at DESC,id DESC`,
    [workspaceId, kpiId],
  );
  return result.rows.map((row) => ({
    id: String(row.id), kpiId: String(row.kpi_id), previousActualValue: num(row.previous_actual_value),
    actualValue: num(row.actual_value), previousVariance: num(row.previous_variance), variance: num(row.variance),
    previousTrend: row.previous_trend as EsgKpiRecord['trend'], trend: row.trend as EsgKpiRecord['trend'],
    previousStatus: row.previous_status as EsgKpiRecord['status'], status: row.status as EsgKpiRecord['status'],
    rationale: String(row.rationale), actorUserId: String(row.actor_user_id), createdAt: toIso(row.created_at),
  }));
}

export async function recordEsgKpiMeasurement(
  workspaceId: string,
  kpiId: string,
  input: {actualValue?: unknown;trend?: unknown;status?: unknown;rationale?: unknown},
  actorUserId: string,
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM esg_kpis WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [workspaceId, kpiId]);
    const current = currentResult.rows[0] as Row | undefined;
    if (!current) {
      await client.query('ROLLBACK');
      return null;
    }
    const reviewed = normalizeEsgKpiMeasurement(input, num(current.target_value));
    const updated = await client.query(
      `UPDATE esg_kpis SET actual_value=$3,variance=$4,trend=$5,status=$6,updated_at=NOW()
       WHERE workspace_id=$1 AND id=$2 RETURNING *`,
      [workspaceId, kpiId, reviewed.actualValue, reviewed.variance, reviewed.trend, reviewed.status],
    );
    await client.query(
      `INSERT INTO esg_kpi_measurements
       (id,workspace_id,kpi_id,previous_actual_value,actual_value,previous_variance,variance,
        previous_trend,trend,previous_status,status,rationale,actor_user_id)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [generateId('esgkpim'), workspaceId, kpiId, current.actual_value, reviewed.actualValue,
        current.variance, reviewed.variance, current.trend, reviewed.trend, current.status,
        reviewed.status, reviewed.rationale, actorUserId],
    );
    await client.query('COMMIT');
    return mapKpi(updated.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listEsgTargets(workspaceId: string) {
  const result = await query(`SELECT * FROM esg_targets WHERE workspace_id = $1 ORDER BY due_date, target_name`, [workspaceId]);
  return result.rows.map((row) => mapTarget(row as Row));
}

export async function createEsgTarget(workspaceId: string, input: Partial<EsgTargetRecord>) {
  const reviewed = normalizeEsgTargetIntake(input);
  const result = await query(
    `INSERT INTO esg_targets
     (id, workspace_id, target_name, category, unit, target_value, current_value, due_date, owner, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING *`,
    [
      generateId('esgtgt'),
      workspaceId,
      reviewed.targetName,
      reviewed.category,
      reviewed.unit,
      reviewed.targetValue,
      reviewed.currentValue,
      reviewed.dueDate,
      reviewed.owner,
      reviewed.status,
    ],
  );
  return mapTarget(result.rows[0] as Row);
}

export async function listEsgTargetHistory(workspaceId: string, targetId: string): Promise<EsgTargetTransitionEvent[]> {
  const result = await query(
    `SELECT id,target_id,previous_status,new_status,rationale,actor_user_id,created_at
     FROM esg_target_events WHERE workspace_id=$1 AND target_id=$2 ORDER BY created_at DESC,id DESC`,
    [workspaceId, targetId],
  );
  return result.rows.map((row) => ({
    id: String(row.id), targetId: String(row.target_id), previousStatus: row.previous_status as EsgTargetRecord['status'],
    newStatus: row.new_status as EsgTargetRecord['status'], rationale: String(row.rationale),
    actorUserId: String(row.actor_user_id), createdAt: toIso(row.created_at),
  }));
}

export async function transitionEsgTarget(workspaceId: string, targetId: string, input: {status?: unknown;rationale?: unknown}, actorUserId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM esg_targets WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [workspaceId, targetId]);
    const current = currentResult.rows[0] as Row | undefined;
    if (!current) {
      await client.query('ROLLBACK');
      return null;
    }
    const reviewed = normalizeEsgTargetTransition(current.status as EsgTargetRecord['status'], input.status, input.rationale);
    const updated = await client.query(
      'UPDATE esg_targets SET status=$3,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *',
      [workspaceId, targetId, reviewed.status],
    );
    await client.query(
      `INSERT INTO esg_target_events
       (id,workspace_id,target_id,previous_status,new_status,rationale,actor_user_id)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [generateId('esgte'), workspaceId, targetId, current.status, reviewed.status, reviewed.rationale, actorUserId],
    );
    await client.query('COMMIT');
    return mapTarget(updated.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listEsgTargetMeasurements(workspaceId: string, targetId: string): Promise<EsgTargetMeasurementEvent[]> {
  const result = await query(
    `SELECT id,target_id,previous_current_value,current_value,rationale,actor_user_id,created_at
     FROM esg_target_measurements WHERE workspace_id=$1 AND target_id=$2 ORDER BY created_at DESC,id DESC`,
    [workspaceId, targetId],
  );
  return result.rows.map((row) => ({
    id: String(row.id), targetId: String(row.target_id), previousCurrentValue: num(row.previous_current_value),
    currentValue: num(row.current_value), rationale: String(row.rationale), actorUserId: String(row.actor_user_id),
    createdAt: toIso(row.created_at),
  }));
}

export async function recordEsgTargetMeasurement(
  workspaceId: string,
  targetId: string,
  input: {currentValue?: unknown;rationale?: unknown},
  actorUserId: string,
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM esg_targets WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [workspaceId, targetId]);
    const current = currentResult.rows[0] as Row | undefined;
    if (!current) {
      await client.query('ROLLBACK');
      return null;
    }
    const reviewed = normalizeEsgTargetMeasurement(input);
    const updated = await client.query(
      'UPDATE esg_targets SET current_value=$3,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *',
      [workspaceId, targetId, reviewed.currentValue],
    );
    await client.query(
      `INSERT INTO esg_target_measurements
       (id,workspace_id,target_id,previous_current_value,current_value,rationale,actor_user_id)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [generateId('esgtgtm'), workspaceId, targetId, current.current_value, reviewed.currentValue, reviewed.rationale, actorUserId],
    );
    await client.query('COMMIT');
    return mapTarget(updated.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listSupplierEsgRecords(workspaceId: string) {
  const result = await query(`SELECT * FROM esg_suppliers WHERE workspace_id = $1 ORDER BY supplier_esg_rating DESC, supplier_name`, [workspaceId]);
  return result.rows.map((row) => mapSupplier(row as Row));
}

export async function createSupplierEsgRecord(workspaceId: string, input: Partial<SupplierEsgRecord>) {
  const reviewed = normalizeSupplierEsgIntake(input);
  const result = await query(
    `INSERT INTO esg_suppliers
     (id, workspace_id, vendor_id, supplier_name, supplier_esg_rating, supplier_carbon_score, human_rights_compliance, sustainability_practices, environmental_performance, assessment_status, supplier_risk_level)
     SELECT $1,$2,v.id,v.name,$4,$5,$6,$7,$8,$9,$10
     FROM vendors v
     WHERE v.workspace_id=$2 AND v.id=$3::uuid AND v.archived_at IS NULL
     RETURNING *`,
    [
      generateId('esgsup'),
      workspaceId,
      reviewed.vendorId,
      reviewed.supplierEsgRating,
      reviewed.supplierCarbonScore,
      reviewed.humanRightsCompliance,
      reviewed.sustainabilityPractices,
      reviewed.environmentalPerformance,
      reviewed.assessmentStatus,
      reviewed.supplierRiskLevel,
    ],
  );
  if (!result.rows[0]) throw new WorkspaceLinkValidationError();
  return mapSupplier(result.rows[0] as Row);
}

export async function listSupplierEsgHistory(workspaceId: string, supplierEsgId: string): Promise<SupplierEsgTransitionEvent[]> {
  const result = await query(
    `SELECT id,supplier_esg_id,previous_status,new_status,rationale,actor_user_id,created_at
     FROM esg_supplier_events WHERE workspace_id=$1 AND supplier_esg_id=$2 ORDER BY created_at DESC,id DESC`,
    [workspaceId, supplierEsgId],
  );
  return result.rows.map((row) => ({
    id: String(row.id), supplierEsgId: String(row.supplier_esg_id), previousStatus: row.previous_status as EsgStatus,
    newStatus: row.new_status as EsgStatus, rationale: String(row.rationale), actorUserId: String(row.actor_user_id),
    createdAt: toIso(row.created_at),
  }));
}

export async function transitionSupplierEsgReview(
  workspaceId: string, supplierEsgId: string, input: {status?: unknown;rationale?: unknown}, actorUserId: string,
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query('SELECT * FROM esg_suppliers WHERE workspace_id=$1 AND id=$2 FOR UPDATE', [workspaceId, supplierEsgId]);
    const current = currentResult.rows[0] as Row | undefined;
    if (!current) { await client.query('ROLLBACK'); return null; }
    const reviewed = normalizeSupplierEsgTransition(current.assessment_status as EsgStatus, input.status, input.rationale);
    const updated = await client.query(
      'UPDATE esg_suppliers SET assessment_status=$3,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *',
      [workspaceId, supplierEsgId, reviewed.status],
    );
    await client.query(
      `INSERT INTO esg_supplier_events (id,workspace_id,supplier_esg_id,previous_status,new_status,rationale,actor_user_id)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [generateId('esgse'), workspaceId, supplierEsgId, current.assessment_status, reviewed.status, reviewed.rationale, actorUserId],
    );
    await client.query('COMMIT');
    return mapSupplier(updated.rows[0] as Row);
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

export async function listEsgIncidents(workspaceId: string) {
  const result = await query(`SELECT * FROM esg_incidents WHERE workspace_id = $1 ORDER BY occurred_at DESC, title`, [workspaceId]);
  return result.rows.map((row) => mapIncident(row as Row));
}

export async function createEsgIncident(workspaceId: string, input: Partial<EsgIncidentRecord>) {
  const reviewed = normalizeEsgIncidentIntake(input);
  const result = await query(
    `INSERT INTO esg_incidents
     (id, workspace_id, title, incident_type, severity, status, owner, linked_domain, summary, occurred_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING *`,
    [
      generateId('esginc'),
      workspaceId,
      reviewed.title,
      reviewed.incidentType,
      reviewed.severity,
      reviewed.status,
      reviewed.owner,
      reviewed.linkedDomain,
      reviewed.summary,
      reviewed.occurredAt,
    ],
  );
  return mapIncident(result.rows[0] as Row);
}

export async function listEsgIncidentHistory(workspaceId: string, incidentId: string): Promise<EsgIncidentTransitionEvent[]> {
  const result = await query(
    `SELECT id,incident_id,previous_status,new_status,rationale,actor_user_id,created_at
     FROM esg_incident_events WHERE workspace_id=$1 AND incident_id=$2 ORDER BY created_at DESC,id DESC`,
    [workspaceId, incidentId],
  );
  return result.rows.map((row) => ({
    id: String(row.id),
    incidentId: String(row.incident_id),
    previousStatus: row.previous_status as EsgIncidentRecord['status'],
    newStatus: row.new_status as EsgIncidentRecord['status'],
    rationale: String(row.rationale),
    actorUserId: String(row.actor_user_id),
    createdAt: toIso(row.created_at),
  }));
}

export async function transitionEsgIncident(workspaceId: string, incidentId: string, input: {status?: unknown;rationale?: unknown}, actorUserId: string) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentResult = await client.query(
      'SELECT * FROM esg_incidents WHERE workspace_id=$1 AND id=$2 FOR UPDATE',
      [workspaceId, incidentId],
    );
    const current = currentResult.rows[0] as Row | undefined;
    if (!current) {
      await client.query('ROLLBACK');
      return null;
    }
    const reviewed = normalizeEsgIncidentTransition(current.status as EsgIncidentRecord['status'], input.status, input.rationale);
    const updated = await client.query(
      'UPDATE esg_incidents SET status=$3,updated_at=NOW() WHERE workspace_id=$1 AND id=$2 RETURNING *',
      [workspaceId, incidentId, reviewed.status],
    );
    await client.query(
      `INSERT INTO esg_incident_events
       (id,workspace_id,incident_id,previous_status,new_status,rationale,actor_user_id)
       VALUES($1,$2,$3,$4,$5,$6,$7)`,
      [generateId('esgie'), workspaceId, incidentId, current.status, reviewed.status, reviewed.rationale, actorUserId],
    );
    await client.query('COMMIT');
    return mapIncident(updated.rows[0] as Row);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listEsgAudits(workspaceId: string) {
  const result = await query(`SELECT * FROM esg_audits WHERE workspace_id = $1 ORDER BY due_date, audit_name`, [workspaceId]);
  return result.rows.map((row) => mapAudit(row as Row));
}

export async function createEsgAudit(workspaceId: string, input: Partial<EsgAuditRecord>) {
  const result = await query(
    `INSERT INTO esg_audits
     (id, workspace_id, audit_name, audit_type, status, findings_count, open_actions, owner, due_date)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING *`,
    [
      input.id || generateId('esgaud'),
      workspaceId,
      input.auditName,
      input.auditType || 'esg',
      input.status,
      input.findingsCount || 0,
      input.openActions || 0,
      input.owner || 'Internal Audit',
      input.dueDate,
    ],
  );
  return mapAudit(result.rows[0] as Row);
}

export async function listEsgEvidence(workspaceId: string) {
  const result = await query(`SELECT * FROM esg_evidence WHERE workspace_id = $1 ORDER BY evidence_name`, [workspaceId]);
  return result.rows.map((row) => mapEvidence(row as Row));
}

export async function createEsgEvidence(workspaceId: string, input: Partial<EsgEvidenceRecord>) {
  const result = await query(
    `INSERT INTO esg_evidence
     (id, workspace_id, evidence_name, evidence_type, owner, status, source, linked_framework)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING *`,
    [
      input.id || generateId('esgevd'),
      workspaceId,
      input.evidenceName,
      input.evidenceType || 'compliance_evidence',
      input.owner,
      input.status,
      input.source || 'Manual upload',
      input.linkedFramework || 'GRI',
    ],
  );
  return mapEvidence(result.rows[0] as Row);
}

export async function listEsgCompliancePrograms(workspaceId: string) {
  const result = await query(`SELECT * FROM esg_compliance_programs WHERE workspace_id = $1 ORDER BY framework_name`, [workspaceId]);
  return result.rows.map((row) => mapCompliance(row as Row));
}

export async function upsertEsgComplianceProgram(workspaceId: string, input: Partial<EsgComplianceProgramRecord>) {
  const result = await query(
    `INSERT INTO esg_compliance_programs
     (id, workspace_id, framework_code, framework_name, score, target_score, gap_count, control_coverage_percent, evidence_coverage_percent, assessment_coverage_percent, supplier_coverage_percent, policy_coverage_percent, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
     ON CONFLICT (workspace_id, framework_code)
     DO UPDATE SET framework_name = EXCLUDED.framework_name,
                   score = EXCLUDED.score,
                   target_score = EXCLUDED.target_score,
                   gap_count = EXCLUDED.gap_count,
                   control_coverage_percent = EXCLUDED.control_coverage_percent,
                   evidence_coverage_percent = EXCLUDED.evidence_coverage_percent,
                   assessment_coverage_percent = EXCLUDED.assessment_coverage_percent,
                   supplier_coverage_percent = EXCLUDED.supplier_coverage_percent,
                   policy_coverage_percent = EXCLUDED.policy_coverage_percent,
                   status = EXCLUDED.status,
                   updated_at = NOW()
     RETURNING *`,
    [
      input.id || generateId('esgcmp'),
      workspaceId,
      input.frameworkCode,
      input.frameworkName,
      input.score || 0,
      input.targetScore || 0,
      input.gapCount || 0,
      input.controlCoveragePercent || 0,
      input.evidenceCoveragePercent || 0,
      input.assessmentCoveragePercent || 0,
      input.supplierCoveragePercent || 0,
      input.policyCoveragePercent || 0,
      input.status || 'watch',
    ],
  );
  return mapCompliance(result.rows[0] as Row);
}

export async function listEsgReports(workspaceId: string) {
  const result = await query(`SELECT * FROM esg_reports WHERE workspace_id = $1 ORDER BY generated_at DESC`, [workspaceId]);
  return result.rows.map((row) => mapReport(row as Row));
}

export async function createEsgReport(workspaceId: string, input: Partial<EsgReportRecord>) {
  const reviewed = normalizeEsgReportSnapshot(input);
  const result = await query(
    `INSERT INTO esg_reports (id, workspace_id, report_type, title, status, generated_by, summary, generated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8)
     RETURNING *`,
    [
      generateId('esgrpt'),
      workspaceId,
      reviewed.reportType,
      reviewed.title,
      reviewed.status,
      reviewed.generatedBy,
      JSON.stringify(reviewed.summary),
      new Date().toISOString(),
    ],
  );
  return mapReport(result.rows[0] as Row);
}

export async function listEsgMaturityAssessments(workspaceId: string) {
  const result = await query(
    `SELECT * FROM esg_maturity_assessments
     WHERE workspace_id=$1 ORDER BY assessed_at DESC,id DESC LIMIT 25`,
    [workspaceId],
  );
  return result.rows.map((row) => mapMaturityAssessment(row as Row));
}

export async function recordEsgMaturityAssessment(
  workspaceId: string,
  input: Partial<EsgMaturityAssessmentInput>,
  actorUserId: string,
  actorEmail: string,
) {
  const reviewed = normalizeEsgMaturityAssessment(input);
  const actor = normalizeEsgMaturityActor(actorUserId, actorEmail);
  const result = await query(
    `INSERT INTO esg_maturity_assessments
      (id,workspace_id,level,score,strengths,priorities,rationale,assessed_by_user_id,assessed_by_email)
     VALUES ($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7,$8,$9) RETURNING *`,
    [generateId('esgmat'), workspaceId, reviewed.level, reviewed.score, JSON.stringify(reviewed.strengths),
      JSON.stringify(reviewed.priorities), reviewed.rationale, actor.userId, actor.email],
  );
  return mapMaturityAssessment(result.rows[0] as Row);
}

function buildSummary(
  environmentalMetrics: EnvironmentalMetricRecord[],
  carbonRecords: CarbonRecord[],
  socialMetrics: SocialMetricRecord[],
  governanceMetrics: GovernanceMetricRecord[],
  risks: EsgRiskRecord[],
  targets: EsgTargetRecord[],
  suppliers: SupplierEsgRecord[],
  compliancePrograms: EsgComplianceProgramRecord[],
): EsgSummary {
  const environmentalScore = clamp(100 - avg(environmentalMetrics.map((metric) => {
    const variance = metric.targetValue === 0 ? metric.currentValue : ((metric.currentValue - metric.targetValue) / Math.max(metric.targetValue, 1)) * 100;
    return Math.max(0, variance);
  })));
  const socialScore = clamp(avg(socialMetrics.map((metric) => (metric.currentValue / Math.max(metric.targetValue, 1)) * 100)));
  const governanceScore = clamp(avg(governanceMetrics.map((metric) => (metric.currentValue / Math.max(metric.targetValue, 1)) * 100)));
  const carbonFootprint = Math.round(carbonRecords.reduce((sum, record) => sum + record.tonnesCo2e, 0));
  const esgRiskExposure = clamp(avg(risks.map((risk) => risk.riskScore)));
  const supplierEsgRating = clamp(avg(suppliers.map((supplier) => supplier.supplierEsgRating)));
  const sustainabilityTargetProgress = clamp(avg(targets.map((target) => (target.currentValue / Math.max(target.targetValue, 1)) * 100)));
  const complianceStatus = clamp(avg(compliancePrograms.map((program) => program.score)));
  const portfolioIndicator = clamp(avg([complianceStatus, 100 - esgRiskExposure, supplierEsgRating, sustainabilityTargetProgress]));
  const overallScore = clamp(avg([environmentalScore, socialScore, governanceScore, complianceStatus]));

  return {
    overallScore,
    environmentalScore,
    socialScore,
    governanceScore,
    carbonFootprint,
    esgRiskExposure,
    supplierEsgRating,
    sustainabilityTargetProgress,
    complianceStatus,
    portfolioIndicator,
  };
}

function buildMaturity(assessments: EsgMaturityAssessmentRecord[]): EsgMaturityModel {
  const latest = assessments[0] || null;
  if (latest) {
    return {
      level: latest.level,
      score: latest.score,
      strengths: latest.strengths,
      priorities: latest.priorities,
      latestAssessment: latest,
      assessmentHistory: assessments,
    };
  }
  return {
    level: 'Not assessed', score: null,
    strengths: ['No governed ESG maturity assessment has been recorded.'],
    priorities: [],
    latestAssessment: null,
    assessmentHistory: [],
  };
}

function buildBoardView(summary: EsgSummary, risks: EsgRiskRecord[], audits: EsgAuditRecord[]): EsgBoardView {
  return {
    topRisks: risks.slice(0, 3).map((risk) => `${risk.title} (${risk.riskScore})`),
    carbonProgress: `${summary.carbonFootprint} tCO2e total, reduction program ${summary.sustainabilityTargetProgress}% complete`,
    supplierExposure: `${risks.filter((risk) => risk.category === 'supply_chain').length} supply-chain risks, supplier ESG ${summary.supplierEsgRating}%`,
    complianceStatus: `${summary.complianceStatus}% average recorded framework score`,
    targetAchievement: `${summary.sustainabilityTargetProgress}% target progress across active commitments`,
    openFindings: audits.reduce((sum, audit) => sum + audit.findingsCount, 0),
  };
}

export async function getEsgState(workspaceId: string): Promise<EsgState> {

  const [
    frameworks,
    environmentalMetrics,
    carbonRecords,
    socialMetrics,
    governanceMetrics,
    risks,
    kpis,
    targets,
    suppliers,
    incidents,
    audits,
    evidence,
    compliancePrograms,
    reports,
    maturityAssessments,
  ] = await Promise.all([
    listEsgFrameworks(workspaceId),
    listEnvironmentalMetrics(workspaceId),
    listCarbonRecords(workspaceId),
    listSocialMetrics(workspaceId),
    listGovernanceMetrics(workspaceId),
    listEsgRisks(workspaceId),
    listEsgKpis(workspaceId),
    listEsgTargets(workspaceId),
    listSupplierEsgRecords(workspaceId),
    listEsgIncidents(workspaceId),
    listEsgAudits(workspaceId),
    listEsgEvidence(workspaceId),
    listEsgCompliancePrograms(workspaceId),
    listEsgReports(workspaceId),
    listEsgMaturityAssessments(workspaceId),
  ]);

  const summary = buildSummary(environmentalMetrics, carbonRecords, socialMetrics, governanceMetrics, risks, targets, suppliers, compliancePrograms);

  return {
    summary,
    frameworks,
    environmentalMetrics,
    carbonRecords,
    socialMetrics,
    governanceMetrics,
    risks,
    kpis,
    targets,
    suppliers,
    incidents,
    audits,
    evidence,
    compliancePrograms,
    reports,
    analytics: {
      esgTrend: [],
      carbonTrend: [],
      supplierDistribution: [
        { label: 'High', value: suppliers.filter((item) => item.supplierRiskLevel === 'high' || item.supplierRiskLevel === 'critical').length },
        { label: 'Medium', value: suppliers.filter((item) => item.supplierRiskLevel === 'medium').length },
        { label: 'Low', value: suppliers.filter((item) => item.supplierRiskLevel === 'low').length },
      ],
      sustainabilityProgress: targets.map((target) => ({
        target: target.targetName,
        progress: clamp((target.currentValue / Math.max(target.targetValue, 1)) * 100),
      })),
      riskHeatmap: risks.map((risk) => ({ category: risk.category.replace(/_/g, ' '), riskScore: risk.riskScore })),
    },
    maturity: buildMaturity(maturityAssessments),
    boardView: buildBoardView(summary, risks, audits),
  };
}
