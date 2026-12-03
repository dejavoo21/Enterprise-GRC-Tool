import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const repository = readFileSync(resolve(process.cwd(), 'src/repositories/trainingCoursesRepo.ts'), 'utf8');

test('training assignment creation serializes duplicate checks by workspace, course and learner', () => {
  const create = repository.slice(
    repository.indexOf('export async function createTrainingAssignment'),
    repository.indexOf('export async function transitionTrainingAssignment'),
  );
  assert.match(create, /BEGIN[\s\S]*SELECT pg_advisory_xact_lock\(hashtext\(\$1\)\)/);
  assert.match(create, /training-assignment:\$\{workspaceId\}:\$\{input\.courseId\}:\$\{input\.userId\}/);
  assert.match(create, /pg_advisory_xact_lock[\s\S]*SELECT id FROM training_assignments[\s\S]*DUPLICATE_ASSIGNMENT/);
  assert.match(create, /INSERT INTO training_assignments[\s\S]*COMMIT/);
  assert.match(create, /ROLLBACK/);
});
