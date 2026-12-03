import { Router, type RequestHandler } from 'express';
import type { ApiResponse, PricingModel } from '../types/models.js';
import * as pricingModelsRepo from '../repositories/pricingModelsRepo.js';

const router = Router();

// GET /api/v1/pricing-models
// Returns all pricing models (global - not workspace-specific)
router.get('/', async (_req, res) => {
  try {
    const pricingModels = await pricingModelsRepo.getPricingModels();

    const response: ApiResponse<PricingModel[]> = {
      data: pricingModels,
      error: null,
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'FETCH_PRICING_MODELS_ERROR',
        message: error instanceof Error ? error.message : 'Failed to fetch pricing models',
      },
    };
    res.status(500).json(response);
  }
});

// GET /api/v1/pricing-models/:id
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const pricingModel = await pricingModelsRepo.getPricingModelById(id);

    if (!pricingModel) {
      const response: ApiResponse<null> = {
        data: null,
        error: {
          code: 'NOT_FOUND',
          message: `Pricing model with ID ${id} not found`,
        },
      };
      return res.status(404).json(response);
    }

    const response: ApiResponse<PricingModel> = {
      data: pricingModel,
      error: null,
    };

    res.json(response);
  } catch (error) {
    const response: ApiResponse<null> = {
      data: null,
      error: {
        code: 'FETCH_PRICING_MODEL_ERROR',
        message: error instanceof Error ? error.message : 'Failed to fetch pricing model',
      },
    };
    res.status(500).json(response);
  }
});

const catalogReadOnly: RequestHandler = (_req, res) =>
  res.status(405).json({
    data: null,
    error: {
      code: 'GLOBAL_CATALOG_READ_ONLY',
      message: 'Pricing models are platform-managed reference data and cannot be changed from a workspace.',
    },
  });

router.post('/', catalogReadOnly);
router.patch('/:id', catalogReadOnly);
router.delete('/:id', catalogReadOnly);

export default router;
