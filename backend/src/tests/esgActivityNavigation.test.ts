import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(__dirname, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

const activityTypes = [
  'esg_environmental_metric',
  'esg_carbon_record',
  'esg_social_metric',
  'esg_governance_metric',
  'esg_risk',
  'esg_kpi',
  'esg_target',
  'esg_supplier',
  'esg_incident',
  'esg_report',
];

const activityCollections: Record<string, string> = {
  esg_environmental_metric: 'environmentalMetrics',
  esg_carbon_record: 'carbonRecords',
  esg_social_metric: 'socialMetrics',
  esg_governance_metric: 'governanceMetrics',
  esg_risk: 'risks',
  esg_kpi: 'kpis',
  esg_target: 'targets',
  esg_supplier: 'suppliers',
  esg_incident: 'incidents',
  esg_report: 'reports',
};

test('every emitted ESG activity type resolves to the canonical exact-record route', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  const routes = read('backend/src/routes/esg.ts');

  for (const type of activityTypes) {
    assert.match(routes, new RegExp(`targetType: '${type}'`));
    assert.match(resolver, new RegExp(`${type}: 'Open`));
  }
  assert.match(resolver, /target\('esg-management', esgLabels\[entry\.targetType\], id \? `recordType=\$\{encodeURIComponent\(entry\.targetType\)\}&record=\$\{id\}`/);
});

test('ESG deep links resolve only against guarded active-workspace state', () => {
  const page = read('frontend/src/pages/EsgManagement.tsx');

  assert.match(page, /const requestedType = searchParams\.get\('recordType'\) \|\| ''/);
  assert.match(page, /const requestedCollections: Record<string, Array<\{id:string\}>>/);
  for (const type of activityTypes) {
    assert.ok(page.includes(`${type}: state?.${activityCollections[type]} || []`));
  }
  assert.match(page, /requestedCollections\[requestedType\]\?\.some\(item=>item\.id===requestedId\)/);
  assert.match(page, /The requested ESG record is unavailable in this workspace or outside your permitted scope/);
  assert.match(page, /No record from another workspace was opened/);
});

test('ESG exact records are focused and user entry actions consume stale route intent', () => {
  const page = read('frontend/src/pages/EsgManagement.tsx');
  const styles = read('frontend/src/pages/EsgManagement.css');

  for (const type of activityTypes) assert.ok(page.includes(`targetProps('${type}'`));
  assert.match(page, /data-esg-target/);
  assert.match(page, /scrollIntoView\(\{block:'center'\}\)/);
  assert.match(page, /target\?\.focus\(\{preventScroll:true\}\)/);
  assert.match(page, /next\.delete\('recordType'\)/);
  assert.match(page, /next\.delete\('record'\)/);
  assert.match(page, /const openEntry = \(kind:EsgEntryKind\) => \{ const permission=entryPermission\(kind\);if\(!permission\.allowed\)\{setError\(permission\.message\);return;\}clearRequestedRecord\(\)/);
  assert.match(styles, /\.esgRequestedRecord/);
});
