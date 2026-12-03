import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EsgPerformanceValidationError, normalizeEsgKpiIntake, normalizeEsgTargetIntake } from '../services/esgPerformanceRules.js';

const kpi = { kpiName: '  Renewable coverage  ', category: 'environmental' as const, targetValue: 80, actualValue: 65, trend: 'up' as const, owner: '  ESG Office  ', businessUnit: '  Operations  ', reportingFrequency: 'quarterly' as const, status: 'watch' as const };
const target = { targetName: '  Net-zero operations  ', category: 'net_zero' as const, unit: '  tonnes CO2e  ', targetValue: 0, currentValue: 1200, dueDate: '2035-12-31', owner: '  Sustainability Office  ', status: 'in_progress' as const };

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
});

test('ESG KPI and target intake reject caller outcomes and malformed facts', () => {
  assert.throws(() => normalizeEsgKpiIntake({ ...kpi, variance: -15 }), /derived by the server/);
  assert.throws(() => normalizeEsgKpiIntake({ ...kpi, category: 'privacy' as never }), EsgPerformanceValidationError);
  assert.throws(() => normalizeEsgTargetIntake({ ...target, id: 'TARGET-1' }), /server managed/);
  assert.throws(() => normalizeEsgTargetIntake({ ...target, dueDate: '2035-02-31' }), /valid ISO date/);
  assert.throws(() => normalizeEsgTargetIntake({ ...target, currentValue: -1 }), /non-negative finite number/);
});

test('performance repositories use reviewed values and the browser does not request variance', () => {
  const repository = readFileSync('src/repositories/esgRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/esg.ts', 'utf8');
  const modal = readFileSync('../frontend/src/components/EsgEntryModal.tsx', 'utf8');
  const validation = readFileSync('src/services/esgValidation.ts', 'utf8');
  const createKpi = repository.slice(repository.indexOf('export async function createEsgKpi'), repository.indexOf('export async function listEsgTargets'));
  const createTarget = repository.slice(repository.indexOf('export async function createEsgTarget'), repository.indexOf('export async function listSupplierEsgRecords'));
  assert.match(createKpi, /normalizeEsgKpiIntake\(input\)/);
  assert.match(createTarget, /normalizeEsgTargetIntake\(input\)/);
  assert.doesNotMatch(createKpi, /input\.(id|kpiName|variance|actualValue|targetValue)/);
  assert.doesNotMatch(createTarget, /input\.(id|targetName|dueDate|status)/);
  assert.doesNotMatch(modal, /name: 'variance'/);
  assert.doesNotMatch(validation, /'actualValue', 'variance'/);
  assert.match(routes, /error instanceof EsgPerformanceValidationError/);
});
