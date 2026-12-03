import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(__dirname, '../../..');

test('AI Governance activity opens exact current-workspace records in canonical sections', async () => {
  const layout = await readFile(path.join(root, 'frontend/src/layouts/MainLayout.tsx'), 'utf8');
  const ledger = await readFile(path.join(root, 'frontend/src/pages/ActivityLedger.tsx'), 'utf8');
  const page = await readFile(path.join(root, 'frontend/src/pages/AiGovernance.tsx'), 'utf8');

  for (const target of ['ai_system', 'ai_model', 'ai_assessment', 'ai_control', 'ai_incident', 'ai_vendor', 'ai_training_program', 'ai_framework_program', 'ai_report']) {
    assert.match(layout, new RegExp(`'${target}'`));
    assert.match(ledger, new RegExp(`${target}`));
  }
  assert.match(layout, /recordType=\$\{encodeURIComponent\(entry\.targetType\)\}&record=/);
  assert.match(ledger, /recordType=\$\{encodeURIComponent\(entry\.targetType\)\}&record=/);
  assert.match(ledger, /Open AI Compliance Program/);
  assert.match(page, /searchParams\.get\('record'\)/);
  assert.match(page, /searchParams\.get\('recordType'\)/);
  assert.match(page, /hasAiActivityRecord\(state, routeRecordType, routeRecordId\)/);
  assert.match(page, /setActiveSection\(aiActivitySections\[routeRecordType\]\)/);
  assert.match(page, /setRouteRecordUnavailable\(!available\)/);
  assert.match(page, /requested AI system is not available in this workspace/);
  assert.match(page, /next\.delete\('record'\)/);
  assert.match(page, /next\.delete\('recordType'\)/);
  assert.match(page, /scrollIntoView\(\{ block: 'center' \}\)/);
  assert.match(page, /displayedVendors\.push\(requestedVendor\)/);
  assert.match(page, /displayedTrainingPrograms\.push\(requestedTraining\)/);
  for (const target of ['ai_system', 'ai_model', 'ai_assessment', 'ai_control', 'ai_incident', 'ai_vendor', 'ai_training_program', 'ai_framework_program', 'ai_report']) {
    assert.match(page, new RegExp(`ai-activity-${target}`));
  }
});
