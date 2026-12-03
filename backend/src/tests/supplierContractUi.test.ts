import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(__dirname, '../../..');

test('supplier and contract entry uses the guarded accessible modal contract', async () => {
  const page = await readFile(path.join(root, 'frontend/src/pages/SupplierContractManagement.tsx'), 'utf8');
  const styles = await readFile(path.join(root, 'frontend/src/pages/SupplierContractManagement.css'), 'utf8');

  assert.match(page, /<Modal accessibleDialog isOpen onClose=\{requestClose\}/);
  assert.match(page, /const submitLock = useRef\(false\);/);
  assert.match(page, /const requestClose = \(\) => \{ if \(!busy && !submitLock\.current\) onClose\(\); \};/);
  assert.match(page, /if \(submitLock\.current\) return;/);
  assert.match(page, /submitLock\.current = true;/);
  assert.match(page, /submitLock\.current = false;/);
  assert.match(page, /<form className="supplierForm" onSubmit=\{save\} aria-busy=\{busy\}>/);
  assert.match(page, /<fieldset disabled=\{busy\}>/);
  assert.match(page, /<label htmlFor=\{id\}>[\s\S]*<input id=\{id\} name=\{name\}/);
  assert.match(page, /htmlFor=\{`supplier-record-\$\{mode\}-vendorId`\}/);
  assert.match(page, /fetchWorkspaceMembers\(requestedWorkspace\)/);
  assert.match(page, /id="supplier-assessment-assessor"/);
  assert.doesNotMatch(page, /Assigned assessor ID/);
  assert.match(page, /sequence !== memberSequence\.current \|\| requestedWorkspace !== workspaceId/);
  assert.match(page, /role="alert"/);
  assert.match(page, /disabled=\{busy\}>\{busy \? 'Saving\.\.\.' : 'Save record'\}/);
  assert.doesNotMatch(page, /className="supplierModal"/);
  assert.match(styles, /\.supplierForm fieldset\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(styles, /@media\(max-width:720px\)[\s\S]*\.supplierForm fieldset\{grid-template-columns:1fr\}/);
});

test('supplier assessment assignees are constrained to authenticated workspace members', async () => {
  const repository = await readFile(path.join(root, 'backend/src/repositories/tprmRepo.ts'), 'utf8');
  const routes = await readFile(path.join(root, 'backend/src/routes/tprm.ts'), 'utf8');
  assert.match(repository, /workspace_user_memberships WHERE workspace_id=\$2 AND user_id=\$7::uuid/);
  assert.match(repository, /key === 'assessorId' \|\| key === 'reviewerId'/);
  assert.ok(repository.includes('workspace_user_memberships WHERE workspace_id=$2 AND user_id=$${param}::uuid'));
  assert.match(repository, /Supplier or assigned assessor is unavailable in this workspace/);
  assert.match(routes, /invalidRelationship \|\| validationError \? 400 : 500/);
  assert.match(routes, /invalidRelationship \? 'INVALID_RELATIONSHIP' : validationError \? 'VALIDATION_ERROR' : 'CREATE_ASSESSMENT_ERROR'/);
});

test('supplier register details are keyboard accessible and lock lifecycle actions', async () => {
  const page = await readFile(path.join(root, 'frontend/src/pages/SupplierContractManagement.tsx'), 'utf8');
  const styles = await readFile(path.join(root, 'frontend/src/pages/SupplierContractManagement.css'), 'utf8');

  assert.match(page, /event\.key==='Enter'\|\|event\.key===' '/);
  assert.match(page, /ref=\{detailRef\}[\s\S]*role="dialog"[\s\S]*aria-modal="false"[\s\S]*aria-labelledby="supplier-detail-title"/);
  assert.match(page, /event\.key==='Escape'&&!busy/);
  assert.match(page, /requestAnimationFrame\(\(\)=>selectedTriggerRef\.current\?\.focus\(\)\)/);
  assert.match(page, /className="supplierButton" disabled=\{busy\} onClick=\{onEdit\}/);
  assert.match(page, /const lifecycleLock=useRef\(false\)/);
  assert.match(page, /const requestTransition=\(next:string\)=>\{if\(!selected\|\|lifecycleLock\.current\)return/);
  assert.match(page, /<Modal accessibleDialog isOpen onClose=\{closeTransitionReview\} title="Review lifecycle change"/);
  assert.match(page, /Current status/);
  assert.match(page, /Proposed status/);
  assert.match(page, /transitionAcknowledged/);
  assert.match(page, /disabled=\{busy\|\|!transitionAcknowledged\|\|transitionReason\.trim\(\)\.length<10\}/);
  assert.match(page, /required minLength=\{10\} maxLength=\{1000\}/);
  assert.match(page, /body:JSON\.stringify\(\{status:review\.next,reason\}\)/);
  assert.doesNotMatch(page, /reason:'Recorded through Supplier and Contract Management'/);
  assert.match(page, /lifecycleLock\.current=true/);
  assert.match(page, /lifecycleLock\.current=false/);
  assert.match(page, /if\(busy\|\|lifecycleLock\.current\)return/);
  assert.match(styles, /\.supplierDetail:focus-visible\{outline:2px solid #2855d7/);
});

test('supplier and contract reads and mutations reject stale workspace context', async () => {
  const page = await readFile(path.join(root, 'frontend/src/pages/SupplierContractManagement.tsx'), 'utf8');
  assert.match(page, /const \{workspaceId\}=useWorkspace\(\)/);
  for (const sequence of ['loadSequence', 'historySequence', 'lifecycleSequence']) {
    assert.match(page, new RegExp(`const ${sequence}=useRef\\(0\\)`));
  }
  assert.match(page, /if\(request!==loadSequence\.current\)return/);
  assert.match(page, /if\(request===historySequence\.current\)setHistory/);
  assert.match(page, /const operation=\+\+lifecycleSequence\.current/);
  assert.match(page, /const reviewedMode=review\.mode;const reviewedId=review\.recordId/);
  assert.match(page, /if\(operation===lifecycleSequence\.current\)\{lifecycleLock\.current=false;setBusy\(false\);\}/);
  assert.match(page, /const submitSequence = useRef\(0\);/);
  assert.match(page, /if \(submission !== submitSequence\.current\) return;/);
  assert.match(page, /if \(submission === submitSequence\.current\) \{\s+submitLock\.current = false/);
});

test('supplier assessment and contract activity opens an exact current-workspace record', async () => {
  const layout = await readFile(path.join(root, 'frontend/src/layouts/MainLayout.tsx'), 'utf8');
  const ledger = await readFile(path.join(root, 'frontend/src/pages/ActivityLedger.tsx'), 'utf8');
  const page = await readFile(path.join(root, 'frontend/src/pages/SupplierContractManagement.tsx'), 'utf8');

  assert.match(layout, /entry\.targetType === 'vendor_assessment'\) return 'tprm-assessments'/);
  assert.match(layout, /entry\.targetType === 'vendor_contract'\) return 'tprm-contracts'/);
  assert.match(layout, /'vendor_subprocessor', 'vendor_assessment', 'vendor_contract'/);
  assert.match(ledger, /vendor_assessment'[\s\S]*`\/tprm-assessments/);
  assert.match(ledger, /vendor_contract'[\s\S]*`\/tprm-contracts/);
  assert.match(ledger, /Open Supplier Assessment/);
  assert.match(ledger, /Open Supplier Contract/);
  assert.match(page, /searchParams\.get\('record'\)/);
  assert.match(page, /records\.find\(record=>record\.id===recordFilter\)\|\|null/);
  assert.match(page, /requested supplier record is not available in this workspace/);
});

test('supplier activity opens the exact current-workspace supplier record', async () => {
  const layout = await readFile(path.join(root, 'frontend/src/layouts/MainLayout.tsx'), 'utf8');
  const ledger = await readFile(path.join(root, 'frontend/src/pages/ActivityLedger.tsx'), 'utf8');
  const page = await readFile(path.join(root, 'frontend/src/pages/SupplierContractManagement.tsx'), 'utf8');

  assert.match(layout, /entry\.targetType === 'vendor'\) return 'vendors'/);
  assert.match(layout, /\['vendor', 'vendor_subprocessor'/);
  assert.match(ledger, /entry\.targetType === 'vendor' \? `\/vendors/);
  assert.match(ledger, /Open Supplier/);
  assert.match(page, /mode==='suppliers'\?vendors/);
  assert.match(page, /requested supplier record is not available in this workspace/);
});
