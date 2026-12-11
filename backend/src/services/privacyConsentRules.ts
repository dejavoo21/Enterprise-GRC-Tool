import type { ConsentRecord } from '../types/privacy.js';

export class PrivacyConsentValidationError extends Error {}

type ConsentIntake = Pick<
  ConsentRecord,
  'consentType' | 'purpose' | 'dataSubject' | 'collectionMethod' | 'dateCollected' | 'expirationDate' | 'withdrawalDate' | 'status' | 'evidence' | 'consentHistory'
>;

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new PrivacyConsentValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new PrivacyConsentValidationError(`${label} must be between ${min} and ${max} characters.`);
  }
  return normalized;
}

function isoTimestamp(value: unknown, label: string): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  const pattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/;
  const date = new Date(raw);
  if (!pattern.test(raw) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw.slice(0, 10)) {
    throw new PrivacyConsentValidationError(`${label} must be a valid ISO date or UTC timestamp.`);
  }
  return date.toISOString();
}

export function normalizeConsentIntake(input: Partial<ConsentRecord>): ConsentIntake {
  if (input.status !== 'granted' || input.withdrawalDate != null) {
    throw new PrivacyConsentValidationError('New consent records must begin granted without a withdrawal date.');
  }
  if (!Array.isArray(input.consentHistory) || input.consentHistory.length > 0) {
    throw new PrivacyConsentValidationError('Consent history is system-managed and must be empty at intake.');
  }
  const dateCollected = isoTimestamp(input.dateCollected, 'Collection date');
  const expirationDate = input.expirationDate == null || input.expirationDate === ''
    ? null
    : isoTimestamp(input.expirationDate, 'Expiration date');
  if (expirationDate && new Date(expirationDate).getTime() < new Date(dateCollected).getTime()) {
    throw new PrivacyConsentValidationError('Expiration date cannot be before the collection date.');
  }
  return {
    consentType: boundedText(input.consentType, 'Consent type', 2, 200),
    purpose: boundedText(input.purpose, 'Consent purpose', 2, 2000),
    dataSubject: boundedText(input.dataSubject, 'Data subject', 2, 320),
    collectionMethod: boundedText(input.collectionMethod, 'Collection method', 2, 500),
    dateCollected,
    expirationDate,
    withdrawalDate: null,
    status: 'granted',
    evidence: boundedText(input.evidence, 'Evidence reference', 2, 2000),
    consentHistory: [],
  };
}

export type PrivacyConsentDecisionAction = 'renew' | 'withdraw';

export function deriveEffectiveConsentStatus(
  status: ConsentRecord['status'],
  expirationDate: string | null | undefined,
  now = new Date(),
): ConsentRecord['status'] {
  if (status === 'withdrawn' || status === 'expired' || !expirationDate) return status;
  const expiration = new Date(expirationDate);
  if (Number.isNaN(expiration.getTime())) return status;
  return expiration.getTime() <= now.getTime() ? 'expired' : status;
}

function evidenceReferences(value: unknown): string[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 20) {
    throw new PrivacyConsentValidationError('A consent decision requires between 1 and 20 evidence references.');
  }
  const reviewed = value.map((item) => String(item).trim());
  if (reviewed.some((item) => item.length < 2 || item.length > 500) || new Set(reviewed).size !== reviewed.length) {
    throw new PrivacyConsentValidationError('Consent evidence references must be unique and between 2 and 500 characters.');
  }
  return reviewed;
}

export function normalizeConsentDecision(
  record: Pick<ConsentRecord, 'status' | 'dateCollected' | 'expirationDate'>,
  action: PrivacyConsentDecisionAction,
  input: { expirationDate?: unknown; rationale?: unknown; evidence?: unknown },
  now = new Date(),
) {
  const rationale = boundedText(input.rationale, 'Consent decision rationale', 10, 1000);
  const evidence = evidenceReferences(input.evidence);
  if (action === 'withdraw') {
    if (record.status !== 'granted' && record.status !== 'renewed') {
      throw new PrivacyConsentValidationError('Only granted or renewed consent can be withdrawn.');
    }
    return { nextStatus: 'withdrawn' as const, expirationDate: record.expirationDate ?? null, rationale, evidence };
  }
  if (record.status !== 'granted' && record.status !== 'renewed' && record.status !== 'expired') {
    throw new PrivacyConsentValidationError('Only granted, renewed, or expired consent can be renewed.');
  }
  const expirationDate = isoTimestamp(input.expirationDate, 'Renewal expiration date');
  if (new Date(expirationDate).getTime() <= now.getTime() || new Date(expirationDate).getTime() < new Date(record.dateCollected).getTime()) {
    throw new PrivacyConsentValidationError('Renewal expiration date must be after today and the collection date.');
  }
  if (record.expirationDate && new Date(expirationDate).getTime() <= new Date(record.expirationDate).getTime()) {
    throw new PrivacyConsentValidationError('Renewal expiration date must extend the current expiration date.');
  }
  return { nextStatus: 'renewed' as const, expirationDate, rationale, evidence };
}

export function validateConsentWithdrawal(currentStatus: string, rationale: unknown): string {
  if (currentStatus !== 'granted' && currentStatus !== 'renewed') throw new Error('Only granted or renewed consent can be withdrawn.');
  return boundedText(rationale, 'Consent withdrawal rationale', 10, 1000);
}
