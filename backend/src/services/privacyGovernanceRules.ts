import type { DataGovernanceRecord } from '../types/privacy.js';

export class PrivacyGovernanceValidationError extends Error {}

export type PrivacyGovernanceAction = 'start' | 'complete';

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

function evidenceReferences(value: unknown, required: boolean): string[] {
  if (!Array.isArray(value)) throw new PrivacyGovernanceValidationError('Evidence references must be an array.');
  const evidence = value.map((item) => boundedText(item, 'Evidence reference', 1, 500));
  if (evidence.length > 20 || (required && evidence.length === 0)) {
    throw new PrivacyGovernanceValidationError(required ? 'At least one and no more than 20 evidence references are required.' : 'No more than 20 evidence references are allowed.');
  }
  return evidence;
}

export function normalizeDataGovernanceDecision(
  current: DataGovernanceRecord,
  action: PrivacyGovernanceAction,
  input: Partial<DataGovernanceRecord> & { rationale?: unknown; evidence?: unknown },
) {
  const rationale = boundedText(input.rationale, 'Decision rationale', 10, 2000);
  if (action === 'start') {
    if (current.status !== 'planned') throw new PrivacyGovernanceValidationError('Only planned governance records can begin review.');
    const evidence = evidenceReferences(input.evidence ?? [], false);
    if (evidence.length) throw new PrivacyGovernanceValidationError('Starting a governance review does not accept completion evidence.');
    return { ...current, status: 'in_progress' as const, rationale, evidence };
  }
  if (action !== 'complete') throw new PrivacyGovernanceValidationError('Unsupported governance review transition.');
  if (current.status !== 'in_progress') throw new PrivacyGovernanceValidationError('Only in-progress governance records can complete review.');
  return {
    ...current,
    dataOwner: boundedText(input.dataOwner, 'Data owner', 2, 200),
    dataSteward: boundedText(input.dataSteward, 'Data steward', 2, 200),
    dataCustodian: boundedText(input.dataCustodian, 'Data custodian', 2, 200),
    lifecycleStage: boundedText(input.lifecycleStage, 'Lifecycle stage', 2, 100),
    glossaryTerm: boundedText(input.glossaryTerm, 'Glossary term', 2, 500),
    status: 'complete' as const,
    rationale,
    evidence: evidenceReferences(input.evidence, true),
  };
}
