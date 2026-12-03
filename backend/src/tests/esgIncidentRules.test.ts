import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EsgIncidentValidationError, normalizeEsgIncidentIntake } from '../services/esgIncidentRules.js';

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
  const end = source.indexOf('export async function listEsgAudits', start);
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
