import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('SoA activity routes to the canonical Statement of Applicability workspace', () => {
  const resolver = read('../frontend/src/lib/activityTarget.ts');

  assert.match(resolver, /entry\.targetType === 'soa_document'[\s\S]*target\('soa', 'Open Statement of Applicability', id \? `record=\$\{id\}`/);
});

test('SoA workspace resolves an activity deep link inside the authenticated workspace', () => {
  const page = read('../frontend/src/pages/GovernanceApplicability.tsx');

  assert.match(page, /searchParams\.get\('record'\)/);
  assert.match(page, /soa\.find\(candidate=>candidate\.id===requestedSoaId\)/);
  assert.match(page, /setTab\('soa'\)/);
  assert.match(page, /requested Statement of Applicability version is not available in this workspace/);
});

test('RACI activity opens its canonical current-workspace Control', () => {
  const resolver = read('../frontend/src/lib/activityTarget.ts');
  const controls = read('../frontend/src/pages/Controls.tsx');

  assert.match(resolver, /entry\.targetType === 'control'[\s\S]*target\('controls', 'Open Control', id \? `record=\$\{id\}`/);
  assert.match(controls, /searchParams\.get\('record'\)/);
  assert.match(controls, /controls\.find\(control => control\.id === linkedRecord\)/);
  assert.match(controls, /requested Control is not available in this workspace/);
});

test('Governance document activity opens its canonical current-workspace document', () => {
  const resolver = read('../frontend/src/lib/activityTarget.ts');
  const documents = read('../frontend/src/pages/GovernanceDocuments.tsx');

  assert.match(resolver, /entry\.targetType === 'governance_document'[\s\S]*target\('governance-documents', 'Open Governance Document', id \? `source=\$\{id\}`/);
  assert.match(documents, /searchParams\.get\('source'\)/);
  assert.match(documents, /loadedDocuments\.find\(\(item\) => item\.id === requestedDocumentId\)/);
  assert.match(documents, /requested Governance Document is not available in this workspace/);
});
