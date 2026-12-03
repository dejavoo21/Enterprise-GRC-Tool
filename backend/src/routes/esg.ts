import { Router, type RequestHandler } from 'express';
import { requirePermission } from '../middleware/permissionMiddleware.js';
import {
  createCarbonRecord,
  createEnvironmentalMetric,
  createEsgIncident,
  listEsgIncidentHistory,
  transitionEsgIncident,
  createEsgKpi,
  listEsgKpiHistory,
  recordEsgKpiMeasurement,
  createEsgReport,
  createEsgRisk,
  listEsgRiskHistory,
  transitionEsgRisk,
  createEsgTarget,
  listEsgTargetHistory,
  listEsgTargetMeasurements,
  recordEsgTargetMeasurement,
  transitionEsgTarget,
  createGovernanceMetric,
  createSocialMetric,
  createSupplierEsgRecord,
  listSupplierEsgHistory,
  transitionSupplierEsgReview,
  recordEsgMaturityAssessment,
  getEsgState,
} from '../repositories/esgRepo.js';
import { buildActivityFromRequest, recordActivity } from '../services/activityLedger/activityLedger.js';
import { getWorkspaceId } from '../workspace.js';
import type { EsgReportType } from '../types/esg.js';
import { validateEsgInput } from '../services/esgValidation.js';
import { EsgEnvironmentalValidationError } from '../services/esgEnvironmentalRules.js';
import { EsgCarbonValidationError } from '../services/esgCarbonRules.js';
import { EsgMetricValidationError } from '../services/esgMetricRules.js';
import { EsgRiskValidationError } from '../services/esgRiskRules.js';
import { EsgPerformanceValidationError } from '../services/esgPerformanceRules.js';
import { EsgSupplierValidationError } from '../services/esgSupplierRules.js';
import { EsgIncidentValidationError } from '../services/esgIncidentRules.js';
import { buildEsgReportSummary, EsgReportValidationError, ESG_REPORT_TYPES } from '../services/esgReportRules.js';
import { EsgMaturityValidationError } from '../services/esgMaturityRules.js';
import { assertWorkspaceLinks, WorkspaceLinkValidationError } from '../services/workspaceLinkValidation.js';

const router = Router();

const validateEntry = (path: string): RequestHandler => (req, res, next) => {
  const errors = validateEsgInput(path, req.body || {});
  if (!errors.length) return next();
  return res.status(400).json({ data: null, error: { code: 'ESG_INPUT_INVALID', message: errors.join('; ') } });
};

const requireEsgRiskTransitionPermission: RequestHandler = (req, res, next) => {
  const action = req.body?.status === 'accepted' ? 'approve' : 'edit';
  return requirePermission('Risks', action)(req, res, next);
};

router.get('/state', requirePermission('Reports', 'view'), async (req, res) => {
  try {
    const state = await getEsgState(getWorkspaceId(req));
    res.json({ data: state, error: null });
  } catch (error) {
    console.error('ESG state error:', error);
    res.status(500).json({
      data: null,
      error: {
        code: 'ESG_STATE_FAILED',
        message: error instanceof Error ? error.message : 'Failed to load ESG state',
      },
    });
  }
});

router.post('/environmental-metrics', requirePermission('Reports', 'create'), validateEntry('/environmental-metrics'), async (req, res) => {
  try {
    const record = await createEnvironmentalMetric(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'ESG environmental metric recorded',
      category: 'report',
      targetType: 'esg_environmental_metric',
      targetId: record.id,
      targetName: record.metricName,
      newValue: record,
      outcome: 'success',
      severity: 'medium',
      notes: 'Environmental performance record added to ESG command center.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof EsgEnvironmentalValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'ESG_INPUT_INVALID' : 'ESG_ENVIRONMENTAL_CREATE_FAILED', message: validation ? error.message : 'Failed to create environmental metric' } });
  }
});

router.post('/carbon-records', requirePermission('Reports', 'create'), validateEntry('/carbon-records'), async (req, res) => {
  try {
    const record = await createCarbonRecord(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'ESG carbon record updated',
      category: 'report',
      targetType: 'esg_carbon_record',
      targetId: record.id,
      targetName: `${record.scope} ${record.sourceName}`,
      newValue: record,
      outcome: 'success',
      severity: 'high',
      notes: 'Carbon accounting register updated.',
      frameworkCode: 'GHG',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof EsgCarbonValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'ESG_INPUT_INVALID' : 'ESG_CARBON_CREATE_FAILED', message: validation ? error.message : 'Failed to create carbon record' } });
  }
});

router.post('/social-metrics', requirePermission('Reports', 'create'), validateEntry('/social-metrics'), async (req, res) => {
  try {
    const record = await createSocialMetric(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'ESG social metric recorded',
      category: 'report',
      targetType: 'esg_social_metric',
      targetId: record.id,
      targetName: record.metricName,
      newValue: record,
      outcome: 'success',
      severity: 'medium',
      notes: 'Social performance metric added.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof EsgMetricValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'ESG_INPUT_INVALID' : 'ESG_SOCIAL_CREATE_FAILED', message: validation ? error.message : 'Failed to create social metric' } });
  }
});

router.post('/governance-metrics', requirePermission('Reports', 'create'), validateEntry('/governance-metrics'), async (req, res) => {
  try {
    const record = await createGovernanceMetric(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'ESG governance metric recorded',
      category: 'rbac',
      targetType: 'esg_governance_metric',
      targetId: record.id,
      targetName: record.metricName,
      newValue: record,
      outcome: 'success',
      severity: 'medium',
      notes: 'Governance oversight metric added.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof EsgMetricValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'ESG_INPUT_INVALID' : 'ESG_GOVERNANCE_CREATE_FAILED', message: validation ? error.message : 'Failed to create governance metric' } });
  }
});

router.post('/risks', requirePermission('Risks', 'create'), validateEntry('/risks'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    await assertWorkspaceLinks(workspaceId, { risks: req.body?.linkedEnterpriseRiskId ? [req.body.linkedEnterpriseRiskId] : undefined });
    const record = await createEsgRisk(workspaceId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'ESG risk created',
      category: 'risk',
      targetType: 'esg_risk',
      targetId: record.id,
      targetName: record.title,
      newValue: record,
      outcome: 'success',
      severity: record.severity === 'critical' ? 'critical' : record.severity === 'high' ? 'high' : 'medium',
      notes: 'Risk was mapped into the ESG risk register.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const invalidLink = error instanceof WorkspaceLinkValidationError;
    const validation = error instanceof EsgRiskValidationError;
    const status = invalidLink || validation ? 400 : 500;
    const code = invalidLink ? 'INVALID_WORKSPACE_LINK' : validation ? 'ESG_INPUT_INVALID' : 'ESG_RISK_CREATE_FAILED';
    res.status(status).json({ data: null, error: { code, message: invalidLink || validation ? error.message : 'Failed to create ESG risk' } });
  }
});

router.get('/risks/:id/history', requirePermission('Risks', 'view'), async (req, res) => {
  try {
    const events = await listEsgRiskHistory(getWorkspaceId(req), req.params.id);
    res.json({ data: events, error: null });
  } catch {
    res.status(500).json({ data: null, error: { code: 'ESG_RISK_HISTORY_FAILED', message: 'Failed to load ESG Risk history' } });
  }
});

router.post('/risks/:id/transition', requireEsgRiskTransitionPermission, async (req, res) => {
  try {
    const record = await transitionEsgRisk(getWorkspaceId(req), req.params.id, req.body || {}, req.authUser!.userId);
    if (!record) return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: 'ESG Risk not found in this workspace.' } });
    await recordActivity(buildActivityFromRequest(req, {
      action: 'ESG risk status changed',
      category: 'risk',
      targetType: 'esg_risk',
      targetId: record.id,
      targetName: record.title,
      newValue: { status: record.status },
      outcome: record.status === 'closed' ? 'success' : 'pending',
      severity: record.severity === 'critical' ? 'critical' : record.severity === 'high' ? 'high' : 'medium',
      notes: String(req.body?.rationale || ''),
    }));
    return res.json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof EsgRiskValidationError;
    return res.status(validation ? 409 : 500).json({ data: null, error: { code: validation ? 'ESG_RISK_TRANSITION_INVALID' : 'ESG_RISK_TRANSITION_FAILED', message: validation ? error.message : 'Failed to transition ESG Risk' } });
  }
});

router.post('/kpis', requirePermission('Reports', 'create'), validateEntry('/kpis'), async (req, res) => {
  try {
    const record = await createEsgKpi(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'ESG KPI recorded',
      category: 'report',
      targetType: 'esg_kpi',
      targetId: record.id,
      targetName: record.kpiName,
      newValue: record,
      outcome: 'success',
      severity: 'medium',
      notes: 'ESG KPI baseline updated.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof EsgPerformanceValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'ESG_INPUT_INVALID' : 'ESG_KPI_CREATE_FAILED', message: validation ? error.message : 'Failed to create ESG KPI' } });
  }
});

router.get('/kpis/:id/history', requirePermission('Reports', 'view'), async (req, res) => {
  try {
    const events = await listEsgKpiHistory(getWorkspaceId(req), req.params.id);
    res.json({ data: events, error: null });
  } catch {
    res.status(500).json({ data: null, error: { code: 'ESG_KPI_HISTORY_FAILED', message: 'Failed to load ESG KPI measurement history' } });
  }
});

router.post('/kpis/:id/measurements', requirePermission('Reports', 'edit'), async (req, res) => {
  try {
    const record = await recordEsgKpiMeasurement(getWorkspaceId(req), req.params.id, req.body || {}, req.authUser!.userId);
    if (!record) return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: 'ESG KPI not found in this workspace.' } });
    await recordActivity(buildActivityFromRequest(req, {
      action: 'ESG KPI measurement recorded', category: 'report', targetType: 'esg_kpi', targetId: record.id,
      targetName: record.kpiName, newValue: { actualValue: record.actualValue, variance: record.variance, trend: record.trend, status: record.status },
      outcome: record.status === 'critical' ? 'failed' : record.status === 'watch' ? 'pending' : 'success',
      severity: record.status === 'critical' ? 'high' : 'medium', notes: String(req.body?.rationale || ''),
    }));
    return res.json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof EsgPerformanceValidationError;
    return res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'ESG_KPI_MEASUREMENT_INVALID' : 'ESG_KPI_MEASUREMENT_FAILED', message: validation ? error.message : 'Failed to record ESG KPI measurement' } });
  }
});

router.post('/targets', requirePermission('Reports', 'edit'), validateEntry('/targets'), async (req, res) => {
  try {
    const record = await createEsgTarget(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'ESG target updated',
      category: 'report',
      targetType: 'esg_target',
      targetId: record.id,
      targetName: record.targetName,
      newValue: record,
      outcome: 'success',
      severity: 'medium',
      notes: 'Sustainability target register updated.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof EsgPerformanceValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'ESG_INPUT_INVALID' : 'ESG_TARGET_CREATE_FAILED', message: validation ? error.message : 'Failed to create ESG target' } });
  }
});

router.get('/targets/:id/history', requirePermission('Reports', 'view'), async (req, res) => {
  try {
    const events = await listEsgTargetHistory(getWorkspaceId(req), req.params.id);
    res.json({ data: events, error: null });
  } catch {
    res.status(500).json({ data: null, error: { code: 'ESG_TARGET_HISTORY_FAILED', message: 'Failed to load ESG target history' } });
  }
});

router.post('/targets/:id/transition', requirePermission('Reports', 'edit'), async (req, res) => {
  try {
    const record = await transitionEsgTarget(getWorkspaceId(req), req.params.id, req.body || {}, req.authUser!.userId);
    if (!record) return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: 'ESG target not found in this workspace.' } });
    await recordActivity(buildActivityFromRequest(req, {
      action: 'ESG target status changed', category: 'report', targetType: 'esg_target', targetId: record.id,
      targetName: record.targetName, newValue: { status: record.status }, outcome: record.status === 'complete' ? 'success' : 'pending',
      severity: 'medium', notes: String(req.body?.rationale || ''),
    }));
    return res.json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof EsgPerformanceValidationError;
    return res.status(validation ? 409 : 500).json({ data: null, error: { code: validation ? 'ESG_TARGET_TRANSITION_INVALID' : 'ESG_TARGET_TRANSITION_FAILED', message: validation ? error.message : 'Failed to transition ESG target' } });
  }
});

router.get('/targets/:id/measurements', requirePermission('Reports', 'view'), async (req, res) => {
  try {
    const events = await listEsgTargetMeasurements(getWorkspaceId(req), req.params.id);
    res.json({ data: events, error: null });
  } catch {
    res.status(500).json({ data: null, error: { code: 'ESG_TARGET_MEASUREMENTS_FAILED', message: 'Failed to load ESG target measurements' } });
  }
});

router.post('/targets/:id/measurements', requirePermission('Reports', 'edit'), async (req, res) => {
  try {
    const record = await recordEsgTargetMeasurement(getWorkspaceId(req), req.params.id, req.body || {}, req.authUser!.userId);
    if (!record) return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: 'ESG target not found in this workspace.' } });
    await recordActivity(buildActivityFromRequest(req, {
      action: 'ESG target measurement recorded', category: 'report', targetType: 'esg_target', targetId: record.id,
      targetName: record.targetName, newValue: { currentValue: record.currentValue, targetValue: record.targetValue },
      outcome: 'success', severity: 'medium', notes: String(req.body?.rationale || ''),
    }));
    return res.json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof EsgPerformanceValidationError;
    return res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'ESG_TARGET_MEASUREMENT_INVALID' : 'ESG_TARGET_MEASUREMENT_FAILED', message: validation ? error.message : 'Failed to record ESG target measurement' } });
  }
});

router.post('/suppliers', requirePermission('Vendors', 'assign'), validateEntry('/suppliers'), async (req, res) => {
  try {
    const record = await createSupplierEsgRecord(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Supplier ESG review recorded',
      category: 'vendor',
      targetType: 'esg_supplier',
      targetId: record.id,
      targetName: record.supplierName,
      newValue: record,
      outcome: 'success',
      severity: record.supplierRiskLevel === 'high' || record.supplierRiskLevel === 'critical' ? 'high' : 'medium',
      notes: 'Supplier ESG assessment baseline updated.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof EsgSupplierValidationError || error instanceof WorkspaceLinkValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'ESG_INPUT_INVALID' : 'ESG_SUPPLIER_CREATE_FAILED', message: validation ? error.message : 'Failed to create supplier ESG record' } });
  }
});

router.get('/suppliers/:id/history', requirePermission('Vendors', 'view'), async (req, res) => {
  try { res.json({ data: await listSupplierEsgHistory(getWorkspaceId(req), req.params.id), error: null }); }
  catch { res.status(500).json({ data: null, error: { code: 'ESG_SUPPLIER_HISTORY_FAILED', message: 'Failed to load Supplier ESG review history' } }); }
});

router.post('/suppliers/:id/transition', requirePermission('Vendors', 'assign'), async (req, res) => {
  try {
    const record = await transitionSupplierEsgReview(getWorkspaceId(req), req.params.id, req.body || {}, req.authUser!.userId);
    if (!record) return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: 'Supplier ESG review not found in this workspace.' } });
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Supplier ESG assessment status changed', category: 'vendor', targetType: 'esg_supplier', targetId: record.id,
      targetName: record.supplierName, newValue: { assessmentStatus: record.assessmentStatus }, outcome: record.assessmentStatus === 'complete' ? 'success' : 'pending',
      severity: record.supplierRiskLevel === 'critical' ? 'critical' : record.supplierRiskLevel === 'high' ? 'high' : 'medium', notes: String(req.body?.rationale || ''),
    }));
    return res.json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof EsgSupplierValidationError;
    return res.status(validation ? 409 : 500).json({ data: null, error: { code: validation ? 'ESG_SUPPLIER_TRANSITION_INVALID' : 'ESG_SUPPLIER_TRANSITION_FAILED', message: validation ? error.message : 'Failed to transition Supplier ESG review' } });
  }
});

router.post('/incidents', requirePermission('Audits', 'create'), validateEntry('/incidents'), async (req, res) => {
  try {
    const record = await createEsgIncident(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'ESG incident logged',
      category: 'issue',
      targetType: 'esg_incident',
      targetId: record.id,
      targetName: record.title,
      newValue: record,
      outcome: 'success',
      severity: record.severity === 'critical' ? 'critical' : record.severity === 'high' ? 'high' : 'medium',
      notes: record.summary,
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof EsgIncidentValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'ESG_INPUT_INVALID' : 'ESG_INCIDENT_CREATE_FAILED', message: validation ? error.message : 'Failed to create ESG incident' } });
  }
});

router.get('/incidents/:id/history', requirePermission('Audits', 'view'), async (req, res) => {
  try {
    const events = await listEsgIncidentHistory(getWorkspaceId(req), req.params.id);
    res.json({ data: events, error: null });
  } catch {
    res.status(500).json({ data: null, error: { code: 'ESG_INCIDENT_HISTORY_FAILED', message: 'Failed to load ESG incident history' } });
  }
});

router.post('/incidents/:id/transition', requirePermission('Audits', 'edit'), async (req, res) => {
  try {
    const record = await transitionEsgIncident(getWorkspaceId(req), req.params.id, req.body || {}, req.authUser!.userId);
    if (!record) return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: 'ESG incident not found in this workspace.' } });
    await recordActivity(buildActivityFromRequest(req, {
      action: 'ESG incident status changed',
      category: 'issue',
      targetType: 'esg_incident',
      targetId: record.id,
      targetName: record.title,
      newValue: { status: record.status },
      outcome: record.status === 'closed' ? 'success' : 'pending',
      severity: record.severity === 'critical' ? 'critical' : record.severity === 'high' ? 'high' : 'medium',
      notes: String(req.body?.rationale || ''),
    }));
    return res.json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof EsgIncidentValidationError;
    return res.status(validation ? 409 : 500).json({ data: null, error: { code: validation ? 'ESG_INCIDENT_TRANSITION_INVALID' : 'ESG_INCIDENT_TRANSITION_FAILED', message: validation ? error.message : 'Failed to transition ESG incident' } });
  }
});

router.post('/reports/:reportType', requirePermission('Reports', 'export'), async (req, res) => {
  try {
    const reportType = req.params.reportType as EsgReportType;
    if (!ESG_REPORT_TYPES.includes(reportType)) throw new EsgReportValidationError('Unsupported ESG report type.');
    const state = await getEsgState(getWorkspaceId(req));
    const report = await createEsgReport(getWorkspaceId(req), {
      reportType,
      generatedBy: req.authUser?.email || 'System',
      summary: buildEsgReportSummary(reportType, state),
    });
    await recordActivity(buildActivityFromRequest(req, {
      action: 'ESG report generated',
      category: 'report',
      targetType: 'esg_report',
      targetId: report.id,
      targetName: report.title,
      newValue: report,
      outcome: 'success',
      severity: 'medium',
      notes: `Generated ${reportType} from the ESG reporting center.`,
      frameworkCode: reportType === 'csrd_report' ? 'CSRD' : reportType === 'issb_report' ? 'ISSB' : reportType === 'gri_report' ? 'GRI' : null,
    }));
    res.status(201).json({ data: report, error: null });
  } catch (error) {
    const validation = error instanceof EsgReportValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'ESG_INPUT_INVALID' : 'ESG_REPORT_FAILED', message: validation ? error.message : 'Failed to generate ESG report' } });
  }
});

router.post('/maturity-assessments', requirePermission('Reports', 'approve'), async (req, res) => {
  try {
    const assessment = await recordEsgMaturityAssessment(
      getWorkspaceId(req),
      req.body || {},
      req.authUser!.userId,
      req.authUser!.email,
    );
    await recordActivity(buildActivityFromRequest(req, {
      action: 'ESG maturity assessment recorded',
      category: 'report',
      targetType: 'esg_maturity_assessment',
      targetId: assessment.id,
      targetName: `${assessment.level} maturity assessment`,
      newValue: { level: assessment.level, score: assessment.score },
      outcome: 'success',
      severity: 'medium',
      notes: assessment.rationale,
    }));
    return res.status(201).json({ data: assessment, error: null });
  } catch (error) {
    const validation = error instanceof EsgMaturityValidationError;
    return res.status(validation ? 400 : 500).json({
      data: null,
      error: {
        code: validation ? 'ESG_MATURITY_ASSESSMENT_INVALID' : 'ESG_MATURITY_ASSESSMENT_FAILED',
        message: validation ? error.message : 'Failed to record ESG maturity assessment',
      },
    });
  }
});

export default router;
