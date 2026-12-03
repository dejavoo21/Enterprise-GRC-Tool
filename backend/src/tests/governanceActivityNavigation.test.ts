import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('SoA activity routes to the canonical Statement of Applicability workspace', () => {
  const layout = read('../frontend/src/layouts/MainLayout.tsx');
  const ledger = read('../frontend/src/pages/ActivityLedger.tsx');

  assert.match(layout, /entry\.targetType === 'soa_document'\) return 'soa'/);
  assert.match(ledger, /entry\.targetType === 'soa_document' \? `\/soa/);
  assert.match(ledger, /\?record=\$\{encodeURIComponent\(entry\.targetId\)\}/);
  assert.match(ledger, /Open Statement of Applicability/);
  assert.match(ledger, /navigate\(selectedTargetPath\)/);
  assert.match(layout, /getActivitySearch\(entry: ActivityLedgerEntry\)/);
  assert.match(layout, /getActivitySearch\(entry\)/);
});

test('SoA workspace resolves an activity deep link inside the authenticated workspace', () => {
  const page = read('../frontend/src/pages/GovernanceApplicability.tsx');

  assert.match(page, /searchParams\.get\('record'\)/);
  assert.match(page, /soa\.find\(candidate=>candidate\.id===requestedSoaId\)/);
  assert.match(page, /setTab\('soa'\)/);
  assert.match(page, /requested Statement of Applicability version is not available in this workspace/);
});

test('RACI activity opens its canonical current-workspace Control', () => {
  const layout = read('../frontend/src/layouts/MainLayout.tsx');
  const ledger = read('../frontend/src/pages/ActivityLedger.tsx');
  const controls = read('../frontend/src/pages/Controls.tsx');

  assert.match(layout, /entry\.targetType === 'soa_document' \|\| entry\.targetType === 'control'/);
  assert.match(ledger, /entry\.targetType === 'control' \? `\/controls/);
  assert.match(ledger, /Open Control/);
  assert.match(controls, /searchParams\.get\('record'\)/);
  assert.match(controls, /controls\.find\(control => control\.id === linkedRecord\)/);
  assert.match(controls, /requested Control is not available in this workspace/);
});

test('Governance document activity opens its canonical current-workspace document', () => {
  const layout = read('../frontend/src/layouts/MainLayout.tsx');
  const ledger = read('../frontend/src/pages/ActivityLedger.tsx');
  const documents = read('../frontend/src/pages/GovernanceDocuments.tsx');

  assert.match(layout, /entry\.targetType === 'governance_document'\) return `source=/);
  assert.match(ledger, /entry\.targetType === 'governance_document' \? `\/governance-documents/);
  assert.match(ledger, /Open Governance Document/);
  assert.match(documents, /searchParams\.get\('source'\)/);
  assert.match(documents, /loadedDocuments\.find\(\(item\) => item\.id === requestedDocumentId\)/);
  assert.match(documents, /requested Governance Document is not available in this workspace/);
});
