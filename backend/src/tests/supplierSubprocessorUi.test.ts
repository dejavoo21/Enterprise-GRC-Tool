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
  assert.doesNotMatch(page, /id="subprocessor-status"/);
  assert.doesNotMatch(page, /riskTier: data\.riskTier, status: data\.status/);
  assert.match(page, /record \? \{\} : \{ vendorId: data\.vendorId \}/);
  assert.match(page, /disabled=\{Boolean\(record\)\}/);
  assert.match(page, /supplier relationship is immutable after creation/);
  assert.doesNotMatch(page, /input\('lastReviewed'/);
  assert.match(page, /Review subprocessor lifecycle change/);
  assert.match(page, /subprocessors\/\$\{review\.record\.id\}\/transition/);
  assert.match(page, /reason: reason\.trim\(\)/);
  assert.match(page, /I have reviewed the subprocessor, supplier, current status and proposed lifecycle change/);
  assert.match(page, /reason\.trim\(\)\.length < 10/);
  assert.doesNotMatch(page, /method:\s*'DELETE'/);
});

test('subprocessor detail exposes workspace-scoped canonical activity with stale-selection guards', () => {
  const routes = read('src/routes/tprm.ts');
  const page = read('../frontend/src/pages/SupplierSubprocessors.tsx');
  const types = read('../frontend/src/types/activity.ts');
  const route = routes.slice(routes.indexOf("router.get('/subprocessors/:id/activity'"), routes.indexOf("router.post('/subprocessors'"));
  assert.match(route, /getSubprocessorById\(workspaceId, req\.params\.id\)/);
  assert.match(route, /getActivityLog\(\{/);
  assert.match(route, /entityType: 'vendor_subprocessor'/);
  assert.match(route, /entityId: subprocessor\.id/);
  assert.match(types, /'vendor_subprocessor'/);
  assert.match(page, /subprocessors\/\$\{requestedId\}\/activity/);
  assert.match(page, /request === historySequence\.current/);
  assert.match(page, /requestedWorkspace === workspaceRef\.current/);
  assert.match(page, /requestedId === selected\?\.id/);
  assert.match(page, /Activity history is unavailable/);
  assert.match(page, /No activity has been recorded for this subprocessor yet/);
});

test('subprocessor activity navigates to the exact current-workspace record', () => {
  const layout = read('../frontend/src/layouts/MainLayout.tsx');
  const ledger = read('../frontend/src/pages/ActivityLedger.tsx');
  const page = read('../frontend/src/pages/SupplierSubprocessors.tsx');
  assert.match(layout, /entry\.targetType === 'vendor_subprocessor'\) return 'tprm-subprocessors'/);
  assert.match(layout, /\['vendor_subprocessor', 'vendor_assessment', 'vendor_contract'\]\.includes\(entry\.targetType\)\) return `record=/);
  assert.match(ledger, /entry\.targetType === 'vendor_subprocessor' \? `\/tprm-subprocessors/);
  assert.match(ledger, /Open Subprocessor/);
  assert.match(page, /searchParams\.get\('record'\)/);
  assert.match(page, /records\.find\(record => record\.id === requestedRecord\)/);
  assert.match(page, /requested subprocessor is not available in this workspace/);
});
