import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EsgPerformanceValidationError, normalizeEsgKpiIntake, normalizeEsgTargetIntake, normalizeEsgTargetTransition } from '../services/esgPerformanceRules.js';

const kpi = { kpiName: '  Renewable coverage  ', category: 'environmental' as const, targetValue: 80, actualValue: 65, trend: 'up' as const, owner: '  ESG Office  ', businessUnit: '  Operations  ', reportingFrequency: 'quarterly' as const, status: 'watch' as const };
const target = { targetName: '  Net-zero operations  ', category: 'net_zero' as const, unit: '  tonnes CO2e  ', targetValue: 0, currentValue: 1200, dueDate: '2035-12-31', owner: '  Sustainability Office  ' };

test('ESG KPI intake derives variance from reviewed actual and target values', () => {
  const normalized = normalizeEsgKpiIntake(kpi);
  assert.equal(normalized.kpiName, 'Renewable coverage');
  assert.equal(normalized.variance, -15);
  assert.equal(normalized.owner, 'ESG Office');
});

test('ESG target intake normalizes planning facts and preserves zero', () => {
  const normalized = normalizeEsgTargetIntake(target);
  assert.equal(normalized.targetName, 'Net-zero operations');
  assert.equal(normalized.targetValue, 0);
  assert.equal(normalized.dueDate, '2035-12-31');
  assert.equal(normalized.status, 'planned');
});

test('ESG KPI and target intake reject caller outcomes and malformed facts', () => {
  assert.throws(() => normalizeEsgKpiIntake({ ...kpi, variance: -15 }), /derived by the server/);
  assert.throws(() => normalizeEsgKpiIntake({ ...kpi, category: 'privacy' as never }), EsgPerformanceValidationError);
  assert.throws(() => normalizeEsgTargetIntake({ ...target, id: 'TARGET-1' }), /server managed/);
  assert.throws(() => normalizeEsgTargetIntake({ ...target, status: 'complete' }), /start in the planned state/);
  assert.throws(() => normalizeEsgTargetIntake({ ...target, dueDate: '2035-02-31' }), /valid ISO date/);
  assert.throws(() => normalizeEsgTargetIntake({ ...target, currentValue: -1 }), /non-negative finite number/);
});

test('performance repositories use reviewed values and the browser does not request variance', () => {
  const repository = readFileSync('src/repositories/esgRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/esg.ts', 'utf8');
  const modal = readFileSync('../frontend/src/components/EsgEntryModal.tsx', 'utf8');
  const validation = readFileSync('src/services/esgValidation.ts', 'utf8');
  const createKpi = repository.slice(repository.indexOf('export async function createEsgKpi'), repository.indexOf('export async function listEsgTargets'));
  const createTarget = repository.slice(repository.indexOf('export async function createEsgTarget'), repository.indexOf('export async function listEsgTargetHistory'));
  assert.match(createKpi, /normalizeEsgKpiIntake\(input\)/);
  assert.match(createTarget, /normalizeEsgTargetIntake\(input\)/);
  assert.doesNotMatch(createKpi, /input\.(id|kpiName|variance|actualValue|targetValue)/);
  assert.doesNotMatch(createTarget, /input\.(id|targetName|dueDate|status)/);
  assert.doesNotMatch(modal, /name: 'variance'/);
  const targetForm = modal.slice(modal.indexOf("target: { title: 'Add ESG target'"), modal.indexOf("supplier: { title: 'Add supplier ESG review'"));
  assert.doesNotMatch(targetForm, /name: 'status'/);
  assert.doesNotMatch(validation, /'actualValue', 'variance'/);
  assert.match(validation, /'\/targets': \['targetName', 'category', 'unit', 'targetValue', 'currentValue', 'dueDate', 'owner'\]/);
  assert.match(routes, /error instanceof EsgPerformanceValidationError/);
});

test('ESG target progress is forward only and requires reviewed rationale', () => {
  assert.deepEqual(normalizeEsgTargetTransition('planned', 'in_progress', 'The target baseline and accountable owner were reviewed.'), {
    status: 'in_progress', rationale: 'The target baseline and accountable owner were reviewed.',
  });
  assert.equal(normalizeEsgTargetTransition('in_progress', 'complete', 'Recorded progress was reviewed before completion.').status, 'complete');
  assert.throws(() => normalizeEsgTargetTransition('planned', 'complete', 'Skip the recorded progress state.'), /cannot move/);
  assert.throws(() => normalizeEsgTargetTransition('complete', 'in_progress', 'Reopen without a governed process.'), /cannot move/);
  assert.throws(() => normalizeEsgTargetTransition('planned', 'in_progress', 'short'), /10 and 2000/);
});

test('target transition persists exact-workspace immutable history and activity', () => {
  const repository = readFileSync('src/repositories/esgRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/esg.ts', 'utf8');
  const start = repository.indexOf('export async function transitionEsgTarget');
  const end = repository.indexOf('export async function listSupplierEsgRecords', start);
  const transition = repository.slice(start, end);
  assert.match(transition, /WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(transition, /normalizeEsgTargetTransition/);
  assert.match(transition, /INSERT INTO esg_target_events/);
  assert.match(transition, /await client\.query\('COMMIT'\)/);
  assert.match(routes, /router\.post\('\/targets\/:id\/transition', requirePermission\('Reports', 'edit'\)/);
  assert.match(routes, /action: 'ESG target status changed'/);
});

test('target lifecycle migration and browser review preserve truthful history', () => {
  const migration = readFileSync('sql/migrations/20261203-esg-target-lifecycle.sql', 'utf8');
  const page = readFileSync('../frontend/src/pages/EsgManagement.tsx', 'utf8');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS esg_target_events/);
  assert.match(migration, /FOREIGN KEY \(workspace_id, target_id\)/);
  assert.match(migration, /previous_status = 'planned' AND new_status = 'in_progress'/);
  assert.doesNotMatch(migration, /UPDATE\s+esg_targets/i);
  assert.match(page, /Review ESG target progress/);
  assert.match(page, /transitionEsgTargetRecord\(target\.id, next, rationale\)/);
  assert.match(page, /targetAcknowledged/);
  assert.match(page, /fetchEsgTargetHistory\(target\.id\)/);
  assert.match(page, /No progress decision has been recorded yet/);
});
