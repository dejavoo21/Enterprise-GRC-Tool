import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('SoA activity routes to the canonical Statement of Applicability workspace', () => {
  const layout = read('../frontend/src/layouts/MainLayout.tsx');
  const ledger = read('../frontend/src/pages/ActivityLedger.tsx');

  assert.match(layout, /entry\.targetType === 'soa_document'\) return 'soa'/);
  assert.match(ledger, /entry\.targetType === 'soa_document' \? `\/soa\$\{entry\.targetId \? `\?record=\$\{encodeURIComponent\(entry\.targetId\)\}` : ''\}` : null/);
  assert.match(ledger, /Open Statement of Applicability/);
  assert.match(ledger, /navigate\(selectedTargetPath\)/);
  assert.match(layout, /entry\.targetType === 'soa_document' && entry\.targetId \? `record=\$\{encodeURIComponent\(entry\.targetId\)\}` : undefined/);
});

test('SoA workspace resolves an activity deep link inside the authenticated workspace', () => {
  const page = read('../frontend/src/pages/GovernanceApplicability.tsx');

  assert.match(page, /searchParams\.get\('record'\)/);
  assert.match(page, /soa\.find\(candidate=>candidate\.id===requestedSoaId\)/);
  assert.match(page, /setTab\('soa'\)/);
  assert.match(page, /requested Statement of Applicability version is not available in this workspace/);
});
