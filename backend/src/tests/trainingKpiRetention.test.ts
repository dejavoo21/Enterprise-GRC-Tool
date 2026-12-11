import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('workspace APIs preserve KPI snapshots as immutable measurement history', () => {
  const routes = read('src/routes/kpi.ts');
  assert.match(routes, /router\.delete\('\/snapshots\/:id',[\s\S]*status\(405\)/);
  assert.match(routes, /KPI_SNAPSHOT_IMMUTABLE/);
  assert.match(routes, /immutable measurement history/);
});

test('KPI repository exposes no snapshot deletion path', () => {
  const repository = read('src/repositories/kpiRepo.ts');
  assert.doesNotMatch(repository, /export async function deleteKpiSnapshot/);
  assert.doesNotMatch(repository, /DELETE FROM kpi_snapshots/);
});

test('KPI snapshot creation remains workspace scoped', () => {
  const routes = read('src/routes/kpi.ts');
  const repository = read('src/repositories/kpiRepo.ts');
  const page = read('../frontend/src/pages/TrainingKpis.tsx');
  assert.match(routes, /router\.post\('\/snapshots', requirePermission\('Reports', 'create'\)/);
  assert.match(repository, /INSERT INTO kpi_snapshots[\s\S]*SELECT \$1,\$2,\$3,\$4,\$5,\$6,\$7/);
  assert.match(repository, /training_engagements WHERE workspace_id=\$2 AND id=\$3/);
  assert.match(page, /hasPermission\('Reports', 'create'\)/);
  assert.match(page, /if \(!canCreate\) throw new Error\('Reports\.create permission is required\.'\)/);
  assert.match(page, /disabled=\{!canCreate\}/);
  assert.match(page, /Requires Reports\.create permission/);
});
