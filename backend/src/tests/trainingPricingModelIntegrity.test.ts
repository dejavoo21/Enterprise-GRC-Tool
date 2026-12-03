import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('training engagement pricing references are normalized and validated before create', () => {
  const repository = read('src/repositories/trainingEngagementsRepo.ts');
  assert.match(repository, /normalizePricingModelId\(input\.pricingModelId\)/);
  assert.match(repository, /assertPricingModelExists\(client, pricingModelId\)[\s\S]*INSERT INTO training_engagements/);
  assert.match(repository, /SELECT id FROM pricing_models WHERE id=\$1/);
});

test('training engagement updates lock the workspace parent and validate pricing atomically', () => {
  const repository = read('src/repositories/trainingEngagementsRepo.ts');
  assert.match(repository, /updateTrainingEngagement[\s\S]*BEGIN[\s\S]*SELECT \* FROM training_engagements WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(repository, /input\.pricingModelId !== undefined[\s\S]*assertPricingModelExists\(client, pricingModelId\)[\s\S]*client\.query<any>/);
  assert.match(repository, /client\.query\('COMMIT'\)[\s\S]*return result\.rows/);
});

test('training engagement routes return a truthful client error for unavailable pricing models', () => {
  const routes = read('src/routes/training-engagements.ts');
  assert.equal((routes.match(/code === 'INVALID_PRICING_MODEL'/g) ?? []).length, 2);
  assert.equal((routes.match(/status\(400\).*code: 'INVALID_PRICING_MODEL'/g) ?? []).length, 2);
});
