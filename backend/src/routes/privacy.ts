import { Router } from 'express';
import { requirePermission } from '../middleware/permissionMiddleware.js';
import {
  createConsentRecord,
  decideConsentRecord,
  listConsentDecisionEvents,
  createDataDiscoveryRecord,
  transitionDataDiscoveryRecord,
  listDataDiscoveryLifecycleEvents,
  createDataGovernanceRecord,
  transitionDataGovernanceRecord,
  listDataGovernanceLifecycleEvents,
  createDataInventoryRecord,
  getDataInventoryRecord,
  getDataClassificationHistory,
  reviseDataClassification,
  createDataLineageRecord,
  reviewDataLineageRecord,
  listDataLineageReviewEvents,
  createDataQualityRecord,
  transitionDataQualityRecord,
  listDataQualityLifecycleEvents,
  createDpiaRecord,
  createDsarRecord,
  createPrivacyAuditRecord,
  transitionPrivacyAuditRecord,
  listPrivacyAuditLifecycleEvents,
  createPrivacyBreachRecord,
  listPrivacyBreachLifecycleEvents,
  createPrivacyRiskRecord,
  transitionPrivacyRiskRecord,
  listPrivacyRiskLifecycleEvents,
  createRetentionRecord,
  decideRetentionRecord,
  listRetentionDecisionEvents,
  createRopaRecord,
  transitionRopaRecord,
  listRopaLifecycleEvents,
  createThirdPartyPrivacyRecord,
  listThirdPartyPrivacyAssessmentEvents,
  createTransferRecord,
  decidePrivacyTransfer,
  listPrivacyTransferDecisionEvents,
  decideDpia,
  getDpiaById,
  getDpiaHistory,
  listDsarLifecycleEvents,
  getPrivacyState,
  submitDpia,
  transitionDsarRecord,
  transitionPrivacyBreachRecord,
  transitionThirdPartyPrivacyAssessment,
  recordPrivacyComplianceAssessment,
  listPrivacyComplianceAssessmentEvents,
  listPrivacyFrameworkCatalog,
  adoptPrivacyFramework,
  decidePrivacyFramework,
  listPrivacyFrameworkEvents,
} from '../repositories/privacyRepo.js';
import { generatePrivacyGovernedReport } from '../services/reportingCenterService.js';
import { buildActivityFromRequest, recordActivity } from '../services/activityLedger/activityLedger.js';
import { PrivacyAuditValidationError } from '../services/privacyAuditRules.js';
import { PrivacyBreachValidationError } from '../services/privacyBreachRules.js';
import { PrivacyInventoryValidationError } from '../services/privacyClassificationRules.js';
import { PrivacyConsentValidationError, type PrivacyConsentDecisionAction } from '../services/privacyConsentRules.js';
import { PrivacyDiscoveryValidationError } from '../services/privacyDiscoveryRules.js';
import type { PrivacyDiscoveryAction } from '../services/privacyDiscoveryRules.js';
import { PrivacyDsarValidationError } from '../services/privacyDsarRules.js';
import { PrivacyGovernanceValidationError, type PrivacyGovernanceAction } from '../services/privacyGovernanceRules.js';
import { PrivacyLineageValidationError } from '../services/privacyLineageRules.js';
import { PrivacyQualityValidationError, type PrivacyQualityAction } from '../services/privacyQualityRules.js';
import { buildPrivacyReportSummary, PrivacyReportValidationError } from '../services/privacyReportRules.js';
import { PrivacyComplianceValidationError } from '../services/privacyComplianceRules.js';
import { PrivacyFrameworkValidationError, type PrivacyFrameworkAction } from '../services/privacyFrameworkRules.js';
import { PrivacyRiskValidationError } from '../services/privacyRiskRules.js';
import { PrivacyRopaValidationError, type PrivacyRopaAction } from '../services/privacyRopaRules.js';
import { PrivacyRetentionValidationError, type PrivacyRetentionAction } from '../services/privacyRetentionRules.js';
import { PrivacyThirdPartyValidationError } from '../services/privacyThirdPartyRules.js';
import { PrivacyTransferValidationError } from '../services/privacyTransferRules.js';
import { PrivacyTransferDecisionValidationError, type PrivacyTransferDecisionAction } from '../services/privacyTransferDecisionRules.js';
import { getWorkspaceId } from '../workspace.js';
import type { PrivacyReportType } from '../types/privacy.js';
import { assertWorkspaceLinks, WorkspaceLinkValidationError } from '../services/workspaceLinkValidation.js';
import { assertDpiaDecision, assertDpiaSubmission, PrivacyDpiaValidationError } from '../services/privacyDpiaRules.js';

const router = Router();
const PRIVACY_CLASSIFICATIONS = ['Public', 'Internal', 'Confidential', 'Restricted', 'Highly Restricted', 'Personal Data', 'Sensitive Personal Data', 'Special Category Data', 'Regulated Data', 'Protected Health Information', 'Payment Card Data'] as const;

router.get('/state', requirePermission('Reports', 'view'), async (req, res) => {
  try {
    const state = await getPrivacyState(getWorkspaceId(req));
    res.json({ data: state, error: null });
  } catch (error) {
    console.error('Privacy state error:', error);
    res.status(500).json({
      data: null,
      error: {
        code: 'PRIVACY_STATE_FAILED',
        message: error instanceof Error ? error.message : 'Failed to load privacy state',
      },
    });
  }
});

router.get('/framework-catalog', requirePermission('Policies', 'view'), async (_req, res) => {
  try { res.json({ data: await listPrivacyFrameworkCatalog(), error: null }); }
  catch { res.status(500).json({ data: null, error: { code: 'PRIVACY_FRAMEWORK_CATALOG_FAILED', message: 'Failed to load the canonical Privacy framework catalog' } }); }
});

router.post('/framework-adoptions', requirePermission('Policies', 'edit'), async (req, res) => {
  try {
    const record = await adoptPrivacyFramework(getWorkspaceId(req), req.authUser!.userId, req.body?.code, req.body?.rationale);
    await recordActivity(buildActivityFromRequest(req, { action: 'Privacy framework adoption drafted', category: 'policy', targetType: 'privacy_framework', targetId: record.id, targetName: record.name, newValue: record, outcome: 'success', severity: 'low', notes: 'Canonical Privacy framework adoption recorded as planned pending independent approval.' }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof PrivacyFrameworkValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_FRAMEWORK_ADOPTION_FAILED', message: validation ? error.message : 'Failed to adopt Privacy framework' } });
  }
});

router.post('/framework-adoptions/:id/decision', requirePermission('Policies', 'approve'), async (req, res) => {
  try {
    const record = await decidePrivacyFramework(getWorkspaceId(req), req.params.id, req.authUser!.userId, req.body?.action as PrivacyFrameworkAction, req.body?.rationale);
    await recordActivity(buildActivityFromRequest(req, { action: `Privacy framework ${req.body?.action} decision`, category: 'policy', targetType: 'privacy_framework', targetId: record.id, targetName: record.name, newValue: record, outcome: 'success', severity: req.body?.action === 'retire' ? 'medium' : 'low', notes: 'Independent workspace framework lifecycle decision recorded.' }));
    res.json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof PrivacyFrameworkValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_FRAMEWORK_DECISION_FAILED', message: validation ? error.message : 'Failed to decide Privacy framework lifecycle' } });
  }
});

router.get('/framework-adoptions/:id/history', requirePermission('Policies', 'view'), async (req, res) => {
  try { res.json({ data: await listPrivacyFrameworkEvents(getWorkspaceId(req), req.params.id), error: null }); }
  catch (error) {
    const validation = error instanceof PrivacyFrameworkValidationError;
    res.status(validation ? 404 : 500).json({ data: null, error: { code: validation ? 'PRIVACY_FRAMEWORK_NOT_FOUND' : 'PRIVACY_FRAMEWORK_HISTORY_FAILED', message: validation ? error.message : 'Failed to load Privacy framework history' } });
  }
});

router.post('/compliance-programs/assess', requirePermission('Reports', 'edit'), requirePermission('Evidence', 'view'), async (req, res) => {
  try {
    const record = await recordPrivacyComplianceAssessment(getWorkspaceId(req), req.authUser!.userId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Privacy compliance assessment recorded', category: 'report', targetType: 'privacy_compliance_program', targetId: record.id, targetName: record.frameworkName,
      newValue: record, outcome: 'success', severity: record.status === 'critical' ? 'high' : record.status === 'watch' ? 'medium' : 'low',
      notes: 'Human-reviewed framework assessment recorded with evidence references; this does not independently certify compliance.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof PrivacyComplianceValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_COMPLIANCE_ASSESSMENT_FAILED', message: validation ? error.message : 'Failed to record privacy compliance assessment' } });
  }
});

router.get('/compliance-programs/:id/history', requirePermission('Reports', 'view'), requirePermission('Evidence', 'view'), async (req, res) => {
  try { res.json({ data: await listPrivacyComplianceAssessmentEvents(getWorkspaceId(req), req.params.id), error: null }); }
  catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load privacy compliance assessment history';
    const unavailable = message === 'Privacy compliance program is unavailable in this workspace.';
    res.status(unavailable ? 404 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_COMPLIANCE_NOT_FOUND' : 'PRIVACY_COMPLIANCE_HISTORY_FAILED', message: unavailable ? message : 'Failed to load privacy compliance assessment history' } });
  }
});

router.post('/data-inventory', requirePermission('Reports', 'create'), async (req, res) => {
  try {
    const required = ['dataAssetId', 'dataAssetName', 'businessOwner', 'systemName', 'dataCategory', 'classification', 'retentionRequirement', 'legalBasis', 'classificationScope', 'classificationRationale'] as const;
    if (required.some((field) => !String(req.body?.[field] ?? '').trim())) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Asset ID, name, owner, system, data category, classification, retention requirement, legal basis, scope, and rationale are required.' } });
    if (!PRIVACY_CLASSIFICATIONS.includes(req.body.classification) || (req.body.status && req.body.status !== 'planned')) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Use a supported classification; new inventory records must begin planned.' } });
    const workspaceId = getWorkspaceId(req);
    await assertWorkspaceLinks(workspaceId, { policies: req.body?.linkedPolicyIds, controls: req.body?.linkedControlIds, evidence: req.body?.linkedEvidenceIds });
    const record = await createDataInventoryRecord(workspaceId, req.body || {}, req.authUser!.userId);
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Privacy data inventory record created',
      category: 'policy',
      targetType: 'privacy_data_inventory',
      targetId: record.id,
      targetName: record.dataAssetName,
      newValue: record,
      outcome: 'success',
      severity: record.classificationRiskScore >= 75 ? 'high' : 'medium',
      notes: 'Data inventory and classification register updated.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const invalidLink = error instanceof WorkspaceLinkValidationError;
    const validation = error instanceof PrivacyInventoryValidationError;
    const status = invalidLink || validation ? 400 : 500;
    const code = invalidLink ? 'INVALID_WORKSPACE_LINK' : validation ? 'VALIDATION_ERROR' : 'PRIVACY_INVENTORY_CREATE_FAILED';
    res.status(status).json({ data: null, error: { code, message: invalidLink || validation ? error.message : 'Failed to create data inventory record' } });
  }
});

router.get('/data-inventory/:id/classification-history', requirePermission('Reports', 'view'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const record = await getDataInventoryRecord(workspaceId, req.params.id);
    if (!record) return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: 'Data inventory record not found' } });
    res.json({ data: await getDataClassificationHistory(workspaceId, req.params.id), error: null });
  } catch (error) {
    res.status(500).json({ data: null, error: { code: 'PRIVACY_CLASSIFICATION_HISTORY_FAILED', message: error instanceof Error ? error.message : 'Failed to load classification history' } });
  }
});

router.patch('/data-inventory/:id/classification', requirePermission('Reports', 'edit'), async (req, res) => {
  try {
    const required = ['businessOwner', 'sensitivityLevel', 'classification', 'status', 'classificationScope', 'classificationRationale'] as const;
    if (required.some((field) => !String(req.body?.[field] ?? '').trim())) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Owner, sensitivity, classification, lifecycle, scope, and rationale are required.' } });
    if (!PRIVACY_CLASSIFICATIONS.includes(req.body.classification)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Use a supported privacy classification.' } });
    if (!['planned', 'in_progress', 'complete'].includes(req.body.status)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Classification lifecycle must be planned, in progress, or complete.' } });
    const workspaceId = getWorkspaceId(req);
    await assertWorkspaceLinks(workspaceId, { policies: req.body?.linkedPolicyIds, controls: req.body?.linkedControlIds, evidence: req.body?.linkedEvidenceIds });
    const previous = await getDataInventoryRecord(workspaceId, req.params.id);
    if (!previous) return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: 'Data inventory record not found' } });
    const record = await reviseDataClassification(workspaceId, req.params.id, req.body, req.authUser!.userId);
    if (!record) return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: 'Data inventory record no longer exists' } });
    await recordActivity(buildActivityFromRequest(req, { action: 'Privacy data classification revised', category: 'policy', targetType: 'privacy_data_inventory', targetId: record.id, targetName: record.dataAssetName, previousValue: previous, newValue: record, outcome: 'success', severity: record.classificationRiskScore >= 75 ? 'high' : 'medium', notes: 'Classification scope, rationale, lifecycle and validated relationships updated.' }));
    res.json({ data: record, error: null });
  } catch (error) {
    const invalidLink = error instanceof WorkspaceLinkValidationError;
    const validation = error instanceof PrivacyInventoryValidationError;
    const invalidTransition = (error as { code?: string })?.code === 'INVALID_CLASSIFICATION_TRANSITION';
    const status = invalidLink || validation ? 400 : invalidTransition ? 409 : 500;
    const code = invalidLink ? 'INVALID_WORKSPACE_LINK' : validation ? 'VALIDATION_ERROR' : invalidTransition ? 'INVALID_CLASSIFICATION_TRANSITION' : 'PRIVACY_CLASSIFICATION_UPDATE_FAILED';
    res.status(status).json({ data: null, error: { code, message: error instanceof Error ? error.message : 'Failed to revise classification' } });
  }
});

router.post('/ropa', requirePermission('Reports', 'create'), async (req, res) => {
  try {
    const required = ['processingActivity', 'purpose', 'legalBasis', 'retentionPeriod'] as const;
    if (required.some((field) => !String(req.body?.[field] ?? '').trim())) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Processing activity, purpose, legal basis, and retention period are required.' } });
    const record = await createRopaRecord(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'RoPA record created',
      category: 'policy',
      targetType: 'privacy_ropa',
      targetId: record.id,
      targetName: record.processingActivity,
      newValue: record,
      outcome: 'success',
      severity: 'medium',
      notes: 'Processing activity register updated.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof PrivacyRopaValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_ROPA_CREATE_FAILED', message: validation ? error.message : 'Failed to create RoPA record' } });
  }
});

router.get('/ropa/:id/history', requirePermission('Reports', 'view'), async (req, res) => {
  try { res.json({ data: await listRopaLifecycleEvents(getWorkspaceId(req), req.params.id), error: null }); }
  catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load RoPA review history';
    const unavailable = message === 'RoPA record is unavailable in this workspace.';
    res.status(unavailable ? 404 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_ROPA_NOT_FOUND' : 'PRIVACY_ROPA_HISTORY_FAILED', message: unavailable ? message : 'Failed to load RoPA review history' } });
  }
});

router.post('/ropa/:id/transition', requirePermission('Reports', 'edit'), async (req, res) => {
  try {
    const allowed: PrivacyRopaAction[] = ['start', 'complete'];
    if (!allowed.includes(req.body?.action)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Unsupported RoPA review transition.' } });
    const record = await transitionRopaRecord(getWorkspaceId(req), req.params.id, req.body.action, req.authUser!.userId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'RoPA review updated', category: 'policy', targetType: 'privacy_ropa', targetId: record.id, targetName: record.processingActivity,
      newValue: record, outcome: 'success', severity: 'medium',
      notes: 'Human-reviewed processing activity status recorded. Completion records evidence references but does not independently verify legal compliance.',
    }));
    res.json({ data: record, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update RoPA review';
    const unavailable = message === 'RoPA record is unavailable in this workspace.';
    const validation = error instanceof PrivacyRopaValidationError;
    res.status(unavailable ? 404 : validation ? 400 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_ROPA_NOT_FOUND' : validation ? 'VALIDATION_ERROR' : 'PRIVACY_ROPA_TRANSITION_FAILED', message: unavailable || validation ? message : 'Failed to update RoPA review' } });
  }
});

router.post('/dpias', requirePermission('Risks', 'create'), async (req, res) => {
  try {
    if (!req.body?.assessmentName || !req.body?.owner || !req.body?.purpose) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'assessmentName, owner, and purpose are required.' } });
    const workspaceId = getWorkspaceId(req);
    await assertWorkspaceLinks(workspaceId, {
      risks: req.body?.linkedRiskIds,
      controls: req.body?.linkedControlIds,
      assets: req.body?.linkedAssetIds,
      aiSystems: req.body?.linkedAiSystemIds,
      vendors: req.body?.linkedVendorIds,
      evidence: req.body?.linkedEvidenceIds,
    });
    const record = await createDpiaRecord(workspaceId, req.body || {}, req.authUser!.userId);
    await recordActivity(buildActivityFromRequest(req, {
      action: 'DPIA created',
      category: 'risk',
      targetType: 'privacy_dpia',
      targetId: record.id,
      targetName: record.assessmentName,
      newValue: record,
      outcome: 'success',
      severity: record.riskRating === 'critical' ? 'critical' : record.riskRating === 'high' ? 'high' : 'medium',
      notes: 'Privacy impact assessment added to the privacy command center.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    if (error instanceof WorkspaceLinkValidationError) {
      return res.status(400).json({ data: null, error: { code: 'INVALID_LINK_TARGET', message: error.message } });
    }
    const validation = error instanceof PrivacyDpiaValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_DPIA_CREATE_FAILED', message: validation ? error.message : 'Failed to create DPIA' } });
  }
});

router.get('/dpias/:id/history', requirePermission('Risks', 'view'), async (req, res) => {
  res.json({ data: await getDpiaHistory(getWorkspaceId(req), req.params.id), error: null });
});

router.post('/dpias/:id/submit', requirePermission('Risks', 'edit'), async (req, res) => {
  const workspaceId = getWorkspaceId(req);
  const current = await getDpiaById(workspaceId, req.params.id);
  if (!current) return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: 'DPIA not found.' } });
  try {
    assertDpiaSubmission(current.approvalStatus, current.linkedEvidenceIds);
    const data = await submitDpia(workspaceId, current.id, req.authUser!.userId);
    await recordActivity(buildActivityFromRequest(req, { action: 'DPIA submitted', category: 'risk', targetType: 'privacy_dpia', targetId: current.id, targetName: current.assessmentName, previousValue: current.approvalStatus, newValue: 'in_review', outcome: 'success', severity: 'medium', notes: 'DPIA submitted for independent review.' }));
    return res.json({ data, error: null });
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'DPIA_SUBMIT_FAILED';
    return res.status(409).json({ data: null, error: { code, message: error instanceof Error ? error.message : 'Unable to submit DPIA.' } });
  }
});

router.post('/dpias/:id/decision', requirePermission('Risks', 'approve'), async (req, res) => {
  const decision = req.body?.decision;
  if (decision !== 'approved' && decision !== 'rejected') return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Decision must be approved or rejected.' } });
  const workspaceId = getWorkspaceId(req);
  const current = await getDpiaById(workspaceId, req.params.id);
  if (!current) return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: 'DPIA not found.' } });
  try {
    assertDpiaDecision(current.approvalStatus, current.createdBy, req.authUser!.userId);
    const data = await decideDpia(workspaceId, current.id, req.authUser!.userId, decision, req.body?.notes);
    if (!data) return res.status(409).json({ data: null, error: { code: 'DPIA_STATE_CHANGED', message: 'The DPIA state changed before the decision could be recorded.' } });
    await recordActivity(buildActivityFromRequest(req, { action: `DPIA ${decision}`, category: 'risk', targetType: 'privacy_dpia', targetId: current.id, targetName: current.assessmentName, previousValue: current.approvalStatus, newValue: decision, outcome: 'success', severity: decision === 'rejected' ? 'high' : 'medium', notes: req.body?.notes || 'Independent DPIA decision recorded.' }));
    return res.json({ data, error: null });
  } catch (error) {
    const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : 'DPIA_DECISION_FAILED';
    return res.status(code === 'SELF_APPROVAL' || code === 'INVALID_TRANSITION' ? 409 : 500).json({ data: null, error: { code, message: error instanceof Error ? error.message : 'Unable to decide DPIA.' } });
  }
});

router.post('/risks', requirePermission('Risks', 'create'), async (req, res) => {
  try {
    const required = ['title', 'category', 'severity', 'owner', 'mitigation'] as const;
    if (required.some((field) => !String(req.body?.[field] ?? '').trim())) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Risk title, category, severity, owner, and proposed mitigation are required.' } });
    if (!['unauthorized_access', 'data_leakage', 'consent_violation', 'retention_failure', 'cross_border', 'third_party', 'ai_privacy', 'regulatory', 'data_accuracy', 'complaint'].includes(req.body.category) || !['low', 'medium', 'high', 'critical'].includes(req.body.severity)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Privacy risk category and severity must be valid.' } });
    if (req.body.status !== 'identified' || req.body.riskScore !== 0 || req.body.linkedEnterpriseRiskId) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'New privacy risks must begin identified, unscored, and without an inferred enterprise-risk link.' } });
    const workspaceId = getWorkspaceId(req);
    await assertWorkspaceLinks(workspaceId, {
      risks: req.body?.linkedEnterpriseRiskId ? [req.body.linkedEnterpriseRiskId] : undefined,
    });
    const record = await createPrivacyRiskRecord(workspaceId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Privacy risk created',
      category: 'risk',
      targetType: 'privacy_risk',
      targetId: record.id,
      targetName: record.title,
      newValue: record,
      outcome: 'success',
      severity: record.severity === 'critical' ? 'critical' : record.severity === 'high' ? 'high' : 'medium',
      notes: 'Privacy risk identified with proposed mitigation; scoring, treatment completion and enterprise linkage remain unverified.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    if (error instanceof WorkspaceLinkValidationError) {
      return res.status(400).json({ data: null, error: { code: 'INVALID_LINK_TARGET', message: error.message } });
    }
    const validation = error instanceof PrivacyRiskValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_RISK_CREATE_FAILED', message: validation ? error.message : 'Failed to create privacy risk' } });
  }
});

router.get('/risks/:id/history', requirePermission('Risks', 'view'), async (req, res) => {
  try { res.json({ data: await listPrivacyRiskLifecycleEvents(getWorkspaceId(req), req.params.id), error: null }); }
  catch (error) { const message = error instanceof Error ? error.message : 'Failed to load privacy risk history'; const unavailable = message === 'Privacy risk is unavailable in this workspace.'; res.status(unavailable ? 404 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_RISK_NOT_FOUND' : 'PRIVACY_RISK_HISTORY_FAILED', message: unavailable ? message : 'Failed to load privacy risk history' } }); }
});

router.post('/risks/:id/transition', requirePermission('Risks', 'edit'), async (req, res) => {
  try {
    if (!['assess','mitigate','accept','close'].includes(req.body?.action)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Unsupported privacy risk action.' } });
    const workspaceId = getWorkspaceId(req);
    await assertWorkspaceLinks(workspaceId, { risks: req.body?.linkedEnterpriseRiskId ? [req.body.linkedEnterpriseRiskId] : undefined });
    const record = await transitionPrivacyRiskRecord(workspaceId, req.params.id, req.body.action, req.authUser!.userId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, { action: 'Privacy risk decision recorded', category: 'risk', targetType: 'privacy_risk', targetId: record.id, targetName: record.title, newValue: record, outcome: 'success', severity: record.severity === 'critical' ? 'critical' : record.severity === 'high' ? 'high' : 'medium', notes: 'Reviewed privacy risk assessment, treatment and optional canonical Risk linkage recorded; no relationship was inferred.' }));
    res.json({ data: record, error: null });
  } catch (error) { const message = error instanceof Error ? error.message : 'Failed to transition privacy risk'; const unavailable = message === 'Privacy risk is unavailable in this workspace.'; const validation = error instanceof PrivacyRiskValidationError || error instanceof WorkspaceLinkValidationError; res.status(unavailable ? 404 : validation ? 400 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_RISK_NOT_FOUND' : validation ? 'VALIDATION_ERROR' : 'PRIVACY_RISK_TRANSITION_FAILED', message: unavailable || validation ? message : 'Failed to transition privacy risk' } }); }
});

router.post('/consents', requirePermission('Users', 'edit'), async (req, res) => {
  try {
    const required = ['consentType', 'purpose', 'dataSubject', 'collectionMethod', 'dateCollected', 'evidence'] as const;
    if (required.some((field) => !String(req.body?.[field] ?? '').trim())) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Consent type, purpose, data subject, collection method, collection date, and evidence reference are required.' } });
    if (Number.isNaN(Date.parse(req.body.dateCollected)) || (req.body.expirationDate && Number.isNaN(Date.parse(req.body.expirationDate)))) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Consent dates must be valid.' } });
    if (req.body.status !== 'granted') return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'New consent records must begin in granted status.' } });
    if (req.body.consentHistory && (!Array.isArray(req.body.consentHistory) || req.body.consentHistory.length > 0)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Consent history is system-managed and must be empty at intake.' } });
    const record = await createConsentRecord(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Consent record updated',
      category: 'auth',
      targetType: 'privacy_consent',
      targetId: record.id,
      targetName: `${record.dataSubject} ${record.purpose}`,
      newValue: record,
      outcome: 'success',
      severity: 'medium',
      notes: 'Consent register entry recorded from supplied facts and evidence reference; validity was not independently verified.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof PrivacyConsentValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_CONSENT_CREATE_FAILED', message: validation ? error.message : 'Failed to create consent record' } });
  }
});

router.get('/consents/:id/history', requirePermission('Users', 'view'), async (req, res) => {
  try {
    if (!String(req.params.id || '').trim() || req.params.id.length > 200) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A valid consent identifier is required.' } });
    const data = await listConsentDecisionEvents(getWorkspaceId(req), req.params.id);
    res.json({ data, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load consent history';
    const unavailable = message === 'Consent record is unavailable in this workspace.';
    res.status(unavailable ? 404 : 500).json({ data: null, error: { code: unavailable ? 'CONSENT_NOT_FOUND' : 'PRIVACY_CONSENT_HISTORY_FAILED', message: unavailable ? message : 'Failed to load consent history' } });
  }
});

router.post('/consents/:id/withdraw', requirePermission('Users', 'edit'), async (req, res) => {
  try {
    if (!String(req.params.id || '').trim() || req.params.id.length > 200) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A valid consent identifier is required.' } });
    const record = await decideConsentRecord(getWorkspaceId(req), req.params.id, 'withdraw', req.authUser!.userId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, { action: 'Consent withdrawn', category: 'auth', targetType: 'privacy_consent', targetId: record.id, targetName: `${record.dataSubject} ${record.purpose}`, newValue: record, outcome: 'success', severity: 'medium', notes: 'Reviewed consent withdrawal and evidence references recorded; LAFLO did not independently verify the data subject instruction.' }));
    res.json({ data: record, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to record consent withdrawal';
    const unavailable = message === 'Consent record is unavailable in this workspace.';
    const validation = error instanceof PrivacyConsentValidationError;
    res.status(unavailable ? 404 : validation ? 400 : 500).json({ data: null, error: { code: unavailable ? 'CONSENT_NOT_FOUND' : validation ? 'VALIDATION_ERROR' : 'PRIVACY_CONSENT_DECISION_FAILED', message: unavailable || validation ? message : 'Failed to record consent withdrawal' } });
  }
});

router.post('/consents/:id/decision', requirePermission('Users', 'edit'), async (req, res) => {
  try {
    if (!String(req.params.id || '').trim() || req.params.id.length > 200) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A valid consent identifier is required.' } });
    const action = req.body?.action as PrivacyConsentDecisionAction;
    if (action !== 'renew' && action !== 'withdraw') return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Consent action must be renew or withdraw.' } });
    const record = await decideConsentRecord(getWorkspaceId(req), req.params.id, action, req.authUser!.userId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: action === 'withdraw' ? 'Consent withdrawn' : 'Consent renewed',
      category: 'auth',
      targetType: 'privacy_consent',
      targetId: record.id,
      targetName: `${record.dataSubject} ${record.purpose}`,
      newValue: record,
      outcome: 'success',
      severity: 'medium',
      notes: 'Reviewed consent decision and evidence references recorded; LAFLO did not independently verify the data subject instruction.',
    }));
    res.json({ data: record, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to record consent decision';
    const unavailable = message === 'Consent record is unavailable in this workspace.';
    const validation = error instanceof PrivacyConsentValidationError;
    res.status(unavailable ? 404 : validation ? 400 : 500).json({ data: null, error: { code: unavailable ? 'CONSENT_NOT_FOUND' : validation ? 'VALIDATION_ERROR' : 'PRIVACY_CONSENT_DECISION_FAILED', message: unavailable || validation ? message : 'Failed to record consent decision' } });
  }
});

router.post('/dsars', requirePermission('Users', 'edit'), async (req, res) => {
  try {
    const required = ['requestId', 'requestType', 'dataSubject', 'owner', 'dueDate'] as const;
    if (required.some((field) => !String(req.body?.[field] ?? '').trim())) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Request ID, request type, data subject, owner, and due date are required.' } });
    const validRequestTypes = ['access', 'correction', 'deletion', 'portability', 'restriction', 'objection'];
    if (!validRequestTypes.includes(req.body.requestType)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Unsupported DSAR request type.' } });
    if (Number.isNaN(Date.parse(req.body.dueDate))) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A valid DSAR due date is required.' } });
    if (req.body.status !== 'submitted' || req.body.completionDate || Object.hasOwn(req.body, 'slaCompliant')) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'New DSARs must begin submitted without a completion date or caller-assessed SLA outcome.' } });
    const record = await createDsarRecord(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'DSAR created',
      category: 'user',
      targetType: 'privacy_dsar',
      targetId: record.id,
      targetName: record.requestId,
      newValue: record,
      outcome: 'success',
      severity: record.status === 'overdue' ? 'high' : 'medium',
      notes: 'Data subject request queue updated.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof PrivacyDsarValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_DSAR_CREATE_FAILED', message: validation ? error.message : 'Failed to create DSAR' } });
  }
});

router.get('/dsars/:id/history', requirePermission('Users', 'view'), async (req, res) => {
  try {
    if (!String(req.params.id || '').trim() || req.params.id.length > 200) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A valid DSAR identifier is required.' } });
    const data = await listDsarLifecycleEvents(getWorkspaceId(req), req.params.id);
    res.json({ data, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load DSAR history';
    const unavailable = message === 'DSAR is unavailable in this workspace.';
    res.status(unavailable ? 404 : 500).json({ data: null, error: { code: unavailable ? 'DSAR_NOT_FOUND' : 'PRIVACY_DSAR_HISTORY_FAILED', message: unavailable ? message : 'Failed to load DSAR history' } });
  }
});

router.post('/dsars/:id/transition', requirePermission('Users', 'edit'), async (req, res) => {
  try {
    if (!String(req.params.id || '').trim() || req.params.id.length > 200) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A valid DSAR identifier is required.' } });
    const action = req.body?.action;
    if (action !== 'start' && action !== 'complete' && action !== 'reject') return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'DSAR action must be start, complete, or reject.' } });
    const record = await transitionDsarRecord(getWorkspaceId(req), req.params.id, action, req.body?.evidence, req.authUser!.userId, req.body?.rationale);
    await recordActivity(buildActivityFromRequest(req, {
      action: action === 'complete' ? 'DSAR completed' : action === 'reject' ? 'DSAR rejected' : 'DSAR started',
      category: 'user',
      targetType: 'privacy_dsar',
      targetId: record.id,
      targetName: record.requestId,
      newValue: record,
      outcome: 'success',
      severity: action === 'complete' && !record.slaCompliant ? 'high' : action === 'reject' ? 'high' : 'medium',
      notes: action === 'complete' ? 'DSAR completion recorded with reviewed evidence references.' : action === 'reject' ? 'DSAR rejection recorded with reviewed rationale and actor provenance.' : 'DSAR work moved into progress.',
    }));
    res.json({ data: record, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to transition DSAR';
    const unavailable = message === 'DSAR is unavailable in this workspace.';
    const validation = error instanceof PrivacyDsarValidationError || message.includes('DSAR') || message.includes('Evidence reference') || message.includes('Completion requires') || message.includes('Rejection rationale');
    res.status(unavailable ? 404 : validation ? 400 : 500).json({ data: null, error: { code: unavailable ? 'DSAR_NOT_FOUND' : validation ? 'VALIDATION_ERROR' : 'PRIVACY_DSAR_TRANSITION_FAILED', message: unavailable || validation ? message : 'Failed to transition DSAR' } });
  }
});

router.post('/breaches', requirePermission('Audits', 'create'), async (req, res) => {
  try {
    const required = ['breachType', 'discoveryDate', 'rootCause', 'riskLevel', 'remediation'] as const;
    if (required.some((field) => !String(req.body?.[field] ?? '').trim())) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Breach type, discovery date, root cause, risk level, and remediation plan are required.' } });
    if (Number.isNaN(Date.parse(req.body.discoveryDate))) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A valid discovery date is required.' } });
    if (![req.body.affectedRecords, req.body.affectedIndividuals].every((value) => Number.isInteger(Number(value)) && Number(value) >= 0)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Affected counts must be non-negative whole numbers.' } });
    if (!['low', 'medium', 'high', 'critical'].includes(req.body.riskLevel)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Unsupported breach risk level.' } });
    if (![req.body.regulatorNotificationStatus, req.body.customerNotificationStatus].every((value) => value === 'required' || value === 'not_required')) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Notification status must be required or not_required at intake.' } });
    const record = await createPrivacyBreachRecord(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Privacy breach logged',
      category: 'issue',
      targetType: 'privacy_breach',
      targetId: record.id,
      targetName: record.breachType,
      newValue: record,
      outcome: 'success',
      severity: record.riskLevel === 'critical' ? 'critical' : record.riskLevel === 'high' ? 'high' : 'medium',
      notes: record.remediation,
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof PrivacyBreachValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_BREACH_CREATE_FAILED', message: validation ? error.message : 'Failed to create breach record' } });
  }
});

router.get('/breaches/:id/history', requirePermission('Audits', 'view'), async (req, res) => {
  try {
    if (!String(req.params.id || '').trim() || req.params.id.length > 200) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A valid privacy breach identifier is required.' } });
    const data = await listPrivacyBreachLifecycleEvents(getWorkspaceId(req), req.params.id);
    res.json({ data, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load privacy breach history';
    const unavailable = message === 'Privacy breach is unavailable in this workspace.';
    res.status(unavailable ? 404 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_BREACH_NOT_FOUND' : 'PRIVACY_BREACH_HISTORY_FAILED', message: unavailable ? message : 'Failed to load privacy breach history' } });
  }
});

router.post('/breaches/:id/transition', requirePermission('Audits', 'edit'), async (req, res) => {
  try {
    if (!String(req.params.id || '').trim() || req.params.id.length > 200) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A valid privacy breach identifier is required.' } });
    const action = req.body?.action;
    if (action !== 'investigate' && action !== 'remediate' && action !== 'close') return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Privacy breach action must be investigate, remediate, or close.' } });
    const record = await transitionPrivacyBreachRecord(getWorkspaceId(req), req.params.id, action, req.authUser!.userId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: action === 'close' ? 'Privacy breach closed' : action === 'remediate' ? 'Privacy breach remediation started' : 'Privacy breach investigation started',
      category: 'issue',
      targetType: 'privacy_breach',
      targetId: record.id,
      targetName: record.breachType,
      newValue: record,
      outcome: 'success',
      severity: record.riskLevel === 'critical' ? 'critical' : record.riskLevel === 'high' ? 'high' : 'medium',
      notes: 'Reviewed privacy breach lifecycle transition recorded; notification statuses are human-recorded facts, not delivery performed by LAFLO.',
    }));
    res.json({ data: record, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to transition privacy breach';
    const unavailable = message === 'Privacy breach is unavailable in this workspace.';
    const validation = error instanceof PrivacyBreachValidationError;
    res.status(unavailable ? 404 : validation ? 400 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_BREACH_NOT_FOUND' : validation ? 'VALIDATION_ERROR' : 'PRIVACY_BREACH_TRANSITION_FAILED', message: unavailable || validation ? message : 'Failed to transition privacy breach' } });
  }
});

router.post('/retention', requirePermission('Policies', 'edit'), async (req, res) => {
  try {
    const required = ['assetName', 'retentionPeriod', 'deletionSchedule', 'reviewDate'] as const;
    if (required.some((field) => !String(req.body?.[field] ?? '').trim())) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Asset name, retention period, deletion schedule, and review date are required.' } });
    if (Number.isNaN(Date.parse(req.body.reviewDate))) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A valid retention review date is required.' } });
    if (req.body.archiveStatus !== 'planned' || req.body.disposalStatus !== 'planned') return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'New retention schedules must begin in planned archive and disposal states.' } });
    const record = await createRetentionRecord(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Retention record updated',
      category: 'policy',
      targetType: 'privacy_retention',
      targetId: record.id,
      targetName: record.assetName,
      newValue: record,
      outcome: 'success',
      severity: record.violationStatus === 'critical' ? 'high' : 'medium',
      notes: 'Data retention schedule updated.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof PrivacyRetentionValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_RETENTION_CREATE_FAILED', message: validation ? error.message : 'Failed to create retention record' } });
  }
});

router.get('/retention/:id/history', requirePermission('Policies', 'view'), async (req, res) => {
  try { res.json({ data: await listRetentionDecisionEvents(getWorkspaceId(req), req.params.id), error: null }); }
  catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load retention decision history';
    const unavailable = message === 'Retention schedule is unavailable in this workspace.';
    res.status(unavailable ? 404 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_RETENTION_NOT_FOUND' : 'PRIVACY_RETENTION_HISTORY_FAILED', message: unavailable ? message : 'Failed to load retention decision history' } });
  }
});

router.post('/retention/:id/decision', requirePermission('Policies', 'edit'), async (req, res) => {
  try {
    const allowed: PrivacyRetentionAction[] = ['place_hold', 'release_hold', 'record_archive', 'record_disposal', 'record_violation', 'resolve_violation'];
    if (!allowed.includes(req.body?.action)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Unsupported retention decision.' } });
    const record = await decideRetentionRecord(getWorkspaceId(req), req.params.id, req.body.action, req.authUser!.userId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, { action: 'Privacy retention decision recorded', category: 'policy', targetType: 'privacy_retention', targetId: record.id, targetName: record.assetName, newValue: record, outcome: 'success', severity: record.violationStatus === 'critical' ? 'high' : 'medium', notes: 'Reviewed retention decision recorded; LAFLO did not execute external archival or deletion.' }));
    res.json({ data: record, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to record retention decision';
    const unavailable = message === 'Retention schedule is unavailable in this workspace.';
    const validation = error instanceof PrivacyRetentionValidationError;
    res.status(unavailable ? 404 : validation ? 400 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_RETENTION_NOT_FOUND' : validation ? 'VALIDATION_ERROR' : 'PRIVACY_RETENTION_DECISION_FAILED', message: unavailable || validation ? message : 'Failed to record retention decision' } });
  }
});

router.post('/transfers', requirePermission('Vendors', 'assign'), async (req, res) => {
  try {
    const required = ['transferName', 'transferType', 'transferMechanism', 'jurisdiction', 'transferRiskRating', 'reviewDate'] as const;
    if (required.some((field) => !String(req.body?.[field] ?? '').trim())) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Transfer name, type, mechanism, jurisdiction, risk rating, and review date are required.' } });
    if (!['cross_border', 'international'].includes(req.body.transferType)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Unsupported transfer type.' } });
    if (!['low', 'medium', 'high', 'critical'].includes(req.body.transferRiskRating)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Unsupported transfer risk rating.' } });
    if (Number.isNaN(Date.parse(req.body.reviewDate))) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A valid transfer review date is required.' } });
    if (typeof req.body.sccInPlace !== 'boolean' || typeof req.body.bcrInPlace !== 'boolean') return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Transfer safeguard indicators must be explicit boolean values.' } });
    const record = await createTransferRecord(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Data transfer recorded',
      category: 'vendor',
      targetType: 'privacy_transfer',
      targetId: record.id,
      targetName: record.transferName,
      newValue: record,
      outcome: 'success',
      severity: record.transferRiskRating === 'critical' ? 'critical' : record.transferRiskRating === 'high' ? 'high' : 'medium',
      notes: 'Cross-border transfer register updated.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof PrivacyTransferValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_TRANSFER_CREATE_FAILED', message: validation ? error.message : 'Failed to create transfer record' } });
  }
});

router.get('/transfers/:id/history', requirePermission('Vendors', 'view'), async (req, res) => {
  try { res.json({ data: await listPrivacyTransferDecisionEvents(getWorkspaceId(req), req.params.id), error: null }); }
  catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load transfer decision history';
    const unavailable = message === 'Privacy transfer is unavailable in this workspace.';
    res.status(unavailable ? 404 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_TRANSFER_NOT_FOUND' : 'PRIVACY_TRANSFER_HISTORY_FAILED', message: unavailable ? message : 'Failed to load transfer decision history' } });
  }
});

router.post('/transfers/:id/decision', requirePermission('Vendors', 'approve'), async (req, res) => {
  try {
    const allowed: PrivacyTransferDecisionAction[] = ['approve', 'reject'];
    if (!allowed.includes(req.body?.action)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Unsupported transfer review decision.' } });
    const record = await decidePrivacyTransfer(getWorkspaceId(req), req.params.id, req.body.action, req.authUser!.userId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Privacy transfer review decision recorded', category: 'vendor', targetType: 'privacy_transfer', targetId: record.id, targetName: record.transferName,
      newValue: record, outcome: 'success', severity: record.reviewStatus === 'rejected' ? 'high' : 'medium',
      notes: 'Governance review recorded. This record does not itself establish legal adequacy or execute a transfer.',
    }));
    res.json({ data: record, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to record transfer review decision';
    const unavailable = message === 'Privacy transfer is unavailable in this workspace.';
    const validation = error instanceof PrivacyTransferDecisionValidationError;
    res.status(unavailable ? 404 : validation ? 400 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_TRANSFER_NOT_FOUND' : validation ? 'VALIDATION_ERROR' : 'PRIVACY_TRANSFER_DECISION_FAILED', message: unavailable || validation ? message : 'Failed to record transfer review decision' } });
  }
});

router.post('/third-parties', requirePermission('Vendors', 'assign'), async (req, res) => {
  try {
    if (!String(req.body?.vendorName ?? '').trim()) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Vendor or processor name is required.' } });
    if (!['processor', 'subprocessor', 'controller'].includes(req.body.role)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Unsupported third-party privacy role.' } });
    if (!['low', 'medium', 'high', 'critical'].includes(req.body.dataTransferRisk)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Unsupported data transfer risk rating.' } });
    if (req.body.privacyAssessmentStatus !== 'planned' || req.body.dpaStatus !== 'watch' || req.body.complianceRating !== 0 || req.body.privacyIncidentCount !== 0 || !Array.isArray(req.body.contractClauses) || req.body.contractClauses.length > 0) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'New processor records must begin unassessed without inferred clauses, incidents, or compliance results.' } });
    const record = await createThirdPartyPrivacyRecord(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Third-party privacy review created',
      category: 'vendor',
      targetType: 'privacy_third_party',
      targetId: record.id,
      targetName: record.vendorName,
      newValue: record,
      outcome: 'success',
      severity: record.dataTransferRisk === 'critical' ? 'critical' : record.dataTransferRisk === 'high' ? 'high' : 'medium',
      notes: 'Processor registered for privacy oversight; assessment, DPA and contractual assurance remain unverified.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof PrivacyThirdPartyValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_THIRD_PARTY_CREATE_FAILED', message: validation ? error.message : 'Failed to create third-party privacy record' } });
  }
});

router.get('/third-parties/:id/history', requirePermission('Vendors', 'view'), async (req, res) => {
  try {
    if (!String(req.params.id || '').trim() || req.params.id.length > 200) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A valid privacy processor identifier is required.' } });
    const data = await listThirdPartyPrivacyAssessmentEvents(getWorkspaceId(req), req.params.id);
    res.json({ data, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load processor assessment history';
    const unavailable = message === 'Privacy processor is unavailable in this workspace.';
    res.status(unavailable ? 404 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_PROCESSOR_NOT_FOUND' : 'PRIVACY_PROCESSOR_HISTORY_FAILED', message: unavailable ? message : 'Failed to load processor assessment history' } });
  }
});

router.post('/third-parties/:id/assessment', requirePermission('Vendors', 'assign'), async (req, res) => {
  try {
    if (!String(req.params.id || '').trim() || req.params.id.length > 200) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A valid privacy processor identifier is required.' } });
    const action = req.body?.action;
    if (action !== 'start' && action !== 'complete') return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Processor assessment action must be start or complete.' } });
    const record = await transitionThirdPartyPrivacyAssessment(getWorkspaceId(req), req.params.id, action, req.authUser!.userId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: action === 'complete' ? 'Privacy processor assessment completed' : 'Privacy processor assessment started',
      category: 'vendor',
      targetType: 'privacy_third_party',
      targetId: record.id,
      targetName: record.vendorName,
      newValue: record,
      outcome: 'success',
      severity: record.dpaStatus === 'critical' || record.dataTransferRisk === 'critical' ? 'critical' : record.dpaStatus === 'watch' || record.dataTransferRisk === 'high' ? 'high' : 'medium',
      notes: 'Reviewed processor assessment recorded with evidence references; this does not independently verify the processor or its contract.',
    }));
    res.json({ data: record, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to transition processor assessment';
    const unavailable = message === 'Privacy processor is unavailable in this workspace.';
    const validation = error instanceof PrivacyThirdPartyValidationError;
    res.status(unavailable ? 404 : validation ? 400 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_PROCESSOR_NOT_FOUND' : validation ? 'VALIDATION_ERROR' : 'PRIVACY_PROCESSOR_TRANSITION_FAILED', message: unavailable || validation ? message : 'Failed to transition processor assessment' } });
  }
});

router.post('/governance', requirePermission('Policies', 'edit'), async (req, res) => {
  try {
    const required = ['dataDomain', 'dataOwner', 'dataSteward', 'dataCustodian', 'lifecycleStage', 'glossaryTerm'] as const;
    if (required.some((field) => !String(req.body?.[field] ?? '').trim())) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Data domain, owner, steward, custodian, lifecycle stage, and glossary term are required.' } });
    if (req.body.status !== 'planned' || req.body.dataQualityScore !== 0) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'New governance records must begin planned with an unscored data quality result.' } });
    const record = await createDataGovernanceRecord(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Data governance record created',
      category: 'policy',
      targetType: 'privacy_data_governance',
      targetId: record.id,
      targetName: record.dataDomain,
      newValue: record,
      outcome: 'success',
      severity: 'medium',
      notes: 'Data ownership and stewardship recorded in planned status; quality was not assessed.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof PrivacyGovernanceValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_GOVERNANCE_CREATE_FAILED', message: validation ? error.message : 'Failed to create governance record' } });
  }
});

router.get('/governance/:id/history', requirePermission('Policies', 'view'), async (req, res) => {
  try { res.json({ data: await listDataGovernanceLifecycleEvents(getWorkspaceId(req), req.params.id), error: null }); }
  catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load governance review history';
    const unavailable = message === 'Data governance record is unavailable in this workspace.';
    res.status(unavailable ? 404 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_GOVERNANCE_NOT_FOUND' : 'PRIVACY_GOVERNANCE_HISTORY_FAILED', message: unavailable ? message : 'Failed to load governance review history' } });
  }
});

router.post('/governance/:id/transition', requirePermission('Policies', 'edit'), async (req, res) => {
  try {
    const allowed: PrivacyGovernanceAction[] = ['start', 'complete'];
    if (!allowed.includes(req.body?.action)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Unsupported governance review transition.' } });
    const record = await transitionDataGovernanceRecord(getWorkspaceId(req), req.params.id, req.body.action, req.authUser!.userId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Privacy data governance review updated', category: 'policy', targetType: 'privacy_data_governance', targetId: record.id, targetName: record.dataDomain,
      newValue: record, outcome: 'success', severity: 'medium',
      notes: 'Human-reviewed ownership and stewardship decision recorded. LAFLO did not verify employment, authority, or external data quality.',
    }));
    res.json({ data: record, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update governance review';
    const unavailable = message === 'Data governance record is unavailable in this workspace.';
    const validation = error instanceof PrivacyGovernanceValidationError;
    res.status(unavailable ? 404 : validation ? 400 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_GOVERNANCE_NOT_FOUND' : validation ? 'VALIDATION_ERROR' : 'PRIVACY_GOVERNANCE_TRANSITION_FAILED', message: unavailable || validation ? message : 'Failed to update governance review' } });
  }
});

router.post('/lineage', requirePermission('Policies', 'edit'), async (req, res) => {
  try {
    const required = ['lineageName', 'source', 'transformation', 'processing', 'storage', 'sharing', 'retention', 'disposal'] as const;
    if (required.some((field) => !String(req.body?.[field] ?? '').trim())) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Lineage name, source, transformation, processing, storage, sharing, retention, and disposal are required.' } });
    const record = await createDataLineageRecord(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Data lineage recorded',
      category: 'system',
      targetType: 'privacy_lineage',
      targetId: record.id,
      targetName: record.lineageName,
      newValue: record,
      outcome: 'success',
      severity: 'low',
      notes: 'Lineage and processing flow map updated.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof PrivacyLineageValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_LINEAGE_CREATE_FAILED', message: validation ? error.message : 'Failed to create lineage record' } });
  }
});

router.get('/lineage/:id/history', requirePermission('Policies', 'view'), async (req, res) => {
  try { res.json({ data: await listDataLineageReviewEvents(getWorkspaceId(req), req.params.id), error: null }); }
  catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load lineage review history';
    const unavailable = message === 'Data lineage record is unavailable in this workspace.';
    res.status(unavailable ? 404 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_LINEAGE_NOT_FOUND' : 'PRIVACY_LINEAGE_HISTORY_FAILED', message: unavailable ? message : 'Failed to load lineage review history' } });
  }
});

router.post('/lineage/:id/review', requirePermission('Policies', 'edit'), async (req, res) => {
  try {
    const record = await reviewDataLineageRecord(getWorkspaceId(req), req.params.id, req.authUser!.userId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Privacy data lineage reviewed', category: 'policy', targetType: 'privacy_lineage', targetId: record.id, targetName: record.lineageName,
      newValue: record, outcome: 'success', severity: 'medium',
      notes: 'Human-reviewed lineage context recorded. LAFLO did not observe, scan, or verify provider data movement.',
    }));
    res.json({ data: record, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to review lineage record';
    const unavailable = message === 'Data lineage record is unavailable in this workspace.';
    const validation = error instanceof PrivacyLineageValidationError;
    res.status(unavailable ? 404 : validation ? 400 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_LINEAGE_NOT_FOUND' : validation ? 'VALIDATION_ERROR' : 'PRIVACY_LINEAGE_REVIEW_FAILED', message: unavailable || validation ? message : 'Failed to review lineage record' } });
  }
});

router.post('/quality', requirePermission('Reports', 'edit'), async (req, res) => {
  try {
    if (!String(req.body?.datasetName ?? '').trim() || !String(req.body?.remediationAction ?? '').trim()) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Dataset name and remediation action are required.' } });
    if (Object.hasOwn(req.body, 'qualityScore') || req.body.status !== 'planned') return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'New quality records must begin planned with a server-derived aggregate score.' } });
    const record = await createDataQualityRecord(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Data quality record updated',
      category: 'system',
      targetType: 'privacy_quality',
      targetId: record.id,
      targetName: record.datasetName,
      newValue: record,
      outcome: 'success',
      severity: record.qualityScore < 60 ? 'high' : 'medium',
      notes: 'Data quality program baseline updated.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof Error && error.message.includes('data quality dimension');
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_QUALITY_CREATE_FAILED', message: error instanceof Error ? error.message : 'Failed to create data quality record' } });
  }
});

router.get('/quality/:id/history', requirePermission('Reports', 'view'), async (req, res) => {
  try { res.json({ data: await listDataQualityLifecycleEvents(getWorkspaceId(req), req.params.id), error: null }); }
  catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load data quality review history';
    const unavailable = message === 'Data quality assessment is unavailable in this workspace.';
    res.status(unavailable ? 404 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_QUALITY_NOT_FOUND' : 'PRIVACY_QUALITY_HISTORY_FAILED', message: unavailable ? message : 'Failed to load data quality review history' } });
  }
});

router.post('/quality/:id/transition', requirePermission('Reports', 'edit'), async (req, res) => {
  try {
    const allowed: PrivacyQualityAction[] = ['start', 'complete'];
    if (!allowed.includes(req.body?.action)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Unsupported data quality review transition.' } });
    const record = await transitionDataQualityRecord(getWorkspaceId(req), req.params.id, req.body.action, req.authUser!.userId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Privacy data quality review updated', category: 'system', targetType: 'privacy_quality', targetId: record.id, targetName: record.datasetName,
      newValue: record, outcome: 'success', severity: record.qualityScore < 60 ? 'high' : 'medium',
      notes: 'Human-reviewed quality assessment recorded. LAFLO did not perform automated measurement or remediation.',
    }));
    res.json({ data: record, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update data quality review';
    const unavailable = message === 'Data quality assessment is unavailable in this workspace.';
    const validation = error instanceof PrivacyQualityValidationError || message.includes('data quality dimension');
    res.status(unavailable ? 404 : validation ? 400 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_QUALITY_NOT_FOUND' : validation ? 'VALIDATION_ERROR' : 'PRIVACY_QUALITY_TRANSITION_FAILED', message: unavailable || validation ? message : 'Failed to update data quality review' } });
  }
});

router.post('/discovery', requirePermission('Reports', 'create'), async (req, res) => {
  try {
    if (!String(req.body?.repositoryName ?? '').trim() || !String(req.body?.owner ?? '').trim()) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Repository name, type, and owner are required.' } });
    if (!['application', 'database', 'cloud_service', 'file_repository'].includes(req.body.repositoryType)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Unsupported discovery repository type.' } });
    if (req.body.status !== 'planned' || !Array.isArray(req.body.piiLocations) || req.body.piiLocations.length > 0 || !Array.isArray(req.body.sensitiveDataLocations) || req.body.sensitiveDataLocations.length > 0 || !Array.isArray(req.body.dataFlowMapping) || req.body.dataFlowMapping.length > 0) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'New discovery scopes must begin planned without inferred locations or data flows.' } });
    const record = await createDataDiscoveryRecord(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Data discovery record created',
      category: 'system',
      targetType: 'privacy_discovery',
      targetId: record.id,
      targetName: record.repositoryName,
      newValue: record,
      outcome: 'success',
      severity: 'medium',
      notes: 'Discovery scope registered; no repository scan, locations, or data flows were inferred.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof PrivacyDiscoveryValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_DISCOVERY_CREATE_FAILED', message: validation ? error.message : 'Failed to create discovery record' } });
  }
});

router.get('/discovery/:id/history', requirePermission('Reports', 'view'), async (req, res) => {
  try { res.json({ data: await listDataDiscoveryLifecycleEvents(getWorkspaceId(req), req.params.id), error: null }); }
  catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load discovery review history';
    const unavailable = message === 'Discovery scope is unavailable in this workspace.';
    res.status(unavailable ? 404 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_DISCOVERY_NOT_FOUND' : 'PRIVACY_DISCOVERY_HISTORY_FAILED', message: unavailable ? message : 'Failed to load discovery review history' } });
  }
});

router.post('/discovery/:id/transition', requirePermission('Reports', 'edit'), async (req, res) => {
  try {
    const allowed: PrivacyDiscoveryAction[] = ['start', 'complete'];
    if (!allowed.includes(req.body?.action)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Unsupported discovery review transition.' } });
    const record = await transitionDataDiscoveryRecord(getWorkspaceId(req), req.params.id, req.body.action, req.authUser!.userId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Privacy discovery review updated', category: 'system', targetType: 'privacy_discovery', targetId: record.id, targetName: record.repositoryName,
      newValue: record, outcome: 'success', severity: 'medium',
      notes: 'Human-reviewed discovery scope updated. LAFLO did not perform or infer a repository scan.',
    }));
    res.json({ data: record, error: null });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update discovery review';
    const unavailable = message === 'Discovery scope is unavailable in this workspace.';
    const validation = error instanceof PrivacyDiscoveryValidationError;
    res.status(unavailable ? 404 : validation ? 400 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_DISCOVERY_NOT_FOUND' : validation ? 'VALIDATION_ERROR' : 'PRIVACY_DISCOVERY_TRANSITION_FAILED', message: unavailable || validation ? message : 'Failed to update discovery review' } });
  }
});

router.post('/audits', requirePermission('Audits', 'create'), async (req, res) => {
  try {
    const required = ['auditName', 'auditType', 'owner', 'dueDate'] as const;
    if (required.some((field) => !String(req.body?.[field] ?? '').trim())) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Audit name, type, owner, and due date are required.' } });
    if (!['privacy', 'dpia_review', 'regulatory', 'consent', 'retention', 'third_party'].includes(req.body.auditType) || Number.isNaN(Date.parse(req.body.dueDate))) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Audit type and due date must be valid.' } });
    if (req.body.status !== 'planned' || req.body.findingsCount !== 0 || req.body.recommendationsCount !== 0) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'New privacy audits must begin planned without findings or recommendations.' } });
    const record = await createPrivacyAuditRecord(getWorkspaceId(req), req.body || {});
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Privacy audit created',
      category: 'issue',
      targetType: 'privacy_audit',
      targetId: record.id,
      targetName: record.auditName,
      newValue: record,
      outcome: 'success',
      severity: 'medium',
      notes: 'Privacy audit planned; no execution, findings, recommendations, or assurance outcome was recorded.',
    }));
    res.status(201).json({ data: record, error: null });
  } catch (error) {
    const validation = error instanceof PrivacyAuditValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_AUDIT_CREATE_FAILED', message: validation ? error.message : 'Failed to create privacy audit' } });
  }
});

router.get('/audits/:id/history', requirePermission('Audits', 'view'), async (req, res) => {
  try { res.json({ data: await listPrivacyAuditLifecycleEvents(getWorkspaceId(req), req.params.id), error: null }); }
  catch (error) { const message = error instanceof Error ? error.message : 'Failed to load privacy audit history'; const unavailable = message === 'Privacy audit is unavailable in this workspace.'; res.status(unavailable ? 404 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_AUDIT_NOT_FOUND' : 'PRIVACY_AUDIT_HISTORY_FAILED', message: unavailable ? message : 'Failed to load privacy audit history' } }); }
});

router.post('/audits/:id/transition', requirePermission('Audits', 'edit'), async (req, res) => {
  try {
    if (req.body?.action !== 'start' && req.body?.action !== 'complete') return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Privacy audit action must be start or complete.' } });
    const record = await transitionPrivacyAuditRecord(getWorkspaceId(req), req.params.id, req.body.action, req.authUser!.userId, req.body || {});
    await recordActivity(buildActivityFromRequest(req, { action: req.body.action === 'complete' ? 'Privacy audit completed' : 'Privacy audit started', category: 'issue', targetType: 'privacy_audit', targetId: record.id, targetName: record.auditName, newValue: record, outcome: 'success', severity: record.findingsCount > 0 ? 'high' : 'medium', notes: 'Reviewed privacy audit lifecycle and outcome counts recorded; completion does not imply independent assurance.' }));
    res.json({ data: record, error: null });
  } catch (error) { const message = error instanceof Error ? error.message : 'Failed to transition privacy audit'; const unavailable = message === 'Privacy audit is unavailable in this workspace.'; const validation = error instanceof PrivacyAuditValidationError; res.status(unavailable ? 404 : validation ? 400 : 500).json({ data: null, error: { code: unavailable ? 'PRIVACY_AUDIT_NOT_FOUND' : validation ? 'VALIDATION_ERROR' : 'PRIVACY_AUDIT_TRANSITION_FAILED', message: unavailable || validation ? message : 'Failed to transition privacy audit' } }); }
});

router.post('/reports/:reportType', requirePermission('Reports', 'export'), async (req, res) => {
  try {
    const reportType = req.params.reportType as PrivacyReportType;
    const validReportTypes: PrivacyReportType[] = ['gdpr_report','popia_report','iso27701_report','privacy_risk_report','dpia_report','dsar_report','data_governance_report','board_privacy_pack','executive_summary'];
    if (!validReportTypes.includes(reportType)) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Unsupported privacy report type.' } });
    const state = await getPrivacyState(getWorkspaceId(req));
    const report = await generatePrivacyGovernedReport({
      workspaceId: getWorkspaceId(req),
      reportType,
      title: reportTitle(reportType),
      actorUserId: req.authUser?.userId,
      actorName: req.authUser?.email || 'System',
      summary: buildPrivacyReportSummary(reportType, state),
    });
    await recordActivity(buildActivityFromRequest(req, {
      action: 'Privacy report generated',
      category: 'report',
      targetType: 'executive_report',
      targetId: report.reportingCenterReportId || report.id,
      targetName: report.title,
      newValue: report,
      outcome: 'success',
      severity: 'medium',
      notes: `Generated ${reportType} as a Privacy snapshot linked to the governed Reporting Center workflow.`,
    }));
    res.status(201).json({ data: report, error: null });
  } catch (error) {
    const validation = error instanceof PrivacyReportValidationError;
    res.status(validation ? 400 : 500).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'PRIVACY_REPORT_FAILED', message: validation ? error.message : 'Failed to generate privacy report' } });
  }
});

function reportTitle(reportType: PrivacyReportType) {
  switch (reportType) {
    case 'gdpr_report':
      return 'GDPR Compliance Report';
    case 'popia_report':
      return 'POPIA Compliance Report';
    case 'iso27701_report':
      return 'ISO 27701 Readiness Report';
    case 'privacy_risk_report':
      return 'Privacy Risk Report';
    case 'dpia_report':
      return 'DPIA Oversight Report';
    case 'dsar_report':
      return 'DSAR Performance Report';
    case 'data_governance_report':
      return 'Data Governance Report';
    case 'board_privacy_pack':
      return 'Board Privacy Pack';
    case 'executive_summary':
      return 'Executive Privacy Summary';
    default:
      return 'Privacy Report';
  }
}

export default router;
