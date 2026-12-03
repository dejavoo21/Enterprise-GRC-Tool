import type { EsgIncidentRecord } from '../types/esg.js';

export class EsgIncidentValidationError extends Error {}

type IncidentIntake = Pick<EsgIncidentRecord, 'title' | 'incidentType' | 'severity' | 'status' | 'owner' | 'linkedDomain' | 'summary' | 'occurredAt'>;

const TYPES: EsgIncidentRecord['incidentType'][] = ['environmental', 'health_safety', 'human_rights', 'ethics', 'supplier', 'community', 'whistleblower'];
const SEVERITIES: EsgIncidentRecord['severity'][] = ['low', 'medium', 'high', 'critical'];
const DOMAINS: EsgIncidentRecord['linkedDomain'][] = ['risk', 'audit', 'compliance', 'activity_ledger'];
const TRANSITIONS: Record<EsgIncidentRecord['status'], readonly EsgIncidentRecord['status'][]> = {
  open: ['investigating'],
  investigating: ['remediating'],
  remediating: ['closed'],
  closed: [],
};

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new EsgIncidentValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) throw new EsgIncidentValidationError(`${label} must be between ${min} and ${max} characters.`);
  return normalized;
}

function occurredAt(value: unknown, now: Date): string {
  if (typeof value !== 'string') throw new EsgIncidentValidationError('Occurred date must be a valid ISO date or UTC timestamp.');
  const raw = value.trim();
  const pattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/;
  const parsed = new Date(raw);
  if (!pattern.test(raw) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw.slice(0, 10)) {
    throw new EsgIncidentValidationError('Occurred date must be a valid ISO date or UTC timestamp.');
  }
  if (parsed.getTime() > now.getTime()) throw new EsgIncidentValidationError('Occurred date cannot be in the future.');
  return raw;
}

export function normalizeEsgIncidentIntake(input: Partial<EsgIncidentRecord>, now = new Date()): IncidentIntake {
  if (input.id !== undefined || input.workspaceId !== undefined || input.createdAt !== undefined || input.updatedAt !== undefined) {
    throw new EsgIncidentValidationError('ESG incident identity, workspace and audit timestamps are server managed.');
  }
  if (input.status !== undefined) throw new EsgIncidentValidationError('New ESG incidents start in the open state.');
  if (!TYPES.includes(input.incidentType as EsgIncidentRecord['incidentType'])) throw new EsgIncidentValidationError('Unsupported ESG incident type.');
  if (!SEVERITIES.includes(input.severity as EsgIncidentRecord['severity'])) throw new EsgIncidentValidationError('Unsupported ESG incident severity.');
  if (!DOMAINS.includes(input.linkedDomain as EsgIncidentRecord['linkedDomain'])) throw new EsgIncidentValidationError('Unsupported ESG incident operational domain.');
  return {
    title: boundedText(input.title, 'Incident title', 3, 200),
    incidentType: input.incidentType as EsgIncidentRecord['incidentType'],
    severity: input.severity as EsgIncidentRecord['severity'],
    status: 'open',
    owner: boundedText(input.owner, 'Owner', 2, 200),
    linkedDomain: input.linkedDomain as EsgIncidentRecord['linkedDomain'],
    summary: boundedText(input.summary, 'Summary', 10, 4000),
    occurredAt: occurredAt(input.occurredAt, now),
  };
}

export function normalizeEsgIncidentTransition(current: EsgIncidentRecord['status'], next: unknown, rationale: unknown) {
  if (!TRANSITIONS[current]) throw new EsgIncidentValidationError('The current ESG incident state is invalid.');
  if (typeof next !== 'string' || !TRANSITIONS[current].includes(next as EsgIncidentRecord['status'])) {
    throw new EsgIncidentValidationError(`ESG incident cannot move from ${current} to ${String(next || 'an empty state')}.`);
  }
  return {
    status: next as EsgIncidentRecord['status'],
    rationale: boundedText(rationale, 'Decision rationale', 10, 2000),
  };
}
