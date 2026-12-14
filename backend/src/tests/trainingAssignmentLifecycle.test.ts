import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import {
  canTransitionTrainingAssignment,
  canTransitionAwarenessCampaign,
  isTrainingAssignmentStatus,
  canTransitionTrainingEngagement,
  isTrainingEngagementStatus,
} from '../lib/trainingAssignmentLifecycle.js';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('training assignment lifecycle allows governed progress and completion', () => {
  assert.equal(canTransitionTrainingAssignment('assigned', 'in_progress'), true);
  assert.equal(canTransitionTrainingAssignment('in_progress', 'completed'), true);
  assert.equal(canTransitionTrainingAssignment('failed', 'refresher_required'), true);
  assert.equal(canTransitionTrainingAssignment('completed', 'in_progress'), false);
  assert.equal(canTransitionTrainingAssignment('cancelled', 'completed'), false);
  assert.equal(isTrainingAssignmentStatus('awaiting_acknowledgement'), true);
  assert.equal(isTrainingAssignmentStatus('deleted'), false);
  assert.equal(canTransitionAwarenessCampaign('planned', 'active'), true);
  assert.equal(canTransitionAwarenessCampaign('active', 'completed'), true);
  assert.equal(canTransitionAwarenessCampaign('completed', 'active'), false);
});

test('training engagement lifecycle permits only reviewed transitions', () => {
  assert.equal(canTransitionTrainingEngagement('draft', 'proposed'), true);
  assert.equal(canTransitionTrainingEngagement('proposed', 'signed'), true);
  assert.equal(canTransitionTrainingEngagement('signed', 'in_delivery'), true);
  assert.equal(canTransitionTrainingEngagement('in_delivery', 'completed'), true);
  assert.equal(canTransitionTrainingEngagement('completed', 'draft'), false);
  assert.equal(canTransitionTrainingEngagement('archived', 'draft'), false);
  assert.equal(isTrainingEngagementStatus('archived'), true);
  assert.equal(isTrainingEngagementStatus('deleted'), false);
});

test('training engagement mutations emit activity ledger events', () => {
  const routes = read('src/routes/training-engagements.ts');
  assert.match(routes, /summary: `Created training engagement/);
  assert.match(routes, /summary: `Updated training engagement/);
  assert.match(routes, /summary: `Changed training engagement status/);
  assert.match(routes, /summary: `Updated framework mappings for training engagement/);
  assert.equal((routes.match(/entityType: 'training_engagement'/g) || []).length, 4);
});

test('training engagement partial edits preserve a valid stored date range', () => {
  const routes = read('src/routes/training-engagements.ts');
  const repository = read('src/repositories/trainingEngagementsRepo.ts');
  assert.match(repository, /const nextStartDate = input\.startDate !== undefined/);
  assert.match(repository, /const nextEndDate = input\.endDate !== undefined/);
  assert.match(repository, /nextEndDate < nextStartDate/);
  assert.match(routes, /INVALID_ENGAGEMENT_DATES/);
});

test('training assignment mutations enforce workspace membership, permissions and audit history', () => {
  const routes = read('src/routes/training.ts');
  const repository = read('src/repositories/trainingCoursesRepo.ts');

  assert.match(routes, /post\('\/assignments', requirePermission\('Training', 'create'\)/);
  assert.match(routes, /patch\('\/assignments\/:id\/status', requirePermission\('Training', 'edit'\)/);
  assert.match(routes, /getWorkspaceMembership\(userId, workspaceId\)/);
  assert.match(routes, /training_assignment_created/);
  assert.match(routes, /training_assignment_status_changed/);
  assert.match(routes, /post\('\/campaigns', requirePermission\('Training', 'create'\)/);
  assert.match(routes, /patch\('\/campaigns\/:id\/status', requirePermission\('Training', 'edit'\)/);
  assert.match(routes, /awareness_campaign_status_changed/);
  assert.match(repository, /workspace_id = \$1 AND id = \$2 FOR UPDATE/);
  assert.match(repository, /workspace_id = \$1 AND course_id = \$2 AND user_id = \$3/);
  assert.match(repository, /workspace_id = \$2 OR workspace_id IS NULL/);
});

test('training assignment UI uses reviewed real-record selection', () => {
  const page = read('../frontend/src/pages/Training.tsx');
  const modal = read('../frontend/src/components/TrainingAssignmentModal.tsx');
  const operations = read('../frontend/src/pages/TrainingOperationsPages.tsx');
  const pageStyles = read('../frontend/src/pages/Training.css');
  const campaignModal = read('../frontend/src/components/AwarenessCampaignModal.tsx');
  const awarenessLibrary = read('../frontend/src/pages/AwarenessLibrary.tsx');
  const courseModal = read('../frontend/src/components/TrainingCourseModal.tsx');
  const kpiPage = read('../frontend/src/pages/TrainingKpis.tsx');

  assert.match(page, /onAssignTraining/);
  assert.match(page, /TrainingAssignmentModal/);
  assert.match(modal, /workspaces\/\$\{currentWorkspace\.id\}\/members/);
  assert.match(modal, /Review and assign/);
  assert.match(modal, /does not send external notifications/);
  assert.match(operations, /const transitionLock = useRef\(false\)/);
  assert.match(operations, /const transitionSequence = useRef\(0\)/);
  assert.match(operations, /transitionSequence\.current \+= 1/);
  assert.match(operations, /hasPermission\('Training', 'edit'\)/);
  assert.match(operations, /if \(!canEdit \|\| transitionLock\.current\) return/);
  assert.match(operations, /const assignmentId = assignment\.id/);
  assert.match(operations, /assignments\/\$\{assignmentId\}\/status/);
  assert.match(operations, /if \(sequence === transitionSequence\.current\) \{[\s\S]*transitionLock\.current = false/);
  assert.match(operations, /disabled=\{transitioningAssignmentId != null \|\| !canTransition\}/);
  assert.match(operations, /Requires Training\.edit permission/);
  assert.match(operations, /transitioningAssignmentId === assignment\.id \? 'Starting\.\.\.'/);
  assert.match(operations, /transitioningAssignmentId === assignment\.id \? 'Completing\.\.\.'/);
  assert.match(page, /AwarenessCampaignModal/);
  assert.match(page, /className="training-page"/);
  assert.match(page, /role="tab"/);
  assert.match(page, /title="Archive training course"/);
  assert.match(page, /Existing assignment and audit history is preserved/);
  assert.match(page, /role="alert"/);
  assert.match(page, /const archiveLock = useRef\(false\)/);
  assert.match(page, /hasPermission\('Training', 'create'\)/);
  assert.match(page, /hasPermission\('Training', 'edit'\)/);
  assert.match(page, /hasPermission\('Training', 'delete'\)/);
  assert.match(page, /const archiveSequence = useRef\(0\)/);
  assert.match(page, /archiveSequence\.current \+= 1/);
  assert.match(page, /if \(!canDelete \|\| !archiveCourse \|\| archiveLock\.current\) return/);
  assert.match(page, /const courseId = archiveCourse\.id/);
  assert.match(page, /training\/courses\/\$\{courseId\}/);
  assert.match(page, /if \(sequence === archiveSequence\.current\) \{[\s\S]*archiveLock\.current = false/);
  assert.match(page, /if \(archiveBusy \|\| archiveLock\.current\) return/);
  assert.match(page, /onClose=\{closeArchiveCourse\}/);
  assert.match(page, /onClick=\{closeArchiveCourse\}>Cancel/);
  assert.match(page, /const campaignTransitionLock = useRef\(false\)/);
  assert.match(page, /if \(!canEdit \|\| campaignTransitionLock\.current\) return/);
  assert.match(page, /const campaignId = campaign\.id/);
  assert.match(page, /campaigns\/\$\{campaignId\}\/status/);
  assert.match(page, /campaignTransitionLock\.current = false/);
  assert.equal((page.match(/disabled=\{transitioningCampaignId !== null \|\| !canEdit\}/g) || []).length, 2);
  assert.match(page, /Requires Training\.create permission/);
  assert.match(page, /Requires Training\.edit permission/);
  assert.match(page, /Requires Training\.delete permission/);
  assert.match(page, /const campaignTransitionSequence = useRef\(0\)/);
  assert.match(page, /campaignTransitionSequence\.current \+= 1/);
  assert.match(page, /if \(sequence === campaignTransitionSequence\.current\) \{[\s\S]*campaignTransitionLock\.current = false/);
  assert.match(page, /transitioningCampaignId === campaign\.id \? 'Activating\.\.\.'/);
  assert.match(page, /transitioningCampaignId === campaign\.id \? 'Completing\.\.\.'/);
  assert.match(page, /apiCall<ApiResponse<T>>/);
  assert.match(page, /result\.error \|\| result\.data === null/);
  for (const authenticatedSurface of [page, modal, campaignModal, courseModal]) {
    assert.match(authenticatedSurface, /import \{ apiCall \} from '\.\.\/lib\/api'/);
    assert.doesNotMatch(authenticatedSurface, /await fetch\(/);
  }
  assert.match(modal, /await onAssigned\(\);[\s\S]*setCourseId\(''\);[\s\S]*onClose\(\)/);
  assert.match(page, /Missing data is not counted as zero/);
  assert.match(page, /!error \? \(/);
  assert.doesNotMatch(page, /console\.error\('Error fetching training data/);
  assert.doesNotMatch(page, /\b(confirm|alert)\(/);
  assert.match(pageStyles, /@media\(max-width:720px\)/);
  assert.match(campaignModal, /External delivery remains inactive/);
  assert.match(campaignModal, /accessibleDialog/);
  assert.match(campaignModal, /const requestClose = \(\) => \{ if \(!saving && !submitLock\.current\) onClose\(\); \};/);
  assert.match(awarenessLibrary, /const requestClose = \(\) => \{\s*if \(!isSubmitting && !submitLock\.current\) onClose\(\);\s*\};/);
  assert.match(awarenessLibrary, /<Modal\s+accessibleDialog[\s\S]*onClose=\{requestClose\}/);
  assert.match(awarenessLibrary, /onClick=\{requestClose\} disabled=\{isSubmitting\}/);
  assert.match(awarenessLibrary, /role="alert"/);
  assert.match(awarenessLibrary, /repeat\(auto-fit, minmax\(220px, 1fr\)\)/);
  assert.match(awarenessLibrary, /hasPermission\('Training', 'create'\)/);
  assert.match(awarenessLibrary, /hasPermission\('Training', 'edit'\)/);
  assert.match(awarenessLibrary, /hasPermission\('Training', 'delete'\)/);
  assert.match(awarenessLibrary, /editingItem\.workspaceId !== currentWorkspace\.id/);
  assert.match(awarenessLibrary, /archiveItem\.workspaceId !== currentWorkspace\.id/);
  assert.match(awarenessLibrary, /Shared · read only/);
  assert.match(awarenessLibrary, /title="Remove library item"/);
  assert.match(awarenessLibrary, /method: 'PATCH'/);
  assert.match(awarenessLibrary, /method: 'DELETE'/);
  for (const guardedEntry of [courseModal, kpiPage]) {
    assert.match(guardedEntry, /onClose=\{requestClose\}/);
    assert.match(guardedEntry, /aria-busy=\{isSubmitting\}/);
    assert.match(guardedEntry, /<fieldset disabled=\{isSubmitting\}/);
  }
  assert.match(courseModal, /const requestClose = \(\) => \{ if \(!isSubmitting && !submitLock\.current\) onClose\(\); \};/);
  assert.match(kpiPage, /const requestClose = \(\) => \{ if \(!isSubmitting && !submitLock\.current\) onClose\(\); \};/);
  assert.match(kpiPage, /<Modal[\s\S]*accessibleDialog[\s\S]*title="Record KPI Snapshot"/);
  assert.equal((kpiPage.match(/htmlFor="training-kpi-/g) || []).length, 5);
  assert.match(operations, /className="training-operations__table"/);
  assert.doesNotMatch(modal, /sample|placeholder learner/i);
});

test('awareness library mutations preserve exact workspace ownership and permissions', () => {
  const routes = read('src/routes/awareness-content.ts');
  const repository = read('src/repositories/awarenessContentRepo.ts');

  assert.match(routes, /router\.post\('\/', requirePermission\('Training', 'create'\)/);
  assert.match(routes, /router\.patch\('\/:id', requirePermission\('Training', 'edit'\)/);
  assert.match(routes, /router\.delete\('\/:id', requirePermission\('Training', 'delete'\)/);
  assert.match(routes, /router\.put\('\/:id\/frameworks', requirePermission\('Training', 'edit'\)/);
  assert.match(routes, /content\.workspaceId !== workspaceId/);
  assert.match(routes, /setAwarenessContentFrameworks\(workspaceId, id, frameworkCodes\)/);
  assert.match(routes, /awareness_content_created/);
  assert.match(routes, /awareness_content_updated/);
  assert.match(routes, /awareness_content_removed/);
  assert.match(routes, /awareness_content_frameworks_updated/);
  assert.match(repository, /workspace_id IS NOT DISTINCT FROM \$2 FOR UPDATE/);
  assert.match(repository, /await client\.query\('BEGIN'\)/);
  assert.match(repository, /await client\.query\('COMMIT'\)/);
  assert.match(repository, /await client\.query\('ROLLBACK'\)/);
  assert.doesNotMatch(repository, /setAwarenessContentFrameworks\(id,/);
});
