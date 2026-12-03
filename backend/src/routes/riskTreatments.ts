import { InvalidTreatmentControl } from '../repositories/treatmentControlRepo.js';
import { Router } from 'express';
import * as repo from '../repositories/riskTreatmentRepo.js';
import * as risksRepo from '../repositories/risksRepo.js';
import { validateRiskTreatment } from '../services/riskTreatmentValidation.js';
import { riskTreatmentActivityAction } from '../services/riskTreatmentActivity.js';
import { buildActivityFromRequest, recordActivity } from '../services/activityLedger/activityLedger.js';
import { getWorkspaceId } from '../workspace.js';
import { listTreatmentEvidence, changeTreatmentEvidence, getTreatmentEvidenceReviewState } from '../repositories/treatmentEvidenceRepo.js';
import { requirePermission } from '../middleware/permissionMiddleware.js';
import { ReportWorkflowError } from '../services/riskReportWorkflow.js';

const router = Router();

router.use((req, res, next) => {
  if (!req.authUser) return res.status(401).json({ data: null, error: { code: 'UNAUTHENTICATED', message: 'Authentication required' } });
  if (getWorkspaceId(req) !== req.authUser.workspaceId) return res.status(403).json({ data: null, error: { code: 'FORBIDDEN', message: 'Workspace does not match the authenticated session' } });
  next();
});

async function log(req: Parameters<typeof buildActivityFromRequest>[0], action: string, plan: Awaited<ReturnType<typeof repo.get>>, previousValue?: unknown) {
  if (!plan) return;
  await recordActivity(buildActivityFromRequest(req, { action, category: 'risk', targetType: 'risk_treatment_plan', targetId: plan.id, targetName: plan.riskRef ? `${plan.riskRef} | ${plan.title}` : plan.title, previousValue, newValue: plan, outcome: 'success', severity: plan.priority === 'critical' ? 'high' : 'medium', notes: `${action.replaceAll('_', ' ')} for ${plan.riskRef || plan.riskId} | ${plan.riskTitle || 'Untitled risk'}`, source: 'backend' }));
}

async function logControlChanges(req: Parameters<typeof buildActivityFromRequest>[0], plan: Awaited<ReturnType<typeof repo.get>>, previous?: Awaited<ReturnType<typeof repo.get>>) {
  if (!plan) return;
  const old = previous?.linkedControls || [];
  const next = plan.linkedControls || [];
  const changes: { action: string; before?: unknown; after?: unknown }[] = [];
  for (const link of next) {
    const prior = old.find(item => item.controlId === link.controlId);
    if (!prior) changes.push({ action: 'risk_treatment_control_linked', after: link });
    else {
      if (prior.role !== link.role) changes.push({ action: 'risk_treatment_control_role_updated', before: prior, after: link });
      if (prior.implementationNote !== link.implementationNote) changes.push({ action: 'risk_treatment_control_note_updated', before: prior, after: link });
    }
  }
  for (const link of old) if (!next.some(item => item.controlId === link.controlId)) changes.push({ action: 'risk_treatment_control_removed', before: link });
  for (const change of changes) await recordActivity(buildActivityFromRequest(req, { action: change.action, category: 'risk', targetType: 'risk_treatment_plan', targetId: plan.id, targetName: plan.riskRef ? `${plan.riskRef} | ${plan.title}` : plan.title, previousValue: change.before, newValue: change.after, outcome: 'success', source: 'backend' }));
}
router.get('/', async (req, res) => {
  try { const workspaceId = getWorkspaceId(req); res.json({ data: await repo.list(workspaceId, typeof req.query.riskId === 'string' ? req.query.riskId : undefined), error: null }); }
  catch (error) { if (error && typeof error === 'object' && 'code' in error && error.code === 'P0001' && 'message' in error) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: String(error.message) } }); res.status(500).json({ data: null, error: { code: 'TREATMENTS_FETCH_FAILED', message: 'Failed to load treatment plans' } }); }
});

router.get('/summary', async (req, res) => {
  try { res.json({ data: await repo.summary(getWorkspaceId(req)), error: null }); }
  catch (error) { if (error && typeof error === 'object' && 'code' in error && error.code === 'P0001' && 'message' in error) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: String(error.message) } }); res.status(500).json({ data: null, error: { code: 'TREATMENT_SUMMARY_FAILED', message: 'Failed to load treatment summary' } }); }
});

router.get('/:treatmentId/evidence', requirePermission('Evidence','view'), async (req,res) => {
  try { res.json({data:await listTreatmentEvidence(getWorkspaceId(req),req.params.treatmentId),error:null}); }
  catch(error) { res.status(error instanceof ReportWorkflowError ? error.status : 500).json({error:{message:error instanceof ReportWorkflowError ? error.message : 'Unable to load evidence links.'}}); }
});
router.patch('/:treatmentId/evidence', requirePermission('Risks','edit'), requirePermission('Evidence','view'), async (req,res) => {
  if (typeof req.body?.evidenceId !== 'string' || typeof req.body?.linked !== 'boolean') return res.status(400).json({error:{message:'Choose evidence and a link action.'}});
  try {
    const workspaceId = getWorkspaceId(req);
    const plan = await repo.get(workspaceId, req.params.treatmentId);
    if (!plan) return res.status(404).json({data:null,error:{code:'NOT_FOUND',message:'Treatment plan not found'}});
    const data = await changeTreatmentEvidence(workspaceId,req.params.treatmentId,req.body.evidenceId,req.authUser!.userId,req.body.linked);
    await recordActivity(buildActivityFromRequest(req, { action:req.body.linked?'risk_treatment_evidence_linked':'risk_treatment_evidence_unlinked', category:'risk', targetType:'risk_treatment_plan', targetId:plan.id, targetName:plan.riskRef ? `${plan.riskRef} | ${plan.title}` : plan.title, newValue:{evidenceId:req.body.evidenceId,linked:req.body.linked}, outcome:'success', source:'backend' }));
    res.json({data,error:null});
  }
  catch(error) { res.status(error instanceof ReportWorkflowError ? error.status : 500).json({error:{message:error instanceof ReportWorkflowError ? error.message : 'Unable to update evidence links.'}}); }
});

router.post('/risk/:riskId', requirePermission('Risks','edit'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const risk = await risksRepo.getRiskById(workspaceId, req.params.riskId);
    if (!risk) return res.status(404).json({ data: null, error: { code: 'RISK_NOT_FOUND', message: 'The linked risk does not exist' } });
    if (req.body?.approvalStatus !== undefined && req.body.approvalStatus !== 'not_required') return res.status(400).json({ data:null, error:{ code:'CONTROLLED_APPROVAL_REQUIRED', message:'Use the treatment approval workflow to change approval status.' } });
    const input = { ...req.body, approvalStatus:'not_required', riskId: req.params.riskId, createdBy: req.authUser?.userId };
    const validationError = validateRiskTreatment(input);
    if (validationError) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: validationError } });
    const plan = await repo.create(workspaceId, input);
    await log(req, 'risk_treatment_created', plan);
    await logControlChanges(req, plan);
    res.status(201).json({ data: plan, error: null });
  } catch (error) { if (error && typeof error === 'object' && 'code' in error && error.code === 'P0001' && 'message' in error) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: String(error.message) } }); if (error instanceof InvalidTreatmentControl) return res.status(400).json({ data: null, error: { code: 'INVALID_CONTROL', message: error.message } }); res.status(500).json({ data: null, error: { code: 'TREATMENT_CREATE_FAILED', message: 'Failed to create treatment plan' } }); }
});

router.patch('/:treatmentId', requirePermission('Risks','edit'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req); const existing = await repo.get(workspaceId, req.params.treatmentId);
    if (!existing) return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: 'Treatment plan not found' } });
    if (req.body?.approvalStatus !== undefined) return res.status(400).json({ data:null, error:{ code:'CONTROLLED_APPROVAL_REQUIRED', message:'Use the treatment approval workflow to change approval status.' } });
    if (['pending_approval','approved'].includes(existing.approvalStatus)) return res.status(409).json({data:null,error:{code:'REVIEWED_CONTENT_LOCKED',message:'Submitted or approved treatment content is locked. Reject the submission for revision, or use the governed completion action.'}});
    const updates = { ...req.body, createdBy: req.authUser?.userId }; delete updates.id; delete updates.workspaceId; delete updates.riskId; delete updates.createdAt; delete updates.updatedAt; delete updates.riskTitle;
    const validationError = validateRiskTreatment(updates, existing);
    if (validationError) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: validationError } });
    if (updates.status === 'completed') {
      const evidence = await getTreatmentEvidenceReviewState(workspaceId, existing.id);
      if (!evidence.linkedCount || !evidence.reviewedCount) return res.status(409).json({ data:null, error:{ code:'EVIDENCE_REVIEW_REQUIRED', message:'Completion requires at least one linked evidence record with a recorded review.' } });
    }
    const plan = await repo.update(workspaceId, existing.id, updates);
    const action = plan ? riskTreatmentActivityAction(existing, plan) : 'risk_treatment_updated';
    await log(req, action, plan, existing);
    await logControlChanges(req, plan, existing);
    res.json({ data: plan, error: null });
  } catch (error) { if (error && typeof error === 'object' && 'code' in error && error.code === 'P0001' && 'message' in error) return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: String(error.message) } }); if (error instanceof InvalidTreatmentControl) return res.status(400).json({ data: null, error: { code: 'INVALID_CONTROL', message: error.message } }); res.status(500).json({ data: null, error: { code: 'TREATMENT_UPDATE_FAILED', message: 'Failed to update treatment plan' } }); }
});

router.post('/:treatmentId/complete', requirePermission('Risks','edit'), async (req,res) => {
  try {
    const workspaceId=getWorkspaceId(req);const existing=await repo.get(workspaceId,req.params.treatmentId);
    if(!existing)return res.status(404).json({data:null,error:{code:'NOT_FOUND',message:'Treatment plan not found'}});
    const validationError=validateRiskTreatment({status:'completed'},existing);
    if(validationError)return res.status(409).json({data:null,error:{code:'COMPLETION_NOT_READY',message:validationError}});
    const evidence=await getTreatmentEvidenceReviewState(workspaceId,existing.id);
    if(!evidence.linkedCount||!evidence.reviewedCount)return res.status(409).json({data:null,error:{code:'EVIDENCE_REVIEW_REQUIRED',message:'Completion requires at least one linked evidence record with a recorded review.'}});
    const plan=await repo.update(workspaceId,existing.id,{status:'completed',createdBy:req.authUser!.userId});
    await log(req,'risk_treatment_completed',plan,existing);res.json({data:plan,error:null});
  }catch(error){res.status(500).json({data:null,error:{code:'TREATMENT_COMPLETION_FAILED',message:'Unable to complete the treatment plan.'}});}
});

router.post('/:treatmentId/submit-approval', requirePermission('Risks','edit'), async (req,res) => {
  try {
    const result = await repo.changeApproval(getWorkspaceId(req), req.params.treatmentId, 'pending_approval', req.authUser!.userId);
    await log(req, 'risk_treatment_approval_submitted', result.current, result.previous);
    res.json({data:result.current,error:null});
  } catch(error) { const code=error&&typeof error==='object'&&'code'in error?String(error.code):''; res.status(code==='NOT_FOUND'?404:code==='INVALID_TRANSITION'?409:500).json({data:null,error:{code:code||'APPROVAL_SUBMIT_FAILED',message:error instanceof Error?error.message:'Unable to submit treatment approval.'}}); }
});

router.post('/:treatmentId/approval-decision', requirePermission('Risks','approve'), async (req,res) => {
  const decision=req.body?.decision; const rationale=typeof req.body?.rationale==='string'?req.body.rationale.trim():'';
  if (!['approved','rejected'].includes(decision) || rationale.length<10 || rationale.length>1000) return res.status(400).json({data:null,error:{code:'INVALID_DECISION',message:'Choose approve or reject and provide a 10-1000 character rationale.'}});
  try {
    const result=await repo.changeApproval(getWorkspaceId(req),req.params.treatmentId,decision,req.authUser!.userId);
    await recordActivity(buildActivityFromRequest(req,{action:decision==='approved'?'risk_treatment_approved':'risk_treatment_rejected',category:'risk',targetType:'risk_treatment_plan',targetId:result.current.id,targetName:result.current.riskRef?`${result.current.riskRef} | ${result.current.title}`:result.current.title,previousValue:result.previous,newValue:result.current,outcome:'success',severity:'medium',notes:rationale,source:'backend'}));
    res.json({data:result.current,error:null});
  } catch(error) { const code=error&&typeof error==='object'&&'code'in error?String(error.code):''; res.status(code==='NOT_FOUND'?404:['INVALID_TRANSITION','INDEPENDENT_REVIEW_REQUIRED'].includes(code)?409:500).json({data:null,error:{code:code||'APPROVAL_DECISION_FAILED',message:error instanceof Error?error.message:'Unable to decide treatment approval.'}}); }
});

export default router;
