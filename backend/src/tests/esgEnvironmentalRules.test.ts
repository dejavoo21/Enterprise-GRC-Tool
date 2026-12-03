import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EsgEnvironmentalValidationError, normalizeEnvironmentalMetricIntake } from '../services/esgEnvironmentalRules.js';

const validInput = {
  metricName: '  Grid electricity consumption  ',
  category: 'energy' as const,
  unit: '  MWh  ',
  currentValue: 0,
  targetValue: 1250.5,
  trend: 'down' as const,
  owner: '  Sustainability Office  ',
  reportingFrequency: 'monthly' as const,
  status: 'healthy' as const,
  recordedAt: '2026-12-03',
};

test('environmental metric intake normalizes reviewed facts and preserves numeric zero', () => {
  const normalized = normalizeEnvironmentalMetricIntake(validInput);
  assert.equal(normalized.metricName, 'Grid electricity consumption');
  assert.equal(normalized.unit, 'MWh');
  assert.equal(normalized.owner, 'Sustainability Office');
  assert.equal(normalized.currentValue, 0);
  assert.equal(normalized.recordedAt, '2026-12-03');
});

test('environmental metric intake rejects caller identity, invalid enums and malformed facts', () => {
  assert.throws(() => normalizeEnvironmentalMetricIntake({ ...validInput, id: 'ESG-1' }), EsgEnvironmentalValidationError);
  assert.throws(() => normalizeEnvironmentalMetricIntake({ ...validInput, category: 'biodiversity' as never }), /Unsupported environmental metric category/);
  assert.throws(() => normalizeEnvironmentalMetricIntake({ ...validInput, currentValue: -1 }), /non-negative finite number/);
  assert.throws(() => normalizeEnvironmentalMetricIntake({ ...validInput, metricName: 'x' }), /between 2 and 200/);
  assert.throws(() => normalizeEnvironmentalMetricIntake({ ...validInput, recordedAt: '2026-02-31' }), /valid ISO date/);
});

test('environmental metric repository persists only reviewed input and server identity', () => {
  const repository = readFileSync('src/repositories/esgRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/esg.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createEnvironmentalMetric'), repository.indexOf('export async function listCarbonRecords'));
  assert.match(create, /normalizeEnvironmentalMetricIntake\(input\)/);
  assert.match(create, /generateId\('esgenv'\)/);
  assert.doesNotMatch(create, /input\.(id|metricName|category|currentValue|status|recordedAt)/);
  assert.match(routes, /error instanceof EsgEnvironmentalValidationError/);
  assert.match(routes, /validation \? 'ESG_INPUT_INVALID'/);
});
