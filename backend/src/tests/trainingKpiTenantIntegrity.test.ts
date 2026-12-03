import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const repository = readFileSync(resolve(process.cwd(), 'src/repositories/kpiRepo.ts'), 'utf8');

test('KPI snapshot creation validates its definition and optional workspace engagement', () => {
  assert.match(repository, /WHERE EXISTS \(SELECT 1 FROM kpi_definitions WHERE id=\$4\)/);
  assert.match(repository, /\$3::text IS NULL OR EXISTS \([\s\S]*training_engagements WHERE workspace_id=\$2 AND id=\$3/);
  assert.match(repository, /KPI definition or training engagement is unavailable in this workspace/);
});

test('engagement-filtered KPI reads require the workspace parent', () => {
  assert.match(repository, /EXISTS \([\s\S]*FROM training_engagements te[\s\S]*te\.workspace_id = \$1 AND te\.id = ks\.engagement_id/);
  assert.match(repository, /JOIN training_engagements te ON te\.id=ks\.engagement_id AND te\.workspace_id=ks\.workspace_id/);
});
