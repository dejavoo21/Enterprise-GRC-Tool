import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('activity surfaces preserve exact Treatment Plan targets', () => {
  const layout = read('../frontend/src/layouts/MainLayout.tsx');
  const ledger = read('../frontend/src/pages/ActivityLedger.tsx');
  assert.match(layout, /entry\.targetType === 'risk_treatment_plan'\) return 'risks'/);
  assert.match(layout, /tab=treatment-plans&plan=/);
  assert.match(ledger, /entry\.targetType === 'risk_treatment_plan' \? `\/risks/);
  assert.match(ledger, /entry\.targetType === 'risk_treatment_plan' \? 'Open Treatment Plan'/);
});

test('Treatment Plan direct intent resolves only from loaded workspace plans', () => {
  const page = read('../frontend/src/pages/RiskTreatmentWorkspace.tsx');
  assert.match(page, /planFilter \? treatments\.find\(plan => plan\.id === planFilter\)/);
  assert.match(page, /requested Treatment Plan is not available in this workspace/);
  assert.match(page, /next\.delete\('plan'\)/);
  assert.match(page, /clearPlanIntent\(\); selectionTrigger\.current = event\.currentTarget/);
  assert.match(page, /clearPlanIntent\(\); setSelection\(null\)/);
});
