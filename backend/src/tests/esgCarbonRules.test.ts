import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EsgCarbonValidationError, normalizeCarbonIntake } from '../services/esgCarbonRules.js';

const validInput = {
  scope: 'scope_2' as const,
  sourceName: '  Purchased electricity  ',
  tonnesCo2e: 0,
  intensity: 1.25,
  reportingYear: 2026,
  targetTonnesCo2e: 900,
  reductionTargetPercent: 25,
  trend: 'down' as const,
};

test('carbon intake normalizes recorded facts and preserves numeric zero', () => {
  const normalized = normalizeCarbonIntake(validInput);
  assert.equal(normalized.sourceName, 'Purchased electricity');
  assert.equal(normalized.tonnesCo2e, 0);
  assert.equal(normalized.reportingYear, 2026);
});

test('carbon intake rejects caller identity and invalid accounting values', () => {
  assert.throws(() => normalizeCarbonIntake({ ...validInput, id: 'CARBON-1' }), EsgCarbonValidationError);
  assert.throws(() => normalizeCarbonIntake({ ...validInput, scope: 'scope_4' as never }), /Unsupported greenhouse-gas scope/);
  assert.throws(() => normalizeCarbonIntake({ ...validInput, tonnesCo2e: -1 }), /non-negative finite number/);
  assert.throws(() => normalizeCarbonIntake({ ...validInput, reportingYear: 2026.5 }), /whole number/);
  assert.throws(() => normalizeCarbonIntake({ ...validInput, reductionTargetPercent: 101 }), /no greater than 100/);
});

test('carbon repository persists only reviewed values and server identity', () => {
  const repository = readFileSync('src/repositories/esgRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/esg.ts', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createCarbonRecord'), repository.indexOf('export async function listSocialMetrics'));
  assert.match(create, /normalizeCarbonIntake\(input\)/);
  assert.match(create, /generateId\('esgcarb'\)/);
  assert.doesNotMatch(create, /input\.(id|scope|sourceName|tonnesCo2e|reportingYear|trend)/);
  assert.match(routes, /error instanceof EsgCarbonValidationError/);
});
