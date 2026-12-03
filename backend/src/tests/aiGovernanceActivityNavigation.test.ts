import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(__dirname, '../../..');

test('AI Governance activity opens exact current-workspace records in canonical sections', async () => {
  const resolver = await readFile(path.join(root, 'frontend/src/lib/activityTarget.ts'), 'utf8');
  const page = await readFile(path.join(root, 'frontend/src/pages/AiGovernance.tsx'), 'utf8');

  for (const target of ['ai_system', 'ai_model', 'ai_assessment', 'ai_control', 'ai_incident', 'ai_vendor', 'ai_training_program', 'ai_framework_program', 'ai_report']) {
    assert.match(resolver, new RegExp(`${target}: 'Open`));
  }
  assert.match(resolver, /aiLabels\[entry\.targetType\][\s\S]*recordType=\$\{encodeURIComponent\(entry\.targetType\)\}&record=/);
  assert.match(resolver, /Open AI Compliance Program/);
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
