import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('training framework relationships are workspace scoped and replaced atomically', () => {
  const repository = read('src/repositories/trainingEngagementsRepo.ts');
  assert.match(repository, /SELECT id FROM training_engagements WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(repository, /SELECT code FROM frameworks WHERE code=ANY\(\$1::text\[\]\)/);
  assert.match(repository, /await client\.query\('BEGIN'\)[\s\S]*replaceEngagementFrameworks[\s\S]*await client\.query\('COMMIT'\)/);
  assert.match(repository, /mutateEngagementFramework[\s\S]*SELECT id FROM training_engagements WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE[\s\S]*replaceEngagementFrameworks/);
  assert.match(repository, /JOIN training_engagements te ON te\.id=tef\.engagement_id AND te\.workspace_id=\$1/);
  assert.doesNotMatch(repository, /export async function getEngagementFrameworks\(engagementId/);
});

test('training routes pass the authenticated workspace to every framework relationship read and write', () => {
  const routes = `${read('src/routes/training-engagements.ts')}\n${read('src/routes/trainingAi.ts')}`;
  assert.equal((routes.match(/getEngagementFrameworks\(workspaceId, id\)/g) || []).length, 4);
  assert.match(routes, /setEngagementFrameworks\(workspaceId, id, frameworkCodes\)/);
  assert.doesNotMatch(routes, /getEngagementFrameworks\(id\)|setEngagementFrameworks\(id,/);
});

test('framework relationship input is bounded, unique and fully validated before deletion', () => {
  const repository = read('src/repositories/trainingEngagementsRepo.ts');
  assert.match(repository, /value\.length > 50/);
  assert.match(repository, /code\.length > 100/);
  assert.match(repository, /new Set\(codes\)\.size !== codes\.length/);
  assert.match(repository, /frameworks\.rows\.length !== frameworkCodes\.length[\s\S]*DELETE FROM training_engagement_frameworks/);
});
