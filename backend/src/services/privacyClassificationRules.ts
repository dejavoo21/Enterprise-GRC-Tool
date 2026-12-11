import type { DataInventoryRecord, PrivacyClassification } from '../types/privacy.js';

export class PrivacyInventoryValidationError extends Error {}

export type DataClassificationLifecycleStatus = 'planned' | 'in_progress' | 'complete';

type InventoryIntake = Omit<
  Pick<
    DataInventoryRecord,
    'dataAssetId' | 'dataAssetName' | 'businessOwner' | 'custodian' | 'location' | 'systemName' | 'application' | 'department' | 'country' | 'jurisdiction' | 'dataCategory' | 'sensitivityLevel' | 'classification' | 'retentionRequirement' | 'legalBasis' | 'status' | 'classificationScope' | 'classificationRationale' | 'linkedPolicyIds' | 'linkedControlIds' | 'linkedEvidenceIds'
  >,
  never
>;

type ClassificationRevision = Pick<
  DataInventoryRecord,
  'businessOwner' | 'sensitivityLevel' | 'classification' | 'status' | 'classificationScope' | 'classificationRationale' | 'linkedPolicyIds' | 'linkedControlIds' | 'linkedEvidenceIds'
>;

const CLASSIFICATIONS: PrivacyClassification[] = [
  'Public', 'Internal', 'Confidential', 'Restricted', 'Highly Restricted', 'Personal Data',
  'Sensitive Personal Data', 'Special Category Data', 'Regulated Data',
  'Protected Health Information', 'Payment Card Data',
];

const SENSITIVE_OR_REGULATED_CLASSIFICATIONS = new Set<PrivacyClassification>([
  'Highly Restricted',
  'Sensitive Personal Data',
  'Special Category Data',
  'Regulated Data',
  'Protected Health Information',
  'Payment Card Data',
]);

export function buildPrivacyClassificationDistribution(
  records: Array<Pick<DataInventoryRecord, 'classification'>>,
): Array<{ label: string; value: number }> {
  const personalData = records.filter((item) => item.classification === 'Personal Data').length;
  const sensitiveOrRegulated = records.filter((item) => SENSITIVE_OR_REGULATED_CLASSIFICATIONS.has(item.classification)).length;
  return [
    { label: 'Personal data', value: personalData },
    { label: 'Sensitive / regulated', value: sensitiveOrRegulated },
    { label: 'Other', value: records.length - personalData - sensitiveOrRegulated },
  ];
}

function boundedText(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new PrivacyInventoryValidationError(`${label} must be between ${min} and ${max} characters.`);
  const normalized = value.trim();
  if (normalized.length < min || normalized.length > max) {
    throw new PrivacyInventoryValidationError(`${label} must be between ${min} and ${max} characters.`);
  }
  return normalized;
}

function optionalText(value: unknown, label: string): string {
  if (value == null || value === '') return '';
  return boundedText(value, label, 1, 500);
}

function identifierList(value: unknown, label: string): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 100) {
    throw new PrivacyInventoryValidationError(`${label} must contain at most 100 identifiers.`);
  }
  const normalized = value.map((item) => boundedText(item, `${label} identifier`, 1, 200));
  if (new Set(normalized).size !== normalized.length) {
    throw new PrivacyInventoryValidationError(`${label} identifiers must be unique.`);
  }
  return normalized;
}

export function normalizeDataInventoryIntake(input: Partial<DataInventoryRecord>): InventoryIntake {
  if (!CLASSIFICATIONS.includes(input.classification as PrivacyClassification)) {
    throw new PrivacyInventoryValidationError('Use a supported privacy classification.');
  }
  if (input.status !== 'planned' || input.classificationRiskScore !== undefined) {
    throw new PrivacyInventoryValidationError('New inventory records must begin planned with a server-derived classification score.');
  }
  return {
    dataAssetId: boundedText(input.dataAssetId, 'Asset ID', 2, 200),
    dataAssetName: boundedText(input.dataAssetName, 'Asset name', 2, 200),
    businessOwner: boundedText(input.businessOwner, 'Business owner', 2, 200),
    custodian: optionalText(input.custodian, 'Custodian'),
    location: optionalText(input.location, 'Location'),
    systemName: boundedText(input.systemName, 'System name', 2, 200),
    application: optionalText(input.application, 'Application'),
    department: optionalText(input.department, 'Department'),
    country: optionalText(input.country, 'Country'),
    jurisdiction: optionalText(input.jurisdiction, 'Jurisdiction'),
    dataCategory: boundedText(input.dataCategory, 'Data category', 2, 200),
    sensitivityLevel: optionalText(input.sensitivityLevel, 'Sensitivity level'),
    classification: input.classification as PrivacyClassification,
    retentionRequirement: boundedText(input.retentionRequirement, 'Retention requirement', 2, 500),
    legalBasis: boundedText(input.legalBasis, 'Legal basis', 2, 500),
    status: 'planned',
    classificationScope: boundedText(input.classificationScope, 'Classification scope', 2, 2000),
    classificationRationale: boundedText(input.classificationRationale, 'Classification rationale', 2, 2000),
    linkedPolicyIds: identifierList(input.linkedPolicyIds, 'Policy links'),
    linkedControlIds: identifierList(input.linkedControlIds, 'Control links'),
    linkedEvidenceIds: identifierList(input.linkedEvidenceIds, 'Evidence links'),
  };
}

export function normalizeDataClassificationRevision(input: Partial<DataInventoryRecord>): ClassificationRevision {
  if (!CLASSIFICATIONS.includes(input.classification as PrivacyClassification)) {
    throw new PrivacyInventoryValidationError('Use a supported privacy classification.');
  }
  if (!['planned', 'in_progress', 'complete'].includes(String(input.status))) {
    throw new PrivacyInventoryValidationError('Classification lifecycle must be planned, in progress, or complete.');
  }
  if (input.classificationRiskScore !== undefined) {
    throw new PrivacyInventoryValidationError('Classification risk score is derived by the server.');
  }
  return {
    businessOwner: boundedText(input.businessOwner, 'Business owner', 2, 200),
    sensitivityLevel: boundedText(input.sensitivityLevel, 'Sensitivity level', 2, 200),
    classification: input.classification as PrivacyClassification,
    status: input.status as DataClassificationLifecycleStatus,
    classificationScope: boundedText(input.classificationScope, 'Classification scope', 2, 2000),
    classificationRationale: boundedText(input.classificationRationale, 'Classification rationale', 2, 2000),
    linkedPolicyIds: identifierList(input.linkedPolicyIds, 'Policy links'),
    linkedControlIds: identifierList(input.linkedControlIds, 'Control links'),
    linkedEvidenceIds: identifierList(input.linkedEvidenceIds, 'Evidence links'),
  };
}

const allowedTransitions: Record<DataClassificationLifecycleStatus, DataClassificationLifecycleStatus[]> = {
  planned: ['planned', 'in_progress'],
  in_progress: ['in_progress', 'complete'],
  complete: ['complete'],
};

export function assertDataClassificationTransition(
  current: DataClassificationLifecycleStatus,
  next: DataClassificationLifecycleStatus,
) {
  if (!allowedTransitions[current]?.includes(next)) {
    throw Object.assign(
      new Error(`Data classification cannot move from ${current} to ${next}.`),
      { code: 'INVALID_CLASSIFICATION_TRANSITION' },
    );
  }
}
