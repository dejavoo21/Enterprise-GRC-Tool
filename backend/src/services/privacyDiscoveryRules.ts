import type { DataDiscoveryRecord } from '../types/privacy.js';

export class PrivacyDiscoveryValidationError extends Error {}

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
