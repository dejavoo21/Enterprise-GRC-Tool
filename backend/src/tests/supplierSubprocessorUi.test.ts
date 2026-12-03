import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('subprocessor register is discoverable and uses canonical workspace APIs', () => {
  const app = read('../frontend/src/App.tsx');
  const dashboard = read('../frontend/src/pages/TPRMDashboard.tsx');
  const page = read('../frontend/src/pages/SupplierSubprocessors.tsx');
  assert.match(app, /'tprm-subprocessors': '\/tprm-subprocessors'/);
  assert.match(app, /case 'tprm-subprocessors':[\s\S]*<SupplierSubprocessors/);
  assert.match(dashboard, /fetchVendorSubprocessors\(\)/);
  assert.match(dashboard, /onNavigate\?\.\('tprm-subprocessors'\)/);
  assert.match(page, /fetchVendorSubprocessors\(\)/);
  assert.match(page, /apiCall<Api<Vendor\[\]>>\('\/api\/v1\/vendors'\)/);
  assert.match(page, /\/api\/v1\/tprm\/subprocessors/);
  assert.match(page, /request !== loadSequence\.current/);
  assert.match(page, /requestedWorkspace !== workspaceRef\.current/);
});

test('subprocessor register provides accessible selection, filters and guarded editing', () => {
  const page = read('../frontend/src/pages/SupplierSubprocessors.tsx');
  assert.match(page, /aria-label="Search subprocessors"/);
  assert.match(page, /Filter subprocessors by status/);
  assert.match(page, /tabIndex=\{0\}/);
  assert.match(page, /event\.key === 'Enter' \|\| event\.key === ' '/);
  assert.match(page, /aria-labelledby="subprocessor-detail-title"/);
  assert.match(page, /No live service telemetry or provider assurance is inferred/);
  assert.match(page, /<Modal accessibleDialog/);
  assert.match(page, /submitLock\.current/);
  assert.match(page, /disabled=\{busy \|\| !data\.vendorId \|\| !data\.name\?\.trim\(\)\}/);
  assert.doesNotMatch(page, /method:\s*'DELETE'/);
});
