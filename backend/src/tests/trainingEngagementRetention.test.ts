import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('training engagements cannot be hard deleted through workspace APIs', () => {
  const routes = read('src/routes/training-engagements.ts');
  assert.match(routes, /router\.delete\('\/:id',[\s\S]*status\(405\)/);
  assert.match(routes, /CONTROLLED_TRANSITION_REQUIRED/);
  assert.match(routes, /archived through the reviewed lifecycle transition/);
});

test('training engagement repository preserves records and relationships', () => {
  const repository = read('src/repositories/trainingEngagementsRepo.ts');
  assert.doesNotMatch(repository, /export async function deleteTrainingEngagement/);
  assert.doesNotMatch(repository, /DELETE FROM training_engagements/);
});

test('canonical lifecycle retains archive as a terminal engagement state', () => {
  const lifecycle = read('src/lib/trainingAssignmentLifecycle.ts');
  assert.match(lifecycle, /completed: \['archived'\]/);
  assert.match(lifecycle, /archived: \[\]/);
});
