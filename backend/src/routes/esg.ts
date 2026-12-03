import { Router, type RequestHandler } from 'express';
import { requirePermission } from '../middleware/permissionMiddleware.js';
import {
  createCarbonRecord,
  createEnvironmentalMetric,
  createEsgIncident,
  createEsgKpi,
  createEsgReport,
  createEsgRisk,
  createEsgTarget,
  createGovernanceMetric,
  createSocialMetric,
  createSupplierEsgRecord,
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
import { assertWorkspaceLinks, WorkspaceLinkValidationError } from '../services/workspaceLinkValidation.js';

const router = Router();

const validateEntry = (path: string): RequestHandler => (req, res, next) => {
  const errors = validateEsgInput(path, req.body || {});
  if (!errors.length) return next();
  return res.status(400).json({ data: null, error: { code: 'ESG_INPUT_INVALID', message: errors.join('; ') } });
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

export default router;
