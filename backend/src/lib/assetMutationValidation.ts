import type { BulkAssetUpdateInput, CreateAssetInput, UpdateAssetInput } from '../repositories/assetsRepo.js';
import type { AssetClassification, AssetCriticality, AssetRiskRating, AssetStatus, AssetType } from '../types/models.js';

const ASSET_STATUSES = new Set<AssetStatus>([
  'requested',
  'approved',
  'procured',
  'received',
  'assigned',
  'active',
  'under_maintenance',
  'retired',
  'disposed',
  'planned',
]);

const ASSET_TYPES = new Set<AssetType>([
  'information_asset', 'hardware_asset', 'software_asset', 'cloud_asset', 'application', 'database',
  'network_device', 'facility', 'ai_system', 'vendor_owned_asset', 'mobile_device', 'infrastructure',
  'saas', 'endpoint', 'data_store', 'other',
]);
const ASSET_CRITICALITIES = new Set<AssetCriticality>(['low', 'medium', 'high', 'critical']);
const ASSET_CLASSIFICATIONS = new Set<AssetClassification>(['Public', 'Internal', 'Confidential', 'Restricted']);
const ASSET_RISK_RATINGS = new Set<AssetRiskRating>(['low', 'medium', 'high', 'critical']);
const ASSET_BARCODE_TYPES = new Set(['code128', 'code39', 'ean13']);
const ASSET_MUTATION_FIELDS = new Set([
  'name', 'description', 'type', 'assetCategory', 'owner', 'assetOwner', 'businessOwner', 'technicalOwner',
  'custodian', 'reviewer', 'approver', 'department', 'businessUnit', 'location', 'criticality', 'classification',
  'dataClassification', 'status', 'lifecycleStatus', 'purchaseDate', 'warrantyDate', 'endOfLifeDate',
  'lastReviewDate', 'nextReviewDate', 'vendorDependency', 'vulnerabilities', 'riskRating', 'openIssuesCount',
  'openFindingsCount', 'missingControlsCount', 'evidenceGapCount', 'complianceStatus', 'frameworkCodes',
  'linkedRiskIds', 'linkedControlIds', 'linkedEvidenceIds', 'linkedPolicyIds', 'linkedIssueIds', 'linkedAuditIds',
  'linkedVendorId', 'barcodeType', 'notes',
]);

const SHORT_TEXT_FIELDS = new Set([
  'name', 'assetCategory', 'owner', 'assetOwner', 'businessOwner', 'technicalOwner', 'custodian', 'reviewer',
  'approver', 'department', 'businessUnit', 'location', 'dataClassification', 'complianceStatus', 'linkedVendorId',
]);
const LONG_TEXT_FIELDS = new Set(['description', 'notes']);
const DATE_FIELDS = new Set(['purchaseDate', 'warrantyDate', 'endOfLifeDate', 'lastReviewDate', 'nextReviewDate']);
const COUNT_FIELDS = new Set(['vulnerabilities', 'openIssuesCount', 'openFindingsCount', 'missingControlsCount', 'evidenceGapCount']);
const LINK_ARRAY_FIELDS = new Set(['linkedRiskIds', 'linkedControlIds', 'linkedEvidenceIds', 'linkedPolicyIds', 'linkedIssueIds', 'linkedAuditIds']);

export class AssetMutationValidationError extends Error {
  readonly code = 'INVALID_ASSET_MUTATION';
}

function parseStatus(value: unknown): AssetStatus | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !ASSET_STATUSES.has(value as AssetStatus)) {
    throw new AssetMutationValidationError('Asset lifecycle status is invalid.');
  }
  return value as AssetStatus;
}

export function normalizeAssetLifecycleFields<T extends Record<string, unknown>>(
  input: T,
  options: { defaultStatus?: AssetStatus } = {},
): T & { status?: AssetStatus; lifecycleStatus?: AssetStatus } {
  const status = parseStatus(input.status);
  const lifecycleStatus = parseStatus(input.lifecycleStatus);
  if (status && lifecycleStatus && status !== lifecycleStatus) {
    throw new AssetMutationValidationError('Asset status and lifecycle status must match.');
  }
  const canonicalStatus = lifecycleStatus ?? status ?? options.defaultStatus;
  if (!canonicalStatus) return { ...input };
  return { ...input, status: canonicalStatus, lifecycleStatus: canonicalStatus };
}

export function normalizeAssetSelection(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0) {
    throw new AssetMutationValidationError('Select at least one asset.');
  }
  if (value.length > 200) throw new AssetMutationValidationError('No more than 200 assets may be updated at once.');
  const ids = value.map((item) => {
    if (typeof item !== 'string') throw new AssetMutationValidationError('Every asset ID must be text.');
    const id = item.trim();
    if (!id || id.length > 200) throw new AssetMutationValidationError('Asset IDs must contain 1 to 200 characters.');
    return id;
  });
  if (new Set(ids).size !== ids.length) throw new AssetMutationValidationError('Asset selection must not contain duplicates.');
  return ids;
}

export function normalizeAssetBulkUpdateInput(value: unknown): BulkAssetUpdateInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new AssetMutationValidationError('Asset bulk mutation payload must be an object.');
  }
  const input = value as Record<string, unknown>;
  const supported = new Set(['assetIds', 'owner', 'location', 'classification', 'lifecycleStatus', 'status']);
  const unsupported = Object.keys(input).filter((field) => !supported.has(field));
  if (unsupported.length) throw new AssetMutationValidationError(`Unsupported bulk asset fields: ${unsupported.join(', ')}.`);

  const assetIds = normalizeAssetSelection(input.assetIds);
  const lifecycle = normalizeAssetLifecycleFields({ lifecycleStatus: input.lifecycleStatus, status: input.status });
  const owner = normalizeString(input.owner, 'owner', 300, input.owner !== undefined);
  const location = normalizeString(input.location, 'location', 300);
  const classification = input.classification;
  if (classification !== undefined && (typeof classification !== 'string' || !ASSET_CLASSIFICATIONS.has(classification as AssetClassification))) {
    throw new AssetMutationValidationError('Asset classification is invalid.');
  }
  if (owner === undefined && location === undefined && classification === undefined && lifecycle.status === undefined) {
    throw new AssetMutationValidationError('At least one bulk asset change is required.');
  }
  return {
    assetIds,
    owner,
    location,
    classification: classification as AssetClassification | undefined,
    lifecycleStatus: lifecycle.lifecycleStatus,
    status: lifecycle.status,
  };
}

function normalizeString(value: unknown, field: string, maxLength: number, required = false): string | undefined {
  if (value === undefined) {
    if (required) throw new AssetMutationValidationError(`Asset ${field} is required.`);
    return undefined;
  }
  if (typeof value !== 'string') throw new AssetMutationValidationError(`Asset ${field} must be text.`);
  const normalized = value.trim();
  if (required && !normalized) throw new AssetMutationValidationError(`Asset ${field} is required.`);
  if (normalized.length > maxLength) throw new AssetMutationValidationError(`Asset ${field} must not exceed ${maxLength} characters.`);
  return normalized;
}

function normalizeStringArray(value: unknown, field: string, maxItems: number, maxLength: number): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > maxItems) {
    throw new AssetMutationValidationError(`Asset ${field} must contain no more than ${maxItems} values.`);
  }
  const normalized = value.map((item) => {
    if (typeof item !== 'string') throw new AssetMutationValidationError(`Asset ${field} values must be text.`);
    const text = item.trim();
    if (!text || text.length > maxLength) throw new AssetMutationValidationError(`Asset ${field} values must contain 1 to ${maxLength} characters.`);
    return text;
  });
  if (new Set(normalized).size !== normalized.length) throw new AssetMutationValidationError(`Asset ${field} must not contain duplicates.`);
  return normalized;
}

export function normalizeAssetMutationInput(
  value: unknown,
  options: { mode: 'create' | 'update' },
): CreateAssetInput | UpdateAssetInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new AssetMutationValidationError('Asset mutation payload must be an object.');
  }
  const input = value as Record<string, unknown>;
  const unsupported = Object.keys(input).filter((field) => !ASSET_MUTATION_FIELDS.has(field));
  if (unsupported.length) throw new AssetMutationValidationError(`Unsupported asset fields: ${unsupported.join(', ')}.`);
  if (options.mode === 'update' && Object.keys(input).length === 0) {
    throw new AssetMutationValidationError('At least one asset change is required.');
  }

  const normalized = normalizeAssetLifecycleFields(input, options.mode === 'create' ? { defaultStatus: 'requested' } : {});
  for (const field of SHORT_TEXT_FIELDS) {
    if (field in normalized) normalized[field] = normalizeString(normalized[field], field, 300, options.mode === 'create' && (field === 'name' || field === 'owner'));
  }
  for (const field of LONG_TEXT_FIELDS) {
    if (field in normalized) normalized[field] = normalizeString(normalized[field], field, 4000);
  }
  for (const field of DATE_FIELDS) {
    if (!(field in normalized)) continue;
    const date = normalizeString(normalized[field], field, 50);
    if (date && Number.isNaN(Date.parse(date))) throw new AssetMutationValidationError(`Asset ${field} must be a valid date.`);
    normalized[field] = date;
  }
  for (const field of COUNT_FIELDS) {
    if (!(field in normalized)) continue;
    const count = normalized[field];
    if (!Number.isInteger(count) || (count as number) < 0 || (count as number) > 1_000_000) {
      throw new AssetMutationValidationError(`Asset ${field} must be an integer from 0 to 1000000.`);
    }
  }
  for (const field of LINK_ARRAY_FIELDS) {
    if (field in normalized) normalized[field] = normalizeStringArray(normalized[field], field, 200, 200);
  }
  if ('frameworkCodes' in normalized) normalized.frameworkCodes = normalizeStringArray(normalized.frameworkCodes, 'frameworkCodes', 100, 100);

  if (options.mode === 'create') {
    normalized.name = normalizeString(normalized.name, 'name', 300, true);
    normalized.owner = normalizeString(normalized.owner, 'owner', 300, true);
  }
  if ('type' in normalized && (typeof normalized.type !== 'string' || !ASSET_TYPES.has(normalized.type as AssetType))) {
    throw new AssetMutationValidationError('Asset type is invalid.');
  }
  if ('criticality' in normalized && (typeof normalized.criticality !== 'string' || !ASSET_CRITICALITIES.has(normalized.criticality as AssetCriticality))) {
    throw new AssetMutationValidationError('Asset criticality is invalid.');
  }
  if ('classification' in normalized && (typeof normalized.classification !== 'string' || !ASSET_CLASSIFICATIONS.has(normalized.classification as AssetClassification))) {
    throw new AssetMutationValidationError('Asset classification is invalid.');
  }
  if ('vendorDependency' in normalized && (typeof normalized.vendorDependency !== 'string' || !ASSET_RISK_RATINGS.has(normalized.vendorDependency as AssetRiskRating))) {
    throw new AssetMutationValidationError('Asset vendor dependency rating is invalid.');
  }
  if ('riskRating' in normalized && (typeof normalized.riskRating !== 'string' || !ASSET_RISK_RATINGS.has(normalized.riskRating as AssetRiskRating))) {
    throw new AssetMutationValidationError('Asset risk rating is invalid.');
  }
  if ('barcodeType' in normalized && (typeof normalized.barcodeType !== 'string' || !ASSET_BARCODE_TYPES.has(normalized.barcodeType))) {
    throw new AssetMutationValidationError('Asset barcode type is invalid.');
  }
  if (options.mode === 'create' && (!normalized.type || !normalized.criticality)) {
    throw new AssetMutationValidationError('Asset type and criticality are required.');
  }
  return normalized as CreateAssetInput | UpdateAssetInput;
}
