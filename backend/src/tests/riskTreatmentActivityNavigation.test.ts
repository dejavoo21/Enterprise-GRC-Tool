import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('activity surfaces preserve exact Treatment Plan targets', () => {
  const layout = read('../frontend/src/layouts/MainLayout.tsx');
  const ledger = read('../frontend/src/pages/ActivityLedger.tsx');
  const resolver = read('../frontend/src/lib/activityTarget.ts');
  const operations = read('../frontend/src/pages/RiskOperationalActivity.tsx');
  assert.match(layout, /resolveActivityTarget\(entry\)/);
  assert.match(ledger, /resolveActivityTarget\(selected\)/);
  assert.match(resolver, /entry\.targetType === 'risk_treatment_plan'[\s\S]*tab=treatment-plans&plan=/);
  assert.match(resolver, /'Open Treatment Plan'/);
  assert.match(operations, /activityTarget\?<button/);
  assert.match(resolver, /entry\.targetType === 'risk_treatment_plan'[\s\S]*target\('risks', 'Open Treatment Plan', id \? `tab=treatment-plans&plan=\$\{id\}`/);
});

test('Treatment Plan direct intent resolves only from loaded workspace plans', () => {
  const page = read('../frontend/src/pages/RiskTreatmentWorkspace.tsx');
  assert.match(page, /planFilter \? treatments\.find\(plan => plan\.id === planFilter\)/);
  assert.match(page, /requested Treatment Plan is not available in this workspace/);
  assert.match(page, /next\.delete\('plan'\)/);
  assert.match(page, /clearPlanIntent\(\); selectionTrigger\.current = event\.currentTarget/);
  assert.match(page, /clearPlanIntent\(\); setSelection\(null\)/);
});

test('Risk Intelligence treatment effectiveness activity opens its canonical persisted record', () => {
  const resolver = read('../frontend/src/lib/activityTarget.ts');
  const page = read('../frontend/src/pages/RiskIntelligenceWorkspace.tsx');
  assert.match(resolver, /entry\.targetType === 'risk_treatment'[\s\S]*signalType=risk_treatment&signal=/);
  assert.match(resolver, /'Open Treatment Effectiveness'/);
  assert.match(page, /requestedSignalType==='risk_treatment'[\s\S]*state\.treatments\.find\(item=>item\.id===requestedSignalId\)/);
  assert.match(page, /kind:'Treatment effectiveness'/);
  assert.match(page, /'riskId' in selectedSignal\.record[\s\S]*selectedSignal\.record\.riskId/);
  assert.match(page, /The requested record is not available in this workspace/);
});
