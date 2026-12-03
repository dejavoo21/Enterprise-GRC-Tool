import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('workspace APIs expose global Training catalogs as read-only', () => {
  const kpiRoutes = read('src/routes/kpi.ts');
  const pricingRoutes = read('src/routes/pricing-models.ts');
  for (const source of [kpiRoutes, pricingRoutes]) {
    assert.match(source, /GLOBAL_CATALOG_READ_ONLY/);
    assert.match(source, /platform-managed reference data/);
  }
  assert.match(kpiRoutes, /router\.post\('\/definitions',[\s\S]*status\(405\)/);
  assert.match(pricingRoutes, /router\.post\('\/', catalogReadOnly\)/);
  assert.match(pricingRoutes, /router\.patch\('\/:id', catalogReadOnly\)/);
  assert.match(pricingRoutes, /router\.delete\('\/:id', catalogReadOnly\)/);
});

test('global Training catalog repositories have no workspace-callable mutation functions', () => {
  const kpiRepository = read('src/repositories/kpiRepo.ts');
  const pricingRepository = read('src/repositories/pricingModelsRepo.ts');
  assert.doesNotMatch(kpiRepository, /export async function (create|update|delete)KpiDefinition/);
  assert.doesNotMatch(pricingRepository, /export async function (create|update|delete)PricingModel/);
  assert.doesNotMatch(kpiRepository, /INSERT INTO kpi_definitions|UPDATE kpi_definitions|DELETE FROM kpi_definitions/);
  assert.doesNotMatch(pricingRepository, /INSERT INTO pricing_models|UPDATE pricing_models|DELETE FROM pricing_models/);
});
