import type { DataGovernanceRecord } from '../types/privacy.js';

export class PrivacyGovernanceValidationError extends Error {}

type GovernanceIntake = Pick<
  DataGovernanceRecord,
  'dataDomain' | 'dataOwner' | 'dataSteward' | 'dataCustodian' | 'dataQualityScore' | 'lifecycleStage' | 'glossaryTerm' | 'status'
>;

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new PrivacyGovernanceValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new PrivacyGovernanceValidationError(`${label} must be between ${min} and ${max} characters.`);
  }
  return normalized;
}

export function normalizeDataGovernanceIntake(input: Partial<DataGovernanceRecord>): GovernanceIntake {
  if (input.status !== 'planned' || input.dataQualityScore !== 0) {
    throw new PrivacyGovernanceValidationError('New governance records must begin planned with an unscored data quality result.');
  }
  return {
    dataDomain: boundedText(input.dataDomain, 'Data domain', 2, 200),
    dataOwner: boundedText(input.dataOwner, 'Data owner', 2, 200),
    dataSteward: boundedText(input.dataSteward, 'Data steward', 2, 200),
    dataCustodian: boundedText(input.dataCustodian, 'Data custodian', 2, 200),
    dataQualityScore: 0,
    lifecycleStage: boundedText(input.lifecycleStage, 'Lifecycle stage', 2, 100),
    glossaryTerm: boundedText(input.glossaryTerm, 'Glossary term', 2, 500),
    status: 'planned',
  };
}
