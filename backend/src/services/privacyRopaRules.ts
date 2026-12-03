import type { RopaRecord } from '../types/privacy.js';

export class PrivacyRopaValidationError extends Error {}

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
