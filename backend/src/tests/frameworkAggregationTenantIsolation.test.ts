import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('framework aggregates require an explicit matching workspace', () => {
  const repository = read('src/repositories/frameworksRepo.ts');
  for (const predicate of [
    /c\.workspace_id = \$\$\{workspaceParamIndex\}/,
    /r\.workspace_id = \$\$\{workspaceParamIndex\}/,
    /e\.workspace_id = \$\$\{workspaceParamIndex\}/,
    /ra\.workspace_id = \$\$\{workspaceParamIndex\}/,
  ]) assert.match(repository, predicate);
  assert.doesNotMatch(repository, /workspaceParamIndex\}::text IS NULL OR/);
});

test('authenticated framework consumers pass their active workspace', () => {
  const board = read('src/routes/boardReports.ts');
  const privacy = read('src/routes/dataProtectionReports.ts');
  const training = read('src/routes/trainingAi.ts');
  const assistant = read('src/services/aiAssistantService.ts');

  assert.equal((board.match(/frameworksRepo\.getFrameworks\([^;]+, workspaceId\)/g) || []).length, 3);
  assert.equal((privacy.match(/frameworksRepo\.getFrameworks\([^;]+, workspaceId\)/g) || []).length, 4);
  assert.equal((training.match(/frameworksRepo\.getFrameworks\(\{\}, workspaceId\)/g) || []).length, 2);
  assert.equal((assistant.match(/frameworksRepo\.getFrameworks\([^;]+, workspaceId\)/g) || []).length, 4);
  assert.match(assistant, /frameworksRepo\.getFrameworks\(\{\}, data\.workspaceId\)/);
});
