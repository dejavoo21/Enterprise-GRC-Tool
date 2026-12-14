import { Router } from 'express';
import type { ApiResponse, CreateTrainingEngagementInput, TrainingEngagement } from '../types/models.js';
import * as trainingEngagementsRepo from '../repositories/trainingEngagementsRepo.js';
import { getWorkspaceId } from '../workspace.js';
import { requirePermission } from '../middleware/permissionMiddleware.js';
import { isTrainingEngagementStatus } from '../lib/trainingAssignmentLifecycle.js';
import { buildLogInputFromRequest, logActivity } from '../services/activityLogService.js';
import { normalizeTrainingEngagementInput, TrainingEngagementInputError } from '../lib/trainingEngagementInput.js';

const router = Router();

// GET /api/v1/training-engagements
// Returns all training engagements for the current workspace
router.get('/', requirePermission('Training', 'view'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { status, engagementType, frameworkCode } = req.query;

    const engagements = await trainingEngagementsRepo.getTrainingEngagements(workspaceId, {
      status: typeof status === 'string' ? status as any : undefined,
      engagementType: typeof engagementType === 'string' ? engagementType : undefined,
      frameworkCode: typeof frameworkCode === 'string' ? frameworkCode : undefined,
    });

    const response: ApiResponse<TrainingEngagement[]> = {
      data: engagements,
      error: null,
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'FETCH_ENGAGEMENTS_ERROR',
        message: error instanceof Error ? error.message : 'Failed to fetch training engagements',
      },
    };
    res.status(500).json(response);
  }
});

// GET /api/v1/training-engagements/summary
// Returns summary statistics for training engagements
router.get('/summary', requirePermission('Training', 'view'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const allEngagements = await trainingEngagementsRepo.getTrainingEngagements(workspaceId);

    const currentYear = new Date().getFullYear();

    const active = allEngagements.filter(e =>
      e.status === 'signed' || e.status === 'in_delivery'
    ).length;

    const proposed = allEngagements.filter(e => e.status === 'proposed').length;

    const completedThisYear = allEngagements.filter(e =>
      e.status === 'completed' &&
      e.endDate &&
      new Date(e.endDate).getFullYear() === currentYear
    ).length;

    const draft = allEngagements.filter(e => e.status === 'draft').length;

    const totalEstimatedUsers = allEngagements
      .filter(e => e.status === 'signed' || e.status === 'in_delivery')
      .reduce((sum, e) => sum + (e.estimatedUsers || 0), 0);

    const response: ApiResponse<{
      total: number;
      active: number;
      proposed: number;
      completedThisYear: number;
      draft: number;
      totalEstimatedUsers: number;
    }> = {
      data: {
        total: allEngagements.length,
        active,
        proposed,
        completedThisYear,
        draft,
        totalEstimatedUsers,
      },
      error: null,
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'FETCH_SUMMARY_ERROR',
        message: error instanceof Error ? error.message : 'Failed to fetch engagement summary',
      },
    };
    res.status(500).json(response);
  }
});

// GET /api/v1/training-engagements/:id
router.get('/:id', requirePermission('Training', 'view'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { id } = req.params;
    const engagement = await trainingEngagementsRepo.getTrainingEngagementById(workspaceId, id);

    if (!engagement) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'NOT_FOUND',
          message: `Training engagement with ID ${id} not found`,
        },
      };
      return res.status(404).json(response);
    }

    const response: ApiResponse<TrainingEngagement> = {
      data: engagement,
      error: null,
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'FETCH_ENGAGEMENT_ERROR',
        message: error instanceof Error ? error.message : 'Failed to fetch training engagement',
      },
    };
    res.status(500).json(response);
  }
});

// POST /api/v1/training-engagements
// Creates a new training engagement
router.post('/', requirePermission('Training', 'create'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    if (req.body?.status !== undefined && req.body.status !== 'draft') {
      return res.status(400).json({ data: null, error: { code: 'CONTROLLED_TRANSITION_REQUIRED', message: 'New training engagements must begin in Draft.' } });
    }
    const { status: _status, frameworkCodes, ...rawInput } = req.body ?? {};
    const input = normalizeTrainingEngagementInput(rawInput) as CreateTrainingEngagementInput;

    const newEngagement = await trainingEngagementsRepo.createTrainingEngagement(workspaceId, {
      title: input.title,
      clientName: input.clientName,
      engagementType: input.engagementType,
      status: 'draft',
      pricingModelId: input.pricingModelId,
      estimatedUsers: input.estimatedUsers,
      startDate: input.startDate,
      endDate: input.endDate,
      primaryContact: input.primaryContact,
      proposalUrl: input.proposalUrl,
      sowUrl: input.sowUrl,
      frameworkCodes,
    });

    if (req.authUser) {
      await logActivity(buildLogInputFromRequest(req, {
        entityType: 'training_engagement',
        entityId: newEngagement.id,
        action: 'create',
        summary: `Created training engagement "${newEngagement.title}"`,
        details: {
          engagementType: newEngagement.engagementType,
          status: newEngagement.status,
          frameworkCodes: newEngagement.frameworkCodes ?? [],
        },
      }));
    }

    const response: ApiResponse<TrainingEngagement> = {
      data: newEngagement,
      error: null,
    };

    res.status(201).json(response);
  } catch (error) {
    if (error instanceof TrainingEngagementInputError) {
      return res.status(400).json({ data: null, error: { code: error.code, message: error.message } });
    }
    if ((error as { code?: string }).code === 'INVALID_PRICING_MODEL') {
      return res.status(400).json({ data: null, error: { code: 'INVALID_PRICING_MODEL', message: (error as Error).message } });
    }
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'CREATE_ENGAGEMENT_ERROR',
        message: error instanceof Error ? error.message : 'Failed to create training engagement',
      },
    };
    res.status(500).json(response);
  }
});

// PATCH /api/v1/training-engagements/:id/status
router.patch('/:id/status', requirePermission('Training', 'edit'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { id } = req.params;
    const { status } = req.body;
    if (!isTrainingEngagementStatus(status)) {
      return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'A valid engagement status is required.' } });
    }

    const updatedEngagement = await trainingEngagementsRepo.transitionTrainingEngagement(workspaceId, id, status);
    if (!updatedEngagement) {
      return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: `Training engagement with ID ${id} not found` } });
    }
    if (req.authUser) {
      await logActivity(buildLogInputFromRequest(req, {
        entityType: 'training_engagement',
        entityId: updatedEngagement.id,
        action: 'status_change',
        summary: `Changed training engagement status to ${updatedEngagement.status}`,
        details: { status: updatedEngagement.status },
      }));
    }
    return res.json({ data: updatedEngagement, error: null });
  } catch (error) {
    if ((error as { code?: string }).code === 'INVALID_TRANSITION') {
      return res.status(409).json({ data: null, error: { code: 'INVALID_TRANSITION', message: (error as Error).message } });
    }
    return res.status(500).json({ data: null, error: { code: 'UPDATE_ENGAGEMENT_STATUS_ERROR', message: error instanceof Error ? error.message : 'Failed to update training engagement status' } });
  }
});

// PATCH /api/v1/training-engagements/:id
router.patch('/:id', requirePermission('Training', 'edit'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { id } = req.params;
    if (req.body?.status !== undefined) {
      return res.status(400).json({ data: null, error: { code: 'CONTROLLED_TRANSITION_REQUIRED', message: 'Use the engagement status transition action to change lifecycle state.' } });
    }
    if (req.body?.frameworkCodes !== undefined) {
      return res.status(400).json({ data: null, error: { code: 'CONTROLLED_RELATIONSHIP_REQUIRED', message: 'Use the framework mapping action to change framework relationships.' } });
    }
    const updates = normalizeTrainingEngagementInput(req.body, { partial: true });

    const updatedEngagement = await trainingEngagementsRepo.updateTrainingEngagement(workspaceId, id, updates);

    if (!updatedEngagement) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'NOT_FOUND',
          message: `Training engagement with ID ${id} not found`,
        },
      };
      return res.status(404).json(response);
    }

    if (req.authUser) {
      await logActivity(buildLogInputFromRequest(req, {
        entityType: 'training_engagement',
        entityId: updatedEngagement.id,
        action: 'update',
        summary: `Updated training engagement "${updatedEngagement.title}"`,
        details: { fields: Object.keys(updates) },
      }));
    }

    const response: ApiResponse<TrainingEngagement> = {
      data: updatedEngagement,
      error: null,
    };

    res.json(response);
  } catch (error) {
    if (error instanceof TrainingEngagementInputError) {
      return res.status(400).json({ data: null, error: { code: error.code, message: error.message } });
    }
    if ((error as { code?: string }).code === 'INVALID_ENGAGEMENT_DATES') {
      return res.status(400).json({ data: null, error: { code: 'INVALID_ENGAGEMENT_DATES', message: (error as Error).message } });
    }
    if ((error as { code?: string }).code === 'INVALID_PRICING_MODEL') {
      return res.status(400).json({ data: null, error: { code: 'INVALID_PRICING_MODEL', message: (error as Error).message } });
    }
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'UPDATE_ENGAGEMENT_ERROR',
        message: error instanceof Error ? error.message : 'Failed to update training engagement',
      },
    };
    res.status(500).json(response);
  }
});

router.delete('/:id', requirePermission('Training', 'edit'), (_req, res) => res.status(405).json({
  data: null,
  error: {
    code: 'CONTROLLED_TRANSITION_REQUIRED',
    message: 'Training engagements must be archived through the reviewed lifecycle transition.',
  },
}));

// ============================================
// Engagement-Framework Relationship Endpoints
// ============================================

// GET /api/v1/training-engagements/:id/frameworks
router.get('/:id/frameworks', requirePermission('Training', 'view'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { id } = req.params;

    // Verify engagement exists
    const engagement = await trainingEngagementsRepo.getTrainingEngagementById(workspaceId, id);
    if (!engagement) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'NOT_FOUND',
          message: `Training engagement with ID ${id} not found`,
        },
      };
      return res.status(404).json(response);
    }

    const frameworks = await trainingEngagementsRepo.getEngagementFrameworks(workspaceId, id);

    const response: ApiResponse<string[]> = {
      data: frameworks,
      error: null,
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'FETCH_FRAMEWORKS_ERROR',
        message: error instanceof Error ? error.message : 'Failed to fetch engagement frameworks',
      },
    };
    res.status(500).json(response);
  }
});

// PUT /api/v1/training-engagements/:id/frameworks
router.put('/:id/frameworks', requirePermission('Training', 'edit'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { id } = req.params;
    const { frameworkCodes } = req.body;

    // Verify engagement exists
    const engagement = await trainingEngagementsRepo.getTrainingEngagementById(workspaceId, id);
    if (!engagement) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'NOT_FOUND',
          message: `Training engagement with ID ${id} not found`,
        },
      };
      return res.status(404).json(response);
    }

    if (!Array.isArray(frameworkCodes)) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'frameworkCodes must be an array of strings',
        },
      };
      return res.status(400).json(response);
    }

    await trainingEngagementsRepo.setEngagementFrameworks(workspaceId, id, frameworkCodes);
    const updatedFrameworks = await trainingEngagementsRepo.getEngagementFrameworks(workspaceId, id);

    if (req.authUser) {
      await logActivity(buildLogInputFromRequest(req, {
        entityType: 'training_engagement',
        entityId: engagement.id,
        action: 'update',
        summary: `Updated framework mappings for training engagement "${engagement.title}"`,
        details: { frameworkCodes: updatedFrameworks },
      }));
    }

    const response: ApiResponse<string[]> = {
      data: updatedFrameworks,
      error: null,
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'SET_FRAMEWORKS_ERROR',
        message: error instanceof Error ? error.message : 'Failed to set engagement frameworks',
      },
    };
    res.status(500).json(response);
  }
});

export default router;
