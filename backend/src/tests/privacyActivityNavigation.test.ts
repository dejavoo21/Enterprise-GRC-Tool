import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(__dirname, '../../..');
const targets = ['privacy_data_inventory', 'privacy_ropa', 'privacy_dpia', 'privacy_risk', 'privacy_consent', 'privacy_dsar', 'privacy_breach', 'privacy_retention', 'privacy_transfer', 'privacy_third_party', 'privacy_data_governance', 'privacy_lineage', 'privacy_quality', 'privacy_discovery', 'privacy_audit', 'privacy_report'];

test('Privacy activity opens exact current-workspace records across the canonical workspace', async () => {
  const layout = await readFile(path.join(root, 'frontend/src/layouts/MainLayout.tsx'), 'utf8');
  const ledger = await readFile(path.join(root, 'frontend/src/pages/ActivityLedger.tsx'), 'utf8');
  const page = await readFile(path.join(root, 'frontend/src/pages/PrivacyDataGovernance.tsx'), 'utf8');

  for (const target of targets) {
    assert.match(layout, new RegExp(`'${target}'`));
    assert.match(ledger, new RegExp(target));
    assert.match(page, new RegExp(`privacy-activity-${target}`));
  }
  assert.match(layout, /return 'privacy-data-governance'/);
  assert.match(ledger, /`\/privacy-data-governance\$\{entry\.targetId/);
  assert.match(ledger, /Open Retention Record/);
  assert.match(page, /hasPrivacyActivityRecord\(state, routeRecordType, routeRecordId\)/);
  assert.match(page, /setRouteRecordUnavailable\(!available\)/);
  assert.match(page, /requested privacy record is not available in this workspace/);
  assert.match(page, /scrollIntoView\(\{ block: 'center' \}\)/);
  assert.match(page, /previewWithTarget\(stateData\.consents/);
  assert.match(page, /previewWithTarget\(stateData\.retentionRecords/);
  assert.match(page, /previewWithTarget\(stateData\.transfers/);
  assert.match(page, /previewWithTarget\(stateData\.thirdParties/);
  assert.match(page, /previewWithTarget\(stateData\.lineages/);
  assert.match(page, /previewWithTarget\(stateData\.discoveryRecords/);
});
