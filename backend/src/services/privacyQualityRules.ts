import type { DataQualityRecord } from '../types/privacy.js';

const QUALITY_DIMENSIONS = ['completeness', 'accuracy', 'consistency', 'timeliness', 'validity', 'uniqueness'] as const;

export type DataQualityDimensions = Record<(typeof QUALITY_DIMENSIONS)[number], number>;
export type PrivacyQualityAction = 'start' | 'complete';

export class PrivacyQualityValidationError extends Error {}

export function calculateDataQualityScore(input: Partial<DataQualityDimensions>): number {
  const values = QUALITY_DIMENSIONS.map((field) => Number(input[field]));
  if (values.some((value) => !Number.isFinite(value) || value < 0 || value > 100)) {
    throw new Error('Every data quality dimension must be a number from 0 to 100.');
  }
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function boundedText(value: unknown, label: string, min: number, max: number): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < min || text.length > max) throw new PrivacyQualityValidationError(`${label} must be between ${min} and ${max} characters.`);
  return text;
}

function evidenceReferences(value: unknown): string[] {
  if (!Array.isArray(value)) throw new PrivacyQualityValidationError('Quality review evidence must be a list.');
  const evidence = [...new Set(value.map((item) => String(item).trim()).filter(Boolean))];
  if (evidence.length > 20 || evidence.some((item) => item.length > 500)) throw new PrivacyQualityValidationError('Quality review evidence must contain no more than 20 bounded references.');
  return evidence;
}

export function normalizeDataQualityDecision(current: DataQualityRecord, action: PrivacyQualityAction, input: Partial<DataQualityDimensions> & { remediationAction?: unknown; rationale?: unknown; evidence?: unknown }) {
  const expected = action === 'start' ? 'planned' : action === 'complete' ? 'in_progress' : '';
  if (!expected || current.status !== expected) throw new PrivacyQualityValidationError('Unsupported data quality review transition.');
  const rationale = boundedText(input.rationale, 'Quality review rationale', 10, 2000);
  const evidence = evidenceReferences(input.evidence);
  if (action === 'start') {
    if (evidence.length) throw new PrivacyQualityValidationError('Starting a quality review cannot record completion evidence.');
    return { ...current, status: 'in_progress' as const, rationale, evidence };
  }
  if (evidence.length < 1) throw new PrivacyQualityValidationError('Completion requires at least one evidence reference.');
  const dimensions = Object.fromEntries(QUALITY_DIMENSIONS.map((field) => [field, Number(input[field])])) as DataQualityDimensions;
  return {
    ...dimensions,
    qualityScore: calculateDataQualityScore(dimensions),
    remediationAction: boundedText(input.remediationAction, 'Remediation action', 2, 2000),
    status: 'complete' as const,
    rationale,
    evidence,
  };
}
