import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertIndependentDecision, assertQuestionnaireResponseAllowed, assertQuestionnaireTransition, validateQuestionnaireQuestionInput, validateQuestionnaireRecordInput, validateQuestionnaireResponseInput, validateSupplierLifecycleReason } from '../services/supplierContractRules.js';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('supplier questionnaire lifecycle is allowlisted and independently reviewed', () => {
  assert.doesNotThrow(() => assertQuestionnaireTransition('draft', 'sent'));
  assert.doesNotThrow(() => assertQuestionnaireTransition('sent', 'in_progress'));
  assert.doesNotThrow(() => assertQuestionnaireTransition('in_progress', 'submitted'));
  assert.doesNotThrow(() => assertQuestionnaireTransition('submitted', 'reviewed'));
  assert.throws(() => assertQuestionnaireTransition('draft', 'reviewed'), /cannot transition/);
  assert.throws(() => assertIndependentDecision('creator-a', 'creator-a', 'approved'), /cannot make the independent/);
  assert.match(validateSupplierLifecycleReason('short') || '', /at least 10/);
  assert.equal(validateSupplierLifecycleReason('Reviewed supplier response package.'), null);
});

test('supplier responses are limited to open non-template questionnaires', () => {
  assert.doesNotThrow(() => assertQuestionnaireResponseAllowed('sent', false));
  assert.doesNotThrow(() => assertQuestionnaireResponseAllowed('in_progress', false));
  assert.throws(() => assertQuestionnaireResponseAllowed('draft', false), /only be recorded/);
  assert.throws(() => assertQuestionnaireResponseAllowed('sent', true), /Template questionnaires/);
});

test('questionnaire metadata is bounded and preserves template relationships', () => {
  const valid = { vendorId: 'vendor-a', name: ' Security review ', questionnaireType: 'security', isTemplate: false, dueDate: '2027-06-30' };
  assert.equal(validateQuestionnaireRecordInput(valid), null);
  assert.equal(validateQuestionnaireRecordInput({ name: 'Reusable', isTemplate: true }), null);
  assert.match(validateQuestionnaireRecordInput({ ...valid, questionnaireType: 'technical' }) || '', /type is invalid/);
  assert.match(validateQuestionnaireRecordInput({ ...valid, dueDate: '2027-02-31' }) || '', /valid ISO date/);
  assert.match(validateQuestionnaireRecordInput({ name: 'Reusable', isTemplate: true, assessmentId: 'assessment-a' }) || '', /cannot be assigned/);
  assert.match(validateQuestionnaireRecordInput({ name: 'Assigned', isTemplate: false }) || '', /supplier is required/i);
  assert.equal(validateQuestionnaireRecordInput({ name: ' Updated ' }, true), null);
});

test('question authoring requires typed bounded scoring input', () => {
  const valid = { questionnaireId: 'questionnaire-a', category: 'Access control', questionText: 'Is MFA enforced?', questionType: 'yes_no', isRequired: true, weight: 5, riskIfNegative: 'high', displayOrder: 1 };
  assert.equal(validateQuestionnaireQuestionInput(valid), null);
  assert.equal(validateQuestionnaireQuestionInput({ ...valid, questionType: 'multiple_choice', options: ['Yes', 'No'] }), null);
  assert.match(validateQuestionnaireQuestionInput({ ...valid, questionType: 'unsupported' }) || '', /type is invalid/);
  assert.match(validateQuestionnaireQuestionInput({ ...valid, weight: 0 }) || '', /between 1 and 100/);
  assert.match(validateQuestionnaireQuestionInput({ ...valid, options: ['Yes'] }) || '', /only supported/);
  assert.match(validateQuestionnaireQuestionInput({ ...valid, questionType: 'multiple_choice', options: ['Yes'] }) || '', /at least two distinct/);
  assert.match(validateQuestionnaireQuestionInput({ ...valid, questionType: 'multiple_choice', options: ['Yes', ' Yes '] }) || '', /at least two distinct/);
});

test('questionnaire responses are validated at the persistence boundary', () => {
  const valid = { questionId: 'question-a', responseText: ' Implemented ', responseValue: { maturity: 3 }, fileUrl: 'https://example.test/evidence' };
  assert.equal(validateQuestionnaireResponseInput(valid), null);
  assert.equal(validateQuestionnaireResponseInput({ questionId: 'question-a', responseValue: {} }), null);
  assert.match(validateQuestionnaireResponseInput({ questionId: 'question-a' }) || '', /response is required/);
  assert.match(validateQuestionnaireResponseInput({ ...valid, responseText: 'x'.repeat(10_001) }) || '', /10000 characters/);
  assert.match(validateQuestionnaireResponseInput({ ...valid, responseValue: [] }) || '', /must be an object/);
  assert.match(validateQuestionnaireResponseInput({ ...valid, fileUrl: 'file:///evidence.pdf' }) || '', /HTTP\(S\)/);
});

test('questionnaire routes enforce permissions, workspace scope and audited lifecycle', () => {
  const routes = read('src/routes/tprm.ts');
  const repo = read('src/repositories/tprmRepo.ts');
  assert.match(routes, /questionnaires\/:id\/transition', requirePermission\('Vendors', 'edit'\)/);
  assert.match(routes, /status === 'reviewed'.*requirePermission\('Vendors', 'approve'\)/s);
  assert.match(routes, /req\.body\?\.reason/);
  assert.match(routes, /questions\/:questionId\/response', requirePermission\('Vendors', 'edit'\)/);
  assert.match(routes, /summary: 'Recorded supplier questionnaire response'/);
  assert.match(routes, /fileUrl && !isSafeExternalReference\(fileUrl\)/);
  assert.match(repo, /vendors WHERE id = \$3 AND workspace_id = \$2 AND archived_at IS NULL/);
  assert.match(repo, /validateQuestionnaireRecordInput/);
  assert.match(repo, /validateQuestionnaireQuestionInput/);
  assert.match(repo, /validateQuestionnaireResponseInput/);
  assert.equal((repo.match(/NULLIF\(BTRIM\((?:r|response)\.file_url\), ''\) IS NOT NULL/g) || []).length, 4);
  assert.match(repo, /status = 'draft'/);
  assert.doesNotMatch(repo.slice(repo.indexOf('const fieldMap', repo.indexOf('export async function updateQuestionnaire')), repo.indexOf('if (fields.length', repo.indexOf('export async function updateQuestionnaire'))), /status:|completionPercentage|reviewedBy/);
  assert.match(repo, /questionnaire\.workspace_id = \$1 AND questionnaire\.id = \$2/);
  const deleteRepository = repo.slice(repo.indexOf('export async function deleteQuestionnaire'), repo.indexOf('// Questionnaire Questions'));
  assert.match(deleteRepository, /WHERE id = \$1 AND workspace_id = \$2/);
  assert.match(deleteRepository, /FOR UPDATE/);
  assert.match(deleteRepository, /status !== 'draft'/);
  assert.match(deleteRepository, /code: 'QUESTIONNAIRE_NOT_DRAFT'/);
  assert.match(deleteRepository, /code: 'STALE_STATE'/);
  assert.match(deleteRepository, /await client\.query\('COMMIT'\)/);
  assert.match(deleteRepository, /await client\.query\('ROLLBACK'\)/);
  const deleteQuestionRepository = repo.slice(repo.indexOf('export async function deleteQuestion'), repo.indexOf('// Questionnaire Responses'));
  assert.match(deleteQuestionRepository, /questionnaire\.workspace_id = \$2/);
  assert.match(deleteQuestionRepository, /questionnaire\.status = 'draft'/);
  const deleteRoute = routes.slice(routes.indexOf("router.delete('/questionnaires/:id'"), routes.indexOf('// Questionnaire Questions'));
  assert.match(deleteRoute, /conflict \? 409 : 500/);
  assert.match(deleteRoute, /QUESTIONNAIRE_NOT_DRAFT/);
  const transitionRepository = repo.slice(repo.indexOf('export async function transitionQuestionnaire'), repo.indexOf('export async function updateQuestionnaire'));
  assert.ok(transitionRepository.indexOf('validateSupplierLifecycleReason') < transitionRepository.indexOf('pool.connect()'));
  assert.match(transitionRepository, /FOR UPDATE OF q/);
  assert.match(transitionRepository, /code: 'STALE_STATE'/);
  assert.match(transitionRepository, /required_question\.is_required = true/);
  assert.match(transitionRepository, /requiredUnansweredCount > 0/);
  assert.doesNotMatch(transitionRepository, /completionPercentage \?\? 0\) < 100/);
  assert.match(routes, /CREATE_QUESTIONNAIRE_ERROR/);
  assert.match(routes, /CREATE_QUESTION_ERROR/);
  assert.match(routes, /invalidRelationship \|\| validationError \? 400 : 500/);
  const responseRepository = repo.slice(repo.indexOf('export async function upsertResponse'), repo.indexOf('function rowToSubprocessor'));
  assert.ok(responseRepository.indexOf('validateQuestionnaireResponseInput') < responseRepository.indexOf('pool.connect()'));
  assert.match(responseRepository, /FOR UPDATE OF questionnaire/);
  assert.match(responseRepository, /const aggregate = await client\.query/);
  assert.match(responseRepository, /await client\.query\('COMMIT'\)/);
  assert.match(responseRepository, /await client\.query\('ROLLBACK'\)/);
  assert.match(responseRepository, /code: 'INVALID_RELATIONSHIP'/);
  assert.match(responseRepository, /code: 'STALE_STATE'/);
  const responseRoute = routes.slice(routes.indexOf("router.post('/questions/:questionId/response'"), routes.indexOf("router.get('/subprocessors'"));
  assert.match(responseRoute, /conflict \? 409 : 500/);
});

test('questionnaire destination renders a real selection-led workflow', () => {
  const app = read('../frontend/src/App.tsx');
  const page = read('../frontend/src/pages/SupplierQuestionnaires.tsx');
  assert.match(app, /case 'tprm-questionnaires':[\s\S]*<SupplierQuestionnaires/);
  assert.match(page, /Supplier Questionnaires/);
  assert.match(page, /fetchVendorQuestionnaireResponses/);
  assert.match(page, /Review independent approval/);
  assert.match(page, /Review questionnaire lifecycle change/);
  assert.match(page, /transitionReason\.trim\(\)\.length < 10/);
  assert.match(page, /transitionAcknowledged/);
  assert.match(page, /actionLock\.current/);
  assert.match(page, /workspaceRef\.current/);
});

test('questionnaire activity opens the exact current-workspace record', () => {
  const layout = read('../frontend/src/layouts/MainLayout.tsx');
  const ledger = read('../frontend/src/pages/ActivityLedger.tsx');
  const page = read('../frontend/src/pages/SupplierQuestionnaires.tsx');
  assert.match(layout, /vendor_questionnaire'\) return 'tprm-questionnaires'/);
  assert.match(layout, /vendor_questionnaire'[\s\S]*return `record=/);
  assert.match(ledger, /vendor_questionnaire'[\s\S]*`\/tprm-questionnaires/);
  assert.match(ledger, /Open Supplier Questionnaire/);
  assert.match(page, /searchParams\.get\('record'\)/);
  assert.match(page, /records\.find\(record => record\.id === requestedRecord\)/);
  assert.match(page, /requested supplier questionnaire is not available in this workspace/);
});
