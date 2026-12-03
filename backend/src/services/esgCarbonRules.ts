import type { CarbonRecord } from '../types/esg.js';

export class EsgCarbonValidationError extends Error {}

type CarbonIntake = Pick<
  CarbonRecord,
  'scope' | 'sourceName' | 'tonnesCo2e' | 'intensity' | 'reportingYear' | 'targetTonnesCo2e' | 'reductionTargetPercent' | 'trend'
>;

const SCOPES: CarbonRecord['scope'][] = ['scope_1', 'scope_2', 'scope_3'];
const TRENDS: CarbonRecord['trend'][] = ['up', 'down', 'flat'];

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new EsgCarbonValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new EsgCarbonValidationError(`${label} must be between ${min} and ${max} characters.`);
  }
  return normalized;
}

function boundedNumber(value: unknown, label: string, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new EsgCarbonValidationError(`${label} must be a non-negative finite number no greater than ${max}.`);
  }
  return value;
}

export function normalizeCarbonIntake(input: Partial<CarbonRecord>): CarbonIntake {
  if (input.id !== undefined || input.workspaceId !== undefined || input.createdAt !== undefined || input.updatedAt !== undefined) {
    throw new EsgCarbonValidationError('Carbon record identity and audit timestamps are server managed.');
  }
  if (!SCOPES.includes(input.scope as CarbonRecord['scope'])) {
    throw new EsgCarbonValidationError('Unsupported greenhouse-gas scope.');
  }
  if (!TRENDS.includes(input.trend as CarbonRecord['trend'])) {
    throw new EsgCarbonValidationError('Unsupported carbon trend.');
  }
  if (!Number.isInteger(input.reportingYear) || Number(input.reportingYear) < 1900 || Number(input.reportingYear) > 2200) {
    throw new EsgCarbonValidationError('Reporting year must be a whole number from 1900 to 2200.');
  }
  return {
    scope: input.scope as CarbonRecord['scope'],
    sourceName: boundedText(input.sourceName, 'Source name', 2, 200),
    tonnesCo2e: boundedNumber(input.tonnesCo2e, 'Tonnes CO2e', 1_000_000_000_000),
    intensity: boundedNumber(input.intensity, 'Intensity', 1_000_000_000_000),
    reportingYear: input.reportingYear as number,
    targetTonnesCo2e: boundedNumber(input.targetTonnesCo2e, 'Target tonnes CO2e', 1_000_000_000_000),
    reductionTargetPercent: boundedNumber(input.reductionTargetPercent, 'Reduction target percent', 100),
    trend: input.trend as CarbonRecord['trend'],
  };
}
