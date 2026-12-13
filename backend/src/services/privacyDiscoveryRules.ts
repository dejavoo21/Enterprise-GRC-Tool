import type { DataDiscoveryRecord } from '../types/privacy.js';

export class PrivacyDiscoveryValidationError extends Error {}
export type PrivacyDiscoveryAction = 'start' | 'complete';

type DiscoveryIntake = Pick<
  DataDiscoveryRecord,
  'repositoryName' | 'repositoryType' | 'piiLocations' | 'sensitiveDataLocations' | 'dataFlowMapping' | 'owner' | 'status'
>;

const REPOSITORY_TYPES: DataDiscoveryRecord['repositoryType'][] = [
  'application',
  'database',
  'cloud_service',
  'file_repository',
];

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new PrivacyDiscoveryValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new PrivacyDiscoveryValidationError(`${label} must be between ${min} and ${max} characters.`);
  }
  return normalized;
}

export function normalizeDataDiscoveryIntake(input: Partial<DataDiscoveryRecord>): DiscoveryIntake {
  if (!REPOSITORY_TYPES.includes(input.repositoryType as DataDiscoveryRecord['repositoryType'])) {
    throw new PrivacyDiscoveryValidationError('Unsupported discovery repository type.');
  }
  if (
    input.status !== 'planned'
    || !Array.isArray(input.piiLocations)
    || input.piiLocations.length > 0
    || !Array.isArray(input.sensitiveDataLocations)
    || input.sensitiveDataLocations.length > 0
    || !Array.isArray(input.dataFlowMapping)
    || input.dataFlowMapping.length > 0
  ) {
    throw new PrivacyDiscoveryValidationError('New discovery scopes must begin planned without inferred locations or data flows.');
  }
  return {
    repositoryName: boundedText(input.repositoryName, 'Repository name', 2, 200),
    repositoryType: input.repositoryType as DataDiscoveryRecord['repositoryType'],
    piiLocations: [],
    sensitiveDataLocations: [],
    dataFlowMapping: [],
    owner: boundedText(input.owner, 'Owner', 2, 200),
    status: 'planned',
  };
}

function boundedList(value: unknown, label: string): string[] {
  if (!Array.isArray(value)) throw new PrivacyDiscoveryValidationError(`${label} must be a list.`);
  const values = [...new Set(value.map((item) => String(item).trim()).filter(Boolean))];
  if (values.length > 100 || values.some((item) => item.length < 2 || item.length > 500)) {
    throw new PrivacyDiscoveryValidationError(`${label} must contain no more than 100 bounded reviewed entries.`);
  }
  return values;
}

function evidenceReferences(value: unknown): string[] {
  if (!Array.isArray(value)) throw new PrivacyDiscoveryValidationError('Discovery review evidence must be a list.');
  const evidence = [...new Set(value.map((item) => String(item).trim()).filter(Boolean))];
  if (evidence.length > 20 || evidence.some((item) => item.length > 500)) {
    throw new PrivacyDiscoveryValidationError('Discovery review evidence must contain no more than 20 bounded references.');
  }
  return evidence;
}

export function normalizeDataDiscoveryDecision(
  current: DataDiscoveryRecord,
  action: PrivacyDiscoveryAction,
  input: { rationale?: unknown; piiLocations?: unknown; sensitiveDataLocations?: unknown; dataFlowMapping?: unknown; evidence?: unknown },
) {
  const expected = action === 'start' ? 'planned' : action === 'complete' ? 'in_progress' : '';
  if (!expected || current.status !== expected) throw new PrivacyDiscoveryValidationError('Unsupported discovery review transition.');
  const rationale = boundedText(input.rationale, 'Discovery review rationale', 10, 2000);
  const evidence = evidenceReferences(input.evidence);
  if (action === 'start' && evidence.length) throw new PrivacyDiscoveryValidationError('Starting a discovery review cannot record completion evidence.');
  if (action === 'complete' && evidence.length < 1) throw new PrivacyDiscoveryValidationError('Completion requires at least one evidence reference.');
  return {
    status: action === 'start' ? 'in_progress' as const : 'complete' as const,
    piiLocations: action === 'complete' ? boundedList(input.piiLocations, 'PII locations') : current.piiLocations,
    sensitiveDataLocations: action === 'complete' ? boundedList(input.sensitiveDataLocations, 'Sensitive-data locations') : current.sensitiveDataLocations,
    dataFlowMapping: action === 'complete' ? boundedList(input.dataFlowMapping, 'Data-flow mapping') : current.dataFlowMapping,
    rationale,
    evidence,
  };
}
