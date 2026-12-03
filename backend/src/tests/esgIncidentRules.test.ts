import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EsgIncidentValidationError, normalizeEsgIncidentIntake, normalizeEsgIncidentTransition } from '../services/esgIncidentRules.js';

const valid = {
  title: 'Waste discharge threshold exceeded',
  incidentType: 'environmental' as const,
  severity: 'high' as const,
  owner: 'Sustainability Office',
  linkedDomain: 'compliance' as const,
  summary: 'A reviewed operational event exceeded the recorded discharge threshold.',
  occurredAt: '2026-12-02',
};

test('normalizes reviewed incident facts and owns the initial state', () => {
  assert.deepEqual(normalizeEsgIncidentIntake(valid, new Date('2026-12-03T12:00:00Z')), { ...valid, status: 'open' });
});

test('rejects caller-controlled identity, audit fields and lifecycle state', () => {
  assert.throws(() => normalizeEsgIncidentIntake({ ...valid, id: 'caller-id' }), EsgIncidentValidationError);
  assert.throws(() => normalizeEsgIncidentIntake({ ...valid, status: 'closed' }), /start in the open state/);
});

test('rejects unsupported enums and unbounded narrative', () => {
  assert.throws(() => normalizeEsgIncidentIntake({ ...valid, severity: 'urgent' as never }), /severity/);
  assert.throws(() => normalizeEsgIncidentIntake({ ...valid, summary: 'short' }), /10 and 4000/);
  assert.throws(() => normalizeEsgIncidentIntake({ ...valid, linkedDomain: 'vendor' as never }), /operational domain/);
});

test('requires a real non-future ISO occurrence date', () => {
  const now = new Date('2026-12-03T12:00:00Z');
  assert.throws(() => normalizeEsgIncidentIntake({ ...valid, occurredAt: '03/12/2026' }, now), /valid ISO/);
  assert.throws(() => normalizeEsgIncidentIntake({ ...valid, occurredAt: '2026-12-04' }, now), /future/);
});

test('repository uses only reviewed values and server identity', () => {
  const source = readFileSync('src/repositories/esgRepo.ts', 'utf8');
  const start = source.indexOf('export async function createEsgIncident');
  const end = source.indexOf('export async function listEsgIncidentHistory', start);
  const incident = source.slice(start, end);
  assert.match(incident, /normalizeEsgIncidentIntake\(input\)/);
  assert.match(incident, /generateId\('esginc'\)/);
  assert.doesNotMatch(incident, /input\.(title|status|occurredAt)/);
});

test('browser does not offer a false lifecycle outcome or canonical relationship claim', () => {
  const modal = readFileSync('../frontend/src/components/EsgEntryModal.tsx', 'utf8');
  const start = modal.indexOf("incident: { title: 'Log ESG incident'");
  const end = modal.indexOf('\n  ] },', start);
  const incident = modal.slice(start, end);
  assert.doesNotMatch(incident, /name: 'status'/);
  assert.match(incident, /Operational domain \(context only\)/);
});

test('incident lifecycle is forward only and requires reviewed rationale', () => {
  assert.deepEqual(normalizeEsgIncidentTransition('open', 'investigating', 'Initial triage has been reviewed.'), {
    status: 'investigating',
    rationale: 'Initial triage has been reviewed.',
  });
  assert.deepEqual(normalizeEsgIncidentTransition('investigating', 'remediating', 'Root cause was confirmed and remediation is assigned.'), {
    status: 'remediating',
    rationale: 'Root cause was confirmed and remediation is assigned.',
  });
  assert.deepEqual(normalizeEsgIncidentTransition('remediating', 'closed', 'Remediation outcome was reviewed before closure.'), {
    status: 'closed',
    rationale: 'Remediation outcome was reviewed before closure.',
  });
  assert.throws(() => normalizeEsgIncidentTransition('open', 'closed', 'Skip directly to closure.'), /cannot move/);
  assert.throws(() => normalizeEsgIncidentTransition('closed', 'open', 'Reopen without a governed process.'), /cannot move/);
  assert.throws(() => normalizeEsgIncidentTransition('open', 'investigating', 'short'), /10 and 2000/);
});

test('repository locks the workspace incident and appends immutable transition history atomically', () => {
  const repository = readFileSync('src/repositories/esgRepo.ts', 'utf8');
  const start = repository.indexOf('export async function transitionEsgIncident');
  const end = repository.indexOf('export async function listEsgAudits', start);
  const transition = repository.slice(start, end);
  assert.match(transition, /WHERE workspace_id=\$1 AND id=\$2 FOR UPDATE/);
  assert.match(transition, /normalizeEsgIncidentTransition/);
  assert.match(transition, /INSERT INTO esg_incident_events/);
  assert.match(transition, /await client\.query\('COMMIT'\)/);
});

test('route enforces edit permission and records the reviewed lifecycle action', () => {
  const routes = readFileSync('src/routes/esg.ts', 'utf8');
  assert.match(routes, /router\.post\('\/incidents\/:id\/transition', requirePermission\('Audits', 'edit'\)/);
  assert.match(routes, /action: 'ESG incident status changed'/);
  assert.match(routes, /notes: String\(req\.body\?\.rationale \|\| ''\)/);
});

test('migration owns immutable ESG incident event history', () => {
  const migration = readFileSync('sql/migrations/20261203-esg-incident-lifecycle.sql', 'utf8');
  assert.match(migration, /CREATE TABLE IF NOT EXISTS esg_incident_events/);
  assert.match(migration, /FOREIGN KEY \(workspace_id, incident_id\)/);
  assert.match(migration, /ON DELETE RESTRICT/);
  assert.match(migration, /CHECK \(char_length\(btrim\(rationale\)\) BETWEEN 10 AND 2000\)/);
  assert.doesNotMatch(migration, /UPDATE\s+esg_incidents/i);
});

test('browser uses an acknowledgement-gated accessible lifecycle review', () => {
  const page = readFileSync('../frontend/src/pages/EsgManagement.tsx', 'utf8');
  assert.match(page, /Review ESG incident lifecycle change/);
  assert.match(page, /transitionEsgIncidentRecord\(incident\.id, next, rationale\)/);
  assert.match(page, /incidentAcknowledged/);
  assert.match(page, /Decision rationale/);
  assert.match(page, /Confirm the exact incident and forward-only lifecycle change/);
  assert.match(page, /fetchEsgIncidentHistory\(incident\.id\)/);
  assert.match(page, /incidentHistorySequence/);
  assert.match(page, /No lifecycle transition has been recorded yet/);
  assert.match(page, /No transition history is inferred/);
});
