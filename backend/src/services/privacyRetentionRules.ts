import type { RetentionRecord } from '../types/privacy.js';

export class PrivacyRetentionValidationError extends Error {}

type RetentionIntake = Pick<
  RetentionRecord,
  'assetName' | 'retentionPeriod' | 'legalHold' | 'deletionSchedule' | 'archiveStatus' | 'disposalStatus' | 'reviewDate' | 'violationStatus'
>;

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new PrivacyRetentionValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new PrivacyRetentionValidationError(`${label} must be between ${min} and ${max} characters.`);
  }
  return normalized;
}

function isoTimestamp(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  const pattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/;
  const date = new Date(raw);
  if (!pattern.test(raw) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw.slice(0, 10)) {
    throw new PrivacyRetentionValidationError('A valid ISO retention review date or UTC timestamp is required.');
  }
  return date.toISOString();
}

export function normalizeRetentionIntake(input: Partial<RetentionRecord>): RetentionIntake {
  if (typeof input.legalHold !== 'boolean') throw new PrivacyRetentionValidationError('Legal hold status must be an explicit boolean value.');
  if (input.archiveStatus !== undefined && input.archiveStatus !== 'planned') {
    throw new PrivacyRetentionValidationError('New retention schedules must begin in planned archive and disposal states.');
  }
  if (input.disposalStatus !== undefined && input.disposalStatus !== 'planned') {
    throw new PrivacyRetentionValidationError('New retention schedules must begin in planned archive and disposal states.');
  }
  if (input.violationStatus !== undefined && input.violationStatus !== 'healthy') {
    throw new PrivacyRetentionValidationError('New retention schedules must begin without an assessed violation.');
  }

  return {
    assetName: boundedText(input.assetName, 'Asset name', 2, 200),
    retentionPeriod: boundedText(input.retentionPeriod, 'Retention period', 2, 200),
    legalHold: input.legalHold,
    deletionSchedule: boundedText(input.deletionSchedule, 'Deletion schedule', 2, 2000),
    archiveStatus: 'planned',
    disposalStatus: 'planned',
    reviewDate: isoTimestamp(input.reviewDate),
    violationStatus: 'healthy',
  };
}
