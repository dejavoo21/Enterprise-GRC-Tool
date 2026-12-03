import type { EnvironmentalMetricRecord, EsgStatus } from '../types/esg.js';

export class EsgEnvironmentalValidationError extends Error {}

type EnvironmentalMetricIntake = Pick<
  EnvironmentalMetricRecord,
  'metricName' | 'category' | 'unit' | 'currentValue' | 'targetValue' | 'trend' | 'owner' | 'reportingFrequency' | 'status' | 'recordedAt'
>;

const CATEGORIES: EnvironmentalMetricRecord['category'][] = [
  'energy', 'water', 'waste', 'recycling', 'emissions', 'renewable', 'fuel', 'incident', 'objective', 'kpi',
];
const TRENDS: EnvironmentalMetricRecord['trend'][] = ['up', 'down', 'flat'];
const FREQUENCIES: EnvironmentalMetricRecord['reportingFrequency'][] = ['monthly', 'quarterly', 'annual'];
const STATUSES: EsgStatus[] = ['healthy', 'watch', 'critical', 'in_progress', 'planned', 'complete', 'open', 'closed'];

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new EsgEnvironmentalValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new EsgEnvironmentalValidationError(`${label} must be between ${min} and ${max} characters.`);
  }
  return normalized;
}

function nonNegativeNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1_000_000_000_000) {
    throw new EsgEnvironmentalValidationError(`${label} must be a non-negative finite number no greater than 1000000000000.`);
  }
  return value;
}

function isoDate(value: unknown): string {
  if (typeof value !== 'string') throw new EsgEnvironmentalValidationError('Recorded date must be a valid ISO date or UTC timestamp.');
  const raw = value.trim();
  const pattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/;
  const parsed = new Date(raw);
  if (!pattern.test(raw) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw.slice(0, 10)) {
    throw new EsgEnvironmentalValidationError('Recorded date must be a valid ISO date or UTC timestamp.');
  }
  return raw;
}

export function normalizeEnvironmentalMetricIntake(input: Partial<EnvironmentalMetricRecord>): EnvironmentalMetricIntake {
  if (input.id !== undefined || input.workspaceId !== undefined || input.createdAt !== undefined || input.updatedAt !== undefined) {
    throw new EsgEnvironmentalValidationError('Environmental metric identity and audit timestamps are server managed.');
  }
  if (!CATEGORIES.includes(input.category as EnvironmentalMetricRecord['category'])) {
    throw new EsgEnvironmentalValidationError('Unsupported environmental metric category.');
  }
  if (!TRENDS.includes(input.trend as EnvironmentalMetricRecord['trend'])) {
    throw new EsgEnvironmentalValidationError('Unsupported environmental metric trend.');
  }
  if (!FREQUENCIES.includes(input.reportingFrequency as EnvironmentalMetricRecord['reportingFrequency'])) {
    throw new EsgEnvironmentalValidationError('Unsupported environmental reporting frequency.');
  }
  if (!STATUSES.includes(input.status as EsgStatus)) {
    throw new EsgEnvironmentalValidationError('Unsupported environmental metric status.');
  }
  return {
    metricName: boundedText(input.metricName, 'Metric name', 2, 200),
    category: input.category as EnvironmentalMetricRecord['category'],
    unit: boundedText(input.unit, 'Unit', 1, 80),
    currentValue: nonNegativeNumber(input.currentValue, 'Current value'),
    targetValue: nonNegativeNumber(input.targetValue, 'Target value'),
    trend: input.trend as EnvironmentalMetricRecord['trend'],
    owner: boundedText(input.owner, 'Owner', 2, 200),
    reportingFrequency: input.reportingFrequency as EnvironmentalMetricRecord['reportingFrequency'],
    status: input.status as EsgStatus,
    recordedAt: isoDate(input.recordedAt),
  };
}
