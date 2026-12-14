import type { AssetStatus } from '../types/models.js';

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
