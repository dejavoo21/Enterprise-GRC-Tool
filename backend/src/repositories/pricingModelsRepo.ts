import { PricingModel } from '../types/models';
import { query } from '../db';

// Map database row to PricingModel object
function rowToPricingModel(row: any): PricingModel {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    billingBasis: row.billing_basis,
    currency: row.currency,
    unitPrice: parseFloat(row.unit_price),
    minUnits: row.min_units || undefined,
    maxUnits: row.max_units || undefined,
    notes: row.notes || undefined,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function getPricingModels(): Promise<PricingModel[]> {
  try {
    const result = await query<any>(
      'SELECT * FROM pricing_models ORDER BY name ASC'
    );
    return result.rows.map(rowToPricingModel);
  } catch (error) {
    console.error('Error fetching pricing models:', error);
    throw error;
  }
}

export async function getPricingModelById(id: string): Promise<PricingModel | null> {
  try {
    const result = await query<any>(
      'SELECT * FROM pricing_models WHERE id = $1',
      [id]
    );
    return result.rows.length > 0 ? rowToPricingModel(result.rows[0]) : null;
  } catch (error) {
    console.error('Error fetching pricing model by ID:', error);
    throw error;
  }
}
