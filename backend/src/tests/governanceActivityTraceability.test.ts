import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('RACI activity is attached to its canonical control and records every mutation path', () => {
  const routes = read('src/routes/governanceApplicability.ts');
  for (const path of ["router.post('/raci'", "router.patch('/raci/:id'", "router.post('/raci/:id/transition'", "router.post('/raci/:id/return'", "router.post('/raci/:id/approve'"]) {
    const start = routes.indexOf(path);
    const end = routes.indexOf('\nrouter.', start + path.length);
    const section = routes.slice(start, end < 0 ? undefined : end);
    assert.match(section, /logActivity\(buildLogInputFromRequest/);
    assert.match(section, /entityType:'control',entityId:value\.control_id/);
    assert.match(section, /governanceRecordId:value\.id/);
    assert.doesNotMatch(section, /entityType:'control',entityId:value\.id/);
  }
});

test('SoA activity has a truthful target type and covers lifecycle and control assessment paths', () => {
  const routes = read('src/routes/governanceApplicability.ts');
  const models = read('src/types/models.ts');
  const service = read('src/services/activityLogService.ts');
  const frontendTypes = read('../frontend/src/types/activity.ts');
  for (const path of ["router.post('/soa'", "router.put('/soa/:id/controls/:controlId'", "router.post('/soa/:id/transition'", "router.post('/soa/:id/return'", "router.post('/soa/:id/approve'", "router.post('/soa/:id/publication-approve'", "router.post('/soa/:id/new-version'"]) {
    const start = routes.indexOf(path);
    const end = routes.indexOf('\nrouter.', start + path.length);
    const section = routes.slice(start, end < 0 ? undefined : end);
    assert.match(section, /logActivity\(buildLogInputFromRequest/);
    assert.match(section, /entityType:'soa_document'/);
  }
  assert.match(models, /\| 'soa_document'/);
  assert.match(frontendTypes, /\| 'soa_document'/);
  assert.match(service, /case 'soa_document':\s+return 'control'/);
});
