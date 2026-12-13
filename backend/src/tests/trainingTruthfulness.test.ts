import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('training completion stays unavailable until assignments exist', () => {
  const route = read('src/routes/training.ts');
  const boardRoute = read('src/routes/boardReports.ts');
  const repository = read('src/repositories/riskIntelligenceRepo.ts');
  const intelligence = read('src/services/riskIntelligenceService.ts');

  assert.match(route, /totalAssignments > 0[\s\S]*: null/);
  assert.match(boardRoute, /totalAssignments > 0[\s\S]*: null/);
  assert.doesNotMatch(repository, /COALESCE\(AVG\(CASE WHEN status IN \('completed'/);
  assert.match(repository, /completion_rate == null \? null/);
  assert.match(intelligence, /kri\.name !== 'Training Completion' \|\| trainingSignal\.completionRate !== null/);
});

test('training UI distinguishes zero results from unavailable evidence', () => {
  const repository = read('src/repositories/trainingCoursesRepo.ts');
  const page = read('../frontend/src/pages/Training.tsx');
  const dashboard = read('../frontend/src/pages/Dashboard.tsx');

  assert.match(repository, /click_rate == null \? undefined : parseFloat\(row\.click_rate\)/);
  assert.match(page, /clickRate === undefined \? 'Not assessed'/);
  assert.match(page, /campaignList\.length > 0[\s\S]*'No completed campaign result'[\s\S]*'No campaigns'/);
  assert.match(page, /overallCompletionRate === null \? 'Not assessed'/);
  assert.match(page, /course\.completionRate == null \? 'Not assessed'/);
  assert.match(dashboard, /formatOptionalPercent/);
  assert.match(dashboard, /const trainingTrendPoints = useMemo<TrendPoint\[\]>\(\(\) => \[\], \[\]\)/);
  assert.doesNotMatch(dashboard, /buildFlatTrend\(effectiveTrainingSummary\.overallCompletionRate/);
});

test('training workspace reads and mutation results reject stale responses', () => {
  const page = read('../frontend/src/pages/Training.tsx');
  assert.match(page, /const requestSequence = useRef\(0\)/);
  assert.match(page, /const requestedWorkspaceId = currentWorkspaceIdRef\.current/);
  assert.match(page, /sequence !== requestSequence\.current \|\| requestedWorkspaceId !== currentWorkspaceIdRef\.current/);
  assert.match(page, /\[currentWorkspace\.id, fetchData\]/);
  assert.match(page, /return \(\) => \{ sequenceRef\.current\+\+; \}/);
  assert.match(page, /setEditingCourse\(null\)/);
  assert.match(page, /setArchiveCourse\(null\)/);
  assert.match(page, /stateWorkspaceId !== currentWorkspace\.id/);
  assert.match(page, /apiCall<ApiResponse<T>>/);
  assert.match(page, /headers: \{ 'X-Workspace-Id': requestedWorkspaceId \}/);
  assert.match(page, /if \(sequence === archiveSequence\.current && requestedWorkspaceId === currentWorkspaceIdRef\.current\) \{\s*setArchiveError/);
  assert.match(page, /if \(sequence === campaignTransitionSequence\.current && requestedWorkspaceId === currentWorkspaceIdRef\.current\) \{\s*setError/);
});

test('training operational queues reject stale workspace responses', () => {
  const page = read('../frontend/src/pages/TrainingOperationsPages.tsx');
  assert.match(page, /import \{ useWorkspace \} from '\.\.\/context\/WorkspaceContext'/);
  assert.equal((page.match(/const \{ currentWorkspace \} = useWorkspace\(\)/g) || []).length, 3);
  assert.equal((page.match(/const requestSequence = useRef\(0\)/g) || []).length, 3);
  assert.equal((page.match(/requestedWorkspaceId !== currentWorkspaceIdRef\.current/g) || []).length, 3);
  assert.match(page, /\[currentWorkspace\.id, loadAssignments\]/);
  assert.match(page, /\[currentWorkspace\.id, loadRecords\]/);
  assert.match(page, /\[currentWorkspace\.id, loadCampaigns\]/);
  assert.equal((page.match(/setStateWorkspaceId\(''\)/g) || []).length, 3);
  assert.ok((page.match(/stateWorkspaceId === currentWorkspace\.id/g) || []).length >= 6);
  assert.match(page, /'Content-Type': 'application\/json', 'X-Workspace-Id': requestedWorkspaceId/);
  assert.match(page, /if \(sequence === transitionSequence\.current && requestedWorkspaceId === currentWorkspaceIdRef\.current\) await loadAssignments\(\)/);
});

test('training KPI and engagement views reject stale workspace responses', () => {
  const kpis = read('../frontend/src/pages/TrainingKpis.tsx');
  const engagements = read('../frontend/src/pages/TrainingEngagements.tsx');
  for (const page of [kpis, engagements]) {
    assert.match(page, /const \[stateWorkspaceId, setStateWorkspaceId\] = useState\(''\)/);
    assert.match(page, /const requestSequence = useRef\(0\)/);
    assert.match(page, /const requestedWorkspaceId = currentWorkspaceIdRef\.current/);
    assert.match(page, /sequence !== requestSequence\.current \|\| requestedWorkspaceId !== currentWorkspaceIdRef\.current/);
    assert.match(page, /if \(requestedWorkspaceId !== currentWorkspaceIdRef\.current\) return/);
    assert.match(page, /stateWorkspaceId !== currentWorkspace\.id/);
  }
  assert.match(kpis, /setSelectedEngagementId\(''\)/);
  assert.match(kpis, /setIsModalOpen\(false\)/);
  assert.match(kpis, /\[currentWorkspace\.id\]/);
  assert.match(kpis, /import \{ apiCall, API_BASE \} from '\.\.\/lib\/api'/);
  assert.doesNotMatch(kpis, /const API_BASE = '\/api\/v1'/);
  assert.match(engagements, /setSelectedEngagement\(null\)/);
  assert.match(engagements, /\[currentWorkspace\.id, fetchData\]/);
});

test('training reports and narratives preserve missing measurement states', () => {
  const reporting = read('src/services/reportingCenterService.ts');
  const exportService = read('src/services/boardReportExportService.ts');
  const assistant = read('src/services/aiAssistantService.ts');
  const prompts = read('src/services/promptLibrary.ts');

  assert.match(reporting, /Training completion is not assessed/);
  assert.match(reporting, /no recorded phishing simulation result is available/);
  assert.match(exportService, /'Not assessed'/);
  assert.match(prompts, /'Not assessed'/);
  assert.doesNotMatch(assistant, /Training completion has not been assessed/);
  assert.doesNotMatch(assistant, /Stub mode or fallback/);
});

test('enterprise posture excludes absent training evidence from its weighting', () => {
  const engine = read('../frontend/src/services/grcEngine/riskEngine.ts');
  assert.match(engine, /trainingScore === null \? weights\.trainingScore : 0/);
  assert.doesNotMatch(engine, /completionScore \?\? 75/);
});

test('training KPI definitions without recorded snapshots remain unassessed', () => {
  const page = read('../frontend/src/pages/TrainingKpis.tsx');
  assert.match(page, /const latestValue = kpiSnapshots\[0\]\?\.value;/);
  assert.match(page, /item\.latestValue !== undefined \? `\$\{item\.latestValue\.toFixed\(1\)\}%` : 'Not assessed'/);
  assert.doesNotMatch(page, /kpiSnapshots\[0\]\?\.value \?\? 0/);
  assert.match(page, /repeat\(auto-fit, minmax\(160px, 1fr\)\)/);
});

test('training entry workflows reject duplicate requests and lock captured values', () => {
  const assignment = read('../frontend/src/components/TrainingAssignmentModal.tsx');
  const campaign = read('../frontend/src/components/AwarenessCampaignModal.tsx');
  const course = read('../frontend/src/components/TrainingCourseModal.tsx');
  const library = read('../frontend/src/pages/AwarenessLibrary.tsx');
  const engagement = read('../frontend/src/pages/TrainingEngagements.tsx');
  const kpi = read('../frontend/src/pages/TrainingKpis.tsx');
  for (const modal of [assignment, campaign]) {
    assert.match(modal, /const submitLock = useRef\(false\)/);
    assert.match(modal, /if \(submitLock\.current\) return;/);
    assert.match(modal, /submitLock\.current = false/);
    assert.match(modal, /<fieldset disabled=\{saving\} aria-busy=\{saving\}/);
  }
  assert.match(course, /const submitLock = useRef\(false\)/);
  assert.match(course, /if \(submitLock\.current\) return;/);
  assert.match(course, /submitLock\.current = false/);
  assert.match(course, /<fieldset disabled=\{isSubmitting\}/);
  assert.match(library, /const submitLock = useRef\(false\)/);
  assert.match(library, /if \(submitLock\.current\) return;/);
  assert.match(library, /submitLock\.current = false/);
  assert.match(library, /<fieldset disabled=\{isSubmitting\} aria-busy=\{isSubmitting\}/);
  for (const entry of [engagement, kpi]) {
    assert.match(entry, /const submitLock = useRef\(false\)/);
    assert.match(entry, /if \(submitLock\.current\) return;/);
    assert.match(entry, /submitLock\.current = false/);
    assert.match(entry, /<fieldset disabled=\{isSubmitting\} aria-busy=\{isSubmitting\}/);
  }
});

test('training engagement routes enforce module permissions and draft intake', () => {
  const routes = read('src/routes/training-engagements.ts');
  const repository = read('src/repositories/trainingEngagementsRepo.ts');
  assert.match(routes, /router\.get\('\/', requirePermission\('Training', 'view'\)/);
  assert.match(routes, /router\.get\('\/summary', requirePermission\('Training', 'view'\)/);
  assert.match(routes, /router\.post\('\/', requirePermission\('Training', 'create'\)/);
  assert.match(routes, /router\.patch\('\/:id', requirePermission\('Training', 'edit'\)/);
  assert.match(routes, /router\.patch\('\/:id\/status', requirePermission\('Training', 'edit'\)/);
  assert.match(routes, /router\.delete\('\/:id', requirePermission\('Training', 'edit'\)/);
  assert.match(routes, /router\.put\('\/:id\/frameworks', requirePermission\('Training', 'edit'\)/);
  assert.match(routes, /New training engagements must begin in Draft/);
  assert.match(routes, /status: 'draft'/);
  assert.match(routes, /CONTROLLED_TRANSITION_REQUIRED/);
  assert.match(repository, /workspace_id = \$1 AND id = \$2 FOR UPDATE/);
  assert.match(repository, /canTransitionTrainingEngagement\(before\.status, nextStatus\)/);
  assert.match(routes, /action: 'status_change'/);
  const page = read('../frontend/src/pages/TrainingEngagements.tsx');
  assert.match(page, /hasPermission\('Training', 'create'\)/);
  assert.match(page, /hasPermission\('Training', 'edit'\)/);
  assert.match(page, /if \(!canCreate\) throw new Error\('Training\.create permission is required\.'\)/);
  assert.match(page, /if \(!canEdit \|\| !selectedEngagement \|\| transitionLock\.current\) return/);
  assert.match(page, /primaryAction=\{canCreate \?/);
  assert.match(page, /disabled=\{transitioning \|\| !canEdit\}/);
  assert.match(page, /Lifecycle changes are controlled after the engagement is recorded/);
  assert.doesNotMatch(page, /onChange=\{\(e\) => setFormData\(\{ \.\.\.formData, status:/);
  assert.match(page, /const transitionLock = useRef\(false\)/);
  assert.match(page, /training-engagements\/\$\{engagementId\}\/status/);
  assert.match(page, /ENGAGEMENT_NEXT_STATUSES\[engagement\.status\]/);
  assert.match(page, /requestedWorkspaceId !== currentWorkspaceIdRef\.current/);
});
