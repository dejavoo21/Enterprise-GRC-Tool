import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(__dirname, '../../..');
const targets = ['privacy_data_inventory', 'privacy_ropa', 'privacy_dpia', 'privacy_risk', 'privacy_consent', 'privacy_dsar', 'privacy_breach', 'privacy_retention', 'privacy_transfer', 'privacy_third_party', 'privacy_data_governance', 'privacy_lineage', 'privacy_quality', 'privacy_discovery', 'privacy_audit', 'privacy_compliance_program', 'privacy_report'];

test('Privacy activity opens exact current-workspace records across the canonical workspace', async () => {
  const resolver = await readFile(path.join(root, 'frontend/src/lib/activityTarget.ts'), 'utf8');
  const page = await readFile(path.join(root, 'frontend/src/pages/PrivacyDataGovernance.tsx'), 'utf8');

  for (const target of targets) {
    assert.match(resolver, new RegExp(`${target}: 'Open`));
    assert.match(page, new RegExp(`privacy-activity-${target}`));
  }
  assert.match(resolver, /privacyLabels\[entry\.targetType\][\s\S]*target\('privacy-data-governance'/);
  assert.match(resolver, /Open Retention Record/);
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
