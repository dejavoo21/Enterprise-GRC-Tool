import type { PrivacyRiskRecord, PrivacySeverity } from '../types/privacy.js';

export class PrivacyRiskValidationError extends Error {}
export type PrivacyRiskAction = 'assess' | 'mitigate' | 'accept' | 'close';

export interface PrivacyRiskDecision {
  nextStatus: PrivacyRiskRecord['status'];
  riskScore: number;
  mitigation: string;
  linkedEnterpriseRiskId: string | null;
  rationale: string;
  evidence: string[];
}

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

function evidenceReferences(value: unknown, required: boolean): string[] {
  if (!Array.isArray(value)) throw new PrivacyRiskValidationError('Evidence references must be an array.');
  const normalized = value.map((item) => boundedText(item, 'Evidence reference', 1, 500));
  if ((required && normalized.length === 0) || normalized.length > 20 || new Set(normalized).size !== normalized.length) throw new PrivacyRiskValidationError(`Evidence references must contain ${required ? 'between 1 and 20' : 'no more than 20'} unique values.`);
  return normalized;
}

export function normalizePrivacyRiskDecision(current: PrivacyRiskRecord, action: PrivacyRiskAction, input: { riskScore?: unknown; mitigation?: unknown; linkedEnterpriseRiskId?: unknown; rationale?: unknown; evidence?: unknown }): PrivacyRiskDecision {
  const allowed: Record<PrivacyRiskAction, PrivacyRiskRecord['status'][]> = { assess: ['identified'], mitigate: ['assessed'], accept: ['assessed', 'mitigating'], close: ['mitigating', 'accepted'] };
  if (!allowed[action].includes(current.status)) throw new PrivacyRiskValidationError(`Privacy risk cannot ${action} from ${current.status}.`);
  const riskScore = Number(input.riskScore);
  if (!Number.isFinite(riskScore) || riskScore < 0 || riskScore > 100) throw new PrivacyRiskValidationError('Risk score must be between 0 and 100.');
  const link = input.linkedEnterpriseRiskId == null || String(input.linkedEnterpriseRiskId).trim() === '' ? null : boundedText(input.linkedEnterpriseRiskId, 'Enterprise Risk link', 1, 200);
  const nextStatus = action === 'assess' ? 'assessed' : action === 'mitigate' ? 'mitigating' : action === 'accept' ? 'accepted' : 'closed';
  return { nextStatus, riskScore, mitigation: boundedText(input.mitigation, 'Mitigation', 2, 2000), linkedEnterpriseRiskId: link, rationale: boundedText(input.rationale, 'Risk decision rationale', 10, 2000), evidence: evidenceReferences(input.evidence ?? [], action === 'close') };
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
