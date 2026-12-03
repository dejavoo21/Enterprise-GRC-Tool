import type { DataTransferRecord } from '../types/privacy.js';

export class PrivacyTransferValidationError extends Error {}

type TransferIntake = Pick<
  DataTransferRecord,
  'transferName' | 'transferType' | 'transferMechanism' | 'jurisdiction' | 'sccInPlace' | 'bcrInPlace' | 'transferRiskRating' | 'reviewDate'
>;

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new PrivacyTransferValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new PrivacyTransferValidationError(`${label} must be between ${min} and ${max} characters.`);
  }
  return normalized;
}

function isoTimestamp(value: unknown): string {
  const raw = typeof value === 'string' ? value.trim() : '';
  const pattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/;
  const date = new Date(raw);
  if (!pattern.test(raw) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw.slice(0, 10)) {
    throw new PrivacyTransferValidationError('A valid ISO transfer review date or UTC timestamp is required.');
  }
  return date.toISOString();
}

export function normalizeTransferIntake(input: Partial<DataTransferRecord>): TransferIntake {
  if (input.transferType !== 'cross_border' && input.transferType !== 'international') {
    throw new PrivacyTransferValidationError('Unsupported transfer type.');
  }
  if (!['low', 'medium', 'high', 'critical'].includes(String(input.transferRiskRating))) {
    throw new PrivacyTransferValidationError('Unsupported transfer risk rating.');
  }
  if (typeof input.sccInPlace !== 'boolean' || typeof input.bcrInPlace !== 'boolean') {
    throw new PrivacyTransferValidationError('Transfer safeguard indicators must be explicit boolean values.');
  }

  return {
    transferName: boundedText(input.transferName, 'Transfer name', 2, 200),
    transferType: input.transferType,
    transferMechanism: boundedText(input.transferMechanism, 'Transfer mechanism', 2, 1000),
    jurisdiction: boundedText(input.jurisdiction, 'Jurisdiction', 2, 200),
    sccInPlace: input.sccInPlace,
    bcrInPlace: input.bcrInPlace,
    transferRiskRating: input.transferRiskRating as DataTransferRecord['transferRiskRating'],
    reviewDate: isoTimestamp(input.reviewDate),
  };
}
