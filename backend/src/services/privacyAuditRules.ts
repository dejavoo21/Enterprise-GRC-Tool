import type { PrivacyAuditRecord } from '../types/privacy.js';

export class PrivacyAuditValidationError extends Error {}

type AuditIntake = Pick<
  PrivacyAuditRecord,
  'auditName' | 'auditType' | 'status' | 'findingsCount' | 'recommendationsCount' | 'owner' | 'dueDate'
>;

const AUDIT_TYPES: PrivacyAuditRecord['auditType'][] = [
  'privacy',
  'dpia_review',
  'regulatory',
  'consent',
  'retention',
  'third_party',
];

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new PrivacyAuditValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new PrivacyAuditValidationError(`${label} must be between ${min} and ${max} characters.`);
  }
  return normalized;
}

function isoTimestamp(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  const pattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/;
  const date = new Date(raw);
  if (!pattern.test(raw) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw.slice(0, 10)) {
    throw new PrivacyAuditValidationError('A valid ISO audit due date or UTC timestamp is required.');
  }
  return date.toISOString();
}

export function normalizePrivacyAuditIntake(input: Partial<PrivacyAuditRecord>): AuditIntake {
  if (!AUDIT_TYPES.includes(input.auditType as PrivacyAuditRecord['auditType'])) {
    throw new PrivacyAuditValidationError('Unsupported privacy audit type.');
  }
  if (input.status !== 'planned' || input.findingsCount !== 0 || input.recommendationsCount !== 0) {
    throw new PrivacyAuditValidationError('New privacy audits must begin planned without findings or recommendations.');
  }
  return {
    auditName: boundedText(input.auditName, 'Audit name', 2, 200),
    auditType: input.auditType as PrivacyAuditRecord['auditType'],
    status: 'planned',
    findingsCount: 0,
    recommendationsCount: 0,
    owner: boundedText(input.owner, 'Audit owner', 2, 200),
    dueDate: isoTimestamp(input.dueDate),
  };
}
