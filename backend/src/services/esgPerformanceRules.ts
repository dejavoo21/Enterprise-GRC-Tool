import type { EsgKpiRecord, EsgStatus, EsgTargetRecord } from '../types/esg.js';

export class EsgPerformanceValidationError extends Error {}

type KpiIntake = Pick<EsgKpiRecord, 'kpiName' | 'category' | 'targetValue' | 'actualValue' | 'variance' | 'trend' | 'owner' | 'businessUnit' | 'reportingFrequency' | 'status'>;
type TargetIntake = Pick<EsgTargetRecord, 'targetName' | 'category' | 'unit' | 'targetValue' | 'currentValue' | 'dueDate' | 'owner' | 'status'>;

const KPI_CATEGORIES: EsgKpiRecord['category'][] = ['environmental', 'social', 'governance', 'carbon', 'supplier', 'compliance'];
const TARGET_CATEGORIES: EsgTargetRecord['category'][] = ['net_zero', 'reduction', 'diversity', 'training', 'governance', 'community', 'sustainability'];
const TRENDS: EsgKpiRecord['trend'][] = ['up', 'down', 'flat'];
const FREQUENCIES: EsgKpiRecord['reportingFrequency'][] = ['monthly', 'quarterly', 'annual'];
const KPI_STATUSES: EsgKpiRecord['status'][] = ['healthy', 'watch', 'critical'];
const TARGET_TRANSITIONS: Partial<Record<EsgStatus, readonly EsgStatus[]>> = {
  planned: ['in_progress'],
  in_progress: ['complete'],
  complete: [],
};

function rejectServerFields(input: Partial<EsgKpiRecord | EsgTargetRecord>) {
  if (input.id !== undefined || input.workspaceId !== undefined || input.createdAt !== undefined || input.updatedAt !== undefined) {
    throw new EsgPerformanceValidationError('ESG performance identity and audit timestamps are server managed.');
  }
}

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new EsgPerformanceValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) throw new EsgPerformanceValidationError(`${label} must be between ${min} and ${max} characters.`);
  return normalized;
}

function measurement(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 9_999_999_999.99) {
    throw new EsgPerformanceValidationError(`${label} must be a non-negative finite number no greater than 9999999999.99.`);
  }
  return value;
}

function isoDate(value: unknown): string {
  if (typeof value !== 'string') throw new EsgPerformanceValidationError('Due date must be a valid ISO date or UTC timestamp.');
  const raw = value.trim();
  const pattern = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z)?$/;
  const parsed = new Date(raw);
  if (!pattern.test(raw) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw.slice(0, 10)) {
    throw new EsgPerformanceValidationError('Due date must be a valid ISO date or UTC timestamp.');
  }
  return raw;
}

export function normalizeEsgKpiIntake(input: Partial<EsgKpiRecord>): KpiIntake {
  rejectServerFields(input);
  if (input.variance !== undefined) throw new EsgPerformanceValidationError('KPI variance is derived by the server.');
  if (!KPI_CATEGORIES.includes(input.category as EsgKpiRecord['category'])) throw new EsgPerformanceValidationError('Unsupported ESG KPI category.');
  if (!TRENDS.includes(input.trend as EsgKpiRecord['trend'])) throw new EsgPerformanceValidationError('Unsupported ESG KPI trend.');
  if (!FREQUENCIES.includes(input.reportingFrequency as EsgKpiRecord['reportingFrequency'])) throw new EsgPerformanceValidationError('Unsupported ESG KPI reporting frequency.');
  if (!KPI_STATUSES.includes(input.status as EsgStatus)) throw new EsgPerformanceValidationError('Unsupported ESG KPI status.');
  const targetValue = measurement(input.targetValue, 'Target value');
  const actualValue = measurement(input.actualValue, 'Actual value');
  return {
    kpiName: boundedText(input.kpiName, 'KPI name', 2, 200), category: input.category as EsgKpiRecord['category'],
    targetValue, actualValue, variance: actualValue - targetValue, trend: input.trend as EsgKpiRecord['trend'],
    owner: boundedText(input.owner, 'Owner', 2, 200), businessUnit: boundedText(input.businessUnit, 'Business unit', 2, 200),
    reportingFrequency: input.reportingFrequency as EsgKpiRecord['reportingFrequency'], status: input.status as EsgStatus,
  };
}

export function normalizeEsgKpiMeasurement(input: {actualValue?: unknown;trend?: unknown;status?: unknown;rationale?: unknown}, targetValue: number) {
  const actualValue = measurement(input.actualValue, 'Actual value');
  if (!TRENDS.includes(input.trend as EsgKpiRecord['trend'])) throw new EsgPerformanceValidationError('Unsupported ESG KPI trend.');
  if (!KPI_STATUSES.includes(input.status as EsgStatus)) throw new EsgPerformanceValidationError('Unsupported ESG KPI status.');
  return {
    actualValue,
    variance: actualValue - targetValue,
    trend: input.trend as EsgKpiRecord['trend'],
    status: input.status as EsgKpiRecord['status'],
    rationale: boundedText(input.rationale, 'Measurement rationale', 10, 2000),
  };
}

export function normalizeEsgTargetIntake(input: Partial<EsgTargetRecord>): TargetIntake {
  rejectServerFields(input);
  if (input.status !== undefined) throw new EsgPerformanceValidationError('New ESG targets start in the planned state.');
  if (!TARGET_CATEGORIES.includes(input.category as EsgTargetRecord['category'])) throw new EsgPerformanceValidationError('Unsupported ESG target category.');
  return {
    targetName: boundedText(input.targetName, 'Target name', 2, 200), category: input.category as EsgTargetRecord['category'],
    unit: boundedText(input.unit, 'Unit', 1, 80), targetValue: measurement(input.targetValue, 'Target value'),
    currentValue: measurement(input.currentValue, 'Current value'), dueDate: isoDate(input.dueDate),
    owner: boundedText(input.owner, 'Owner', 2, 200), status: 'planned',
  };
}

export function normalizeEsgTargetTransition(current: EsgStatus, next: unknown, rationale: unknown) {
  const permitted = TARGET_TRANSITIONS[current];
  if (!permitted) throw new EsgPerformanceValidationError('The current ESG target state is not governed by this lifecycle.');
  if (typeof next !== 'string' || !permitted.includes(next as EsgStatus)) {
    throw new EsgPerformanceValidationError(`ESG target cannot move from ${current} to ${String(next || 'an empty state')}.`);
  }
  return { status: next as EsgStatus, rationale: boundedText(rationale, 'Decision rationale', 10, 2000) };
}

export function normalizeEsgTargetMeasurement(input: {currentValue?: unknown;rationale?: unknown}) {
  return {
    currentValue: measurement(input.currentValue, 'Current value'),
    rationale: boundedText(input.rationale, 'Measurement rationale', 10, 2000),
  };
}
