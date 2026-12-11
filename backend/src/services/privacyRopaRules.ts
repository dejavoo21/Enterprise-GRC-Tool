import type { RopaRecord } from '../types/privacy.js';

export class PrivacyRopaValidationError extends Error {}

export type PrivacyRopaAction = 'start' | 'complete';

type RopaIntake = Pick<
  RopaRecord,
  'processingActivity' | 'purpose' | 'legalBasis' | 'dataCategories' | 'dataSubjects' | 'recipients' | 'crossBorderTransfers' | 'retentionPeriod' | 'securityMeasures' | 'controllers' | 'processors' | 'reviewDate' | 'status'
>;

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new PrivacyRopaValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new PrivacyRopaValidationError(`${label} must be between ${min} and ${max} characters.`);
  }
  return normalized;
}

function boundedList(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.length > 100) {
    throw new PrivacyRopaValidationError(`${label} must contain at most 100 recorded values.`);
  }
  const normalized = value.map((item) => boundedText(item, `${label} value`, 1, 500));
  if (new Set(normalized).size !== normalized.length) {
    throw new PrivacyRopaValidationError(`${label} values must be unique.`);
  }
  return normalized;
}

function isoTimestamp(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  const pattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/;
  const date = new Date(raw);
  if (!pattern.test(raw) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw.slice(0, 10)) {
    throw new PrivacyRopaValidationError('Review date must be a valid ISO date or UTC timestamp.');
  }
  return date.toISOString();
}

export function normalizeRopaIntake(input: Partial<RopaRecord>): RopaIntake {
  if (input.status !== 'planned') {
    throw new PrivacyRopaValidationError('New RoPA records must begin in planned status.');
  }
  return {
    processingActivity: boundedText(input.processingActivity, 'Processing activity', 2, 200),
    purpose: boundedText(input.purpose, 'Processing purpose', 2, 2000),
    legalBasis: boundedText(input.legalBasis, 'Legal basis', 2, 500),
    dataCategories: boundedList(input.dataCategories, 'Data categories'),
    dataSubjects: boundedList(input.dataSubjects, 'Data subjects'),
    recipients: boundedList(input.recipients, 'Recipients'),
    crossBorderTransfers: boundedList(input.crossBorderTransfers, 'Cross-border transfers'),
    retentionPeriod: boundedText(input.retentionPeriod, 'Retention period', 2, 500),
    securityMeasures: boundedList(input.securityMeasures, 'Security measures'),
    controllers: boundedList(input.controllers, 'Controllers'),
    processors: boundedList(input.processors, 'Processors'),
    reviewDate: isoTimestamp(input.reviewDate),
    status: 'planned',
  };
}

function evidenceReferences(value: unknown, required: boolean): string[] {
  if (!Array.isArray(value)) throw new PrivacyRopaValidationError('Evidence references must be an array.');
  const evidence = value.map((item) => boundedText(item, 'Evidence reference', 1, 500));
  if (evidence.length > 20 || (required && evidence.length === 0)) {
    throw new PrivacyRopaValidationError(required ? 'At least one and no more than 20 evidence references are required.' : 'No more than 20 evidence references are allowed.');
  }
  if (new Set(evidence).size !== evidence.length) throw new PrivacyRopaValidationError('Evidence references must be unique.');
  return evidence;
}

export function normalizeRopaDecision(current: RopaRecord, action: PrivacyRopaAction, input: { rationale?: unknown; evidence?: unknown }) {
  const rationale = boundedText(input.rationale, 'Review rationale', 10, 2000);
  if (action === 'start') {
    if (current.status !== 'planned') throw new PrivacyRopaValidationError('Only planned RoPA records can begin review.');
    const evidence = evidenceReferences(input.evidence ?? [], false);
    if (evidence.length) throw new PrivacyRopaValidationError('Starting a RoPA review does not accept completion evidence.');
    return { status: 'in_progress' as const, rationale, evidence };
  }
  if (action !== 'complete') throw new PrivacyRopaValidationError('Unsupported RoPA review transition.');
  if (current.status !== 'in_progress') throw new PrivacyRopaValidationError('Only in-progress RoPA records can complete review.');
  return { status: 'complete' as const, rationale, evidence: evidenceReferences(input.evidence, true) };
}
