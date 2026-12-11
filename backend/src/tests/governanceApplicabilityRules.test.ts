import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { assertImportTransition, assertIndependentApproval, assertRaciTransition, assertSoaTransition, redactSoaControl, validateGovernanceImportBatch, validateGovernanceImportDecisionReason, validateGovernanceLifecycleReason, validateGovernanceScope, validateImportRows, validateRaciAssignment, validateSoaControl, validateSoaDraft, validateSoaPublicationReason, validateSoaVersionJustification } from '../services/governanceApplicabilityRules.js';
import fs from 'node:fs';
import path from 'node:path';

const frontendRoot = path.resolve(process.cwd(), '../frontend/src');

describe('governance applicability rules', () => {
  it('requires accountable and responsible assignments for RACI approval', () => {
    assert.match(validateRaciAssignment({ status: 'draft', accountable: ' ', responsible: ['Owner'] }) || '', /Accountable/);
    assert.match(validateRaciAssignment({ status: 'draft', accountable: 'CISO', responsible: [' '] }) || '', /Responsible/);
    assert.match(validateRaciAssignment({ status: 'approved', responsible: ['Owner'] }) || '', /Accountable/);
    assert.match(validateRaciAssignment({ status: 'approved', accountable: 'CISO', responsible: [] }) || '', /Responsible/);
    assert.equal(validateRaciAssignment({ status: 'approved', accountable: 'CISO', responsible: ['Control team'] }), null);
  });
  it('requires bounded and typed RACI assignment context', () => {
    assert.match(validateRaciAssignment({ accountable: 'CISO', responsible: 'Security' }) || '', /must be an array/);
    assert.match(validateRaciAssignment({ accountable: 'CISO', responsible: ['Security'], consulted: Array.from({length:101},(_,index)=>`Role ${index}`) }) || '', /100/);
    assert.match(validateRaciAssignment({ accountable: 'CISO', responsible: ['Security'], location: {} }) || '', /must be text/);
    assert.match(validateRaciAssignment({ accountable: 'CISO', responsible: ['Security'], reviewFrequency: 'weekly' }) || '', /annual, quarterly or monthly/);
    assert.match(validateRaciAssignment({ accountable: 'CISO', responsible: ['Security'], nextReview: 'not-a-date' }) || '', /valid ISO date/);
    assert.equal(validateRaciAssignment({ accountable: ' CISO ', responsible: [' Security '], consulted: [], informed: [], reviewFrequency: 'annual', nextReview: '2027-01-31' }), null);
  });
  it('rejects malformed SoA drafts before persistence', () => {
    assert.match(validateSoaDraft({ frameworkCode: ' ', frameworkVersion: '2022', scopeName: 'ISMS' }) || '', /Framework code/);
    assert.match(validateSoaDraft({ frameworkCode: 'ISO27001', frameworkVersion: '2022', scopeName: ' ' }) || '', /Scope name/);
    assert.match(validateSoaDraft({ frameworkCode: 'ISO27001', frameworkVersion: '2022', scopeName: 'ISMS', changeJustification: {} }) || '', /must be text/);
    assert.equal(validateSoaDraft({ frameworkCode: ' ISO27001 ', frameworkVersion: ' 2022 ', scopeName: ' ISMS ' }), null);
  });
  it('requires bounded governance scope metadata', () => {
    assert.match(validateGovernanceScope({ name: ' ' }) || '', /Scope name/);
    assert.match(validateGovernanceScope({ name: 'ISMS', businessUnit: {} }) || '', /must be text/);
    assert.match(validateGovernanceScope({ name: 'ISMS', location: 'x'.repeat(201) }) || '', /200/);
    assert.match(validateGovernanceScope({ name: 'ISMS', description: 'x'.repeat(2001) }) || '', /2000/);
    assert.equal(validateGovernanceScope({ name: ' ISMS ', businessUnit: ' Security ', location: ' London ' }), null);
  });
  it('separates scope assignments and detects duplicate import rows', () => {
    const result = validateImportRows([{ controlId: 'A.5.1', scope: 'London', accountable: 'CISO', responsible:['Security'] }, { controlId: 'A.5.1', scope: 'Paris', accountable: 'CISO', responsible:['Security'] }, { controlId: 'A.5.1', scope: 'London', accountable: 'CISO', responsible:['Security'] }], 'raci');
    assert.deepEqual(result.map(item => item.valid), [true, true, false]);
  });
  it('normalizes and validates imported RACI role context', () => {
    const valid = validateImportRows([{ controlId: 'A.5.1', scope: 'London', accountable: 'CISO', responsible: 'Security, Operations', consulted: 'Legal', informed: ['Board'], reviewFrequency: 'quarterly' }], 'raci');
    assert.equal(valid[0].valid, true);
    const invalid = validateImportRows([{ controlId: 'A.5.2', scope: 'London', accountable: 'CISO', responsible: 'Security', consulted: {}, reviewFrequency: 'weekly' }], 'raci');
    assert.equal(invalid[0].valid, false);
    assert.ok(invalid[0].errors.some(error => /Consulted assignments must be an array|Review frequency/.test(error)));
  });
  it('enforces applicability and implementation integrity', () => {
    assert.match(validateSoaControl({ applicable: 'true', justification: 'Required', implementationStatus: 'implemented' }) || '', /true or false/);
    assert.match(validateSoaControl({ applicable: true, justification: 'Required', implementationStatus: 'unknown' }) || '', /valid implementation status/);
    assert.match(validateSoaControl({ applicable: false, justification: '', implementationStatus: 'not_applicable' }) || '', /justification/);
    assert.match(validateSoaControl({ applicable: true, justification: 'Required', implementationStatus: 'implemented', implementationDescription: '' }) || '', /description/);
    assert.match(validateSoaControl({ applicable: true, justification: 'Required', implementationStatus: 'not_implemented', evidenceIds: 'E-1' }) || '', /must be an array/);
    assert.match(validateSoaControl({ applicable: true, justification: 'Required', implementationStatus: 'not_implemented', riskIds: Array.from({length:101},(_,index)=>`R-${index}`) }) || '', /100/);
    assert.equal(validateSoaControl({ applicable: false, justification: 'Outside scope', implementationStatus: 'not_applicable' }), null);
  });
  it('protects lifecycle and independent approval', () => {
    assert.throws(() => assertRaciTransition('draft', 'approved'));
    assert.throws(() => assertSoaTransition('approved', 'draft'));
    assert.throws(() => assertIndependentApproval('author@example.com', 'AUTHOR@example.com'), /Independent/);
    assert.match(validateGovernanceLifecycleReason('short') || '', /at least 10/);
    assert.match(validateGovernanceLifecycleReason('x'.repeat(1001)) || '', /1000/);
    assert.equal(validateGovernanceLifecycleReason('Reviewed against the current control ownership record.'), null);
  });
  it('requires a bounded substantive SoA version justification', () => {
    assert.match(validateSoaVersionJustification('short') || '', /at least 10/);
    assert.match(validateSoaVersionJustification('x'.repeat(2001)) || '', /2000/);
    assert.equal(validateSoaVersionJustification(' Updated after the annual applicability review. '), null);
  });
  it('requires a bounded substantive SoA publication rationale', () => {
    assert.match(validateSoaPublicationReason('short') || '', /at least 10/);
    assert.match(validateSoaPublicationReason('x'.repeat(1001)) || '', /1000/);
    assert.equal(validateSoaPublicationReason(' Approved for the reviewed external audience. '), null);
  });
  it('redacts confidential internal SoA fields from public exports', () => {
    assert.deepEqual(redactSoaControl({ control_id: 'A.5.1', implementation_description: 'secret', evidence_ids: ['E-1'], risk_ids: ['R-1'], justification: 'Included' }), { control_id: 'A.5.1', justification: 'Included' });
  });
  it('validates SoA dry-run imports without inventing values', () => {
    const result = validateImportRows([{ controlId: 'A.5.1', scope: 'ISMS', documentId: 'soa-1', applicable: true, justification: '', implementationStatus: 'not_implemented' }], 'soa');
    assert.equal(result[0].valid, false);
    assert.ok(result[0].errors.some(error => /justification/i.test(error)));
    const valid = validateImportRows([{ controlId: 'A.5.1', scope: 'ISMS', documentId: 'soa-1', applicable: 'false', justification: 'Outside the reviewed scope.', implementationStatus: 'not_applicable' }], 'soa');
    assert.equal(valid[0].valid, true);
    const invalid = validateImportRows([{ controlId: 'A.5.2', scope: 'ISMS', documentId: 'soa-1', applicable: 'yes', justification: 'Outside the reviewed scope.', implementationStatus: 'not_applicable' }], 'soa');
    assert.equal(invalid[0].valid, false);
    assert.ok(invalid[0].errors.some(error => /true or false/.test(error)));
  });
  it('requires bounded, explicit governance import batch metadata', () => {
    assert.match(validateGovernanceImportBatch({ kind: 'unknown', sourceName: 'Register', rows: [{}] }) || '', /raci or soa/);
    assert.match(validateGovernanceImportBatch({ kind: 'raci', sourceName: ' ', rows: [{}] }) || '', /source name/);
    assert.match(validateGovernanceImportBatch({ kind: 'soa', sourceName: 'Register', rows: [] }) || '', /At least one/);
    assert.match(validateGovernanceImportBatch({ kind: 'soa', sourceName: 'Register', rows: ['invalid'] }) || '', /must be an object/);
    assert.match(validateGovernanceImportBatch({ kind: 'soa', sourceName: 'Register', rows: Array.from({length:1001},()=>({})) }) || '', /1000/);
    assert.equal(validateGovernanceImportBatch({ kind: 'raci', sourceName: ' Reviewed register ', rows: [{}] }), null);
  });
  it('requires controlled approval before import application',()=>{
    assert.doesNotThrow(()=>assertImportTransition('preview','pending_approval'));
    assert.doesNotThrow(()=>assertImportTransition('pending_approval','approved'));
    assert.doesNotThrow(()=>assertImportTransition('approved','applied'));
    assert.throws(()=>assertImportTransition('preview','applied'),/Invalid governance import transition/);
  });
  it('requires a bounded substantive governance import decision rationale', () => {
    assert.match(validateGovernanceImportDecisionReason('short') || '', /at least 10/);
    assert.match(validateGovernanceImportDecisionReason('x'.repeat(1001)) || '', /1000/);
    assert.equal(validateGovernanceImportDecisionReason(' Approved after reviewing every validated import row. '), null);
  });
  it('requires reviewed import actions and preserves decision rationale', () => {
    const page = fs.readFileSync(path.join(frontendRoot, 'pages/GovernanceApplicability.tsx'), 'utf8');
    assert.match(page, /requestImportAction\(batch,'submit'\)/);
    assert.match(page, /requestImportAction\(batch,'approve'\)/);
    assert.match(page, /requestImportAction\(batch,'reject'\)/);
    assert.match(page, /requestImportAction\(batch,'apply'\)/);
    assert.match(page, /title="Review governance import action"/);
    assert.match(page, /Current status/);
    assert.match(page, /Requested action/);
    assert.match(page, /importAcknowledged/);
    assert.match(page, /reason:importReason\.trim\(\)/);
    assert.match(page, /importReason\.trim\(\)\.length<10/);
    assert.match(page, /maxLength=\{1000\}/);
    assert.doesNotMatch(page, /reason:`Import \$\{action\} decision recorded\.`/);
  });
  it('requires reviewed RACI and SoA lifecycle actions with recorded rationale', () => {
    const page = fs.readFileSync(path.join(frontendRoot, 'pages/GovernanceApplicability.tsx'), 'utf8');
    assert.match(page, /title="Review governance lifecycle action"/);
    assert.match(page, /requestGovernanceAction\(\{kind:'raci'/);
    assert.match(page, /requestTransition\(\{kind:'soa'/);
    assert.match(page, /governanceAcknowledged/);
    assert.match(page, /governanceReason\.trim\(\)/);
    assert.match(page, /governanceReason\.trim\(\)\.length<10/);
    assert.match(page, /action==='submit'\?'transition':action/);
    assert.match(page, /body:JSON\.stringify\(action==='submit'\?\{status:'under_review',reason\}:\{reason\}\)/);
    assert.match(page, /action:'return'/);
    assert.equal((page.match(/>Return to draft<\/Button>/g) || []).length, 2);
    assert.doesNotMatch(page, /Submitted for governed review\./);
    assert.doesNotMatch(page, /Approved after independent review\./);
  });
  it('uses canonical workspace selectors for SoA control relationships', () => {
    const page = fs.readFileSync(path.join(frontendRoot, 'pages/GovernanceApplicability.tsx'), 'utf8');
    const selector = fs.readFileSync(path.join(frontendRoot, 'components/SoaControlLinkSelector.tsx'), 'utf8');
    const controlSelector = fs.readFileSync(path.join(frontendRoot, 'components/GovernanceControlSelect.tsx'), 'utf8');
    assert.match(page, /<SoaControlLinkSelector/);
    assert.match(page, /<GovernanceControlSelect value=\{raciControlId\}/);
    assert.match(controlSelector, /const workspaceRef = useRef\(currentWorkspace\.id\)/);
    assert.match(controlSelector, /if \(workspaceRef\.current !== workspaceId\)/);
    assert.match(controlSelector, /selectionHandlersRef\.current\.onChange\(''\)/);
    assert.match(controlSelector, /selectionHandlersRef\.current\.onSelect\?\.\(null\)/);
    assert.doesNotMatch(page, /name="(?:controlId|riskIds|policyIds|evidenceIds)"/);
    assert.ok(controlSelector.includes('/api/v1/controls'));
    for (const endpoint of ['/api/v1/risks', '/api/v1/governance-documents?docType=policy', '/api/v1/evidence']) assert.ok(selector.includes(endpoint));
    assert.match(selector, /sequence !== requestSequence\.current \|\| workspaceId !== currentWorkspace\.id/);
    assert.match(controlSelector, /sequence !== requestSequence\.current \|\| workspaceId !== currentWorkspace\.id/);
    assert.match(controlSelector, /MAX_RENDERED_CONTROLS = 100/);
    assert.match(controlSelector, /Search title, owner, reference or status/);
    assert.match(controlSelector, /first \$\{MAX_RENDERED_CONTROLS\} shown; refine your search/);
    assert.match(page, /disabled=\{Boolean\(entryAction\)\|\|!canCreateControls\|\|!raciControlId\|\|!raciFormValid\}/);
    assert.match(page, /disabled=\{Boolean\(entryAction\)\|\|!canCreateControls\|\|!soaFormValid\}/);
    assert.match(selector, /metadata is a governed reference and does not prove that a binary attachment is stored/);
  });
});
