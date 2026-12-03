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

test('training assignment activity opens a guarded selection-led assignment review', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  const page = read('frontend/src/pages/TrainingOperationsPages.tsx');
  const frontendTypes = read('frontend/src/types/activity.ts');
  const backendTypes = read('backend/src/types/models.ts');

  assert.match(resolver, /targetType === 'training_assignment'/);
  assert.match(resolver, /target\('training-assignments', 'Open Training Assignment', id \? `record=\$\{id\}`/);
  assert.match(page, /const requestedAssignmentId = searchParams\.get\('record'\) \|\| ''/);
  assert.match(page, /stateWorkspaceId !== currentWorkspace\.id/);
  assert.match(page, /assignments\.some\(\(item\) => item\.id === requestedAssignmentId\)/);
  assert.match(page, /No record from another workspace was opened/);
  assert.match(page, /const selectAssignment = \(assignment: TrainingAssignment\)/);
  assert.match(page, /next\.delete\('record'\)/);
  assert.match(frontendTypes, /'training_assignment'/);
  assert.match(frontendTypes, /'awareness_campaign'/);
  assert.match(backendTypes, /'training_assignment'/);
  assert.match(backendTypes, /'awareness_campaign'/);
});

test('awareness campaign activity opens a guarded campaign review', () => {
  const resolver = read('frontend/src/lib/activityTarget.ts');
  const page = read('frontend/src/pages/Training.tsx');

  assert.match(resolver, /targetType === 'awareness_campaign'/);
  assert.match(resolver, /tab=awareness&record=\$\{id\}/);
  assert.match(page, /const requestedCampaignId = searchParams\.get\('tab'\) === 'awareness'/);
  assert.match(page, /campaignList\.some\(\(campaign\) => campaign\.id === requestedCampaignId\)/);
  assert.match(page, /No record from another workspace was opened/);
  assert.match(page, /const selectCampaign = \(campaign: AwarenessCampaign\)/);
  assert.match(page, /next\.delete\('record'\)/);
});
