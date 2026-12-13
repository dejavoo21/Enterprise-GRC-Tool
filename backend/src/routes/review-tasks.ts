import { Router } from 'express';
import type { ApiResponse, ReviewTask } from '../types/models.js';
import * as reviewTasksRepo from '../repositories/reviewTasksRepo.js';
import * as governanceDocumentsRepo from '../repositories/governanceDocumentsRepo.js';
import { requirePermission } from '../middleware/permissionMiddleware.js';
import { getWorkspaceId } from '../workspace.js';
import { buildActivityFromRequest, recordActivity } from '../services/activityLedger/activityLedger.js';

const router = Router();

function isValidEmail(value: unknown): value is string {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

// GET /api/v1/review-tasks
// Returns all review tasks for the workspace
router.get('/', requirePermission('Policies', 'view'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { status, assignee, documentId } = req.query;

    const tasks = await reviewTasksRepo.getReviewTasks(workspaceId, {
      status: typeof status === 'string' ? status as any : undefined,
      assignee: typeof assignee === 'string' ? assignee : undefined,
      documentId: typeof documentId === 'string' ? documentId : undefined,
    });

    const response: ApiResponse<ReviewTask[]> = {
      data: tasks,
      error: null,
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'FETCH_TASKS_ERROR',
        message: error instanceof Error ? error.message : 'Failed to fetch review tasks',
      },
    };
    res.status(500).json(response);
  }
});

// GET /api/v1/review-tasks/summary
router.get('/summary', requirePermission('Policies', 'view'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const allTasks = await reviewTasksRepo.getReviewTasks(workspaceId);

    const now = new Date();
    const total = allTasks.length;
    const open = allTasks.filter(t => t.status === 'open').length;
    const inProgress = allTasks.filter(t => t.status === 'in_progress').length;
    const completed = allTasks.filter(t => t.status === 'completed').length;
    const overdue = allTasks.filter(t => {
      if (t.status === 'completed' || t.status === 'cancelled') return false;
      return new Date(t.dueAt) < now;
    }).length;

    const response: ApiResponse<{
      total: number;
      open: number;
      inProgress: number;
      completed: number;
      overdue: number;
    }> = {
      data: {
        total,
        open,
        inProgress,
        completed,
        overdue,
      },
      error: null,
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'FETCH_SUMMARY_ERROR',
        message: error instanceof Error ? error.message : 'Failed to fetch task summary',
      },
    };
    res.status(500).json(response);
  }
});

// GET /api/v1/review-tasks/:id
router.get('/:id', requirePermission('Policies', 'view'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { id } = req.params;
    const task = await reviewTasksRepo.getReviewTaskById(workspaceId, id);

    if (!task) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'NOT_FOUND',
          message: `Review task with ID ${id} not found`,
        },
      };
      return res.status(404).json(response);
    }

    const response: ApiResponse<ReviewTask> = {
      data: task,
      error: null,
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'FETCH_TASK_ERROR',
        message: error instanceof Error ? error.message : 'Failed to fetch review task',
      },
    };
    res.status(500).json(response);
  }
});

// POST /api/v1/review-tasks
router.post('/', requirePermission('Policies', 'create'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const input = req.body;

    // Validation
    if (!input.documentId || !input.title || !input.assignee || !input.dueAt || !input.assigneeEmail) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'documentId, title, assignee, assigneeEmail, and dueAt are required',
        },
      };
      return res.status(400).json(response);
    }

    if (!isValidEmail(input.assigneeEmail)) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'assigneeEmail must be a valid email address',
        },
      };
      return res.status(400).json(response);
    }

    // Verify document exists
    const document = await governanceDocumentsRepo.getGovernanceDocumentById(workspaceId, input.documentId);
    if (!document) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'VALIDATION_ERROR',
          message: `Document with ID ${input.documentId} not found`,
        },
      };
      return res.status(400).json(response);
    }

    const newTask = await reviewTasksRepo.createReviewTask(workspaceId, {
      documentId: input.documentId,
      title: input.title,
      description: input.description,
      assignee: input.assignee,
      assigneeEmail: input.assigneeEmail,
      dueAt: input.dueAt,
      reminderDaysBefore: input.reminderDaysBefore,
    });
    await recordActivity(buildActivityFromRequest(req, {
      action: 'review_task_created', category: 'policy', targetType: 'review_task', targetId: newTask.id,
      targetName: newTask.title, outcome: 'success', severity: 'info', source: 'backend',
      notes: `Review task created for governance document ${newTask.documentId}.`,
    }));

    const response: ApiResponse<ReviewTask> = {
      data: newTask,
      error: null,
    };

    res.status(201).json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'CREATE_TASK_ERROR',
        message: error instanceof Error ? error.message : 'Failed to create review task',
      },
    };
    res.status(500).json(response);
  }
});

// PATCH /api/v1/review-tasks/:id
router.patch('/:id', requirePermission('Policies', 'edit'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { id } = req.params;
    const updates = req.body;

    if (updates.status !== undefined && updates.status !== 'in_progress') {
      return res.status(400).json({ data: null, error: { code: 'CONTROLLED_TRANSITION_REQUIRED', message: 'Use the governed completion or cancellation endpoint for terminal review-task decisions.' } });
    }

    if (updates.assigneeEmail !== undefined && !isValidEmail(updates.assigneeEmail)) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'assigneeEmail must be a valid email address',
        },
      };
      return res.status(400).json(response);
    }

    const updatedTask = await reviewTasksRepo.updateReviewTask(workspaceId, id, updates);

    if (!updatedTask) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'NOT_FOUND',
          message: `Review task with ID ${id} not found`,
        },
      };
      return res.status(404).json(response);
    }
    await recordActivity(buildActivityFromRequest(req, {
      action: 'review_task_updated', category: 'policy', targetType: 'review_task', targetId: updatedTask.id,
      targetName: updatedTask.title, outcome: 'success', severity: 'info', source: 'backend',
      notes: `Review task recorded as ${updatedTask.status}.`,
    }));

    const response: ApiResponse<ReviewTask> = {
      data: updatedTask,
      error: null,
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'UPDATE_TASK_ERROR',
        message: error instanceof Error ? error.message : 'Failed to update review task',
      },
    };
    res.status(500).json(response);
  }
});

// PATCH /api/v1/review-tasks/:id/complete
// Marks a task as completed and optionally updates the document's review dates
router.patch('/:id/complete', requirePermission('Policies', 'approve'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { id } = req.params;
    const { decision, comments, newVersion } = req.body;
    const validDecisions = ['no_change', 'update_required', 'retire'];
    if (!validDecisions.includes(decision)) {
      return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: `Invalid decision. Must be one of: ${validDecisions.join(', ')}` } });
    }
    if (comments !== undefined && (typeof comments !== 'string' || comments.length > 5000)) {
      return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Comments must be a string of at most 5000 characters.' } });
    }
    if (newVersion !== undefined && (typeof newVersion !== 'string' || newVersion.length > 100)) {
      return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'New version must be a string of at most 100 characters.' } });
    }

    const completed = await reviewTasksRepo.completeReviewTask(workspaceId, id, {
      decision,
      comments: comments?.trim() || undefined,
      newVersion: newVersion?.trim() || undefined,
      reviewedBy: req.authUser!.email,
    });
    if (!completed) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'NOT_FOUND',
          message: `Review task with ID ${id} not found`,
        },
      };
      return res.status(404).json(response);
    }
    await recordActivity(buildActivityFromRequest(req, {
      action: 'review_task_completed', category: 'policy', targetType: 'review_task', targetId: completed.task.id,
      targetName: completed.task.title, outcome: 'success', severity: 'medium', source: 'backend',
      notes: `Governance document review decision recorded as ${completed.reviewLog.decision}.`,
    }));
    const response: ApiResponse<typeof completed> = {
      data: completed,
      error: null,
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'COMPLETE_TASK_ERROR',
        message: error instanceof Error ? error.message : 'Failed to complete review task',
      },
    };
    res.status(error instanceof Error && /Only an in-progress|already has|changed before/.test(error.message) ? 409 : 500).json(response);
  }
});

router.post('/:id/cancel', requirePermission('Policies', 'delete'), async (req, res) => {
  try {
    const workspaceId = getWorkspaceId(req);
    const { id } = req.params;
    const rationale = typeof req.body?.rationale === 'string' ? req.body.rationale.trim() : '';
    if (rationale.length < 10 || rationale.length > 1000) {
      return res.status(400).json({ data: null, error: { code: 'VALIDATION_ERROR', message: 'Cancellation rationale must contain 10 to 1000 characters.' } });
    }
    const cancelled = await reviewTasksRepo.cancelReviewTask(workspaceId, id);
    if (!cancelled) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'NOT_FOUND',
          message: `Review task with ID ${id} not found`,
        },
      };
      return res.status(404).json(response);
    }

    await recordActivity(buildActivityFromRequest(req, {
      action: 'review_task_cancelled', category: 'policy', targetType: 'review_task', targetId: cancelled.id,
      targetName: cancelled.title, outcome: 'success', severity: 'medium', source: 'backend', notes: rationale,
    }));
    const response: ApiResponse<ReviewTask> = {
      data: cancelled,
      error: null,
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'CANCEL_TASK_ERROR',
        message: error instanceof Error ? error.message : 'Failed to cancel review task',
      },
    };
    res.status(error instanceof Error && /Only an open|changed before/.test(error.message) ? 409 : 500).json(response);
  }
});

router.delete('/:id', requirePermission('Policies', 'delete'), (_req, res) => res.status(405).json({
  data: null,
  error: { code: 'CONTROLLED_CANCELLATION_REQUIRED', message: 'Review tasks retain their history. Use the cancellation endpoint with a reviewed rationale.' },
}));

export default router;
