import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isDsarWithinSla } from '../services/privacyDsarRules.js';

test('open DSAR SLA uses an inclusive UTC due-date boundary', () => {
  assert.equal(isDsarWithinSla('2026-12-03T00:00:00.000Z', null, new Date('2026-12-03T23:59:59.999Z')), true);
  assert.equal(isDsarWithinSla('2026-12-03T00:00:00.000Z', null, new Date('2026-12-04T00:00:00.000Z')), false);
});

test('completed DSAR SLA uses the completion timestamp', () => {
  assert.equal(isDsarWithinSla('2026-12-03', '2026-12-03T19:00:00.000Z', new Date('2027-01-01')), true);
  assert.equal(isDsarWithinSla('2026-12-03', '2026-12-04T00:00:00.000Z', new Date('2026-12-01')), false);
});

test('DSAR intake owns lifecycle, completion and SLA outcomes', () => {
  const repository = readFileSync('src/repositories/privacyRepo.ts', 'utf8');
  const routes = readFileSync('src/routes/privacy.ts', 'utf8');
  const modal = readFileSync('../frontend/src/components/PrivacyRegisterModal.tsx', 'utf8');
  const create = repository.slice(repository.indexOf('export async function createDsarRecord'), repository.indexOf('export async function createPrivacyBreachRecord'));

  assert.match(create, /'submitted'/);
  assert.match(create, /isDsarWithinSla\(dueDate\)/);
  assert.doesNotMatch(create, /input\.slaCompliant|input\.completionDate/);
  assert.match(routes, /Object\.hasOwn\(req\.body, 'slaCompliant'\)/);
  assert.doesNotMatch(modal, /slaCompliant:/);
});
