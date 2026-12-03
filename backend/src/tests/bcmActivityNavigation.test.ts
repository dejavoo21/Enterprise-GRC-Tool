import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('activity resolver preserves exact Business Continuity targets', () => {
  const resolver = read('../frontend/src/lib/activityTarget.ts');
  for (const type of ['bia_process', 'critical_service', 'recovery_plan', 'recovery_exercise', 'bcm_corrective_action', 'crisis_event', 'dependency', 'resilience_scenario', 'bcm_report']) {
    assert.match(resolver, new RegExp(`${type}:[\\s\\S]*if \\(businessContinuityLabels\\[entry\\.targetType\\]\\)[\\s\\S]*recordType=`));
  }
});

test('Business Continuity resolves direct records only from guarded workspace state', () => {
  const page = read('../frontend/src/pages/BusinessContinuity.tsx');
  assert.match(page, /stateWorkspaceId !== currentWorkspace\.id/);
  for (const [type, collection] of [
    ['bia_process', 'biaProcesses'],
    ['critical_service', 'criticalServices'],
    ['recovery_plan', 'recoveryPlans'],
    ['recovery_exercise', 'exercises'],
    ['bcm_corrective_action', 'correctiveActions'],
    ['crisis_event', 'crisisEvents'],
    ['dependency', 'dependencies'],
    ['resilience_scenario', 'resilienceScenarios'],
    ['bcm_report', 'reports'],
  ]) {
    assert.match(page, new RegExp(`${type}: state\\.${collection}`));
  }
  assert.match(page, /The requested continuity record is not available/);
  assert.match(page, /next\.delete\('record'\)/);
  assert.match(page, /next\.delete\('recordType'\)/);
  assert.match(page, /includeRequested\(state\.exercises, 'recovery_exercise'/);
  assert.match(page, /includeRequested\(state\.correctiveActions, 'bcm_corrective_action'/);
  assert.match(page, /includeRequested\(state\.crisisEvents, 'crisis_event'/);
  assert.match(page, /includeRequested\(state\.dependencies, 'dependency'/);
});

test('shared cards forward reviewed DOM attributes used for exact-record focus', () => {
  const card = read('../frontend/src/components/Card.tsx');
  assert.match(card, /extends Omit<React\.HTMLAttributes<HTMLDivElement>, 'onClick'>/);
  assert.match(card, /role, \.\.\.rest/);
  assert.match(card, /<div\s+\{\.\.\.rest\}/);
});
