import { Request, Router } from 'express';
import type {
  ApiResponse,
  Asset,
  AssetLifecycleEvent,
  AssetLocationHistoryEntry,
  AssetRelationship,
  AssetReviewRecord,
} from '../types/models.js';
import * as assetsRepo from '../repositories/assetsRepo.js';
import type { CreateAssetInput, UpdateAssetInput } from '../repositories/assetsRepo.js';
import { getWorkspaceId } from '../workspace.js';
import { buildLogInputFromRequest, logActivity } from '../services/activityLogService.js';
import { AssetMutationValidationError, normalizeAssetLifecycleFields, normalizeAssetSelection } from '../lib/assetMutationValidation.js';
import { buildActivityFromRequest, recordActivity } from '../services/activityLedger/activityLedger.js';
import { assertWorkspaceLinks, WorkspaceLinkValidationError } from '../services/workspaceLinkValidation.js';
import { requirePermission } from '../middleware/permissionMiddleware.js';

const router = Router();
router.use(requirePermission('Controls', 'view'));

const assetReviewTypes = new Set(['quarterly', 'annual', 'ad_hoc']);
const assetRelationshipTypes = new Set(['risk', 'control', 'evidence', 'policy', 'vendor', 'issue', 'audit']);
const assetBarcodeTypes = new Set(['code128', 'code39', 'ean13']);

type AssetDetailResponse = {
  asset: Asset;
  events: AssetLifecycleEvent[];
  locationHistory: AssetLocationHistoryEntry[];
  relationships: AssetRelationship[];
  reviews: AssetReviewRecord[];
};

function getClientIp(req: Request): string | undefined {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string') {
    return forwarded.split(',')[0]?.trim();
  }
  return req.ip || req.socket?.remoteAddress || undefined;
}

function parseAssetTagFromScan(code: string): string | null {
  const trimmed = code.trim();
  if (!trimmed) return null;
  const customMatch = trimmed.match(/^grc-asset:\/\/asset\/([A-Z0-9-]+)$/i);
  if (customMatch) return customMatch[1].toUpperCase();
  const queryMatch = trimmed.match(/[?&]assetTag=([A-Z0-9-]+)/i);
  if (queryMatch) return queryMatch[1].toUpperCase();
  const rawTagMatch = trimmed.match(/^(AST-[A-Z0-9-]+)$/i);
  if (rawTagMatch) return rawTagMatch[1].toUpperCase();
  return null;
}

function getEventTypeForLifecycleStatus(status?: string): AssetLifecycleEvent['eventType'] {
  if (status === 'assigned') return 'assigned';
  if (status === 'retired') return 'retired';
  if (status === 'disposed') return 'disposed';
  return 'status_changed';
}

async function buildAssetDetail(workspaceId: string, asset: Asset): Promise<AssetDetailResponse> {
  const [events, locationHistory, relationships, reviews] = await Promise.all([
    assetsRepo.getAssetEvents(workspaceId, asset.id),
    assetsRepo.getAssetLocationHistory(workspaceId, asset.id),
    assetsRepo.getAssetRelationships(workspaceId, asset.id),
    assetsRepo.getAssetReviews(workspaceId, asset.id),
  ]);

  return {
    asset,
    events,
    locationHistory,
    relationships,
    reviews,
  };
}

async function logAssetLedger(
  req: Request,
  asset: Asset,
  action: string,
  notes: string,
  newValue?: unknown,
  previousValue?: unknown,
  severity: 'info' | 'low' | 'medium' | 'high' | 'critical' = 'medium',
) {
  await recordActivity(buildActivityFromRequest(req, {
    action,
    category: 'asset',
    targetType: 'asset',
    targetId: asset.id,
    targetName: asset.assetTag,
    previousValue,
    newValue,
    outcome: 'success',
    severity,
    source: 'backend',
    notes,
  }));
}

router.get('/dashboard', async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const response: ApiResponse<Awaited<ReturnType<typeof assetsRepo.getAssetDashboard>>> = {
      data: await assetsRepo.getAssetDashboard(workspaceId),
      error: null,
    };
    res.json(response);
  } catch (error) {
    res.status(500).json({
      data: null,
      error: {
        code: 'FETCH_ASSET_DASHBOARD_ERROR',
        message: error instanceof Error ? error.message : 'Failed to load asset dashboard',
      },
    });
  }
});

router.get('/', async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { type, criticality, status, owner, classification, search, lifecycleStatus } = req.query;

    const assets = await assetsRepo.getAssets(workspaceId, {
      type: typeof type === 'string' ? type : undefined,
      criticality: typeof criticality === 'string' ? criticality : undefined,
      status: typeof status === 'string' ? status : undefined,
      owner: typeof owner === 'string' ? owner : undefined,
      classification: typeof classification === 'string' ? classification : undefined,
      search: typeof search === 'string' ? search : undefined,
      lifecycleStatus: typeof lifecycleStatus === 'string' ? lifecycleStatus : undefined,
    });

    const response: ApiResponse<Asset[]> = { data: assets, error: null };
    res.json(response);
  } catch (error) {
    res.status(500).json({
      data: null,
      error: {
        code: 'FETCH_ASSETS_ERROR',
        message: error instanceof Error ? error.message : 'Failed to fetch assets',
      },
    });
  }
});

router.post('/bulk', requirePermission('Controls', 'edit'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { assetIds: rawAssetIds, owner, location, classification, lifecycleStatus, status } = req.body || {};
    const assetIds = normalizeAssetSelection(rawAssetIds);
    const lifecycle = normalizeAssetLifecycleFields({ lifecycleStatus, status });

    const updated = await assetsRepo.bulkUpdateAssets(workspaceId, {
      assetIds,
      owner,
      location,
      classification,
      lifecycleStatus: lifecycle.lifecycleStatus,
      status: lifecycle.status,
    });

    if (req.authUser) {
      await logActivity(buildLogInputFromRequest(req, {
        entityType: 'asset',
        entityId: assetIds.join(','),
        action: 'update',
        summary: `${req.authUser.email} ran a bulk asset update`,
        details: { owner, location, classification, lifecycleStatus: lifecycle.lifecycleStatus, status: lifecycle.status, count: updated.length },
      }));
    }

    for (const asset of updated) {
      await logAssetLedger(req, asset, 'asset.bulk_updated', 'Asset updated through bulk operation.', {
        owner,
        location,
        classification,
        lifecycleStatus: lifecycle.lifecycleStatus,
        status: lifecycle.status,
      });
    }

    const response: ApiResponse<Asset[]> = { data: updated, error: null };
    res.json(response);
  } catch (error) {
    if (error instanceof AssetMutationValidationError || (error as { code?: string }).code === 'INVALID_ASSET_SELECTION') {
      return res.status(400).json({ data: null, error: { code: (error as { code?: string }).code || 'INVALID_ASSET_MUTATION', message: (error as Error).message } });
    }
    res.status(500).json({
      data: null,
      error: {
        code: 'BULK_ASSET_UPDATE_ERROR',
        message: error instanceof Error ? error.message : 'Failed to run bulk asset update',
      },
    });
  }
});

router.post('/scan', requirePermission('Controls', 'edit'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { code, device } = req.body;

    if (!code || typeof code !== 'string') {
      return res.status(400).json({
        data: null,
        error: { code: 'VALIDATION_ERROR', message: 'Scan payload is required' },
      });
    }

    const assetTag = parseAssetTagFromScan(code);
    if (!assetTag) {
      return res.status(400).json({
        data: null,
        error: { code: 'INVALID_SCAN', message: 'The scanned code is not a recognized asset QR or barcode value' },
      });
    }

    const asset = await assetsRepo.getAssetByTag(workspaceId, assetTag);
    if (!asset) {
      return res.status(404).json({
        data: null,
        error: { code: 'ASSET_NOT_FOUND', message: `No asset found for ${assetTag}` },
      });
    }

    await assetsRepo.createAssetEvent(workspaceId, asset.id, {
      eventType: 'scanned',
      summary: `${req.authUser?.email || 'Unknown user'} scanned ${asset.assetTag}`,
      actorUserId: req.authUser?.userId,
      actorEmail: req.authUser?.email,
      device: typeof device === 'string' ? device : req.get('user-agent'),
      ipAddress: getClientIp(req),
    });

    if (req.authUser) {
      await logActivity(buildLogInputFromRequest(req, {
        entityType: 'asset',
        entityId: asset.id,
        action: 'other',
        summary: `${req.authUser.email} scanned asset ${asset.assetTag}`,
        details: { assetTag: asset.assetTag, device: typeof device === 'string' ? device : req.get('user-agent') },
      }));
    }

    await logAssetLedger(req, asset, 'asset.scanned', 'Asset scanned via QR or barcode.', {
      device: typeof device === 'string' ? device : req.get('user-agent'),
    });

    const response: ApiResponse<AssetDetailResponse> = {
      data: await buildAssetDetail(workspaceId, asset),
      error: null,
    };
    res.json(response);
  } catch (error) {
    res.status(500).json({
      data: null,
      error: {
        code: 'SCAN_ASSET_ERROR',
        message: error instanceof Error ? error.message : 'Failed to scan asset',
      },
    });
  }
});

router.get('/:id/events', async (req, res) => {
  try {
    const response: ApiResponse<AssetLifecycleEvent[]> = {
      data: await assetsRepo.getAssetEvents(getWorkspaceId(req), req.params.id),
      error: null,
    };
    res.json(response);
  } catch (error) {
    res.status(500).json({ data: null, error: { code: 'FETCH_ASSET_EVENTS_ERROR', message: error instanceof Error ? error.message : 'Failed to fetch asset events' } });
  }
});

router.get('/:id/locations', async (req, res) => {
  try {
    const response: ApiResponse<AssetLocationHistoryEntry[]> = {
      data: await assetsRepo.getAssetLocationHistory(getWorkspaceId(req), req.params.id),
      error: null,
    };
    res.json(response);
  } catch (error) {
    res.status(500).json({ data: null, error: { code: 'FETCH_ASSET_LOCATIONS_ERROR', message: error instanceof Error ? error.message : 'Failed to fetch asset locations' } });
  }
});

router.get('/:id/relationships', async (req, res) => {
  try {
    const response: ApiResponse<AssetRelationship[]> = {
      data: await assetsRepo.getAssetRelationships(getWorkspaceId(req), req.params.id),
      error: null,
    };
    res.json(response);
  } catch (error) {
    res.status(500).json({ data: null, error: { code: 'FETCH_ASSET_RELATIONSHIPS_ERROR', message: error instanceof Error ? error.message : 'Failed to fetch asset relationships' } });
  }
});

router.get('/:id/reviews', async (req, res) => {
  try {
    const response: ApiResponse<AssetReviewRecord[]> = {
      data: await assetsRepo.getAssetReviews(getWorkspaceId(req), req.params.id),
      error: null,
    };
    res.json(response);
  } catch (error) {
    res.status(500).json({ data: null, error: { code: 'FETCH_ASSET_REVIEWS_ERROR', message: error instanceof Error ? error.message : 'Failed to fetch asset reviews' } });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const asset = await assetsRepo.getAssetById(workspaceId, req.params.id);
    if (!asset) {
      return res.status(404).json({ data: null, error: { code: 'ASSET_NOT_FOUND', message: `Asset with ID ${req.params.id} not found` } });
    }
    const response: ApiResponse<AssetDetailResponse> = { data: await buildAssetDetail(workspaceId, asset), error: null };
    res.json(response);
  } catch (error) {
    res.status(500).json({ data: null, error: { code: 'FETCH_ASSET_ERROR', message: error instanceof Error ? error.message : 'Failed to fetch asset' } });
  }
});

router.post('/', requirePermission('Controls', 'create'), async (req, res) => {
  try {
    const input = normalizeAssetLifecycleFields(req.body || {}, { defaultStatus: 'requested' }) as CreateAssetInput;
    const { name, type, owner, criticality } = input;
    if (!name || !type || !owner || !criticality) {
      return res.status(400).json({
        data: null,
        error: { code: 'VALIDATION_ERROR', message: 'Missing required fields: name, type, owner, criticality' },
      });
    }

    const workspaceId = getWorkspaceId(req);
    await assertWorkspaceLinks(workspaceId, {
      risks: input.linkedRiskIds,
      controls: input.linkedControlIds,
      evidence: input.linkedEvidenceIds,
    });
    const asset = await assetsRepo.createAsset(workspaceId, input);

    await assetsRepo.createAssetEvent(workspaceId, asset.id, {
      eventType: 'created',
      summary: `${req.authUser?.email || 'Unknown user'} created ${asset.assetTag}`,
      notes: asset.notes,
      actorUserId: req.authUser?.userId,
      actorEmail: req.authUser?.email,
      device: req.get('user-agent'),
      ipAddress: getClientIp(req),
    });
    await assetsRepo.createAssetEvent(workspaceId, asset.id, {
      eventType: 'qr_generated',
      summary: `${req.authUser?.email || 'Unknown user'} generated QR for ${asset.assetTag}`,
      actorUserId: req.authUser?.userId,
      actorEmail: req.authUser?.email,
      device: req.get('user-agent'),
      ipAddress: getClientIp(req),
    });
    await assetsRepo.createAssetEvent(workspaceId, asset.id, {
      eventType: 'barcode_generated',
      summary: `${req.authUser?.email || 'Unknown user'} generated ${asset.barcodeType || 'code128'} barcode for ${asset.assetTag}`,
      actorUserId: req.authUser?.userId,
      actorEmail: req.authUser?.email,
      device: req.get('user-agent'),
      ipAddress: getClientIp(req),
    });

    if (req.authUser) {
      await logActivity(buildLogInputFromRequest(req, {
        entityType: 'asset',
        entityId: asset.id,
        action: 'create',
        summary: `${req.authUser.email} created asset ${asset.assetTag}`,
        details: {
          assetTag: asset.assetTag,
          type: asset.type,
          criticality: asset.criticality,
          classification: asset.classification,
          lifecycleStatus: asset.lifecycleStatus,
        },
      }));
    }

    await logAssetLedger(req, asset, 'asset.created', 'Enterprise asset created.', asset, null, 'medium');

    const response: ApiResponse<AssetDetailResponse> = { data: await buildAssetDetail(workspaceId, asset), error: null };
    res.status(201).json(response);
  } catch (error) {
    if (error instanceof AssetMutationValidationError) return res.status(400).json({ data: null, error: { code: error.code, message: error.message } });
    if (error instanceof WorkspaceLinkValidationError) return res.status(400).json({ data: null, error: { code: 'INVALID_LINK_TARGET', message: error.message } });
    res.status(500).json({ data: null, error: { code: 'CREATE_ASSET_ERROR', message: error instanceof Error ? error.message : 'Failed to create asset' } });
  }
});

router.patch('/:id', requirePermission('Controls', 'edit'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const updates = normalizeAssetLifecycleFields(req.body || {}) as UpdateAssetInput;
    await assertWorkspaceLinks(workspaceId, {
      risks: updates.linkedRiskIds,
      controls: updates.linkedControlIds,
      evidence: updates.linkedEvidenceIds,
    });
    const existingAsset = await assetsRepo.getAssetById(workspaceId, req.params.id);
    if (!existingAsset) {
      return res.status(404).json({ data: null, error: { code: 'ASSET_NOT_FOUND', message: 'Asset not found' } });
    }

    const updatedAsset = await assetsRepo.updateAsset(workspaceId, req.params.id, updates);
    if (!updatedAsset) {
      return res.status(404).json({ data: null, error: { code: 'ASSET_NOT_FOUND', message: 'Asset not found' } });
    }

    const lifecycleEvent = getEventTypeForLifecycleStatus(updates.lifecycleStatus || updates.status);
    await assetsRepo.createAssetEvent(workspaceId, updatedAsset.id, {
      eventType: lifecycleEvent,
      summary: `${req.authUser?.email || 'Unknown user'} updated ${updatedAsset.assetTag}`,
      notes: typeof updates.notes === 'string' ? updates.notes : undefined,
      actorUserId: req.authUser?.userId,
      actorEmail: req.authUser?.email,
      device: req.get('user-agent'),
      ipAddress: getClientIp(req),
    });

    if (req.authUser) {
      await logActivity(buildLogInputFromRequest(req, {
        entityType: 'asset',
        entityId: updatedAsset.id,
        action: 'update',
        summary: `${req.authUser.email} updated asset ${updatedAsset.assetTag}`,
        details: updates,
      }));
    }

    await logAssetLedger(req, updatedAsset, 'asset.updated', 'Enterprise asset record updated.', updatedAsset, existingAsset, 'medium');

    const response: ApiResponse<AssetDetailResponse> = { data: await buildAssetDetail(workspaceId, updatedAsset), error: null };
    res.json(response);
  } catch (error) {
    if (error instanceof AssetMutationValidationError) return res.status(400).json({ data: null, error: { code: error.code, message: error.message } });
    if (error instanceof WorkspaceLinkValidationError) return res.status(400).json({ data: null, error: { code: 'INVALID_LINK_TARGET', message: error.message } });
    res.status(500).json({ data: null, error: { code: 'UPDATE_ASSET_ERROR', message: error instanceof Error ? error.message : 'Failed to update asset' } });
  }
});

router.post('/:id/location', requirePermission('Controls', 'edit'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { latitude, longitude } = req.body || {};
    if (
      typeof latitude !== 'number'
      || !Number.isFinite(latitude)
      || latitude < -90
      || latitude > 90
      || typeof longitude !== 'number'
      || !Number.isFinite(longitude)
      || longitude < -180
      || longitude > 180
    ) {
      return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Valid latitude and longitude are required' } });
    }

    const asset = await assetsRepo.getAssetById(workspaceId, req.params.id);
    if (!asset) {
      return res.status(404).json({ data: null, error: { code: 'ASSET_NOT_FOUND', message: 'Asset not found' } });
    }

    const capturedAt = new Date().toISOString();
    const device = req.get('user-agent');
    const locationInput = {
      latitude,
      longitude,
      capturedAt,
      address: typeof req.body?.address === 'string' ? req.body.address : undefined,
      building: typeof req.body?.building === 'string' ? req.body.building : undefined,
      floor: typeof req.body?.floor === 'string' ? req.body.floor : undefined,
      room: typeof req.body?.room === 'string' ? req.body.room : undefined,
      rack: typeof req.body?.rack === 'string' ? req.body.rack : undefined,
      notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      capturedByUserId: req.authUser?.userId,
      capturedByEmail: req.authUser?.email,
      device,
      source: 'browser_geolocation',
    };
    const location = await assetsRepo.createAssetLocation(workspaceId, asset.id, locationInput);

    await assetsRepo.createAssetEvent(workspaceId, asset.id, {
      eventType: 'location_updated',
      summary: `${req.authUser?.email || 'Unknown user'} updated location for ${asset.assetTag}`,
      notes: locationInput.notes,
      actorUserId: req.authUser?.userId,
      actorEmail: req.authUser?.email,
      device,
      ipAddress: getClientIp(req),
      latitude,
      longitude,
      address: locationInput.address,
      building: locationInput.building,
      floor: locationInput.floor,
      room: locationInput.room,
      rack: locationInput.rack,
    });

    if (req.authUser) {
      await logActivity(buildLogInputFromRequest(req, {
        entityType: 'asset',
        entityId: asset.id,
        action: 'update',
        summary: `${req.authUser.email} updated location for ${asset.assetTag}`,
        details: locationInput,
      }));
    }

    const refreshedAsset = await assetsRepo.getAssetById(workspaceId, asset.id);
    if (refreshedAsset) {
      await logAssetLedger(req, refreshedAsset, 'asset.location_updated', 'Asset location updated.', location);
    }

    res.status(201).json({ data: { asset: refreshedAsset, location }, error: null });
  } catch (error) {
    res.status(500).json({ data: null, error: { code: 'CAPTURE_LOCATION_ERROR', message: error instanceof Error ? error.message : 'Failed to capture location' } });
  }
});

router.post('/:id/verify', requirePermission('Controls', 'approve'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const asset = await assetsRepo.getAssetById(workspaceId, req.params.id);
    if (!asset) {
      return res.status(404).json({ data: null, error: { code: 'ASSET_NOT_FOUND', message: 'Asset not found' } });
    }

    await assetsRepo.createAssetEvent(workspaceId, asset.id, {
      eventType: 'verified',
      summary: `${req.authUser?.email || 'Unknown user'} verified ${asset.assetTag}`,
      notes: typeof req.body?.notes === 'string' ? req.body.notes : undefined,
      actorUserId: req.authUser?.userId,
      actorEmail: req.authUser?.email,
      device: req.get('user-agent'),
      ipAddress: getClientIp(req),
    });

    if (req.authUser) {
      await logActivity(buildLogInputFromRequest(req, {
        entityType: 'asset',
        entityId: asset.id,
        action: 'review',
        summary: `${req.authUser.email} verified asset ${asset.assetTag}`,
        details: { notes: req.body?.notes },
      }));
    }

    await logAssetLedger(req, asset, 'asset.verified', 'Asset verification recorded.', { notes: req.body?.notes }, null, 'low');
    res.json({ data: await buildAssetDetail(workspaceId, asset), error: null });
  } catch (error) {
    res.status(500).json({ data: null, error: { code: 'VERIFY_ASSET_ERROR', message: error instanceof Error ? error.message : 'Failed to verify asset' } });
  }
});

router.post('/:id/reviews', requirePermission('Controls', 'approve'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const asset = await assetsRepo.getAssetById(workspaceId, req.params.id);
    if (!asset) {
      return res.status(404).json({ data: null, error: { code: 'ASSET_NOT_FOUND', message: 'Asset not found' } });
    }

    const { reviewType, ownerConfirmed, classificationValidated, riskValidated, locationValidated, notes } = req.body || {};
    if (typeof reviewType !== 'string' || !assetReviewTypes.has(reviewType)) {
      return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A supported reviewType is required' } });
    }
    if ([ownerConfirmed, classificationValidated, riskValidated, locationValidated].some((value) => value !== undefined && typeof value !== 'boolean')) {
      return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Review validation fields must be boolean values' } });
    }
    if (notes !== undefined && (typeof notes !== 'string' || notes.length > 4000)) {
      return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Review notes must be a string no longer than 4000 characters' } });
    }

    const reviewInput = {
      reviewType: reviewType as AssetReviewRecord['reviewType'],
      ownerConfirmed: ownerConfirmed ?? false,
      classificationValidated: classificationValidated ?? false,
      riskValidated: riskValidated ?? false,
      locationValidated: locationValidated ?? false,
      notes,
      reviewer: req.authUser!.email,
      status: 'completed' as const,
      completedAt: new Date().toISOString(),
    };
    const review = await assetsRepo.createAssetReview(workspaceId, asset.id, reviewInput, {
      eventType: 'review_completed',
      summary: `${req.authUser!.email} completed ${reviewInput.reviewType} review for ${asset.assetTag}`,
      notes: reviewInput.notes,
      actorUserId: req.authUser?.userId,
      actorEmail: req.authUser?.email,
      device: req.get('user-agent'),
      ipAddress: getClientIp(req),
    });
    await logAssetLedger(req, asset, 'asset.review_completed', 'Asset review completed.', review);
    res.status(201).json({ data: review, error: null });
  } catch (error) {
    res.status(500).json({ data: null, error: { code: 'CREATE_ASSET_REVIEW_ERROR', message: error instanceof Error ? error.message : 'Failed to create asset review' } });
  }
});

router.post('/:id/relationships', requirePermission('Controls', 'edit'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const asset = await assetsRepo.getAssetById(workspaceId, req.params.id);
    if (!asset) {
      return res.status(404).json({ data: null, error: { code: 'ASSET_NOT_FOUND', message: 'Asset not found' } });
    }
    const { relationshipType, targetId } = req.body || {};
    if (typeof relationshipType !== 'string' || !assetRelationshipTypes.has(relationshipType) || typeof targetId !== 'string' || !targetId.trim() || targetId.length > 200) {
      return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A supported relationshipType and targetId are required' } });
    }

    const relationship = await assetsRepo.createAssetRelationship(workspaceId, asset.id, {
      relationshipType: relationshipType as AssetRelationship['relationshipType'],
      targetId: targetId.trim(),
    });
    await assetsRepo.createAssetEvent(workspaceId, asset.id, {
      eventType: relationshipType === 'risk' ? 'linked_to_risk' : 'updated',
      summary: `${req.authUser?.email || 'Unknown user'} linked ${asset.assetTag} to ${relationship.targetName}`,
      actorUserId: req.authUser?.userId,
      actorEmail: req.authUser?.email,
      device: req.get('user-agent'),
      ipAddress: getClientIp(req),
    });
    await logAssetLedger(req, asset, 'asset.relationship_linked', 'Asset relationship linked.', relationship);
    res.status(201).json({ data: relationship, error: null });
  } catch (error) {
    res.status(500).json({ data: null, error: { code: 'CREATE_ASSET_RELATIONSHIP_ERROR', message: error instanceof Error ? error.message : 'Failed to create asset relationship' } });
  }
});

router.post('/:id/qrcode/regenerate', requirePermission('Controls', 'edit'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const asset = await assetsRepo.regenerateAssetQrCode(workspaceId, req.params.id);
    if (!asset) {
      return res.status(404).json({ data: null, error: { code: 'ASSET_NOT_FOUND', message: 'Asset not found' } });
    }
    await assetsRepo.createAssetEvent(workspaceId, asset.id, {
      eventType: 'qr_generated',
      summary: `${req.authUser?.email || 'Unknown user'} generated QR for ${asset.assetTag}`,
      actorUserId: req.authUser?.userId,
      actorEmail: req.authUser?.email,
      device: req.get('user-agent'),
      ipAddress: getClientIp(req),
    });
    await logAssetLedger(req, asset, 'asset.qr_generated', 'Asset QR regenerated.', { qrCodeValue: asset.qrCodeValue }, null, 'low');
    res.json({ data: asset, error: null });
  } catch (error) {
    res.status(500).json({ data: null, error: { code: 'REGENERATE_QR_ERROR', message: error instanceof Error ? error.message : 'Failed to regenerate QR code' } });
  }
});

router.post('/:id/barcode/regenerate', requirePermission('Controls', 'edit'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const barcodeType = req.body?.barcodeType ?? 'code128';
    if (typeof barcodeType !== 'string' || !assetBarcodeTypes.has(barcodeType)) {
      return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A supported barcodeType is required' } });
    }
    const asset = await assetsRepo.regenerateAssetBarcode(workspaceId, req.params.id, barcodeType as Asset['barcodeType']);
    if (!asset) {
      return res.status(404).json({ data: null, error: { code: 'ASSET_NOT_FOUND', message: 'Asset not found' } });
    }
    await assetsRepo.createAssetEvent(workspaceId, asset.id, {
      eventType: 'barcode_generated',
      summary: `${req.authUser?.email || 'Unknown user'} generated ${asset.barcodeType || 'code128'} barcode for ${asset.assetTag}`,
      actorUserId: req.authUser?.userId,
      actorEmail: req.authUser?.email,
      device: req.get('user-agent'),
      ipAddress: getClientIp(req),
    });
    await logAssetLedger(req, asset, 'asset.barcode_generated', 'Asset barcode regenerated.', { barcodeType: asset.barcodeType, barcodeValue: asset.barcodeValue }, null, 'low');
    res.json({ data: asset, error: null });
  } catch (error) {
    res.status(500).json({ data: null, error: { code: 'REGENERATE_BARCODE_ERROR', message: error instanceof Error ? error.message : 'Failed to regenerate barcode' } });
  }
});

export default router;
