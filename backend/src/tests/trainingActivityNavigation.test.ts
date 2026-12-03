import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(__dirname, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

test('training engagement activity resolves to the canonical exact-record route', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');

  assert.match(resolver, /targetType === 'training_engagement'/);
  assert.match(resolver, /target\('training-engagements', 'Open Training Engagement', id \? `record=\$\{id\}`/);
  assert.doesNotMatch(resolver, /targetType === 'training_course'/);
});

test('training engagement deep links resolve only from guarded workspace state', () => {
  const page = read('frontend/src/pages/TrainingEngagements.tsx');

  assert.match(page, /const requestedEngagementId = searchParams\.get\('record'\) \|\| ''/);
  assert.match(page, /stateWorkspaceId !== currentWorkspace\.id/);
  assert.match(page, /engagements\.find\(\(item\) => item\.id === requestedEngagementId\) \|\| null/);
  assert.match(page, /The requested engagement is not available in this workspace/);
  assert.match(page, /No record from another workspace was opened/);
});

test('manual selection and detail close consume stale route intent', () => {
  const page = read('frontend/src/pages/TrainingEngagements.tsx');

  assert.match(page, /const selectEngagement = \(engagement: TrainingEngagement\)/);
  assert.match(page, /next\.delete\('record'\)/);
  assert.match(page, /onClick=\{\(\) => selectEngagement\(item\)\}/);
  assert.match(page, /onClose=\{\(\) => \{[\s\S]*clearRequestedEngagement\(\);[\s\S]*setSelectedEngagement\(null\)/);
});
