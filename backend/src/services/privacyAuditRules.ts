import type { PrivacyAuditRecord } from '../types/privacy.js';

export class PrivacyAuditValidationError extends Error {}
export type PrivacyAuditAction = 'start' | 'complete';

export interface PrivacyAuditDecision {
  nextStatus: 'in_progress' | 'complete';
  findingsCount: number;
  recommendationsCount: number;
  rationale: string;
  evidence: string[];
}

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

function boundedCount(value: unknown, label: string): number {
  const count = Number(value);
  if (!Number.isInteger(count) || count < 0 || count > 100000) throw new PrivacyAuditValidationError(`${label} must be an integer between 0 and 100000.`);
  return count;
}

function evidenceReferences(value: unknown, required: boolean): string[] {
  if (!Array.isArray(value)) throw new PrivacyAuditValidationError('Evidence references must be an array.');
  const normalized = value.map((item) => boundedText(item, 'Evidence reference', 1, 500));
  if ((required && normalized.length === 0) || normalized.length > 20 || new Set(normalized).size !== normalized.length) {
    throw new PrivacyAuditValidationError(`Evidence references must contain ${required ? 'between 1 and 20' : 'no more than 20'} unique values.`);
  }
  return normalized;
}

export function normalizePrivacyAuditDecision(current: PrivacyAuditRecord, action: PrivacyAuditAction, input: { findingsCount?: unknown; recommendationsCount?: unknown; rationale?: unknown; evidence?: unknown }): PrivacyAuditDecision {
  if ((action === 'start' && current.status !== 'planned') || (action === 'complete' && current.status !== 'in_progress')) {
    throw new PrivacyAuditValidationError(`Privacy audit cannot ${action} from ${current.status}.`);
  }
  const findingsCount = boundedCount(input.findingsCount, 'Findings count');
  const recommendationsCount = boundedCount(input.recommendationsCount, 'Recommendations count');
  return {
    nextStatus: action === 'start' ? 'in_progress' : 'complete', findingsCount, recommendationsCount,
    rationale: boundedText(input.rationale, 'Audit decision rationale', 10, 2000), evidence: evidenceReferences(input.evidence ?? [], action === 'complete'),
  };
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
