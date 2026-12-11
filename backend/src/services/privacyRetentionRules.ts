import type { RetentionRecord } from '../types/privacy.js';

export class PrivacyRetentionValidationError extends Error {}

export type PrivacyRetentionAction = 'place_hold' | 'release_hold' | 'record_archive' | 'record_disposal' | 'record_violation' | 'resolve_violation';

export interface PrivacyRetentionDecision {
  legalHold: boolean;
  archiveStatus: RetentionRecord['archiveStatus'];
  disposalStatus: RetentionRecord['disposalStatus'];
  violationStatus: RetentionRecord['violationStatus'];
  rationale: string;
  evidence: string[];
}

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

function evidenceReferences(value: unknown): string[] {
  if (!Array.isArray(value)) throw new PrivacyRetentionValidationError('Evidence references must be an array.');
  const normalized = value.map((item) => boundedText(item, 'Evidence reference', 1, 500));
  if (normalized.length < 1 || normalized.length > 20 || new Set(normalized).size !== normalized.length) {
    throw new PrivacyRetentionValidationError('Evidence references must contain between 1 and 20 unique values.');
  }
  return normalized;
}

export function normalizeRetentionDecision(
  current: Pick<RetentionRecord, 'legalHold' | 'archiveStatus' | 'disposalStatus' | 'violationStatus'>,
  action: PrivacyRetentionAction,
  input: { rationale?: unknown; evidence?: unknown; violationStatus?: unknown },
): PrivacyRetentionDecision {
  const next = { ...current };
  if (action === 'place_hold') {
    if (current.legalHold) throw new PrivacyRetentionValidationError('This retention schedule is already on legal hold.');
    next.legalHold = true;
  } else if (action === 'release_hold') {
    if (!current.legalHold) throw new PrivacyRetentionValidationError('This retention schedule is not on legal hold.');
    next.legalHold = false;
  } else if (action === 'record_archive') {
    if (current.archiveStatus !== 'planned') throw new PrivacyRetentionValidationError('Archive can only be recorded from the planned state.');
    next.archiveStatus = 'complete';
  } else if (action === 'record_disposal') {
    if (current.legalHold) throw new PrivacyRetentionValidationError('Disposal cannot be recorded while a legal hold is active.');
    if (current.archiveStatus !== 'complete') throw new PrivacyRetentionValidationError('Archive must be recorded before disposal.');
    if (current.disposalStatus !== 'planned') throw new PrivacyRetentionValidationError('Disposal can only be recorded from the planned state.');
    next.disposalStatus = 'complete';
  } else if (action === 'record_violation') {
    if (current.violationStatus !== 'healthy') throw new PrivacyRetentionValidationError('A retention violation is already recorded.');
    if (input.violationStatus !== 'watch' && input.violationStatus !== 'critical') throw new PrivacyRetentionValidationError('Violation status must be watch or critical.');
    next.violationStatus = input.violationStatus;
  } else if (action === 'resolve_violation') {
    if (current.violationStatus !== 'watch' && current.violationStatus !== 'critical') throw new PrivacyRetentionValidationError('No active retention violation is recorded.');
    next.violationStatus = 'healthy';
  } else {
    throw new PrivacyRetentionValidationError('Unsupported retention decision.');
  }
  return { ...next, rationale: boundedText(input.rationale, 'Decision rationale', 10, 2000), evidence: evidenceReferences(input.evidence) };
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
