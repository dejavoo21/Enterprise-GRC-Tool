import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const repository = readFileSync(resolve(process.cwd(), 'src/repositories/trainingCoursesRepo.ts'), 'utf8');

test('training course framework input is bounded and fully validated before replacement', () => {
  assert.match(repository, /normalizeCourseFrameworkCodes[\s\S]*value\.length > 50/);
  assert.match(repository, /new Set\(codes\)\.size !== codes\.length/);
  assert.match(repository, /SELECT code FROM frameworks WHERE code=ANY\(\$1::text\[\]\)[\s\S]*frameworks\.rows\.length !== frameworkCodes\.length[\s\S]*DELETE FROM training_course_frameworks/);
});

test('training course creation and framework links commit atomically', () => {
  const create = repository.slice(repository.indexOf('export async function createTrainingCourse'), repository.indexOf('export async function updateTrainingCourse'));
  assert.match(create, /BEGIN[\s\S]*INSERT INTO training_courses[\s\S]*replaceCourseFrameworks\(client, id, frameworkCodes\)[\s\S]*COMMIT/);
  assert.match(create, /ROLLBACK/);
});

test('training course updates lock and retain the workspace-owned custom parent', () => {
  const update = repository.slice(repository.indexOf('export async function updateTrainingCourse'), repository.indexOf('export async function archiveTrainingCourse'));
  assert.match(update, /WHERE id = \$1 AND workspace_id = \$2 AND is_custom = true FOR UPDATE/);
  assert.match(update, /UPDATE training_courses[\s\S]*WHERE id = \$\$\{paramIndex\} AND workspace_id = \$\$\{paramIndex \+ 1\} AND is_custom = true/);
  assert.match(update, /replaceCourseFrameworks\(client, id, frameworkCodes\)[\s\S]*COMMIT/);
  assert.match(update, /ROLLBACK/);
});
