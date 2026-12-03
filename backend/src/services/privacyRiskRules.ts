import type { PrivacyRiskRecord, PrivacySeverity } from '../types/privacy.js';

export class PrivacyRiskValidationError extends Error {}

type RiskIntake = Pick<
  PrivacyRiskRecord,
  'title' | 'category' | 'severity' | 'status' | 'owner' | 'riskScore' | 'mitigation' | 'linkedEnterpriseRiskId'
>;

const CATEGORIES: PrivacyRiskRecord['category'][] = [
  'unauthorized_access',
  'data_leakage',
  'consent_violation',
  'retention_failure',
  'cross_border',
  'third_party',
  'ai_privacy',
  'regulatory',
  'data_accuracy',
  'complaint',
];
const SEVERITIES: PrivacySeverity[] = ['low', 'medium', 'high', 'critical'];

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new PrivacyRiskValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new PrivacyRiskValidationError(`${label} must be between ${min} and ${max} characters.`);
  }
  return normalized;
}

export function normalizePrivacyRiskIntake(input: Partial<PrivacyRiskRecord>): RiskIntake {
  if (!CATEGORIES.includes(input.category as PrivacyRiskRecord['category'])) {
    throw new PrivacyRiskValidationError('Unsupported privacy risk category.');
  }
  if (!SEVERITIES.includes(input.severity as PrivacySeverity)) {
    throw new PrivacyRiskValidationError('Unsupported privacy risk severity.');
  }
  if (input.status !== 'identified' || input.riskScore !== 0 || input.linkedEnterpriseRiskId != null) {
    throw new PrivacyRiskValidationError('New privacy risks must begin identified, unscored, and without an inferred enterprise-risk link.');
  }
  return {
    title: boundedText(input.title, 'Risk title', 2, 200),
    category: input.category as PrivacyRiskRecord['category'],
    severity: input.severity as PrivacySeverity,
    status: 'identified',
    owner: boundedText(input.owner, 'Risk owner', 2, 200),
    riskScore: 0,
    mitigation: boundedText(input.mitigation, 'Proposed mitigation', 2, 2000),
    linkedEnterpriseRiskId: null,
  };
}
