import type { PrivacyBreachRecord } from '../types/privacy.js';

export class PrivacyBreachValidationError extends Error {}

type PrivacyBreachIntake = Pick<
  PrivacyBreachRecord,
  | 'breachType'
  | 'discoveryDate'
  | 'affectedRecords'
  | 'affectedIndividuals'
  | 'rootCause'
  | 'riskLevel'
  | 'regulatorNotificationStatus'
  | 'customerNotificationStatus'
  | 'remediation'
  | 'status'
>;

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new PrivacyBreachValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new PrivacyBreachValidationError(`${label} must be between ${min} and ${max} characters.`);
  }
  return normalized;
}

function wholeCount(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 1_000_000_000) {
    throw new PrivacyBreachValidationError(`${label} must be a non-negative whole number no greater than 1000000000.`);
  }
  return value;
}

export function normalizePrivacyBreachIntake(input: Partial<PrivacyBreachRecord>): PrivacyBreachIntake {
  const rawDiscoveryDate = typeof input.discoveryDate === 'string' ? input.discoveryDate.trim() : '';
  const isoDatePattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/;
  const discoveryDate = new Date(rawDiscoveryDate);
  if (!isoDatePattern.test(rawDiscoveryDate) || Number.isNaN(discoveryDate.getTime()) || discoveryDate.toISOString().slice(0, 10) !== rawDiscoveryDate.slice(0, 10)) {
    throw new PrivacyBreachValidationError('A valid ISO discovery date or UTC timestamp is required.');
  }

  if (!['low', 'medium', 'high', 'critical'].includes(String(input.riskLevel))) {
    throw new PrivacyBreachValidationError('Unsupported breach risk level.');
  }
  const notificationStates = ['required', 'not_required'];
  if (!notificationStates.includes(String(input.regulatorNotificationStatus)) || !notificationStates.includes(String(input.customerNotificationStatus))) {
    throw new PrivacyBreachValidationError('Notification status must be required or not_required at intake.');
  }
  if (input.status !== undefined && input.status !== 'open') {
    throw new PrivacyBreachValidationError('New privacy breaches must begin in the open state.');
  }

  return {
    breachType: boundedText(input.breachType, 'Breach type', 2, 200),
    discoveryDate: discoveryDate.toISOString(),
    affectedRecords: wholeCount(input.affectedRecords, 'Affected records'),
    affectedIndividuals: wholeCount(input.affectedIndividuals, 'Affected individuals'),
    rootCause: boundedText(input.rootCause, 'Root cause', 10, 4000),
    riskLevel: input.riskLevel as PrivacyBreachRecord['riskLevel'],
    regulatorNotificationStatus: input.regulatorNotificationStatus as PrivacyBreachRecord['regulatorNotificationStatus'],
    customerNotificationStatus: input.customerNotificationStatus as PrivacyBreachRecord['customerNotificationStatus'],
    remediation: boundedText(input.remediation, 'Remediation plan', 10, 4000),
    status: 'open',
  };
}
