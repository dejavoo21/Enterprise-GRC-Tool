import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const source = (relativePath: string) => readFileSync(path.resolve(process.cwd(), 'src', relativePath), 'utf8');

test('supplier creation and lifecycle decisions retain explicit permission gates', () => {
  const vendorsRoute = source('routes/vendors.ts');
  const tprmRoute = source('routes/tprm.ts');
  assert.match(vendorsRoute, /router\.post\('\/', requirePermission\('Vendors', 'create'\)/);
  assert.match(tprmRoute, /requirePermission\('Vendors', 'approve'\)/);
  assert.doesNotMatch(tprmRoute, /requireRole|ROLES\./);
  assert.equal((tprmRoute.match(/requirePermission\('Vendors', 'create'\)/g) || []).length, 5);
  assert.equal((tprmRoute.match(/requirePermission\('Vendors', 'delete'\)/g) || []).length, 5);
  assert.ok((tprmRoute.match(/requirePermission\('Vendors', 'edit'\)/g) || []).length >= 10);
});

test('supplier workspaces expose mutations only through effective permission checks', () => {
  const management = readFileSync(path.resolve(process.cwd(), '../frontend/src/pages/SupplierContractManagement.tsx'), 'utf8');
  const incidents = readFileSync(path.resolve(process.cwd(), '../frontend/src/pages/SupplierIncidents.tsx'), 'utf8');
  const questionnaires = readFileSync(path.resolve(process.cwd(), '../frontend/src/pages/SupplierQuestionnaires.tsx'), 'utf8');
  const subprocessors = readFileSync(path.resolve(process.cwd(), '../frontend/src/pages/SupplierSubprocessors.tsx'), 'utf8');
  for (const page of [management, incidents, questionnaires, subprocessors]) {
    assert.match(page, /useAuth/);
    assert.match(page, /hasPermission\('Vendors', 'edit'\)|hasPermission\('Vendors','edit'\)/);
  }
  for (const page of [management, incidents, questionnaires, subprocessors]) {
    assert.match(page, /hasPermission\('Vendors', 'create'\)|hasPermission\('Vendors','create'\)/);
  }
  assert.match(management, /hasPermission\('Vendors','approve'\)/);
  assert.match(questionnaires, /hasPermission\('Vendors', 'approve'\)/);
  assert.match(questionnaires, /next === 'reviewed' && !canApprove/);
  assert.match(questionnaires, /selected\.status\) && canEdit/);
});

test('assessment and contract histories are scoped by workspace and parent record', () => {
  const repository = source('repositories/tprmRepo.ts');
  assert.match(repository, /supplier_assessment_review_history[\s\S]*WHERE workspace_id=\$1 AND assessment_id=\$2/);
  assert.match(repository, /supplier_contract_lifecycle_history[\s\S]*WHERE workspace_id=\$1 AND contract_id=\$2/);
});

test('contracts persist their creator and enforce independent approval', () => {
  const repository = source('repositories/tprmRepo.ts');
  assert.match(repository, /exit_requirements, created_by/);
  assert.match(repository, /SELECT status,created_by FROM vendor_contracts WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(repository, /assertIndependentDecision\(current\.created_by, actorId, nextStatus\)/);
});

test('contract owners must belong to the authenticated workspace', () => {
  const repository = source('repositories/tprmRepo.ts');
  const create = repository.slice(repository.indexOf('export async function createContract'), repository.indexOf('export async function updateContract'));
  const update = repository.slice(repository.indexOf('export async function updateContract'), repository.indexOf('export async function transitionAssessment'));
  assert.match(create, /\(\$14::uuid IS NULL OR EXISTS \(SELECT 1 FROM workspace_user_memberships WHERE workspace_id=\$2 AND user_id=\$14::uuid\)\)/);
  assert.match(create, /Supplier or contract owner is unavailable in this workspace/);
  assert.match(update, /if \(key === 'ownerId'\) memberParams\.push\(paramCount\)/);
  assert.match(update, /workspace_user_memberships WHERE workspace_id=\$2 AND user_id=\$\$\{param\}::uuid/);
});

test('contract date updates preserve chronology and derived notice dates', () => {
  const repository = source('repositories/tprmRepo.ts');
  const update = repository.slice(repository.indexOf('export async function updateContract'), repository.indexOf('export async function transitionAssessment'));
  assert.match(update, /effectiveDateParam \? `\$\$\{effectiveDateParam\}::date` : 'effective_date'/);
  assert.match(update, /expirationDateParam \? `\$\$\{expirationDateParam\}::date` : 'expiration_date'/);
  assert.match(update, /effectiveDate} <= \$\{expirationDate}/);
  assert.match(update, /notice_date = CASE WHEN/);
  assert.match(update, /GREATEST\(COALESCE\(\$\{noticeDays\}, 0\), 0\)/);
});

test('contract input failures are returned as bounded client errors', () => {
  const repository = source('repositories/tprmRepo.ts');
  const routes = source('routes/tprm.ts');
  assert.match(repository, /Object\.assign\(new Error\(validation\), \{ code: 'VALIDATION_ERROR' \}\)/);
  const createRoute = routes.slice(routes.indexOf("router.post('/contracts'"), routes.indexOf("router.patch('/contracts/:id'"));
  const updateRoute = routes.slice(routes.indexOf("router.patch('/contracts/:id'"), routes.indexOf("router.get('/contracts/:id/history'"));
  for (const route of [createRoute, updateRoute]) {
    assert.match(route, /res\.status\(validationError \? 400 : 500\)/);
    assert.match(route, /code: validationError \? 'VALIDATION_ERROR'/);
  }
});

test('contracts cannot bypass reviewed archival through legacy deletion', () => {
  const repository = source('repositories/tprmRepo.ts');
  const routes = source('routes/tprm.ts');
  assert.doesNotMatch(repository, /export async function deleteContract/);
  const deletion = routes.slice(routes.indexOf("router.delete('/contracts/:id'"), routes.indexOf('// Vendor Incidents'));
  assert.match(deletion, /requirePermission\('Vendors', 'delete'\)/);
  assert.match(deletion, /res\.status\(409\)/);
  assert.match(deletion, /CONTRACT_DELETE_PROHIBITED/);
  assert.match(deletion, /archived through the reviewed lifecycle workflow/);
  assert.doesNotMatch(deletion, /transitionContract|Archived through legacy delete endpoint|logActivity/);
});

test('assessment input validation is enforced before persistence and returned as a client error', () => {
  const repository = source('repositories/tprmRepo.ts');
  const routes = source('routes/tprm.ts');
  const create = repository.slice(repository.indexOf('export async function createAssessment'), repository.indexOf('export async function updateAssessment'));
  const update = repository.slice(repository.indexOf('export async function updateAssessment'), repository.indexOf('export async function deleteAssessment'));
  assert.ok(create.indexOf('validateAssessmentRecordInput') < create.indexOf('const result = await query'));
  assert.ok(update.indexOf('validateAssessmentRecordInput') < update.indexOf('const result = await query'));
  const createRoute = routes.slice(routes.indexOf("router.post('/assessments'"), routes.indexOf("router.patch('/assessments/:id'"));
  const updateRoute = routes.slice(routes.indexOf("router.patch('/assessments/:id'"), routes.indexOf("router.post('/assessments/:id/transition'"));
  assert.match(createRoute, /invalidRelationship \|\| validationError \? 400 : 500/);
  assert.match(updateRoute, /res\.status\(validationError \? 400 : 500\)/);
});

test('assessment deletion is workspace scoped, locked and limited to Draft records', () => {
  const repository = source('repositories/tprmRepo.ts');
  const routes = source('routes/tprm.ts');
  const deletion = repository.slice(repository.indexOf('export async function deleteAssessment'), repository.indexOf('// Vendor Questionnaires'));
  assert.match(deletion, /WHERE id = \$1 AND workspace_id = \$2/);
  assert.match(deletion, /FOR UPDATE/);
  assert.match(deletion, /status !== 'draft'/);
  assert.match(deletion, /code: 'ASSESSMENT_NOT_DRAFT'/);
  assert.match(deletion, /code: 'STALE_STATE'/);
  assert.match(deletion, /await client\.query\('COMMIT'\)/);
  assert.match(deletion, /await client\.query\('ROLLBACK'\)/);
  const route = routes.slice(routes.indexOf("router.delete('/assessments/:id'"), routes.indexOf('// Vendor Questionnaires'));
  assert.match(route, /conflict \? 409 : 500/);
  assert.match(route, /ASSESSMENT_NOT_DRAFT/);
});

test('subprocessor creation validates its supplier workspace and bounded input', () => {
  const repository = source('repositories/tprmRepo.ts');
  const routes = source('routes/tprm.ts');
  const create = repository.slice(repository.indexOf('export async function createSubprocessor'), repository.indexOf('export async function updateSubprocessor'));
  const update = repository.slice(repository.indexOf('export async function updateSubprocessor'), repository.indexOf('export async function deleteSubprocessor'));
  assert.ok(create.indexOf('validateSubprocessorRecordInput') < create.indexOf('const result = await query'));
  assert.match(create, /WHERE EXISTS \(SELECT 1 FROM vendors WHERE id=\$3 AND workspace_id=\$2 AND archived_at IS NULL\)/);
  assert.match(create, /Supplier is unavailable in this workspace/);
  assert.ok(update.indexOf('validateSubprocessorRecordInput') < update.indexOf('const result = await query'));
  const createRoute = routes.slice(routes.indexOf("router.post('/subprocessors'"), routes.indexOf("router.patch('/subprocessors/:id'"));
  const updateRoute = routes.slice(routes.indexOf("router.patch('/subprocessors/:id'"), routes.indexOf("router.delete('/subprocessors/:id'"));
  assert.match(createRoute, /invalidRelationship \|\| validationError \? 400 : 500/);
  assert.match(updateRoute, /res\.status\(validationError \? 400 : 500\)/);
});

test('subprocessor lifecycle is reviewed, locked and non-destructive', () => {
  const repository = source('repositories/tprmRepo.ts');
  const routes = source('routes/tprm.ts');
  const update = repository.slice(repository.indexOf('export async function updateSubprocessor'), repository.indexOf('export async function transitionSubprocessor'));
  const transition = repository.slice(repository.indexOf('export async function transitionSubprocessor'), repository.indexOf('export async function deleteSubprocessor'));
  const deletion = repository.slice(repository.indexOf('export async function deleteSubprocessor'), repository.indexOf('// Vendor Contracts'));
  const route = routes.slice(routes.indexOf("router.post('/subprocessors/:id/transition'"), routes.indexOf('// Vendor Contracts'));

  assert.match(update, /input\.status !== undefined/);
  assert.match(update, /input\.vendorId !== undefined/);
  assert.match(update, /input\.lastReviewed !== undefined/);
  assert.doesNotMatch(update, /status: 'status'/);
  assert.doesNotMatch(update, /lastReviewed: 'last_reviewed'/);
  assert.ok(transition.indexOf('validateSupplierLifecycleReason') < transition.indexOf('pool.connect()'));
  assert.match(transition, /FOR UPDATE/);
  assert.match(transition, /assertSubprocessorTransition/);
  assert.match(transition, /WHERE id = \$1 AND workspace_id = \$2 AND status = \$4/);
  assert.match(transition, /code: 'STALE_STATE'/);
  assert.match(transition, /await client\.query\('COMMIT'\)/);
  assert.match(transition, /await client\.query\('ROLLBACK'\)/);
  assert.doesNotMatch(deletion, /DELETE FROM vendor_subprocessors/);
  assert.match(deletion, /SUBPROCESSOR_DELETE_PROHIBITED/);
  assert.match(route, /action: 'status_change'/);
  assert.match(route, /details: \{ reason: req\.body\.reason \}/);
  assert.match(route, /prohibited \? 409 : 500/);
});

test('vendor creation uses a responsive accessible dialog with retained failures', () => {
  const page = readFileSync(path.resolve(process.cwd(), '../frontend/src/pages/Vendors.tsx'), 'utf8');
  assert.match(page, /useAuth/);
  assert.match(page, /hasPermission\('Vendors', 'create'\)/);
  assert.match(page, /if \(!canCreate\) throw new Error\('Vendors\.create permission is required\.'\)/);
  assert.match(page, /primaryAction=\{canCreate \?/);
  assert.match(page, /<Modal accessibleDialog/);
  assert.match(page, /title="Create New Vendor"/);
  assert.match(page, /htmlFor="vendor-name"/);
  assert.match(page, /htmlFor="vendor-data-types"/);
  assert.match(page, /repeat\(auto-fit, minmax\(min\(100%, 200px\), 1fr\)\)/);
  assert.match(page, /setSubmitError\(cause instanceof Error/);
  assert.match(page, /role="alert"/);
  assert.match(page, /const submitLock = useRef\(false\)/);
  assert.match(page, /if \(submitLock\.current\) return;/);
  assert.match(page, /submitLock\.current = false/);
  assert.match(page, /onClose=\{requestClose\}/);
  assert.match(page, /onClick=\{requestClose\} disabled=\{isSubmitting\}/);
  assert.match(page, /<fieldset[\s\S]*disabled=\{isSubmitting\}[\s\S]*aria-busy=\{isSubmitting\}/);
  assert.doesNotMatch(page, /position: 'fixed'/);
});

test('generic supplier mutations cannot bypass lifecycle transition controls', () => {
  const vendorsRepository = source('repositories/vendorsRepo.ts');
  const tprmRepository = source('repositories/tprmRepo.ts');
  const managementPage = readFileSync(path.resolve(process.cwd(), '../frontend/src/pages/SupplierContractManagement.tsx'), 'utf8');
  const vendorsPage = readFileSync(path.resolve(process.cwd(), '../frontend/src/pages/Vendors.tsx'), 'utf8');
  const assessmentUpdate = tprmRepository.slice(
    tprmRepository.indexOf('export async function updateAssessment'),
    tprmRepository.indexOf('export async function deleteAssessment'),
  );
  const contractUpdate = tprmRepository.slice(
    tprmRepository.indexOf('export async function updateContract'),
    tprmRepository.indexOf('export async function transitionAssessment'),
  );

  assert.match(vendorsRepository, /input\.status !== 'onboarding'/);
  assert.match(vendorsRepository, /createVendor[\s\S]+?validateSupplierRecordInput\(input as unknown as Record<string, unknown>\)[\s\S]+?normalizeVendorInput\(input\)/);
  assert.match(vendorsRepository, /updateVendor[\s\S]+?validateSupplierRecordInput\(input as Record<string, unknown>, true\)[\s\S]+?normalizeVendorInput\(input\)/);
  assert.match(vendorsRepository, /Supplier status can only be changed through the lifecycle transition endpoint/);
  assert.doesNotMatch(vendorsRepository, /fields\.push\(`status = \$/);
  assert.match(tprmRepository, /Assessment status can only be changed through the lifecycle transition endpoint/);
  assert.match(tprmRepository, /Contract status can only be changed through the lifecycle transition endpoint/);
  assert.doesNotMatch(assessmentUpdate, /status: 'status'/);
  assert.doesNotMatch(contractUpdate, /status: 'status'/);
  assert.match(managementPage, /if \(record\) delete payload\.status/);
  assert.doesNotMatch(vendorsPage, /status: 'active'/);
  assert.match(vendorsPage, /status: 'onboarding'/);
});
