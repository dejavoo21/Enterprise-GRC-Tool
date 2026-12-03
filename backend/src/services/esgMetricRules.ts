import type { EsgStatus, GovernanceMetricRecord, SocialMetricRecord } from '../types/esg.js';

export class EsgMetricValidationError extends Error {}

type SocialMetricIntake = Pick<SocialMetricRecord, 'metricName' | 'category' | 'currentValue' | 'targetValue' | 'unit' | 'owner' | 'businessUnit' | 'status' | 'trend'>;
type GovernanceMetricIntake = Pick<GovernanceMetricRecord, 'metricName' | 'category' | 'currentValue' | 'targetValue' | 'unit' | 'owner' | 'status' | 'trend'>;

const SOCIAL_CATEGORIES: SocialMetricRecord['category'][] = ['dei', 'wellbeing', 'training', 'community', 'human_rights', 'labor', 'health_safety', 'engagement'];
const GOVERNANCE_CATEGORIES: GovernanceMetricRecord['category'][] = ['board', 'ethics', 'conduct', 'whistleblowing', 'policy', 'accountability', 'compliance_culture'];
const TRENDS: SocialMetricRecord['trend'][] = ['up', 'down', 'flat'];
const STATUSES: EsgStatus[] = ['healthy', 'watch', 'critical', 'in_progress', 'planned', 'complete', 'open', 'closed'];

function rejectServerFields(input: Partial<SocialMetricRecord | GovernanceMetricRecord>) {
  if (input.id !== undefined || input.workspaceId !== undefined || input.createdAt !== undefined || input.updatedAt !== undefined) {
    throw new EsgMetricValidationError('ESG metric identity and audit timestamps are server managed.');
  }
}

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new EsgMetricValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) throw new EsgMetricValidationError(`${label} must be between ${min} and ${max} characters.`);
  return normalized;
}

function measurement(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1_000_000_000_000) {
    throw new EsgMetricValidationError(`${label} must be a non-negative finite number no greater than 1000000000000.`);
  }
  return value;
}

function common(input: Partial<SocialMetricRecord | GovernanceMetricRecord>) {
  if (!TRENDS.includes(input.trend as SocialMetricRecord['trend'])) throw new EsgMetricValidationError('Unsupported ESG metric trend.');
  if (!STATUSES.includes(input.status as EsgStatus)) throw new EsgMetricValidationError('Unsupported ESG metric status.');
  return {
    metricName: boundedText(input.metricName, 'Metric name', 2, 200),
    currentValue: measurement(input.currentValue, 'Current value'),
    targetValue: measurement(input.targetValue, 'Target value'),
    unit: boundedText(input.unit, 'Unit', 1, 80),
    owner: boundedText(input.owner, 'Owner', 2, 200),
    status: input.status as EsgStatus,
    trend: input.trend as SocialMetricRecord['trend'],
  };
}

export function normalizeSocialMetricIntake(input: Partial<SocialMetricRecord>): SocialMetricIntake {
  rejectServerFields(input);
  if (!SOCIAL_CATEGORIES.includes(input.category as SocialMetricRecord['category'])) throw new EsgMetricValidationError('Unsupported social metric category.');
  return {
    ...common(input),
    category: input.category as SocialMetricRecord['category'],
    businessUnit: boundedText(input.businessUnit, 'Business unit', 2, 200),
  };
}

export function normalizeGovernanceMetricIntake(input: Partial<GovernanceMetricRecord>): GovernanceMetricIntake {
  rejectServerFields(input);
  if (!GOVERNANCE_CATEGORIES.includes(input.category as GovernanceMetricRecord['category'])) throw new EsgMetricValidationError('Unsupported governance metric category.');
  return { ...common(input), category: input.category as GovernanceMetricRecord['category'] };
}
