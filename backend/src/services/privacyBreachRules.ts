import type { PrivacyBreachRecord } from '../types/privacy.js';

export class PrivacyBreachValidationError extends Error {}

export type PrivacyBreachLifecycleAction = 'investigate' | 'remediate' | 'close';
export type PrivacyBreachNotificationStatus = PrivacyBreachRecord['regulatorNotificationStatus'];

export interface PrivacyBreachTransition {
  nextStatus: PrivacyBreachRecord['status'];
  rationale: string;
  evidence: string[];
  regulatorNotificationStatus: PrivacyBreachNotificationStatus;
  customerNotificationStatus: PrivacyBreachNotificationStatus;
}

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

function evidenceReferences(value: unknown): string[] {
  if (!Array.isArray(value)) throw new PrivacyBreachValidationError('Evidence references must be an array.');
  const normalized = value.map((item) => boundedText(item, 'Evidence reference', 1, 500));
  if (normalized.length > 20 || new Set(normalized).size !== normalized.length) {
    throw new PrivacyBreachValidationError('Evidence references must contain no more than 20 unique values.');
  }
  return normalized;
}

export function normalizePrivacyBreachTransition(
  current: Pick<PrivacyBreachRecord, 'status' | 'regulatorNotificationStatus' | 'customerNotificationStatus'>,
  action: PrivacyBreachLifecycleAction,
  input: { rationale?: unknown; evidence?: unknown; regulatorNotificationStatus?: unknown; customerNotificationStatus?: unknown },
): PrivacyBreachTransition {
  const transitions = {
    open: { investigate: 'investigating' },
    investigating: { remediate: 'remediating' },
    remediating: { close: 'closed' },
  } as const;
  const nextStatus = transitions[current.status as keyof typeof transitions]?.[action as never] as PrivacyBreachRecord['status'] | undefined;
  if (!nextStatus) throw new PrivacyBreachValidationError(`Privacy breach cannot ${action} from ${current.status}.`);
  const allowedNotifications = ['required', 'sent', 'not_required'];
  const regulatorNotificationStatus = String(input.regulatorNotificationStatus || current.regulatorNotificationStatus) as PrivacyBreachNotificationStatus;
  const customerNotificationStatus = String(input.customerNotificationStatus || current.customerNotificationStatus) as PrivacyBreachNotificationStatus;
  if (!allowedNotifications.includes(regulatorNotificationStatus) || !allowedNotifications.includes(customerNotificationStatus)) {
    throw new PrivacyBreachValidationError('Notification decisions must be required, sent, or not_required.');
  }
  if (current.regulatorNotificationStatus === 'sent' && regulatorNotificationStatus !== 'sent') throw new PrivacyBreachValidationError('Recorded regulator notification cannot be reversed.');
  if (current.customerNotificationStatus === 'sent' && customerNotificationStatus !== 'sent') throw new PrivacyBreachValidationError('Recorded customer notification cannot be reversed.');
  const evidence = evidenceReferences(input.evidence ?? []);
  if ((regulatorNotificationStatus === 'sent' || customerNotificationStatus === 'sent' || action === 'close') && evidence.length === 0) {
    throw new PrivacyBreachValidationError('Recorded notifications and closure require at least one evidence reference.');
  }
  if (action === 'close' && (regulatorNotificationStatus === 'required' || customerNotificationStatus === 'required')) {
    throw new PrivacyBreachValidationError('Required notification decisions must be resolved before closure.');
  }
  return {
    nextStatus,
    rationale: boundedText(input.rationale, 'Transition rationale', 10, 2000),
    evidence,
    regulatorNotificationStatus,
    customerNotificationStatus,
  };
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
