import type { EsgRiskRecord } from '../types/esg.js';

export class EsgRiskValidationError extends Error {}

type EsgRiskIntake = Pick<EsgRiskRecord, 'title' | 'category' | 'severity' | 'status' | 'owner' | 'riskScore' | 'mitigation' | 'linkedEnterpriseRiskId'>;

const CATEGORIES: EsgRiskRecord['category'][] = ['climate', 'environmental', 'human_rights', 'labor', 'reputation', 'ethics', 'governance', 'supply_chain', 'sustainability'];
const SEVERITIES: EsgRiskRecord['severity'][] = ['low', 'medium', 'high', 'critical'];
const STATUSES: EsgRiskRecord['status'][] = ['identified', 'assessed', 'mitigating', 'accepted', 'closed'];

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new EsgRiskValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) throw new EsgRiskValidationError(`${label} must be between ${min} and ${max} characters.`);
  return normalized;
}

function optionalLink(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  return boundedText(value, 'Linked Enterprise Risk ID', 1, 200);
}

export function normalizeEsgRiskIntake(input: Partial<EsgRiskRecord>): EsgRiskIntake {
  if (input.id !== undefined || input.workspaceId !== undefined || input.createdAt !== undefined || input.updatedAt !== undefined) {
    throw new EsgRiskValidationError('ESG Risk identity and audit timestamps are server managed.');
  }
  if (!CATEGORIES.includes(input.category as EsgRiskRecord['category'])) throw new EsgRiskValidationError('Unsupported ESG Risk category.');
  if (!SEVERITIES.includes(input.severity as EsgRiskRecord['severity'])) throw new EsgRiskValidationError('Unsupported ESG Risk severity.');
  if (!STATUSES.includes(input.status as EsgRiskRecord['status'])) throw new EsgRiskValidationError('Unsupported ESG Risk status.');
  if (typeof input.riskScore !== 'number' || !Number.isFinite(input.riskScore) || input.riskScore < 0 || input.riskScore > 100) {
    throw new EsgRiskValidationError('Risk score must be a finite number from 0 to 100.');
  }
  return {
    title: boundedText(input.title, 'Risk title', 2, 240),
    category: input.category as EsgRiskRecord['category'],
    severity: input.severity as EsgRiskRecord['severity'],
    status: input.status as EsgRiskRecord['status'],
    owner: boundedText(input.owner, 'Owner', 2, 200),
    riskScore: input.riskScore,
    mitigation: boundedText(input.mitigation, 'Mitigation', 2, 2000),
    linkedEnterpriseRiskId: optionalLink(input.linkedEnterpriseRiskId),
  };
}
