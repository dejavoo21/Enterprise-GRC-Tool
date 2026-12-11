import type { DsarRecord, DsarRequestType } from '../types/privacy.js';

export class PrivacyDsarValidationError extends Error {}

type DsarIntake = Pick<
  DsarRecord,
  'requestId' | 'requestType' | 'dataSubject' | 'submissionDate' | 'dueDate' | 'status' | 'owner' | 'evidence' | 'completionDate' | 'slaCompliant'
>;

const REQUEST_TYPES: DsarRequestType[] = ['access', 'correction', 'deletion', 'portability', 'restriction', 'objection'];

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new PrivacyDsarValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new PrivacyDsarValidationError(`${label} must be between ${min} and ${max} characters.`);
  }
  return normalized;
}

function isoTimestamp(value: unknown, label: string): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  const pattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/;
  const date = new Date(raw);
  if (!pattern.test(raw) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw.slice(0, 10)) {
    throw new PrivacyDsarValidationError(`${label} must be a valid ISO date or UTC timestamp.`);
  }
  return date.toISOString();
}

export function isDsarWithinSla(dueDate: string, completionDate?: string | null, now = new Date()): boolean {
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) throw new Error('A valid DSAR due date is required.');
  due.setUTCHours(23, 59, 59, 999);

  const assessedAt = completionDate ? new Date(completionDate) : now;
  if (Number.isNaN(assessedAt.getTime())) throw new Error('A valid DSAR completion date is required.');
  return assessedAt.getTime() <= due.getTime();
}

export function isDsarOperationallyOpen(record: Pick<DsarRecord, 'status'>): boolean {
  return record.status === 'submitted' || record.status === 'in_progress' || record.status === 'overdue';
}

export function isDsarOperationallyOverdue(
  record: Pick<DsarRecord, 'status' | 'dueDate'>,
  now = new Date(),
): boolean {
  if (!isDsarOperationallyOpen(record)) return false;
  return record.status === 'overdue' || !isDsarWithinSla(record.dueDate, null, now);
}

export function normalizeDsarIntake(input: Partial<DsarRecord>, now = new Date()): DsarIntake {
  if (!REQUEST_TYPES.includes(input.requestType as DsarRequestType)) {
    throw new PrivacyDsarValidationError('Unsupported DSAR request type.');
  }
  if (input.status !== 'submitted' || input.completionDate != null || input.slaCompliant !== undefined) {
    throw new PrivacyDsarValidationError('New DSARs must begin submitted without a completion date or caller-assessed SLA outcome.');
  }
  if (!Array.isArray(input.evidence) || input.evidence.length > 0) {
    throw new PrivacyDsarValidationError('New DSAR evidence must be empty until governed completion review.');
  }
  const submissionDate = isoTimestamp(input.submissionDate, 'Submission date');
  const dueDate = isoTimestamp(input.dueDate, 'Due date');
  if (new Date(dueDate).getTime() < new Date(submissionDate).getTime()) {
    throw new PrivacyDsarValidationError('DSAR due date cannot be before the submission date.');
  }
  return {
    requestId: boundedText(input.requestId, 'Request ID', 2, 200),
    requestType: input.requestType as DsarRequestType,
    dataSubject: boundedText(input.dataSubject, 'Data subject', 2, 320),
    submissionDate,
    dueDate,
    status: 'submitted',
    owner: boundedText(input.owner, 'DSAR owner', 2, 200),
    evidence: [],
    completionDate: null,
    slaCompliant: isDsarWithinSla(dueDate, null, now),
  };
}

export type DsarLifecycleAction = 'start' | 'complete' | 'reject';

export function normalizeDsarRejection(currentStatus: string, rationale: unknown): string {
  if (currentStatus !== 'submitted' && currentStatus !== 'in_progress') {
    throw new PrivacyDsarValidationError('Only submitted or in-progress DSARs can be rejected.');
  }
  return boundedText(rationale, 'Rejection rationale', 10, 1000);
}

export function assertDsarLifecycleTransition(
  currentStatus: string,
  action: DsarLifecycleAction,
  evidence: unknown,
): string[] {
  if (action === 'start') {
    if (currentStatus !== 'submitted') throw new Error('Only submitted DSARs can move into progress.');
    return [];
  }
  if (action !== 'complete') throw new Error('Unsupported DSAR lifecycle action.');
  if (currentStatus !== 'in_progress') throw new Error('Only in-progress DSARs can be completed.');
  if (!Array.isArray(evidence) || evidence.length < 1 || evidence.length > 20) {
    throw new Error('Completion requires between 1 and 20 evidence references.');
  }
  const normalized = evidence.map((value) => String(value).trim());
  if (normalized.some((value) => value.length < 2 || value.length > 500) || new Set(normalized).size !== normalized.length) {
    throw new Error('Evidence references must be unique and between 2 and 500 characters.');
  }
  return normalized;
}
