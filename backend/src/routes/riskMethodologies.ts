import { Router, type NextFunction, type Request, type Response } from 'express';
import { requirePermission } from '../middleware/permissionMiddleware.js';
import { getWorkspaceId } from '../workspace.js';
import * as repo from '../repositories/riskMethodologyRepo.js';
import { legacyMethodology, weightedMethodology, MethodologyValidationError, previewMatrix, scoreProfile, validateMethodology } from '../services/riskMethodologyRules.js';

const router = Router();
router.use((req, res, next) => {
  if (!req.authUser) return res.status(401).json({ data: null, error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } });
  if (getWorkspaceId(req) !== req.authUser.workspaceId) return res.status(403).json({ data: null, error: { code: 'FORBIDDEN', message: 'Workspace does not match your session.' } });
  next();
});
function requireMethodologyAdministrator(req: Request, res: Response, next: NextFunction) {
  if (!req.authUser || !['owner', 'admin'].includes(req.authUser.role)) {
    return res.status(403).json({ data: null, error: { code: 'FORBIDDEN', message: 'Workspace owner or administrator required.' } });
  }
  next();
}
function failed(res: Response, error: unknown) {
  const validation = error instanceof MethodologyValidationError;
  return res.status(validation ? 400 : 503).json({ data: null, error: { code: validation ? 'VALIDATION_ERROR' : 'METHODOLOGY_UNAVAILABLE', message: validation ? error.message : 'Risk methodology storage is unavailable. Contact your administrator.' } });
}
function decisionRationale(value: unknown) {
  const rationale = typeof value === 'string' ? value.trim() : '';
  if (rationale.length < 10 || rationale.length > 2000) {
    throw new MethodologyValidationError('A decision rationale between 10 and 2000 characters is required.');
  }
  return rationale;
}
router.get('/', requirePermission('Risks', 'view'), async (req, res) => {
  try { res.json({ data: await repo.list(getWorkspaceId(req)), error: null }); } catch (error) { failed(res, error); }
});
router.get('/active', requirePermission('Risks', 'view'), async (req, res) => {
  try { res.json({ data: (await repo.list(getWorkspaceId(req))).find(item => item.status === 'Active') || null, error: null }); } catch (error) { failed(res, error); }
});
router.get('/state', requirePermission('Risks', 'view'), async (req, res) => {
  try { res.json({data: await repo.workspaceState(getWorkspaceId(req)), error: null}); } catch (error) { failed(res,error); }
});
router.get('/history', requirePermission('Risks', 'view'), async (req, res) => {
  try { res.json({ data: await repo.history(getWorkspaceId(req)), error: null }); } catch (error) { failed(res, error); }
});
router.patch('/state', requirePermission('Risks', 'approve'), requireMethodologyAdministrator, async (req, res) => {
  try {
    const mode = req.body.mode;
    const rationale = decisionRationale(req.body.rationale);
    if (mode !== 'legacy' && mode !== 'enforced') throw new MethodologyValidationError('Choose legacy or enforced methodology mode.');
    if (req.body.confirmModeChange !== true) throw new MethodologyValidationError('Confirm the methodology mode change explicitly.');
    const current = await repo.workspaceState(getWorkspaceId(req));
    if (mode === 'enforced' && !current.hasActiveMethodology) throw new MethodologyValidationError('Activate a methodology before enabling enforced mode.');
    if (mode === 'enforced' && process.env.RISK_METHODOLOGY_ACTIVATION_ENABLED !== 'true') {
      return res.status(409).json({ data: null, error: { code: 'VALIDATION_GATE', message: 'Enforced mode is disabled until PostgreSQL and frontend validation is signed off.' } });
    }
    await repo.setWorkspaceMode(getWorkspaceId(req), req.authUser!.userId, mode, rationale);
    res.json({ data: await repo.workspaceState(getWorkspaceId(req)), error: null });
  } catch (error) { failed(res, error); }
});
router.get('/template', requirePermission('Risks', 'view'), (_req, res) => res.json({ data: legacyMethodology, error: null }));
router.get('/templates', requirePermission('Risks', 'view'), (_req, res) => res.json({ data: { matrix: legacyMethodology, weighted: weightedMethodology }, error: null }));
async function save(req: Request, res: Response) {
  try {
    const config = validateMethodology(req.body.config);
    const row = await repo.saveDraft(getWorkspaceId(req), req.authUser!.userId, config, req.params.id, req.body.expectedUpdatedAt);
    res.status(req.params.id ? 200 : 201).json({ data: row, error: null });
  } catch (error) { failed(res, error); }
}
router.post('/', requirePermission('Risks', 'create'), requireMethodologyAdministrator, save);
router.patch('/:id', requirePermission('Risks', 'edit'), requireMethodologyAdministrator, save);
router.get('/:id/matrix', requirePermission('Risks', 'view'), async (req, res) => {
  try {
    const item = await repo.get(getWorkspaceId(req), req.params.id);
    if (!item) return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: 'Methodology not found.' } });
    res.json({ data: { methodology: item, cells: previewMatrix(item.config), scope: 'Configuration preview; no risk counts' }, error: null });
  } catch (error) { failed(res, error); }
});
router.post('/preview', requirePermission('Risks', 'view'), (req, res) => {
  try {
    const config = validateMethodology(req.body.config);
    res.json({ data: { cells: previewMatrix(config), profile: req.body.profile ? scoreProfile(config, req.body.profile) : null }, error: null });
  } catch (error) { failed(res, error); }
});
// Fail closed until every risk-writing path supports the versioned methodology.
router.post('/:id/activate', requirePermission('Risks', 'approve'), requireMethodologyAdministrator, async (req, res) => {
  try {
    const rationale = decisionRationale(req.body.rationale);
    if (!await repo.get(getWorkspaceId(req), req.params.id)) return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: 'Methodology not found.' } });
    if (process.env.RISK_METHODOLOGY_ACTIVATION_ENABLED !== 'true') return res.status(409).json({ data: null, error: { code: 'VALIDATION_GATE', message: 'Activation is disabled until PostgreSQL and frontend validation is signed off.' } });
    res.json({ data: await repo.activate(getWorkspaceId(req), req.params.id, req.authUser!.userId, req.body.confirmPreserveExisting === true, rationale), error: null });
  } catch (error) { failed(res, error); }
});
export default router;
