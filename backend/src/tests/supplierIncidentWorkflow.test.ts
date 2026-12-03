import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assertSupplierIncidentResolution, assertSupplierIncidentTransition, validateSupplierIncidentInput } from '../services/supplierContractRules.js';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

test('supplier incident lifecycle is explicit and resolution requires evidence', () => {
  assert.doesNotThrow(() => assertSupplierIncidentTransition('open', 'investigating'));
  assert.doesNotThrow(() => assertSupplierIncidentTransition('investigating', 'mitigating'));
  assert.doesNotThrow(() => assertSupplierIncidentTransition('mitigating', 'resolved'));
  assert.doesNotThrow(() => assertSupplierIncidentTransition('resolved', 'closed'));
  assert.throws(() => assertSupplierIncidentTransition('open', 'closed'), /cannot transition/);
  assert.throws(() => assertSupplierIncidentResolution('resolved', '', 'patched'), /Root cause and remediation/);
  assert.doesNotThrow(() => assertSupplierIncidentResolution('resolved', 'Supplier configuration gap', 'Configuration corrected'));
});

test('supplier incident input is typed and bounded before persistence', () => {
  const valid = { vendorId: 'supplier-a', incidentType: 'security_breach', severity: 'high', title: 'Authentication service outage', dataAffected: false, recordsAffected: 0, occurredAt: '2027-06-01T10:00:00Z', detectedAt: '2027-06-01T10:05:00Z' };
  assert.equal(validateSupplierIncidentInput(valid), null);
  assert.match(validateSupplierIncidentInput({ ...valid, incidentType: 'telemetry' }) || '', /type is invalid/);
  assert.match(validateSupplierIncidentInput({ ...valid, severity: 'severe' }) || '', /severity is invalid/);
  assert.match(validateSupplierIncidentInput({ ...valid, recordsAffected: -1 }) || '', /non-negative integer/);
  assert.match(validateSupplierIncidentInput({ ...valid, detectedAt: '2027-06-01T09:00:00Z' }) || '', /cannot be before/);
  assert.match(validateSupplierIncidentInput({ ...valid, dataTypesAffected: ['Customer', ' '] }) || '', /valid entries/);
  assert.equal(validateSupplierIncidentInput({ title: ' Updated ' }, true), null);
});

test('supplier incident persistence validates ownership and prevents direct lifecycle bypass', () => {
  const repo = read('src/repositories/tprmRepo.ts');
  const routes = read('src/routes/tprm.ts');
  const updateStart = repo.indexOf('export async function updateIncident');
  const fieldMap = repo.slice(repo.indexOf('const fieldMap', updateStart), repo.indexOf('if (fields.length', updateStart));
  assert.match(repo, /vendors WHERE id = \$3 AND workspace_id = \$2 AND archived_at IS NULL/);
  assert.match(repo, /validateSupplierIncidentInput/);
  assert.match(repo, /workspace_user_memberships WHERE workspace_id = \$2 AND user_id = \$14::uuid/);
  assert.match(repo, /assignedToParam/);
  assert.match(repo, /WHERE id = \$1 AND workspace_id = \$2 AND status = \$3/);
  const transition = repo.slice(repo.indexOf('export async function transitionIncident'), repo.indexOf('export async function updateIncident'));
  assert.ok(transition.indexOf('validateSupplierLifecycleReason(input.reason)') < transition.indexOf('pool.connect()'));
  assert.match(transition, /FOR UPDATE OF i/);
  assert.match(transition, /code: 'STALE_STATE'/);
  assert.doesNotMatch(fieldMap, /status:|resolvedAt/);
  assert.match(routes, /incidents\/:id\/transition', requirePermission\('Vendors', 'edit'\)/);
  assert.match(routes, /resolutionEvidenceRecorded/);
  assert.match(routes, /reason: req\.body\?\.reason/);
  assert.match(routes, /clientError \? 400 : 500/);
  assert.match(routes, /validationError \? 400 : 500/);
});

test('supplier incidents cannot be hard deleted outside their governed lifecycle', () => {
  const repo = read('src/repositories/tprmRepo.ts');
  const routes = read('src/routes/tprm.ts');
  assert.doesNotMatch(repo, /export async function deleteIncident/);
  const deletion = routes.slice(routes.indexOf("router.delete('/incidents/:id'"), routes.indexOf('export default router'));
  assert.match(deletion, /requireRole\(ROLES\.ADMIN_LIKE\)/);
  assert.match(deletion, /res\.status\(409\)/);
  assert.match(deletion, /INCIDENT_DELETE_PROHIBITED/);
  assert.match(deletion, /must be resolved and closed through the lifecycle workflow/);
  assert.doesNotMatch(deletion, /deleteIncident|logActivity/);
});

test('supplier incident destination renders a governed persisted workflow', () => {
  const app = read('../frontend/src/App.tsx');
  const page = read('../frontend/src/pages/SupplierIncidents.tsx');
  assert.match(app, /case 'tprm-incidents':[\s\S]*<SupplierIncidents/);
  assert.match(page, /Supplier Incidents/);
  assert.match(page, /fetchVendorIncidents/);
  assert.match(page, /Record supplier incident resolution/);
  assert.match(page, /Review supplier incident lifecycle change/);
  assert.match(page, /transitionReason\.trim\(\)\.length < 10/);
  assert.match(page, /transitionAcknowledged/);
  assert.match(page, /setMetricView\('data'\)/);
  assert.match(page, /metricView === 'resolved'/);
  assert.match(page, /actionLock\.current/);
  assert.match(page, /workspaceRef\.current/);
});

test('supplier incident activity opens the exact current-workspace record', () => {
  const layout = read('../frontend/src/layouts/MainLayout.tsx');
  const ledger = read('../frontend/src/pages/ActivityLedger.tsx');
  const page = read('../frontend/src/pages/SupplierIncidents.tsx');
  assert.match(layout, /vendor_incident'\) return 'tprm-incidents'/);
  assert.match(layout, /vendor_incident'\) return `incident=/);
  assert.match(ledger, /vendor_incident'[\s\S]*`\/tprm-incidents/);
  assert.match(ledger, /Open Supplier Incident/);
  assert.match(page, /searchParams\.get\('incident'\)/);
  assert.match(page, /records\.some\(record => record\.id === incidentFilter\)/);
  assert.match(page, /requested supplier incident is not available in this workspace/);
});
