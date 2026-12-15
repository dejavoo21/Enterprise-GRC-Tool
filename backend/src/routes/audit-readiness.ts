import { Router, Request, Response } from 'express';
import * as auditRepo from '../repositories/auditManagementRepo.js';
import {
  ensureAuditManagementWorkspaceState,
  getLegacyReadinessAreas,
  getLegacyReadinessGaps,
  getLegacyReadinessSummary,
} from '../services/auditManagementService.js';
import { buildActivityFromRequest, recordActivity } from '../services/activityLedger/activityLedger.js';
import { requirePermission } from '../middleware/permissionMiddleware.js';
import { AuditWorkpaperValidationError, normalizeAuditWorkpaperInput, normalizeWorkpaperReviewRationale } from '../services/auditWorkpaperRules.js';
import { AuditTestValidationError, normalizeAuditTestDecision, normalizeAuditTestExecution, normalizeAuditTestInput } from '../services/auditTestRules.js';
import { AuditRemediationValidationError, normalizeAuditCorrectiveActionInput, normalizeAuditFindingInput, normalizeAuditRecommendationInput } from '../services/auditRemediationRules.js';
import { AuditEvidenceRequestValidationError, normalizeAuditEvidenceDecision, normalizeAuditEvidenceRequestInput, normalizeAuditEvidenceSubmission } from '../services/auditEvidenceRequestRules.js';

const router = Router();

function getWorkspaceId(req: Request) {
  return req.authUser?.workspaceId || (req.headers['x-workspace-id'] as string | undefined) || '';
}

function requireWorkspace(req: Request, res: Response) {
  const workspaceId = getWorkspaceId(req);
  if (!workspaceId) {
    res.status(400).json({ data: null, error: { code: 'WORKSPACE_REQUIRED', message: 'Workspace context is required' } });
    return null;
  }
  return workspaceId;
}

function requireFields(res: Response, body: Record<string, unknown>, fields: string[]) {
  const missing = fields.filter((field) => typeof body[field] !== 'string' || !(body[field] as string).trim());
  if (!missing.length) return true;
  res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: `Required fields: ${missing.join(', ')}` } });
  return false;
}

function invalidParent(res: Response) {
  return res.status(400).json({ data: null, error: { code: 'INVALID_LINK_TARGET', message: 'One or more linked audit records are unavailable' } });
}

async function createWithValidParent<T>(res: Response, operation: () => Promise<T>) {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof auditRepo.AuditParentUnavailableError) {
      invalidParent(res);
      return null;
    }
    throw error;
  }
}

router.get('/state', async (req, res) => {
  const workspaceId = requireWorkspace(req, res);
  if (!workspaceId) return;
  try {
    const state = await ensureAuditManagementWorkspaceState(workspaceId);
    return res.json({ data: state, error: null });
  } catch (error) {
    console.error('Audit management state error:', error);
    return res.status(500).json({ data: null, error: { code: 'INTERNAL_ERROR', message: 'Unable to load audit command center' } });
  }
});

router.get('/summary', async (req, res) => {
  const workspaceId = requireWorkspace(req, res);
  if (!workspaceId) return;
  return res.json({ data: await getLegacyReadinessSummary(workspaceId), error: null });
});

router.get('/areas', async (req, res) => {
  const workspaceId = requireWorkspace(req, res);
  if (!workspaceId) return;
  const framework = typeof req.query.framework === 'string' ? req.query.framework : undefined;
  return res.json({ data: await getLegacyReadinessAreas(workspaceId, framework), error: null });
});

router.get('/gaps', async (req, res) => {
  const workspaceId = requireWorkspace(req, res);
  if (!workspaceId) return;
  const framework = typeof req.query.framework === 'string' ? req.query.framework : undefined;
  return res.json({ data: await getLegacyReadinessGaps(workspaceId, framework), error: null });
});

router.post('/annual-plan', requirePermission('Audits','create'), async (req, res) => {
  const workspaceId = requireWorkspace(req, res);
  if (!workspaceId) return;
  if (!requireFields(res, req.body || {}, ['auditId','auditName','auditType','department','framework','auditor','startDate','endDate','owner'])) return;
  const created = await auditRepo.createAnnualPlanItem(workspaceId, req.body || {});
  await recordActivity(buildActivityFromRequest(req, {
    action: 'audit.created',
    category: 'audit',
    targetType: 'audit_plan_item',
    targetId: created.id,
    targetName: created.auditName,
    newValue: created,
    outcome: 'success',
    severity: created.priority === 'critical' ? 'critical' : created.priority === 'high' ? 'high' : 'medium',
    source: 'backend',
    notes: 'Annual audit plan item created.',
  }));
  return res.status(201).json({ data: created, error: null });
});

router.post('/engagements', requirePermission('Audits','create'), async (req, res) => {
  const workspaceId = requireWorkspace(req, res);
  if (!workspaceId) return;
  if (!requireFields(res, req.body || {}, ['planItemId','auditName','auditType','auditFramework','testingStrategy','samplingApproach','leadAuditor'])) return;
  if (!(await auditRepo.listAnnualPlan(workspaceId)).some((item) => item.id === req.body.planItemId)) return invalidParent(res);
  const created = await createWithValidParent(res, () => auditRepo.createEngagement(workspaceId, req.body || {}));
  if (!created) return;
  await recordActivity(buildActivityFromRequest(req, {
    action: 'audit.approved',
    category: 'audit',
    targetType: 'audit_engagement',
    targetId: created.id,
    targetName: created.auditName,
    newValue: created,
    outcome: 'success',
    severity: 'medium',
    source: 'backend',
    notes: 'Audit engagement created.',
  }));
  return res.status(201).json({ data: created, error: null });
});

router.post('/workpapers', requirePermission('Audits','edit'), async (req, res) => {
  const workspaceId = requireWorkspace(req, res);
  if (!workspaceId) return;
  let input;
  try {
    input = normalizeAuditWorkpaperInput(req.body);
  } catch (error) {
    if (error instanceof AuditWorkpaperValidationError) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: error.message } });
    throw error;
  }
  if (!(await auditRepo.listEngagements(workspaceId)).some((item) => item.id === input.engagementId)) return invalidParent(res);
  const created = await createWithValidParent(res, () => auditRepo.createWorkpaper(workspaceId, req.authUser!.userId, input));
  if (!created) return;
  await recordActivity(buildActivityFromRequest(req, {
    action: 'audit.workpaper_added',
    category: 'audit',
    targetType: 'audit_workpaper',
    targetId: created.id,
    targetName: created.title,
    newValue: created,
    outcome: 'success',
    severity: 'info',
    source: 'backend',
    notes: 'Audit workpaper added.',
  }));
  return res.status(201).json({ data: created, error: null });
});

router.get('/workpapers/:id/history', requirePermission('Audits','view'), async (req, res) => {
  const workspaceId = requireWorkspace(req, res); if (!workspaceId) return;
  return res.json({ data: await auditRepo.listWorkpaperReviewHistory(workspaceId, req.params.id), error: null });
});

router.post('/workpapers/:id/submit', requirePermission('Audits','edit'), async (req, res) => {
  const workspaceId = requireWorkspace(req, res); if (!workspaceId) return;
  try {
    const rationale = normalizeWorkpaperReviewRationale(req.body?.rationale);
    const data = await auditRepo.submitWorkpaperForReview(workspaceId, req.params.id, req.authUser!.userId, rationale);
    await recordActivity(buildActivityFromRequest(req,{action:'audit.workpaper_submitted',category:'audit',targetType:'audit_workpaper',targetId:data.id,targetName:data.title,newValue:data,outcome:'success',severity:'medium',source:'backend',notes:rationale}));
    return res.json({ data, error: null });
  } catch (error) {
    if (error instanceof AuditWorkpaperValidationError) return res.status(409).json({data:null,error:{code:'INVALID_WORKPAPER_TRANSITION',message:error.message}});
    if (error instanceof auditRepo.AuditParentUnavailableError) return res.status(404).json({data:null,error:{code:'NOT_FOUND',message:error.message}});
    throw error;
  }
});

router.post('/workpapers/:id/decision', requirePermission('Audits','approve'), async (req, res) => {
  const workspaceId = requireWorkspace(req, res); if (!workspaceId) return;
  try {
    if (req.body?.decision !== 'approved' && req.body?.decision !== 'rejected') return res.status(400).json({data:null,error:{code:'VALIDATION_ERROR',message:'Decision must be approved or rejected.'}});
    const rationale = normalizeWorkpaperReviewRationale(req.body?.rationale);
    const data = await auditRepo.decideWorkpaperReview(workspaceId, req.params.id, req.authUser!.userId, req.body.decision, rationale);
    await recordActivity(buildActivityFromRequest(req,{action:`audit.workpaper_${req.body.decision}`,category:'audit',targetType:'audit_workpaper',targetId:data.id,targetName:data.title,newValue:data,outcome:'success',severity:req.body.decision==='approved'?'medium':'high',source:'backend',notes:rationale}));
    return res.json({ data, error: null });
  } catch (error) {
    if (error instanceof AuditWorkpaperValidationError) return res.status(409).json({data:null,error:{code:'INVALID_WORKPAPER_TRANSITION',message:error.message}});
    if (error instanceof auditRepo.AuditParentUnavailableError) return res.status(404).json({data:null,error:{code:'NOT_FOUND',message:error.message}});
    throw error;
  }
});

router.post('/tests', requirePermission('Audits','edit'), async (req, res) => {
  const workspaceId = requireWorkspace(req, res); if (!workspaceId) return;
  try {
    const input = normalizeAuditTestInput(req.body);
    const created = await auditRepo.createAuditTest(workspaceId, req.authUser!.userId, input);
    await recordActivity(buildActivityFromRequest(req, {
      action: 'audit.test_drafted', category: 'audit', targetType: 'audit_test', targetId: created.id,
      targetName: created.controlTitle || created.controlTested, newValue: created, outcome: 'success', severity: 'info', source: 'backend',
      notes: 'Draft fieldwork test recorded; no result or review decision has been claimed.',
    }));
    return res.status(201).json({ data: created, error: null });
  } catch (error) {
    if (error instanceof AuditTestValidationError) return res.status(400).json({data:null,error:{code:'VALIDATION_ERROR',message:error.message}});
    if (error instanceof auditRepo.AuditParentUnavailableError) return res.status(400).json({data:null,error:{code:'INVALID_LINK_TARGET',message:error.message}});
    throw error;
  }
});

router.get('/tests/:id/history', requirePermission('Audits','view'), async(req,res)=>{const workspaceId=requireWorkspace(req,res);if(!workspaceId)return;return res.json({data:await auditRepo.listAuditTestReviewHistory(workspaceId,req.params.id),error:null});});

router.post('/tests/:id/submit',requirePermission('Audits','edit'),async(req,res)=>{const workspaceId=requireWorkspace(req,res);if(!workspaceId)return;try{const input=normalizeAuditTestExecution(req.body);const data=await auditRepo.submitAuditTestForReview(workspaceId,req.params.id,req.authUser!.userId,input);await recordActivity(buildActivityFromRequest(req,{action:'audit.test_submitted',category:'audit',targetType:'audit_test',targetId:data.id,targetName:data.controlTitle||data.controlTested,newValue:data,outcome:'success',severity:data.testingResult==='fail'?'high':'medium',source:'backend',notes:input.rationale}));return res.json({data,error:null});}catch(error){if(error instanceof AuditTestValidationError)return res.status(409).json({data:null,error:{code:'INVALID_AUDIT_TEST_TRANSITION',message:error.message}});if(error instanceof auditRepo.AuditParentUnavailableError)return res.status(404).json({data:null,error:{code:'NOT_FOUND',message:error.message}});throw error;}});

router.post('/tests/:id/decision',requirePermission('Audits','approve'),async(req,res)=>{const workspaceId=requireWorkspace(req,res);if(!workspaceId)return;try{const input=normalizeAuditTestDecision(req.body);const data=await auditRepo.decideAuditTestReview(workspaceId,req.params.id,req.authUser!.userId,input.decision,input.rationale);await recordActivity(buildActivityFromRequest(req,{action:`audit.test_${input.decision}`,category:'audit',targetType:'audit_test',targetId:data.id,targetName:data.controlTitle||data.controlTested,newValue:data,outcome:'success',severity:input.decision==='rejected'?'high':'medium',source:'backend',notes:input.rationale}));return res.json({data,error:null});}catch(error){if(error instanceof AuditTestValidationError)return res.status(409).json({data:null,error:{code:'INVALID_AUDIT_TEST_TRANSITION',message:error.message}});if(error instanceof auditRepo.AuditParentUnavailableError)return res.status(404).json({data:null,error:{code:'NOT_FOUND',message:error.message}});throw error;}});

router.post('/findings', requirePermission('Audits','create'), async (req, res) => {
  const workspaceId = requireWorkspace(req, res);
  if (!workspaceId) return;
  let input;try{input=normalizeAuditFindingInput(req.body);}catch(error){if(error instanceof AuditRemediationValidationError)return res.status(400).json({data:null,error:{code:'INVALID_AUDIT_FINDING',message:error.message}});throw error;}
  const created = await createWithValidParent(res, () => auditRepo.createFinding(workspaceId, input));
  if (!created) return;
  await recordActivity(buildActivityFromRequest(req, {
    action: 'audit.finding_raised',
    category: 'audit',
    targetType: 'audit_finding',
    targetId: created.id,
    targetName: created.title,
    newValue: created,
    outcome: 'success',
    severity: created.riskLevel === 'critical' ? 'critical' : created.riskLevel === 'high' ? 'high' : 'medium',
    source: 'backend',
    notes: 'Audit finding raised.',
  }));
  return res.status(201).json({ data: created, error: null });
});

router.post('/recommendations', requirePermission('Audits','create'), async (req, res) => {
  const workspaceId = requireWorkspace(req, res);
  if (!workspaceId) return;
  let input;try{input=normalizeAuditRecommendationInput(req.body);}catch(error){if(error instanceof AuditRemediationValidationError)return res.status(400).json({data:null,error:{code:'INVALID_AUDIT_RECOMMENDATION',message:error.message}});throw error;}
  const created = await createWithValidParent(res, () => auditRepo.createRecommendation(workspaceId, input));
  if (!created) return;
  await recordActivity(buildActivityFromRequest(req, {
    action: 'audit.recommendation_issued',
    category: 'audit',
    targetType: 'audit_recommendation',
    targetId: created.id,
    targetName: created.recommendation.slice(0, 80),
    newValue: created,
    outcome: 'success',
    severity: created.priority === 'critical' ? 'critical' : created.priority === 'high' ? 'high' : 'medium',
    source: 'backend',
    notes: 'Audit recommendation issued.',
  }));
  return res.status(201).json({ data: created, error: null });
});

router.post('/actions', requirePermission('Audits','create'), async (req, res) => {
  const workspaceId = requireWorkspace(req, res);
  if (!workspaceId) return;
  let input;try{input=normalizeAuditCorrectiveActionInput(req.body);}catch(error){if(error instanceof AuditRemediationValidationError)return res.status(400).json({data:null,error:{code:'INVALID_AUDIT_ACTION',message:error.message}});throw error;}
  const created = await createWithValidParent(res, () => auditRepo.createCorrectiveAction(workspaceId, input));
  if (!created) return;
  await recordActivity(buildActivityFromRequest(req, {
    action: 'audit.action_recorded',
    category: 'audit',
    targetType: 'audit_action',
    targetId: created.id,
    targetName: created.actionTitle,
    newValue: created,
    outcome: 'success',
    severity: created.progressPercent >= 100 ? 'info' : 'medium',
    source: 'backend',
    notes: 'Corrective action recorded.',
  }));
  return res.status(201).json({ data: created, error: null });
});

router.post('/actions/:id/submit-verification', requirePermission('Audits','edit'), async(req,res)=>{
  try{
    const workspaceId=requireWorkspace(req,res);if(!workspaceId)return;
    const evidenceIds:string[]=Array.isArray(req.body?.evidenceIds)?Array.from(new Set<string>(req.body.evidenceIds.map(String))):[];
    const result=await auditRepo.submitCorrectiveActionForVerification(workspaceId,req.params.id,req.authUser!.userId,evidenceIds);
    await recordActivity(buildActivityFromRequest(req,{action:'audit.action_awaiting_verification',category:'audit',targetType:'audit_action',targetId:req.params.id,newValue:result,outcome:'success',severity:'high',source:'backend',notes:'Action owner submitted completion evidence for independent verification.'}));
    res.json({data:result,error:null});
  }catch(error){res.status(409).json({data:null,error:{code:'AUDIT_ACTION_SUBMISSION_REJECTED',message:error instanceof Error?error.message:'Action submission rejected'}});}
});

router.post('/actions/:id/verification', requirePermission('Audits','approve'), async(req,res)=>{
  try{
    const workspaceId=requireWorkspace(req,res);if(!workspaceId)return;
    const evidenceIds:string[]=Array.isArray(req.body?.evidenceIds)?Array.from(new Set<string>(req.body.evidenceIds.map(String))):[];
    const result=await auditRepo.decideCorrectiveActionVerification(workspaceId,req.params.id,req.authUser!.userId,{outcome:req.body?.outcome,method:String(req.body?.method||''),comments:String(req.body?.comments||''),evidenceIds});
    await recordActivity(buildActivityFromRequest(req,{action:'audit.verification_recorded',category:'audit',targetType:'audit_action',targetId:req.params.id,newValue:result,outcome:req.body?.outcome==='verified_closed'?'success':'blocked',severity:'high',source:'backend',notes:String(req.body?.comments||'Independent verification recorded.')}));
    res.json({data:result,error:null});
  }catch(error){res.status(409).json({data:null,error:{code:'AUDIT_VERIFICATION_REJECTED',message:error instanceof Error?error.message:'Verification rejected'}});}
});

router.post('/evidence-requests', requirePermission('Audits','create'), async (req, res) => {
  const workspaceId = requireWorkspace(req, res);
  if (!workspaceId) return;
  let input;try{input=normalizeAuditEvidenceRequestInput(req.body);}catch(error){if(error instanceof AuditEvidenceRequestValidationError)return res.status(400).json({data:null,error:{code:'INVALID_AUDIT_EVIDENCE_REQUEST',message:error.message}});throw error;}
  const created = await createWithValidParent(res, () => auditRepo.createEvidenceRequest(workspaceId,req.authUser!.userId,input));
  if (!created) return;
  await recordActivity(buildActivityFromRequest(req, {
    action: 'audit.evidence_requested',
    category: 'audit',
    targetType: 'audit_evidence_request',
    targetId: created.id,
    targetName: created.requestTitle,
    newValue: created,
    outcome: 'success',
    severity: created.status === 'expired' ? 'high' : 'medium',
    source: 'backend',
    notes: 'Audit Evidence request recorded; no binary attachment storage is asserted.',
  }));
  return res.status(201).json({ data: created, error: null });
});

router.get('/evidence-requests/:id/history',requirePermission('Audits','view'),async(req,res)=>{const workspaceId=requireWorkspace(req,res);if(!workspaceId)return;return res.json({data:await auditRepo.listEvidenceRequestReviewHistory(workspaceId,req.params.id),error:null});});

router.post('/evidence-requests/:id/submit',requirePermission('Audits','edit'),async(req,res)=>{const workspaceId=requireWorkspace(req,res);if(!workspaceId)return;try{const input=normalizeAuditEvidenceSubmission(req.body);const data=await auditRepo.submitEvidenceRequest(workspaceId,req.params.id,req.authUser!.userId,input.evidenceIds,input.rationale);await recordActivity(buildActivityFromRequest(req,{action:'audit.evidence_submitted',category:'audit',targetType:'audit_evidence_request',targetId:data.id,targetName:data.requestTitle,newValue:data,outcome:'success',severity:'medium',source:'backend',notes:input.rationale}));return res.json({data,error:null});}catch(error){if(error instanceof AuditEvidenceRequestValidationError)return res.status(409).json({data:null,error:{code:'INVALID_AUDIT_EVIDENCE_TRANSITION',message:error.message}});if(error instanceof auditRepo.AuditParentUnavailableError)return res.status(404).json({data:null,error:{code:'NOT_FOUND',message:error.message}});throw error;}});

router.post('/evidence-requests/:id/decision',requirePermission('Audits','approve'),async(req,res)=>{const workspaceId=requireWorkspace(req,res);if(!workspaceId)return;try{const input=normalizeAuditEvidenceDecision(req.body);const data=await auditRepo.decideEvidenceRequest(workspaceId,req.params.id,req.authUser!.userId,input.decision,input.rationale);await recordActivity(buildActivityFromRequest(req,{action:`audit.evidence_${input.decision}`,category:'audit',targetType:'audit_evidence_request',targetId:data.id,targetName:data.requestTitle,newValue:data,outcome:input.decision==='approved'?'success':'blocked',severity:input.decision==='approved'?'medium':'high',source:'backend',notes:input.rationale}));return res.json({data,error:null});}catch(error){if(error instanceof AuditEvidenceRequestValidationError)return res.status(409).json({data:null,error:{code:'INVALID_AUDIT_EVIDENCE_TRANSITION',message:error.message}});if(error instanceof auditRepo.AuditParentUnavailableError)return res.status(404).json({data:null,error:{code:'NOT_FOUND',message:error.message}});throw error;}});

router.get('/reports/:reportType', requirePermission('Audits','export'), async (req, res) => {
  const workspaceId = requireWorkspace(req, res);
  if (!workspaceId) return;
  const allowedReports = new Set(['executive-summary','findings','corrective-actions','framework-readiness']);
  if (!allowedReports.has(req.params.reportType)) return res.status(400).json({ data: null, error: { code: 'INVALID_REPORT_TYPE', message: 'Unsupported audit report type' } });
  const state = await ensureAuditManagementWorkspaceState(workspaceId);
  return res.json({
    data: {
      reportType: req.params.reportType,
      generatedAt: new Date().toISOString(),
      summary: state.summary,
      findings: state.findings.slice(0, 10),
      correctiveActions: state.correctiveActions.slice(0, 10),
      frameworkReadiness: state.frameworkReadiness,
      reporting: state.reporting,
    },
    error: null,
  });
});

export default router;
