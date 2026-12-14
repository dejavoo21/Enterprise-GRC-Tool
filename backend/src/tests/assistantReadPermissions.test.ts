import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('non-persistent assistant computations require report and training view permissions', () => {
  const index = read('src/index.ts');
  const boardReport = read('src/routes/boardReportsAi.ts');
  const training = read('src/routes/trainingAi.ts');

  assert.match(index, /requireModulePermissions\('Reports', \{ POST: 'view' \}\), boardReportsAiRouter/);
  assert.match(index, /requireModulePermissions\('Training', \{ POST: 'view' \}\), trainingAiRouter/);
  assert.match(boardReport, /router\.post\('\/generate', requirePermission\('Reports', 'view'\)/);
  assert.match(training, /router\.get\('\/:id\/proposal', requirePermission\('Training', 'view'\)/);
  assert.match(training, /router\.post\('\/:id\/ask', requirePermission\('Training', 'view'\)/);
  assert.doesNotMatch(boardReport, /INSERT|UPDATE|DELETE/i);
  assert.doesNotMatch(training, /INSERT|UPDATE|DELETE/i);
});
