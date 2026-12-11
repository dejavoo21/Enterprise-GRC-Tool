import { Router } from 'express';
import type { ApiResponse, DocumentReviewLog } from '../types/models.js';
import * as documentReviewLogsRepo from '../repositories/documentReviewLogsRepo.js';
import * as reviewTasksRepo from '../repositories/reviewTasksRepo.js';
import { requirePermission } from '../middleware/permissionMiddleware.js';
import { getWorkspaceId } from '../workspace.js';

const router = Router();

// GET /api/v1/document-review-logs/by-document/:documentId
// Returns all review logs for a specific document
router.get('/by-document/:documentId', requirePermission('Policies', 'view'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { documentId } = req.params;

    const logs = await documentReviewLogsRepo.getLogsForDocument(workspaceId, documentId);

    const response: ApiResponse<DocumentReviewLog[]> = {
      data: logs,
      error: null,
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'FETCH_LOGS_ERROR',
        message: error instanceof Error ? error.message : 'Failed to fetch review logs',
      },
    };
    res.status(500).json(response);
  }
});

// GET /api/v1/document-review-logs/by-task/:taskId
// Returns all review logs for a specific task
router.get('/by-task/:taskId', requirePermission('Policies', 'view'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { taskId } = req.params;

    const logs = await documentReviewLogsRepo.getLogsByTaskId(workspaceId, taskId);

    const response: ApiResponse<DocumentReviewLog[]> = {
      data: logs,
      error: null,
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'FETCH_LOGS_ERROR',
        message: error instanceof Error ? error.message : 'Failed to fetch review logs',
      },
    };
    res.status(500).json(response);
  }
});

// POST /api/v1/document-review-logs
// Creates a new review log entry
router.post('/', requirePermission('Policies', 'approve'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const input = req.body;

    // Validation
    if (!input.documentId || !input.reviewTaskId || !input.decision) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'documentId, reviewTaskId, and decision are required',
        },
      };
      return res.status(400).json(response);
    }

    // Validate decision
    const validDecisions = ['no_change', 'update_required', 'retire'];
    if (!validDecisions.includes(input.decision)) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'VALIDATION_ERROR',
          message: `Invalid decision. Must be one of: ${validDecisions.join(', ')}`,
        },
      };
      return res.status(400).json(response);
    }
    if (input.comments !== undefined && (typeof input.comments !== 'string' || input.comments.length > 5000)) {
      return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Comments must be a string of at most 5000 characters.' } });
    }
    if (input.newVersion !== undefined && (typeof input.newVersion !== 'string' || input.newVersion.length > 100)) {
      return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'New version must be a string of at most 100 characters.' } });
    }

    const completed = await reviewTasksRepo.completeReviewTask(workspaceId, input.reviewTaskId, {
      reviewedBy: req.authUser!.email,
      expectedDocumentId: input.documentId,
      decision: input.decision,
      comments: input.comments?.trim() || undefined,
      newVersion: input.newVersion?.trim() || undefined,
    });
    if (!completed) return res.status(404).json({ data: null, error: { code: 'NOT_FOUND', message: `Review task with ID ${input.reviewTaskId} not found` } });

    const response: ApiResponse<DocumentReviewLog> = {
      data: completed.reviewLog,
      error: null,
    };

    res.status(201).json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'CREATE_LOG_ERROR',
        message: error instanceof Error ? error.message : 'Failed to create review log',
      },
    };
    res.status(error instanceof Error && /Only an in-progress|already has|does not belong|changed before/.test(error.message) ? 409 : 500).json(response);
  }
});

export default router;
