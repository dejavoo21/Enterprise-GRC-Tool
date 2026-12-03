import type { EsgSeverity, EsgStatus, SupplierEsgRecord } from '../types/esg.js';

export class EsgSupplierValidationError extends Error {}

type SupplierIntake = Pick<SupplierEsgRecord,
  'vendorId' | 'supplierEsgRating' | 'supplierCarbonScore' | 'humanRightsCompliance' |
  'sustainabilityPractices' | 'environmentalPerformance' | 'assessmentStatus' | 'supplierRiskLevel'>;

const POSTURES: EsgStatus[] = ['healthy', 'watch', 'critical'];
const SEVERITIES: EsgSeverity[] = ['low', 'medium', 'high', 'critical'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function score(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
    throw new EsgSupplierValidationError(`${label} must be a finite number from 0 to 100.`);
  }
  return value;
}

export function normalizeSupplierEsgIntake(input: Partial<SupplierEsgRecord>): SupplierIntake {
  if (input.id !== undefined || input.workspaceId !== undefined || input.supplierName !== undefined || input.createdAt !== undefined || input.updatedAt !== undefined) {
    throw new EsgSupplierValidationError('Supplier identity, name, workspace and audit timestamps are server managed.');
  }
  const vendorId = typeof input.vendorId === 'string' ? input.vendorId.trim() : '';
  if (!UUID.test(vendorId)) throw new EsgSupplierValidationError('A canonical supplier must be selected.');
  if (input.assessmentStatus !== undefined) throw new EsgSupplierValidationError('New supplier ESG reviews start in the planned state.');
  for (const [label, value] of [
    ['human-rights status', input.humanRightsCompliance],
    ['sustainability status', input.sustainabilityPractices],
    ['environmental status', input.environmentalPerformance],
  ] as const) {
    if (!POSTURES.includes(value as EsgStatus)) throw new EsgSupplierValidationError(`Unsupported supplier ${label}.`);
  }
  if (!SEVERITIES.includes(input.supplierRiskLevel as EsgSeverity)) throw new EsgSupplierValidationError('Unsupported supplier risk level.');
  return {
    vendorId,
    supplierEsgRating: score(input.supplierEsgRating, 'Supplier ESG rating'),
    supplierCarbonScore: score(input.supplierCarbonScore, 'Supplier carbon score'),
    humanRightsCompliance: input.humanRightsCompliance as EsgStatus,
    sustainabilityPractices: input.sustainabilityPractices as EsgStatus,
    environmentalPerformance: input.environmentalPerformance as EsgStatus,
    assessmentStatus: 'planned',
    supplierRiskLevel: input.supplierRiskLevel as EsgSeverity,
  };
}
